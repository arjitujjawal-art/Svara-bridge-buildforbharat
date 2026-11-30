import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Calibration } from "./Calibration";
import { DEFAULT_WAIT, readTiming, saveTiming, seconds } from "./timing";
import { Playback, Recorder, transcribe } from "./audio";
import { Comparison } from "./Comparison";
import { displaySlot, REFERENCE_MONDAY, SAMPLE_TEXT, slot, speakSlot } from "./clinic";
import {
  api, ApiError, Appointment, createRoom, Credentials, emptyRoom, History, joinRoom, reduceRoom, Relay, Role, Slot,
} from "./relay";
import { candidate, clarifyTime, Draft, reviewDecision, timeOf } from "./review";
import { VoiceStudio } from "./VoiceStudio";
import { renderVoice, voiceHeaders, voiceToken } from "./personal";
import { useSwitch } from "./useSwitch";
import { Navigation } from "./Navigation";
import { VoiceVisual } from "./VoiceVisual";
import { SpotlightCard } from "./SpotlightCard";
import { Magnet } from "./Magnet";
import { DecryptedText } from "./DecryptedText";
import { CircularText } from "./CircularText";
import { ShinyText } from "./ShinyText";
import { ClickSpark } from "./ClickSpark";
import { PhraseLibrary } from "./PhraseLibrary";
import { DecksView } from "./DecksView";
import { SosView } from "./SosView";
import { ProfileView } from "./ProfileView";
import { OnboardingModal } from "./OnboardingModal";
import "./style.css";

const SAMPLE_SLOT = slot("2026-12-04", "17:00");

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "The action failed. Try again.";
}

function stored(key: string): Credentials | null {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

function useRoom(role: Role) {
  const key = `svara:${role}`;
  const [credentials, setCredentials] = useState(() => stored(key));
  const [state, setState] = useState(emptyRoom);
  const [status, setStatus] = useState("Ready to start.");
  const [ready, setReady] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const relay = useRef<Relay | null>(null);

  function attach(value: Credentials | null) {
    if (value) sessionStorage.setItem(key, JSON.stringify(value));
    else sessionStorage.removeItem(key);
    setCredentials(value);
    setReady(false);
    setState(emptyRoom);
  }

  useEffect(() => {
    if (!credentials) return;
    let active = true;
    setStatus("Connecting…");
    const connection = new Relay(
      credentials,
      event => {
        if (!active) return;
        setState(previous => reduceRoom(previous, event));
        if (event.type === "room.ended" || (event.type === "room.snapshot" && event.ended)) {
          sessionStorage.removeItem(key);
        }
      },
      (connected, message) => {
        if (active) {
          setReady(connected);
          setStatus(message);
        }
      },
    );
    relay.current = connection;
    return () => {
      active = false;
      connection.close();
      relay.current = null;
    };
  }, [credentials, attempt, key]);

  return {
    credentials, state, status, ready, relay, attach,
    reconnect: () => { setReady(false); setAttempt(value => value + 1); },
  };
}

type RoomClient = ReturnType<typeof useRoom>;

function usePeerPlayback(room: RoomClient, role: Role, playback: Playback, setNotice: (message: string) => void) {
  const startedReceipts = useRef(new Set<string>());
  useEffect(() => {
    const connection = room.relay.current;
    if (!room.ready || !connection) {
      startedReceipts.current.clear();
      return;
    }
    for (const message of room.state.history) {
      const id = message.event.message_id;
      if (message.event.sender === role || message.delivered || startedReceipts.current.has(id)) continue;
      startedReceipts.current.add(id);
      void connection.send({ type: "peer.receipt", status: "delivered", message_id: id }).catch(error => {
        startedReceipts.current.delete(id);
        setNotice(errorMessage(error));
      });
    }
  }, [room.ready, room.state.history, room.relay, role, setNotice]);

  return async (message: History) => {
    const connection = room.relay.current;
    if (!room.credentials || !connection || !room.ready) return;
    const id = message.event.message_id;
    const text = message.event.type === "desk.offer"
      ? `क्या ${speakSlot(message.event.appointment.slot)} आपके लिए ठीक है?`
      : message.event.decision.approved_text;
    try {
      if (!message.delivered) await connection.send({ type: "peer.receipt", status: "delivered", message_id: id });
      if (message.event.type === "patient.message" && message.event.decision.voice_render) {
        await playback.playRequest(`/api/voice/messages/${id}?room_id=${room.credentials.room_id}`, {
          headers: { Authorization: `Bearer ${room.credentials.token}` },
        });
      } else {
        await playback.speak(room.credentials, text);
      }
      await connection.send({ type: "peer.receipt", status: "played", message_id: id });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setNotice(errorMessage(error));
      await connection.send({ type: "peer.receipt", status: "failed", message_id: id }).catch(() => {});
    }
  };
}

function HistoryList({ items, role, disabled, play }: {
  items: History[]; role: Role; disabled: boolean; play: (item: History) => Promise<void>;
}) {
  return (
    <section aria-labelledby="exchange" className="svara-history-section">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "0.5rem" }}>
        <h2 id="exchange" style={{ margin: 0 }}>Exchange</h2>
        <span className="font-mono" style={{ fontSize: "0.72rem", color: "var(--text-muted)", letterSpacing: "0.1em" }}>
          {items.length} {items.length === 1 ? "EVENT" : "EVENTS"}
        </span>
      </div>
      {items.length === 0 && (
        <p style={{ color: "var(--text-muted)", margin: "0.5rem 0", fontSize: "0.9rem" }}>
          No messages yet. Speak or send an offer to begin.
        </p>
      )}
      <ol className="history">
        {items.map(item => (
          <li key={item.event.message_id}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <strong>{item.event.sender === "patient" ? "Patient" : "Clinic"}</strong>
              <small>{item.playback === "played" ? "Played" : item.playback === "failed" ? "Playback failed"
                : item.delivered ? "Delivered" : "Waiting for receipt"}</small>
            </div>
            <p>{item.event.type === "desk.offer" ? displaySlot(item.event.appointment.slot) : item.event.decision.approved_text}</p>
            {item.event.type === "patient.message" && item.event.decision.voice_render && (
              <span className="font-mono" style={{ fontSize: "0.72rem", color: "var(--text-primary)", background: "var(--surface-highlight)", border: "1px solid var(--border-subtle)", padding: "0.2rem 0.5rem", borderRadius: "6px", width: "fit-content", fontWeight: 600 }}>
                Personal AI voice
              </span>
            )}
            {item.event.sender !== role && (
              <button
                type="button"
                data-scan
                disabled={disabled}
                onClick={() => void play(item)}
                style={{ alignSelf: "flex-start", marginTop: "0.25rem" }}
              >
                Play {item.event.sender === "patient" ? "patient message" : "clinic offer"}
              </button>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

function AppointmentStatus({ room }: { room: RoomClient }) {
  const appointment = room.state.appointment;
  if (!appointment) return null;
  const labels = {
    open: "Offer open",
    declined: "Offer declined",
    countered: "Counteroffer sent",
    accepted: "Patient accepted · clinic confirmation pending",
    confirmed: "Confirmed by clinic",
  };
  return (
    <SpotlightCard className="appointment" role="status" spotlightColor="rgba(255, 255, 255, 0.1)">
      <strong>{labels[appointment.status]}</strong>
      <span>{displaySlot(appointment.slot)} · India time</span>
    </SpotlightCard>
  );
}

function usePlayer(room: RoomClient) {
  const [playback] = useState(() => new Playback());
  useEffect(() => () => playback.close(), [playback]);
  useEffect(() => { if (!room.ready) playback.stop(); }, [room.ready, playback]);
  return playback;
}

function Desk() {
  const room = useRoom("desk");
  const playback = usePlayer(room);
  const [notice, setNotice] = useState("");
  const [date, setDate] = useState(SAMPLE_SLOT.date);
  const [time, setTime] = useState(SAMPLE_SLOT.time);
  const [playing, setPlaying] = useState(false);
  const [pairing, setPairing] = useState(false);
  const play = usePeerPlayback(room, "desk", playback, setNotice);
  const attach = useRef(room.attach);
  attach.current = room.attach;

  useEffect(() => {
    const values = new URLSearchParams(location.hash.slice(1));
    const roomId = values.get("room");
    const invite = values.get("invite");
    if (!roomId || !invite) return;
    history.replaceState(null, "", location.pathname);
    setPairing(true);
    void joinRoom(roomId, invite).then(value => attach.current(value))
      .catch(error => setNotice(errorMessage(error))).finally(() => setPairing(false));
  }, []);

  async function send(command: Parameters<Relay["send"]>[0]) {
    setNotice("");
    try {
      if (!room.relay.current) throw new Error("Connect a room first.");
      await room.relay.current.send(command);
    } catch (error) {
      setNotice(errorMessage(error));
    }
  }

  return (
    <>
      <Navigation activeRoute="/desk" />
      <main>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "1rem" }}>
          <div>
            <h1><ShinyText speed={5}>Demo clinic desk</ShinyText></h1>
            <p role="status">{pairing ? "Joining patient’s room…" : room.status}</p>
          </div>
          {room.ready && (
            <span className="font-mono" style={{ fontSize: "0.72rem", background: "var(--surface-highlight)", color: "var(--pure-white)", padding: "0.35rem 0.75rem", borderRadius: "9999px", fontWeight: 700, border: "1px solid var(--border-subtle)" }}>
              <DecryptedText text="DESK CONNECTED" speed={25} maxIterations={5} />
            </span>
          )}
        </div>

        {notice && <p role="alert">{notice}</p>}
        {!room.credentials && !pairing && (
          <section>
            <h2>Pair with Patient</h2>
            <p>Open the private desk invite link generated on the patient screen to connect.</p>
          </section>
        )}
        {room.credentials && !room.ready && !room.state.ended && (
          <div className="actions">
            <button onClick={room.reconnect}>Reconnect</button>
          </div>
        )}
        <AppointmentStatus room={room} />
        {room.credentials && (
          <SpotlightCard as="section" spotlightColor="rgba(255, 255, 255, 0.08)">
            <h2>Offer an appointment</h2>
            <form onSubmit={event => {
              event.preventDefault();
              void send({ type: "desk.offer", slot: slot(date, time) });
            }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "1rem" }}>
                <label>
                  Date
                  <input type="date" value={date} required onChange={event => setDate(event.target.value)} />
                </label>
                <label>
                  Time in India
                  <input type="time" value={time} required onChange={event => setTime(event.target.value)} />
                </label>
              </div>
              <div style={{ marginTop: "1rem" }}>
                <Magnet>
                  <button className="primary" disabled={!room.ready || room.state.appointment?.status === "confirmed"}>
                    Send offer
                  </button>
                </Magnet>
              </div>
            </form>
            {room.state.appointment?.status === "accepted" && (
              <div style={{ marginTop: "1rem" }}>
                <Magnet>
                  <button
                    className="primary"
                    disabled={!room.ready}
                    onClick={() => void send({ type: "desk.confirm", offer_id: room.state.appointment!.offer_id })}
                  >
                    Confirm this appointment
                  </button>
                </Magnet>
              </div>
            )}
          </SpotlightCard>
        )}
        <HistoryList
          role="desk"
          items={room.state.history}
          disabled={!room.ready || playing}
          play={async item => {
            setPlaying(true);
            await play(item);
            setPlaying(false);
          }}
        />
        <div className="actions" style={{ marginTop: "1rem" }}>
          {playing && <button onClick={() => playback.stop()}>Stop speech</button>}
          {room.ready && <button onClick={() => void send({ type: "room.end" })}>End call</button>}
        </div>
      </main>
    </>
  );
}

function Patient() {
  const room = useRoom("patient");
  const playback = usePlayer(room);
  const [notice, setNotice] = useState("");
  const playDesk = usePeerPlayback(room, "patient", playback, setNotice);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [personal, setPersonal] = useState(() => !!voiceToken());
  const [personalClip, setPersonalClip] = useState<{event: string; id: string}>();
  const rendering = useRef<AbortController | null>(null);
  const [readRevision, setReadRevision] = useState<string>();
  const pendingField = useRef<Draft | null>(null);
  const activeDraft = useRef(draft);
  activeDraft.current = draft;
  const activeOffer = useRef(room.state.appointment);
  activeOffer.current = room.state.appointment;
  const [phase, setPhase] = useState<"idle" | "starting" | "recording" | "processing" | "playing" | "sending">("idle");
  const [scan, setScan] = useState(false);
  const [speed, setSpeed] = useState(2000);
  const [waitMs, setWaitMs] = useState(readTiming);
  const [calibrating, setCalibrating] = useState(false);
  const [showPhrases, setShowPhrases] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);

  function applyWait(wait: number) {
    setWaitMs(wait);
    setCalibrating(false);
    setNotice(saveTiming(wait) ? "Pause preference updated." : "Using this pause setting for this visit. Browser storage is unavailable.");
  }
  const [demo, setDemo] = useState(false);
  const [creating, setCreating] = useState(false);
  const recorder = useRef<Recorder | null>(null);
  const work = useRef<AbortController | null>(null);
  const simulatedDesk = useRef<Relay | null>(null);
  const standaloneRoom = useRef<Credentials | null>(null);
  const recordingOffer = useRef<Appointment | undefined>(undefined);
  const openOffer = room.state.appointment?.status === "open" ? room.state.appointment : undefined;
  useSwitch(scan, speed);

  function stopWork() {
    rendering.current?.abort();
    work.current?.abort();
    work.current = null;
    recorder.current?.stop();
    recorder.current = null;
    playback.stop();
  }

  useEffect(() => {
    if (!room.ready) {
      stopWork();
      setReadRevision(undefined);
      setPhase("idle");
    }
  }, [room.ready]);

  useEffect(() => {
    const pause = () => {
      if (!document.hidden) return;
      stopWork();
      setReadRevision(undefined);
      setPhase("idle");
    };
    document.addEventListener("visibilitychange", pause);
    return () => {
      document.removeEventListener("visibilitychange", pause);
      simulatedDesk.current?.close();
      stopWork();
    };
  }, []);

  useEffect(() => {
    if (draft && room.state.history.some(item => item.event.message_id === draft.eventId)) {
      setDraft(null);
      setReadRevision(undefined);
    }
  }, [draft, room.state.history]);

  async function start(solo: boolean) {
    setCreating(true);
    setNotice("");
    simulatedDesk.current?.close();
    simulatedDesk.current = null;
    setDraft(null);
    setReadRevision(undefined);
    try {
      const credentials = await createRoom();
      if (solo && credentials.invite) {
        const desk = await joinRoom(credentials.room_id, credentials.invite);
        const simulated = new Relay(desk, event => {
          if (event.type === "patient.message") {
            void simulated.send({ type: "peer.receipt", status: "delivered", message_id: event.message_id })
              .catch(error => setNotice(errorMessage(error)));
            if (event.decision.intent === "accept" && event.appointment) {
              void simulated.send({ type: "desk.confirm", offer_id: event.appointment.offer_id })
                .catch(error => setNotice(errorMessage(error)));
            }
          }
        }, ready => {
          if (ready) void simulated.send({ type: "desk.offer", slot: SAMPLE_SLOT })
            .catch(error => setNotice(errorMessage(error)));
        });
        simulatedDesk.current = simulated;
      }
      setDemo(solo);
      room.attach(credentials);
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setCreating(false);
    }
  }

  function revise(patch: Partial<Draft>) {
    playback.stop();
    setReadRevision(undefined);
    setDraft(previous => previous && {
      ...previous, ...patch, revision: previous.revision + 1, eventId: crypto.randomUUID(),
    });
  }

  async function recognise(workItem: AbortController, source: Promise<Blob>, offered?: Appointment, followup?: Draft | null) {
    setPhase("processing");
    const turnId = crypto.randomUUID();
    try {
      const creds = room.credentials || (standaloneRoom.current ??= await createRoom());
      const audio = await source;
      workItem.signal.throwIfAborted();
      const result = await transcribe(creds, turnId, 1, audio, workItem.signal);
      workItem.signal.throwIfAborted();
      if (result.turn_id !== turnId || result.revision !== 1) {
        throw new Error("Recognition returned a different recording. Please retry your turn.");
      }
      if (!result.raw_text) throw new Error("No words were recognised. Try again or use a saved phrase.");
      if (followup) {
        if (activeDraft.current?.eventId !== followup.eventId || activeOffer.current?.offer_id !== followup.offerId ||
            activeOffer.current?.status !== "open") throw new Error("The draft or offer changed. Review the latest offer.");
        const patch = clarifyTime(followup, result.raw_text);
        if (!patch) throw new Error("That answer was unclear. Say the hour or period again, or use a choice.");
        revise(patch);
        setNotice("Time updated. Review the whole message before sending.");
        return;
      }
      setDraft({ ...candidate(result.raw_text, offered), turn_id: turnId });
      setReadRevision(undefined);
      setNotice(`Local recognition processed ${(result.audio_ms / 1000).toFixed(1)} seconds.`);
    } catch (error) {
      if (!workItem.signal.aborted) setNotice(errorMessage(error));
    } finally {
      if (work.current === workItem) {
        work.current = null;
        setPhase("idle");
      }
    }
  }

  async function beginRecording(followup: Draft | null = null) {
    pendingField.current = followup;
    setNotice("");
    setReadRevision(undefined);
    const current = new AbortController();
    work.current = current;
    recordingOffer.current = openOffer;
    setPhase("starting");
    try {
      const capture = await Recorder.start(finishRecording, waitMs, setNotice, current.signal);
      if (current.signal.aborted) {
        capture.stop();
        return;
      }
      recorder.current = capture;
      setPhase("recording");
    } catch (error) {
      if (!current.signal.aborted) {
        setNotice(errorMessage(error));
        work.current = null;
        setPhase("idle");
      }
    }
  }

  function finishRecording() {
    if (!recorder.current || !work.current) return;
    const capture = recorder.current;
    recorder.current = null;
    void recognise(work.current, capture.finish(), recordingOffer.current, pendingField.current);
  }

  function prepareOfferDecision(intent: "accept" | "decline") {
    const appointment = room.state.appointment;
    if (!appointment || appointment.status !== "open") return;
    setDraft({
      ...candidate("", appointment), intent,
      text: "", date: appointment.slot.date, time: appointment.slot.time,
    });
    setReadRevision(undefined);
  }

  const current = room.state.appointment;
  const stale = draft?.intent !== "message" && draft && (
    !draft.offerId || draft.offerId !== current?.offer_id || current?.status !== "open"
  );
  const decision = draft && reviewDecision(draft, current);
  const approved = decision?.approved_text ?? "";
  const requested = decision?.requested_slot;
  const reviewable = !!decision && phase === "idle" && (room.ready || !room.credentials);
  const invite = new URL("/desk", location.href);
  if (room.credentials?.invite) invite.hash = new URLSearchParams({
    room: room.credentials.room_id, invite: room.credentials.invite,
  }).toString();

  async function readBack() {
    if (!draft || !reviewable) return;
    const revision = draft.eventId;
    setPhase("playing");
    setNotice("");
    const job = new AbortController();
    rendering.current = job;
    try {
      if (personal) {
        const token = voiceToken();
        const id = personalClip?.event === revision ? personalClip.id : await renderVoice(token, approved, "hi", job.signal);
        job.signal.throwIfAborted();
        await playback.playRequest(`/api/voice/renders/${id}`, { headers: voiceHeaders(token) });
        job.signal.throwIfAborted();
        setPersonalClip({ event: revision, id });
      } else {
        const creds = room.credentials || (standaloneRoom.current ??= await createRoom());
        await playback.speak(creds, approved);
      }
      setReadRevision(revision);
    } catch (error) {
      if (error instanceof ApiError && error.code === "clip_missing") {
        setPersonalClip(undefined);
        setReadRevision(undefined);
      }
      if (!(error instanceof DOMException && error.name === "AbortError")) setNotice(errorMessage(error));
    } finally {
      setPhase("idle");
    }
  }

  async function sendDraft() {
    if (!draft || !decision || !reviewable || readRevision !== draft.eventId) return;
    setPhase("sending");
    try {
      if (room.relay.current && room.credentials) {
        let renderId: string | undefined;
        if (personal) {
          if (!room.credentials || personalClip?.event !== draft.eventId) throw new Error("Listen to this revision in your personal voice first.");
          renderId = personalClip.id;
          await api(`/api/voice/attach?room_id=${room.credentials.room_id}`, {
            method: "POST", headers: { ...voiceHeaders(room.credentials.token), "X-Voice-Token": voiceToken() },
            body: JSON.stringify({ render_id: renderId, event_id: draft.eventId, turn_id: draft.turn_id, revision: draft.revision }),
          });
        }
        await room.relay.current.send({ type: "patient.commit", ...decision, voice_render: renderId }, draft.eventId);
        setNotice("Approved message sent.");
      } else {
        const creds = room.credentials || (standaloneRoom.current ??= await createRoom());
        if (personal && personalClip) {
          await playback.playRequest(`/api/voice/renders/${personalClip.id}`, { headers: voiceHeaders(voiceToken()) });
        } else {
          await playback.speak(creds, approved);
        }
        setNotice("Spoken aloud in room.");
      }
      setDraft(null);
      setReadRevision(undefined);
    } catch (error) {
      setReadRevision(undefined);
      setNotice(errorMessage(error));
    } finally {
      setPhase("idle");
    }
  }

  if (calibrating) return <main><Calibration onApply={applyWait} onExit={() => setCalibrating(false)} /></main>;

  return (
    <>
      <Navigation activeRoute="/patient" />
      <main>
        {/* Editorial Greeting Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "0.5rem 0 1rem" }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
              <p className="font-editorial" style={{ fontSize: "1.45rem", fontStyle: "italic", color: "var(--text-secondary)", margin: "0 0 0.25rem" }}>
                Take your time.
              </p>
              <button
                type="button"
                onClick={() => setShowOnboarding(true)}
                style={{
                  background: "transparent",
                  border: "1px solid var(--border-subtle)",
                  color: "var(--text-secondary)",
                  fontSize: "0.72rem",
                  padding: "0.2rem 0.55rem",
                  borderRadius: "20px",
                  cursor: "pointer",
                }}
              >
                ✧ Guided Tour
              </button>
            </div>
            <h1><ShinyText speed={5}>{room.credentials && !room.state.ended ? "Clinic call" : "Call my clinic"}</ShinyText></h1>
            <p role="status">{room.status}{demo && " · Simulated clinic desk"}</p>
          </div>
          <div className="desktop-only" style={{ opacity: 0.85 }}>
            <CircularText text=" • SVARA BRIDGE • CALM VOICE RELAY • " radius={38} spinDuration={24} onHover="speedUp" />
          </div>
        </div>

        {notice && <p role="alert">{notice}</p>}

        {/* Instant Conversational Dock (Always accessible 1-tap AAC strip) */}
        <section className="svara-quick-dock" aria-label="Instant Responses">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.35rem" }}>
            <span style={{ fontSize: "0.72rem", color: "var(--text-muted)", letterSpacing: "0.1em", fontWeight: 600 }}>
              QUICK CONVERSATION · 1-TAP SPEAK
            </span>
          </div>
          <div className="svara-dock-pills">
            {[
              { id: "q-yes", hi: "हाँ", en: "Yes", icon: "✓" },
              { id: "q-no", hi: "नहीं", en: "No", icon: "✕" },
              { id: "q-wait", hi: "रुकिए", en: "Wait", icon: "⏳" },
              { id: "q-thanks", hi: "धन्यवाद", en: "Thanks", icon: "🙏" },
              { id: "q-repeat", hi: "दोहराइए", en: "Repeat", icon: "🔁" },
            ].map(pill => (
              <button
                key={pill.id}
                type="button"
                data-scan
                onClick={() => {
                  try {
                    window.speechSynthesis.cancel();
                    const u = new SpeechSynthesisUtterance(pill.hi);
                    u.lang = "hi-IN";
                    u.rate = 0.9;
                    window.speechSynthesis.speak(u);
                  } catch {}
                  setNotice(`Spoken aloud: "${pill.hi}" (${pill.en})`);
                  setTimeout(() => setNotice(""), 2500);
                }}
                className="svara-dock-btn"
              >
                <span className="dock-icon">{pill.icon}</span>
                <span className="dock-hi">{pill.hi}</span>
                <span className="dock-en">{pill.en}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Live Audio Interaction Section with Endel VoiceVisual */}
        {((room.ready && room.state.desk_connected) || (!room.credentials || room.state.ended)) && (
          <section style={{ textAlign: "center", background: "transparent", border: "none", padding: "0" }}>
            <h2>{room.credentials && !room.state.ended ? "Your turn" : "Live Speech Assistant"}</h2>
            
            {/* The Signature Endel-Inspired VoiceVisual Component */}
            <VoiceVisual
              active={phase === "recording"}
              recorder={recorder.current}
              phase={phase}
              waitMs={waitMs}
              onToggleRecord={phase === "recording" ? finishRecording : () => void beginRecording()}
              disabled={phase !== "idle" && phase !== "recording"}
            />

            <div className="actions" style={{ maxWidth: "26rem", margin: "1rem auto" }}>
              {phase === "recording" ? (
                <Magnet>
                  <button className="primary" data-scan onClick={finishRecording}>Finish recording</button>
                </Magnet>
              ) : (
                <Magnet>
                  <button className="primary" data-scan disabled={phase !== "idle"} onClick={() => void beginRecording()}>
                    Start speaking
                  </button>
                </Magnet>
              )}
              {phase === "idle" && (
                <button data-scan onClick={() => {
                  setReadRevision(undefined);
                  setDraft(null);
                  const next = new AbortController();
                  work.current = next;
                  void recognise(next, api("/api/sample.wav", { signal: next.signal }).then(response => response.blob()), openOffer);
                }}>
                  Use sample recording
                </button>
              )}
              {phase !== "idle" && phase !== "sending" && (
                <button data-scan onClick={() => { stopWork(); setPhase("idle"); }}>Stop</button>
              )}
            </div>

            <p role="status">
              {phase === "recording" ? "Listening. Take your time."
                : phase === "processing" ? "Recognising locally…"
                : phase === "starting" ? "Opening microphone…"
                : ""}
            </p>

            {current?.status === "open" && (
              <div style={{ marginTop: "1rem", borderTop: "1px solid var(--border-subtle)", paddingTop: "1rem" }}>
                <p style={{ fontWeight: 500, fontSize: "0.85rem", color: "var(--text-muted)", marginBottom: "0.5rem" }}>
                  Clinic offered {displaySlot(current.slot)}:
                </p>
                <div className="actions">
                  <button data-scan disabled={phase !== "idle"} onClick={() => prepareOfferDecision("decline")}>
                    Decline offer
                  </button>
                  <button data-scan disabled={phase !== "idle"} onClick={() => prepareOfferDecision("accept")}>
                    Accept for review
                  </button>
                  <button data-scan disabled={phase !== "idle"} onClick={() => {
                    setDraft({ ...candidate("", current), intent: "counter" });
                    setReadRevision(undefined);
                  }}>
                    Request another time
                  </button>
                </div>
              </div>
            )}

            <div className="actions" style={{ marginTop: "0.5rem" }}>
              <button data-scan disabled={phase !== "idle"} onClick={() => { setDraft(candidate("")); setReadRevision(undefined); }}>
                Write a message
              </button>
              <button data-scan disabled={phase !== "idle"} onClick={() => setShowPhrases(true)}>
                Browse saved phrases
              </button>
              <button data-scan disabled={phase !== "idle"} onClick={() => {
                setDraft(candidate("कृपया समय दोबारा बताइए।")); setReadRevision(undefined);
              }}>
                Saved phrase · repeat the offer
              </button>
              {demo && (
                <button disabled={phase !== "idle"} onClick={() => {
                  setDraft(candidate(SAMPLE_TEXT, openOffer));
                  setReadRevision(undefined);
                }}>
                  Use example transcript (no recognition)
                </button>
              )}
            </div>
          </section>
        )}

        {/* Call Initiation Deck */}
        {(!room.credentials || room.state.ended) && (
          <SpotlightCard as="section" className="svara-hero-card" spotlightColor="rgba(255, 255, 255, 0.08)" style={{ marginTop: "1.5rem" }}>
            <h2>Whenever you're ready, I'm listening.</h2>
            <p style={{ color: "var(--text-muted)", marginBottom: "1.25rem" }}>
              Start an appointment negotiation or test the exchange independently with our simulated desk.
            </p>
            <div className="actions">
              <Magnet>
                <button data-scan className="primary" disabled={creating} onClick={() => void start(false)}>
                  Call my clinic
                </button>
              </Magnet>
              <Magnet>
                <button data-scan disabled={creating} onClick={() => void start(true)}>
                  Try a sample call
                </button>
              </Magnet>
            </div>
          </SpotlightCard>
        )}

        {room.credentials && !room.ready && !room.state.ended && (
          <div className="actions">
            <button data-scan onClick={room.reconnect}>Reconnect</button>
            <button data-scan disabled={creating} onClick={() => void start(false)}>Start a new call</button>
          </div>
        )}

        {/* Clinic Invite Bar */}
        {room.ready && !room.state.desk_connected && !demo && (
          <section>
            <h2>Invite the clinic</h2>
            <p>This single-use invite expires in 10 minutes. Share it with your clinic or open it on a separate laptop.</p>
            <div className="actions">
              <a className="button primary" href={invite.href} target="_blank" rel="noreferrer">Open clinic desk</a>
              <button data-scan onClick={() => void navigator.clipboard?.writeText(invite.href)
                .then(() => setNotice("Clinic invite copied.")).catch(error => setNotice(errorMessage(error)))}>
                Copy desk invite
              </button>
            </div>
          </section>
        )}

        <AppointmentStatus room={room} />

        {/* Private Review Section */}
        {draft && (
          <SpotlightCard as="section" className="review" aria-labelledby="private-review" spotlightColor="rgba(255, 255, 255, 0.08)">
            <h2 id="private-review">Private review</h2>
            {stale && <p role="alert">The clinic changed the offer. Review the latest offer before replying.</p>}
            
            {draft.raw && (
              <details>
                <summary>Original transcript</summary>
                <p lang="hi">{draft.raw}</p>
              </details>
            )}

            {draft.raw && draft.intent !== "message" && (
              <button data-scan disabled={phase !== "idle"} onClick={() => revise({ intent: "message", text: draft.raw })}>
                Use my original words
              </button>
            )}

            {draft.intent === "message" && draft.offerId && (
              <p style={{ color: "var(--status-warning)", fontWeight: 500 }}>To change the appointment, choose an offer action.</p>
            )}

            {draft.intent === "message" && [...draft.text.trim()].length > 600 && (
              <p role="alert">Shorten the message to 600 characters to send it.</p>
            )}

            {draft.intent === "message" && (
              <label>
                Message
                <textarea
                  value={draft.text}
                  maxLength={600}
                  disabled={phase !== "idle"}
                  onChange={event => revise({ text: event.target.value })}
                />
              </label>
            )}

            {draft.intent === "counter" && (
              <div style={{ display: "grid", gap: "1rem" }}>
                {!draft.time && (draft.hour || draft.hours.length > 1) && (
                  <button data-scan disabled={phase !== "idle" || !!stale} onClick={() => void beginRecording(draft)}>
                    Speak the missing time detail
                  </button>
                )}

                {draft.hours.length > 1 && !draft.hour && (
                  <fieldset>
                    <legend>Which hour did you mean?</legend>
                    <div className="actions">
                      {draft.hours.map(hour => (
                        <button key={hour} data-scan disabled={phase !== "idle"} onClick={() => revise({ hour, time: timeOf(hour, draft.period) })}>
                          {hour} o’clock
                        </button>
                      ))}
                      <button data-scan disabled={phase !== "idle"} onClick={() => revise({ hours: [], hour: null, time: "" })}>
                        Neither · choose a time
                      </button>
                    </div>
                  </fieldset>
                )}

                {draft.hour && !draft.period && (
                  <fieldset>
                    <legend>Did you mean {draft.hour} in the morning or later in the day?</legend>
                    <div className="actions">
                      {(["am", "pm"] as const).map(period => (
                        <button key={period} data-scan disabled={phase !== "idle"} onClick={() => revise({ period, time: timeOf(draft.hour!, period) })}>
                          {period === "am" ? "Morning" : "Afternoon or evening"}
                        </button>
                      ))}
                      <button data-scan disabled={phase !== "idle"} onClick={() => revise({ hours: [], hour: null, time: "" })}>
                        Neither · choose a time
                      </button>
                    </div>
                  </fieldset>
                )}

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "1rem" }}>
                  <label>
                    Requested date
                    <input type="date" value={draft.date} disabled={phase !== "idle"} onChange={event => revise({ date: event.target.value })} />
                  </label>
                  <label>
                    Requested time in India
                    <input
                      type="time"
                      value={draft.time}
                      disabled={phase !== "idle"}
                      onChange={event => revise({ time: event.target.value, hours: [], hour: null, period: "" })}
                    />
                  </label>
                </div>
              </div>
            )}

            {approved && !stale && <p className="sentence" lang="hi">{approved}</p>}
            {draft.intent === "counter" && requested && <p style={{ fontWeight: 600 }}>{displaySlot(requested)} · India time</p>}

            <div className="actions" style={{ marginTop: "1rem" }}>
              <button data-scan disabled={!reviewable} onClick={() => void readBack()}>
                Read back privately
              </button>
              <button data-scan disabled={!reviewable || personal} onClick={() => setReadRevision(draft.eventId)}>
                I reviewed the caption
              </button>
              <Magnet>
                <button
                  className="primary"
                  data-scan
                  disabled={!reviewable || readRevision !== draft.eventId}
                  onClick={() => void sendDraft()}
                >
                  Approve and send
                </button>
              </Magnet>
              <button
                data-scan
                disabled={phase === "sending"}
                onClick={() => {
                  stopWork(); setPhase("idle"); setDraft(null); setReadRevision(undefined);
                }}
              >
                Cancel draft
              </button>
            </div>
          </SpotlightCard>
        )}

        {/* Conversation Exchange History */}
        <HistoryList
          role="patient"
          items={room.state.history}
          disabled={!room.ready || phase !== "idle"}
          play={async item => {
            setPhase("playing");
            await playDesk(item);
            setPhase("idle");
          }}
        />

        {/* Access Preferences & Calibration */}
        <section>
          <h2>Access preferences</h2>
          <div style={{ display: "grid", gap: "1rem" }}>
            {voiceToken() && (
              <button
                data-scan
                disabled={phase !== "idle"}
                aria-pressed={personal}
                onClick={() => {
                  setPersonal(!personal);
                  setReadRevision(undefined);
                }}
              >
                {personal ? "Use standard clinic voice" : "Use my personal voice"}
              </button>
            )}

            {(!room.credentials || room.state.ended) && (
              <p style={{ margin: 0 }}>
                <a className="button" href="/voice">My voice · conversations and messages</a>
              </p>
            )}

            <label>
              Pause before finishing a recording
              <select value={waitMs} disabled={phase !== "idle"} onChange={event => applyWait(Number(event.target.value))}>
                {![0, 2500, 3000, 4000].includes(waitMs) && <option value={waitMs}>{seconds(waitMs)}</option>}
                <option value={2500}>2.5 seconds</option>
                <option value={3000}>3 seconds</option>
                <option value={4000}>4 seconds</option>
                <option value={0}>Manual finish</option>
              </select>
            </label>

            {(!room.credentials || room.state.ended) && (
              <button data-scan disabled={creating} onClick={() => setCalibrating(true)}>
                Find my pause time
              </button>
            )}

            {waitMs !== DEFAULT_WAIT && (
              <button data-scan disabled={phase !== "idle"} onClick={() => applyWait(DEFAULT_WAIT)}>
                Reset pause preference
              </button>
            )}

            <div style={{ borderTop: "1px solid var(--border-subtle)", paddingTop: "1rem", marginTop: "0.5rem" }}>
              <h3 style={{ margin: "0 0 0.5rem" }}>Switch access</h3>
              <div className="actions">
                <button data-scan aria-pressed={scan} onClick={() => setScan(!scan)}>
                  {scan ? "Pause scanning" : "Start scanning"}
                </button>
                <label>
                  Scan speed
                  <select value={speed} onChange={event => setSpeed(Number(event.target.value))}>
                    <option value={1400}>Fast</option>
                    <option value={2000}>Medium</option>
                    <option value={3000}>Slow</option>
                  </select>
                </label>
              </div>
              <p style={{ fontSize: "0.82rem", color: "var(--text-muted)", margin: "0.5rem 0 0" }}>
                Press Space when the action you want is outlined.
              </p>
            </div>
          </div>
        </section>

        {room.ready && (
          <div style={{ marginTop: "1rem" }}>
            <button
              data-scan
              onClick={() => {
                stopWork(); setPhase("idle"); setDraft(null); setReadRevision(undefined);
                void room.relay.current?.send({ type: "room.end" }).catch(() => {});
              }}
            >
              End call
            </button>
          </div>
        )}
      </main>

      {/* Embedded Quick Phrase Library Modal */}
      {showPhrases && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(5, 5, 5, 0.88)",
            backdropFilter: "blur(12px)",
            WebkitBackdropFilter: "blur(12px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9990,
            padding: "1rem",
            overflowY: "auto",
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Saved Phrases"
        >
          <div
            style={{
              maxWidth: "40rem",
              width: "100%",
              maxHeight: "88vh",
              overflowY: "auto",
              position: "relative",
              background: "var(--surface-base)",
              border: "1px solid var(--border-strong)",
              borderRadius: "24px",
              padding: "1.5rem",
              boxShadow: "0 24px 64px rgba(0, 0, 0, 0.8)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: "0.5rem" }}>
              <button
                type="button"
                onClick={() => setShowPhrases(false)}
                style={{
                  background: "var(--surface-highlight)",
                  border: "1px solid var(--border-subtle)",
                  color: "var(--text-primary)",
                  borderRadius: "50%",
                  width: "32px",
                  height: "32px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "0.85rem",
                  cursor: "pointer",
                }}
                aria-label="Close"
              >
                ✕
              </button>
            </div>
            <PhraseLibrary
              standalone={false}
              onSelectPhrase={(text) => {
                setDraft(candidate(text));
                setReadRevision(undefined);
                setShowPhrases(false);
              }}
            />
          </div>
        </div>
      )}

      {/* Guided Onboarding Modal */}
      <OnboardingModal
        isOpen={showOnboarding}
        onClose={() => setShowOnboarding(false)}
        onStartCalibration={() => {
          setShowOnboarding(false);
          setCalibrating(true);
        }}
      />
    </>
  );
}

function Lab() {
  const [health, setHealth] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const refresh = () => void api("/api/health").then(response => response.json()).then(setHealth)
    .catch(error => setNotice(errorMessage(error)));
  useEffect(refresh, []);
  return (
    <>
      <Navigation activeRoute="/lab" />
      <main>
        <h1>Test the exchange</h1>
        <p>Use separate browser profiles or devices for a human exchange. Start on the patient screen to get a single-use clinic invite.</p>
        <div className="actions">
          <a className="button primary" href="/patient">Patient screen</a>
          <a className="button" href="/desk">Clinic desk</a>
        </div>
        <SpotlightCard as="section" spotlightColor="rgba(255, 255, 255, 0.08)">
          <h2>Speech services</h2>
          {notice && <p role="alert">{notice}</p>}
          <dl>
            {Object.entries(health).map(([name, state]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{state}</dd>
              </div>
            ))}
          </dl>
          <Magnet>
            <button onClick={refresh}>Refresh status</button>
          </Magnet>
        </SpotlightCard>
        <Comparison asrReady={health.asr === "ready"} />
        <section>
          <h2>Sample recording</h2>
          <p>Synthetic Hindi fixture. Clinic dates refer to the week beginning {REFERENCE_MONDAY}.</p>
          {health.sample === "ready" && <audio controls src="/api/sample.wav" />}
        </section>
      </main>
    </>
  );
}

function App() {
  let content = <Patient />;
  if (location.pathname === "/voice") content = <VoiceStudio />;
  else if (location.pathname === "/decks" || location.pathname === "/phrases") content = <DecksView />;
  else if (location.pathname === "/sos") content = <SosView />;
  else if (location.pathname === "/profile") content = <ProfileView />;
  else if (location.pathname === "/desk") content = <Desk />;
  else if (location.pathname === "/lab") content = <Lab />;

  return (
    <ClickSpark sparkColor="rgba(255, 255, 255, 0.75)" sparkCount={8} duration={400}>
      {content}
    </ClickSpark>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
