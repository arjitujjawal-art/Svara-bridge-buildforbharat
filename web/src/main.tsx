import { scenes } from "./everyday";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Calibration } from "./Calibration";
import { DEFAULT_WAIT, readTiming, saveTiming, seconds } from "./timing";
import { Playback, Recorder, speakQuickText, transcribe, TtsMetric } from "./audio";
import { Comparison } from "./Comparison";
import { displaySlot, REFERENCE_MONDAY, SAMPLE_TEXT, slot, speakSlot } from "./clinic";
import {
  api, ApiError, Appointment, createRoom, Credentials, emptyRoom, History, joinRoom, reduceRoom, Relay, RelayTelemetry, Role,
} from "./relay";
import { candidate, clarifyTime, Draft, reviewDecision, timeOf } from "./review";
import { VoiceStudio } from "./VoiceStudio";
import { renderVoiceDetailed, voiceHeaders, voiceToken, warmVoiceProfile } from "./personal";
import { GateStatus, parseSpokenGateCommand, PlaybackGate } from "./playbackGate";
import {
  addAlias,
  applyLexicon,
  DEFAULT_CLINIC_SCOPE,
  extractAliasCandidateTokens,
  readAliases,
  replaceTokenInText,
} from "./lexicon";
import { readVocabulary } from "./profile";
import { TelemetryBar } from "./TelemetryBar";
import { PipelineFlow } from "./PipelineFlow";
import { useSwitch } from "./useSwitch";
import { Navigation } from "./Navigation";
import { Footer } from "./Footer";
import { VoiceVisual } from "./VoiceVisual";
import { SpotlightCard } from "./SpotlightCard";
import { Magnet } from "./Magnet";
import { CircularText } from "./CircularText";
import { DecryptedText } from "./DecryptedText";
import { ShinyText } from "./ShinyText";
import { ClickSpark } from "./ClickSpark";
import { PhraseLibrary } from "./PhraseLibrary";
import { DecksView } from "./DecksView";
import { SosView } from "./SosView";
import { ProfileView } from "./ProfileView";
import { OnboardingModal } from "./OnboardingModal";
import "./style.css";

const SAMPLE_SLOT = slot("2026-12-04", "17:00");

const QUICK_DOCK_ITEMS = [
  { id: "yes", icon: "✓", hi: "हाँ", en: "Yes", speak: "हाँ, ठीक है।" },
  { id: "no", icon: "✕", hi: "नहीं", en: "No", speak: "नहीं, धन्यवाद।" },
  { id: "wait", icon: "⏳", hi: "रुकिए", en: "Wait", speak: "कृपया थोड़ा रुकिए, मुझे बोलने में समय लगता है।" },
  { id: "thanks", icon: "🙏", hi: "धन्यवाद", en: "Thanks", speak: "आपका बहुत धन्यवाद।" },
  { id: "repeat", icon: "🔁", hi: "दोहराइए", en: "Repeat", speak: "कृपया दोबारा बताइए।" },
];

const mintBadgeStyle: CSSProperties = {
  fontSize: "0.72rem",
  background: "var(--ice-mint)",
  border: "1px solid var(--border-strong)",
  borderRadius: "9999px",
  fontWeight: 700,
};

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "The action failed. Try again.";
}

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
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
  const [telemetry, setTelemetry] = useState<RelayTelemetry>();
  const [attempt, setAttempt] = useState(0);
  const relay = useRef<Relay | null>(null);

  function attach(value: Credentials | null) {
    if (value) sessionStorage.setItem(key, JSON.stringify(value));
    else sessionStorage.removeItem(key);
    setCredentials(value);
    setReady(false);
    setTelemetry(undefined);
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
      info => {
        if (active) setTelemetry(info);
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
    credentials, state, status, ready, relay, telemetry, attach,
    reconnect: () => {
      setReady(false);
      if (relay.current) relay.current.reconnect();
      else setAttempt(value => value + 1);
    },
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
    <section aria-labelledby="exchange" className="svara-history-section svara-lab-bracket">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "0.5rem" }}>
        <h2 id="exchange" style={{ margin: 0 }}>Exchange</h2>
        <span className="font-mono svara-tabular-num" style={{ fontSize: "0.72rem", color: "var(--text-muted)", letterSpacing: "0.1em" }}>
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
              <span
                className="font-mono"
                style={{
                  ...mintBadgeStyle,
                  color: "var(--emerald-deep)",
                  padding: "0.24rem 0.65rem",
                  width: "fit-content",
                  letterSpacing: "0.04em",
                }}
              >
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
    <SpotlightCard
      className="appointment"
      role="status"
      bracket
      shineBorder={appointment.status === "open" || appointment.status === "confirmed"}
    >
      <strong>{labels[appointment.status]}</strong>
      <span>{displaySlot(appointment.slot)} · India time</span>
    </SpotlightCard>
  );
}

function appointmentLabel(appointment: Appointment | null) {
  if (!appointment) return "Standby";
  if (appointment.status === "open") return "Offer: open";
  if (appointment.status === "declined") return "Refusal sent";
  if (appointment.status === "countered") return "Refusal preserved · counteroffer";
  if (appointment.status === "accepted") return "Accepted · awaiting clinic";
  return "Confirmed";
}

function usePlayer(room: RoomClient, gate?: PlaybackGate, onMetric?: (metric: TtsMetric) => void) {
  const [playback] = useState(() => new Playback(gate, onMetric));
  playback.onMetric = onMetric;
  useEffect(() => () => {
    playback.close();
    gate?.dispose();
  }, [playback, gate]);
  useEffect(() => { if (!room.ready) playback.stop(); }, [room.ready, playback]);
  return playback;
}

function Desk() {
  const room = useRoom("desk");
  const [ttsMetric, setTtsMetric] = useState<TtsMetric | null>(null);
  const playback = usePlayer(room, undefined, setTtsMetric);
  const [notice, setNotice] = useState("");
  const [date, setDate] = useState(SAMPLE_SLOT.date);
  const [time, setTime] = useState(SAMPLE_SLOT.time);
  const [playing, setPlaying] = useState(false);
  const [pairing, setPairing] = useState(false);
  const [manualRoomId, setManualRoomId] = useState("");
  const [manualInvite, setManualInvite] = useState("");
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
        <div className="svara-page-header">
          <div>
            <div className="svara-kicker-row">
              <span className="svara-kicker-dot" aria-hidden="true" />
              <span className="font-mono svara-kicker-label">CLINIC RECEPTION WORKSPACE</span>
            </div>
            <h1><ShinyText>Demo clinic desk</ShinyText></h1>
            <p role="status" style={{ margin: 0 }}>{pairing ? "Joining patient’s room…" : room.status}</p>
          </div>
          {room.ready && (
            <span
              className="font-mono"
              style={{
                ...mintBadgeStyle,
                color: "var(--emerald-deep)",
                padding: "0.38rem 0.88rem",
                letterSpacing: "0.06em",
              }}
            >
              <DecryptedText text="DESK CONNECTED" speed={25} maxIterations={5} />
            </span>
          )}
        </div>

        {notice && <p role="alert">{notice}</p>}
        {room.credentials && (
          <TelemetryBar
            metrics={{
              ttsMs: ttsMetric?.ttsMs ?? null,
              ttsEngine: ttsMetric?.engine,
              refusalStatus: appointmentLabel(room.state.appointment),
              wsConnected: room.ready,
              relay: room.telemetry,
            }}
          />
        )}
        {!room.credentials && !pairing && (
          <SpotlightCard as="section" bracket>
            <div className="svara-kicker-row">
              <span className="svara-kicker-dot" aria-hidden="true" />
              <span className="font-mono svara-kicker-label">PAIRING REQUIRED</span>
            </div>
            <h2>Pair with Patient</h2>
            <p>
              Open the private desk invite link generated on the patient screen to connect two separate browser profiles or laptops.
            </p>
            <div className="actions">
              <a className="button primary" href="/patient">Open Patient Screen</a>
              <a className="button" href="/lab">Open Test Lab</a>
            </div>
            <details className="svara-bento-well" style={{ marginTop: "0.75rem" }}>
              <summary style={{ cursor: "pointer", fontWeight: 600, color: "var(--text-primary)" }}>
                Enter Room ID &amp; Invite manually
              </summary>
              <form
                style={{ marginTop: "0.85rem" }}
                onSubmit={event => {
                  event.preventDefault();
                  setNotice("");
                  setPairing(true);
                  void joinRoom(manualRoomId.trim(), manualInvite.trim())
                    .then(value => attach.current(value))
                    .catch(error => setNotice(errorMessage(error)))
                    .finally(() => setPairing(false));
                }}
              >
                <label>
                  Room ID
                  <input value={manualRoomId} required onChange={e => setManualRoomId(e.target.value)} placeholder="UUID from invite link" />
                </label>
                <label>
                  Invite Token
                  <input value={manualInvite} required onChange={e => setManualInvite(e.target.value)} placeholder="Single-use invite secret" />
                </label>
                <button type="submit" className="primary">Join patient room</button>
              </form>
            </details>
          </SpotlightCard>
        )}
        {room.credentials && !room.ready && !room.state.ended && (
          <div className="actions">
            <button onClick={room.reconnect}>Reconnect</button>
          </div>
        )}
        <AppointmentStatus room={room} />
        {room.credentials && (
          <SpotlightCard
            as="section"
            bracket
            shineBorder={room.state.appointment?.status === "accepted"}
          >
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
              <div style={{ marginTop: "0.5rem" }}>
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
        <div className="actions" style={{ marginTop: "0.5rem" }}>
          {playing && <button onClick={() => playback.stop()}>Stop speech</button>}
          {room.ready && <button onClick={() => void send({ type: "room.end" })}>End call</button>}
        </div>
      </main>
      <Footer />
    </>
  );
}

type AssistReplySuggestion = { label: string; text: string; intent_hint: string };

function Patient() {
  const room = useRoom("patient");
  const [gate] = useState(() => new PlaybackGate());
  const [gateStatus, setGateStatus] = useState<GateStatus>(() => gate.getStatus());
  const [ttsMetric, setTtsMetric] = useState<TtsMetric | null>(null);
  const [asrMetrics, setAsrMetrics] = useState<{ asrMs: number; queueMs: number } | null>(null);
  const playback = usePlayer(room, gate, setTtsMetric);
  const [notice, setNotice] = useState("");
  const playDesk = usePeerPlayback(room, "patient", playback, setNotice);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [personal, setPersonal] = useState(() => !!voiceToken());
  const [personalClip, setPersonalClip] = useState<{event: string; id: string}>();
  const rendering = useRef<AbortController | null>(null);
  const [readRevision, setReadRevision] = useState<string>();
  const pendingField = useRef<Draft | null>(null);
  const confirmMode = useRef(false);
  const standaloneRoom = useRef<Credentials | null>(null);
  const reviewRef = useRef<HTMLDivElement | null>(null);
  const alertRef = useRef<HTMLParagraphElement | null>(null);
  const lastDraftId = useRef<string | null>(null);
  const captureTiming = useRef<{ startedAt: number; playbackEndedAt: number }>({ startedAt: 0, playbackEndedAt: -Infinity });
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
  const [clinicScope, setClinicScope] = useState(DEFAULT_CLINIC_SCOPE);
  const [selectedAliasToken, setSelectedAliasToken] = useState<string | null>(null);
  const [dockBusyId, setDockBusyId] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiRepair, setAiRepair] = useState<{ repaired: string; note: string; engine: string } | null>(null);
  const [aiReplies, setAiReplies] = useState<{ items: AssistReplySuggestion[]; engine: string } | null>(null);

  useEffect(() => gate.subscribe(setGateStatus), [gate]);

  useEffect(() => {
    const token = voiceToken();
    if (token) void warmVoiceProfile(token);
  }, []);

  useEffect(() => {
    if (draft && draft.eventId !== lastDraftId.current) {
      lastDraftId.current = draft.eventId;
      reviewRef.current?.scrollIntoView({
        behavior: prefersReducedMotion() ? "auto" : "smooth",
        block: "nearest",
      });
    } else if (!draft) {
      lastDraftId.current = null;
      setAiRepair(null);
    }
  }, [draft]);

  useEffect(() => {
    if (notice && alertRef.current) {
      const rect = alertRef.current.getBoundingClientRect();
      if (rect.top < 0 || rect.bottom > window.innerHeight) {
        alertRef.current.scrollIntoView({
          behavior: prefersReducedMotion() ? "auto" : "smooth",
          block: "nearest",
        });
      }
    }
  }, [notice]);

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

  async function ensureSpeechCredentials(): Promise<Credentials> {
    if (room.credentials) return room.credentials;
    if (standaloneRoom.current) return standaloneRoom.current;
    const fresh = await createRoom();
    standaloneRoom.current = fresh;
    return fresh;
  }

  async function start(solo: boolean) {
    setCreating(true);
    setNotice("");
    simulatedDesk.current?.close();
    simulatedDesk.current = null;
    setDraft(null);
    setReadRevision(undefined);
    setAiReplies(null);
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
    setAiRepair(null);
    setDraft(previous => previous && {
      ...previous, ...patch, revision: previous.revision + 1, eventId: crypto.randomUUID(),
    });
  }

  async function recognise(
    workItem: AbortController,
    source: Promise<Blob>,
    offered?: Appointment,
    followup?: Draft | null,
    isConfirmGate = false,
  ) {
    setPhase("processing");
    const turnId = crypto.randomUUID();
    try {
      const creds = await ensureSpeechCredentials();
      const audio = await source;
      workItem.signal.throwIfAborted();
      const result = await transcribe(creds, turnId, 1, audio, workItem.signal);
      workItem.signal.throwIfAborted();
      if (result.turn_id !== turnId || result.revision !== 1) {
        throw new Error("Recognition returned a different recording. Please retry your turn.");
      }
      setAsrMetrics({ asrMs: result.processing_ms, queueMs: result.queue_ms ?? 0 });
      if (!result.raw_text) throw new Error("No words were recognised. Try again or use a saved phrase.");
      if (isConfirmGate) {
        const outcome = parseSpokenGateCommand(result.raw_text, {
          gateActive: !!activeDraft.current && readRevision === activeDraft.current.eventId,
          captureStartedAt: captureTiming.current.startedAt,
          playbackEndedAt: captureTiming.current.playbackEndedAt,
        });
        if (outcome === "confirm") {
          await commitActiveDraft();
          return;
        }
        if (outcome === "cancel") {
          setDraft(null);
          setReadRevision(undefined);
          setNotice("Draft cancelled via spoken gate.");
          return;
        }
        setNotice("Spoken confirmation unclear. Say 'हाँ भेज दो' or 'cancel', or use the buttons.");
        return;
      }
      if (followup) {
        if (activeDraft.current?.eventId !== followup.eventId || activeOffer.current?.offer_id !== followup.offerId ||
            activeOffer.current?.status !== "open") throw new Error("The draft or offer changed. Review the latest offer.");
        const patch = clarifyTime(followup, result.raw_text);
        if (!patch) throw new Error("That answer was unclear. Say the hour or period again, or use a choice.");
        revise(patch);
        setNotice("Time updated. Review the whole message before sending.");
        return;
      }
      const lex = applyLexicon(result.raw_text, readAliases(), clinicScope);
      const parsed = candidate(lex.mappedText, offered);
      setSelectedAliasToken(null);
      setAiRepair(null);
      setDraft({
        ...parsed,
        turn_id: turnId,
        raw: result.raw_text,
        mappedFrom: lex.applied.length ? lex.applied : undefined,
      });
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

  async function beginRecording(followup: Draft | null = null, isConfirmGate = false) {
    pendingField.current = followup;
    confirmMode.current = isConfirmGate;
    setNotice("");
    if (!isConfirmGate) setReadRevision(undefined);
    const current = new AbortController();
    work.current = current;
    recordingOffer.current = openOffer;
    setPhase("starting");
    try {
      const playbackEndedAt = gate.getPlaybackEndedAt();
      const capture = await Recorder.start(finishRecording, waitMs, setNotice, current.signal, gate);
      if (current.signal.aborted) {
        capture.stop();
        return;
      }
      captureTiming.current = {
        startedAt: capture.startedAt,
        playbackEndedAt: Math.max(playbackEndedAt, gate.getPlaybackEndedAt()),
      };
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
    void recognise(work.current, capture.finish(), recordingOffer.current, pendingField.current, confirmMode.current);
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
  const inClinicCall = Boolean(room.credentials && !room.state.ended);
  const stale = draft?.intent !== "message" && draft && (
    !draft.offerId || draft.offerId !== current?.offer_id || current?.status !== "open"
  );
  const decision = draft && reviewDecision(draft, current);
  const approved = decision?.approved_text ?? "";
  const requested = decision?.requested_slot;
  const canSpeakStandalone = Boolean(decision && phase === "idle");
  const reviewable = Boolean(decision && phase === "idle" && (inClinicCall ? room.ready : true));

  useEffect(() => {
    gate.setAwaitingConfirmation(!!decision && readRevision === draft?.eventId && phase === "idle");
  }, [gate, decision, readRevision, draft?.eventId, phase]);

  const invite = new URL("/desk", location.href);
  if (room.credentials?.invite) invite.hash = new URLSearchParams({
    room: room.credentials.room_id, invite: room.credentials.invite,
  }).toString();

  async function readBack(forceStandard = false): Promise<boolean> {
    if (!draft) return false;
    if (!forceStandard && !reviewable) return false;
    const revision = draft.eventId;
    setPhase("playing");
    setNotice("");
    const job = new AbortController();
    rendering.current = job;
    let slowTimer: number | undefined;
    try {
      const creds = await ensureSpeechCredentials();
      if (personal && !forceStandard) {
        const token = voiceToken();
        let id = personalClip?.event === revision ? personalClip.id : "";
        if (!id) {
          slowTimer = window.setTimeout(() => {
            if (!job.signal.aborted) {
              setNotice("Personal voice is synthesizing on CPU… Tap 'Instant eSpeak-NG fallback' anytime to hear immediately.");
            }
          }, 4000);
          const rendered = await renderVoiceDetailed(token, approved, "hi", job.signal);
          id = rendered.render_id;
          if (typeof rendered.tts_ms === "number") {
            setTtsMetric({ ttsMs: rendered.tts_ms, engine: "chatterbox" });
          }
        }
        if (slowTimer !== undefined) clearTimeout(slowTimer);
        job.signal.throwIfAborted();
        await playback.playRequest(`/api/voice/renders/${id}`, { headers: voiceHeaders(token) }, "chatterbox");
        job.signal.throwIfAborted();
        setPersonalClip({ event: revision, id });
      } else {
        await playback.speak(creds, approved);
      }
      setReadRevision(revision);
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.code === "clip_missing") {
        setPersonalClip(undefined);
        setReadRevision(undefined);
      }
      if (!(error instanceof DOMException && error.name === "AbortError")) setNotice(errorMessage(error));
      return false;
    } finally {
      if (slowTimer !== undefined) clearTimeout(slowTimer);
      if (rendering.current === job) {
        rendering.current = null;
        setPhase("idle");
      }
    }
  }

  async function fallbackToInstantVoice() {
    rendering.current?.abort();
    playback.stop();
    setPersonal(false);
    setReadRevision(undefined);
    const ok = await readBack(true);
    if (ok) {
      setNotice("Switched to instant standard voice (eSpeak-NG / neural fallback).");
    }
  }

  async function commitActiveDraft() {
    const d = activeDraft.current;
    const currentDecision = d && reviewDecision(d, activeOffer.current);
    if (!d || !currentDecision) return;
    if (!room.relay.current) {
      await readBack(false);
      return;
    }
    setPhase("sending");
    try {
      let renderId: string | undefined;
      if (personal) {
        if (!room.credentials || personalClip?.event !== d.eventId) throw new Error("Listen to this revision in your personal voice first.");
        renderId = personalClip.id;
        await api(`/api/voice/attach?room_id=${room.credentials.room_id}`, {
          method: "POST", headers: { ...voiceHeaders(room.credentials.token), "X-Voice-Token": voiceToken() },
          body: JSON.stringify({ render_id: renderId, event_id: d.eventId, turn_id: d.turn_id, revision: d.revision }),
        });
      }
      await room.relay.current.send({ type: "patient.commit", ...currentDecision, voice_render: renderId }, d.eventId);
      setDraft(null);
      setReadRevision(undefined);
      setNotice("Approved message sent.");
    } catch (error) {
      setReadRevision(undefined);
      setNotice(errorMessage(error));
    } finally {
      setPhase("idle");
    }
  }

  async function sendDraft() {
    if (!draft || !decision || !reviewable || readRevision !== draft.eventId || !room.relay.current) return;
    await commitActiveDraft();
  }

  async function requestAiRepair() {
    if (!draft || phase !== "idle") return;
    const sourceText = (draft.text || draft.raw).trim();
    if (!sourceText) return;
    setAiBusy(true);
    setNotice("");
    try {
      const creds = await ensureSpeechCredentials();
      const response = await api(`/api/assist?room_id=${creds.room_id}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${creds.token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "repair",
          text: sourceText,
          offer_display: current ? displaySlot(current.slot) : "",
          clinic_scope: clinicScope,
          vocabulary: readVocabulary().map(v => v.term),
        }),
      });
      const data = await response.json() as { repaired: string; note: string; engine: string };
      if (activeDraft.current?.eventId !== draft.eventId || activeOffer.current?.offer_id !== current?.offer_id) return;
      setAiRepair({ repaired: data.repaired, note: data.note, engine: data.engine });
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setAiBusy(false);
    }
  }

  async function requestAiReplies() {
    if (phase !== "idle") return;
    setAiBusy(true);
    setNotice("");
    try {
      const creds = await ensureSpeechCredentials();
      const response = await api(`/api/assist?room_id=${creds.room_id}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${creds.token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "replies",
          text: draft?.text || "",
          offer_display: current ? displaySlot(current.slot) : "",
          clinic_scope: clinicScope,
          vocabulary: readVocabulary().map(v => v.term),
        }),
      });
      const data = await response.json() as { replies: AssistReplySuggestion[]; engine: string };
      if (activeDraft.current?.eventId !== draft?.eventId || activeOffer.current?.offer_id !== current?.offer_id) return;
      setAiReplies({ items: data.replies, engine: data.engine });
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setAiBusy(false);
    }
  }

  async function handleQuickDock(item: typeof QUICK_DOCK_ITEMS[number]) {
    setNotice("");
    setDockBusyId(item.id);
    try {
      const metric = await speakQuickText(item.speak, {
        gate,
        credentials: room.credentials ?? standaloneRoom.current,
        playback,
      });
      setTtsMetric(metric);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        setNotice(errorMessage(error));
      }
    } finally {
      setDockBusyId(curr => (curr === item.id ? null : curr));
    }
  }

  if (calibrating) {
    return (
      <>
        <Navigation activeRoute="/patient" />
        <main>
          <Calibration onApply={applyWait} onExit={() => setCalibrating(false)} />
        </main>
        <Footer />
      </>
    );
  }

  return (
    <>
      <Navigation activeRoute="/patient" />
      <main>
        {/* Polpharma Biologics Deep Forest Emerald Hero & Live Audio Stage */}
        <section className="svara-hero-emerald" aria-label="Voice Relay Command Stage">
          <div className="svara-hero-orb-a" aria-hidden="true" />
          <div className="svara-hero-orb-b" aria-hidden="true" />
          <div className="svara-hero-content">
            <div className="svara-hero-top-row">
              <div>
                <div className="svara-kicker-row">
                  <span className="svara-kicker-dot" aria-hidden="true" />
                  <span className="font-mono svara-kicker-label" style={{ color: "var(--ice-mint)" }}>
                    {inClinicCall ? "LIVE CLINIC RELAY" : "TAKE YOUR TIME · PAUSE-TOLERANT SPEECH"}
                  </span>
                </div>
                <h1 style={{ color: "#FFFFFF", marginBottom: "0.35rem" }}>
                  <ShinyText>{inClinicCall ? "Clinic call" : "Call my clinic"}</ShinyText>
                </h1>
                <p role="status" style={{ color: "var(--ice-mint)", margin: 0 }}>
                  {room.status}{demo && " · Simulated clinic desk"}
                </p>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                <button
                  type="button"
                  onClick={() => setShowOnboarding(true)}
                  className="svara-dot-pill-btn svara-dot-pill-light"
                >
                  <span className="svara-dot-matrix" aria-hidden="true"><span /><span /><span /><span /></span>
                  <span>✧ Guided Tour</span>
                </button>
                <div className="desktop-only" style={{ opacity: 0.92 }}>
                  <CircularText tone="light" text=" • SVARA BRIDGE • CALM VOICE RELAY • " radius={38} spinDuration={24} onHover="speedUp" />
                </div>
              </div>
            </div>

            {(!inClinicCall) && (
              <div className="svara-hero-call-strip">
                <div>
                  <h2 style={{ color: "#FFFFFF", margin: "0 0 0.25rem", fontSize: "1.35rem" }}>
                    Whenever you're ready, I'm listening.
                  </h2>
                  <p style={{ color: "rgba(255, 255, 255, 0.86)", margin: 0, fontSize: "0.92rem" }}>
                    Start a private clinic call, test the exchange with our simulated desk, or speak aloud right away.
                  </p>
                </div>
                <div className="actions" style={{ margin: 0 }}>
                  <Magnet>
                    <button data-scan className="primary svara-coral-hero-btn" disabled={creating} onClick={() => void start(false)}>
                      Call my clinic
                    </button>
                  </Magnet>
                  <Magnet>
                    <button data-scan className="svara-glass-hero-btn" disabled={creating} onClick={() => void start(true)}>
                      Try a sample call
                    </button>
                  </Magnet>
                </div>
              </div>
            )}
          </div>
        </section>

        {notice && <p ref={alertRef} role="alert">{notice}</p>}

        <TelemetryBar
          metrics={{
            endpointMs: waitMs,
            asrMs: asrMetrics?.asrMs ?? null,
            asrQueueMs: asrMetrics?.queueMs ?? null,
            ttsMs: ttsMetric?.ttsMs ?? null,
            ttsEngine: ttsMetric?.engine,
            refusalStatus: draft?.intent === "counter" || draft?.intent === "decline"
              ? `Refusal draft (${draft.intent})`
              : appointmentLabel(room.state.appointment),
            wsConnected: room.ready,
            relay: room.telemetry,
            gatePhase: gateStatus.phase,
          }}
        />

        {gateStatus.muted && (
          <p className="font-mono" role="status" style={{ fontSize: "0.75rem", color: "var(--coral)", fontWeight: 700, margin: "0 0 0.5rem" }}>
            {gateStatus.phase === "playing"
              ? "Playback active · Microphone capture hard-muted"
              : `Acoustic echo guard (${gateStatus.tailRemainingMs} ms)…`}
          </p>
        )}

        {room.credentials && !room.ready && !room.state.ended && (
          <div className="actions">
            <button data-scan onClick={room.reconnect}>Reconnect</button>
            <button data-scan disabled={creating} onClick={() => void start(false)}>Start a new call</button>
          </div>
        )}

        {/* Clinic Invite Bar */}
        {room.ready && !room.state.desk_connected && !demo && (
          <SpotlightCard as="section" bracket>
            <div className="svara-kicker-row">
              <span className="svara-kicker-dot" aria-hidden="true" />
              <span className="font-mono svara-kicker-label">SINGLE-USE DESK LINK</span>
            </div>
            <h2>Invite the clinic</h2>
            <div className="svara-bento-well">
              <p style={{ marginTop: 0 }}>This single-use invite expires in 10 minutes. Share it with your clinic or open it on a separate laptop.</p>
              <div className="actions">
                <a className="button primary" href={invite.href} target="_blank" rel="noreferrer">Open clinic desk</a>
                <button data-scan onClick={() => void navigator.clipboard?.writeText(invite.href)
                  .then(() => setNotice("Clinic invite copied.")).catch(error => setNotice(errorMessage(error)))}>
                  Copy desk invite
                </button>
              </div>
            </div>
          </SpotlightCard>
        )}

        <AppointmentStatus room={room} />

        {/* Live Voice Sphere & Interactive Controls (Paired Call OR Standalone Speech Assistant) */}
        {(room.ready && room.state.desk_connected) || !inClinicCall ? (
          <SpotlightCard as="section" bracket style={{ textAlign: "center" }}>
            <div className="svara-kicker-row" style={{ justifyContent: "center" }}>
              <span className="svara-kicker-dot" aria-hidden="true" />
              <span className="font-mono svara-kicker-label">
                {inClinicCall ? "ACTIVE TURN CAPTURE" : "LIVE SPEECH ASSISTANT"}
              </span>
            </div>
            <h2>{inClinicCall ? "Your turn" : "Speak aloud or prepare a message"}</h2>

            <VoiceVisual
              active={phase === "recording"}
              recorder={recorder.current}
              phase={phase}
              waitMs={waitMs}
              onToggleRecord={phase === "recording" ? finishRecording : () => void beginRecording()}
              disabled={phase !== "idle" && phase !== "recording"}
            />

            <div className="actions" style={{ maxWidth: "34rem", margin: "1rem auto" }}>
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
                <p style={{ fontWeight: 600, fontSize: "0.88rem", color: "var(--text-primary)", marginBottom: "0.5rem" }}>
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
                  <button type="button" data-scan disabled={phase !== "idle" || aiBusy} onClick={() => void requestAiReplies()}>
                    {aiBusy ? "Generating ideas…" : "✧ AI reply ideas"}
                  </button>
                </div>

                {aiReplies && (
                  <div className="svara-bento-well" style={{ textAlign: "left", marginTop: "0.75rem" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", marginBottom: "0.5rem" }}>
                      <span className="font-mono" style={{ fontSize: "0.7rem", fontWeight: 700, color: "var(--emerald-deep)" }}>
                        CONTEXTUAL DRAFT SUGGESTIONS · {aiReplies.engine.toUpperCase()}
                      </span>
                      <button type="button" className="svara-text-btn" onClick={() => setAiReplies(null)}>Hide</button>
                    </div>
                    <div className="actions" style={{ margin: 0 }}>
                      {aiReplies.items.map((item, idx) => (
                        <button
                          key={idx}
                          type="button"
                          data-scan
                          onClick={() => {
                            setDraft(candidate(item.text, openOffer));
                            setReadRevision(undefined);
                          }}
                          style={{ flexDirection: "column", alignItems: "flex-start", textAlign: "left", padding: "0.65rem 0.9rem" }}
                        >
                          <span className="font-mono" style={{ fontSize: "0.66rem", color: "var(--teal-cyan)" }}>{item.label}</span>
                          <span lang="hi" style={{ fontSize: "0.9rem" }}>{item.text}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="actions" style={{ marginTop: "0.75rem" }}>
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
          </SpotlightCard>
        ) : null}

        {/* Ice Mint Instant Conversational Dock (Always 1-Tap AAC Access) */}
        <section className="svara-quick-dock svara-mint-band" aria-label="Instant Conversational Dock">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", flexWrap: "wrap", marginBottom: "0.65rem" }}>
            <div className="svara-kicker-row" style={{ margin: 0 }}>
              <span className="svara-kicker-dot" aria-hidden="true" />
              <span className="font-mono svara-kicker-label" style={{ color: "var(--emerald-deep)" }}>
                INSTANT CONVERSATIONAL DOCK · 1-TAP SPEECH
              </span>
            </div>
            <a href="/decks" className="font-mono" style={{ fontSize: "0.72rem", fontWeight: 700, color: "var(--emerald-deep)" }}>
              More daily decks →
            </a>
          </div>
          <div className="svara-dock-pills">
            {QUICK_DOCK_ITEMS.map(item => (
              <button
                key={item.id}
                type="button"
                data-scan
                className={`svara-dock-btn ${dockBusyId === item.id ? "is-speaking" : ""}`}
                onClick={() => void handleQuickDock(item)}
              >
                <span className="dock-icon" aria-hidden="true">{item.icon}</span>
                <span className="dock-hi" lang="hi">{dockBusyId === item.id ? "…" : item.hi}</span>
                <span className="dock-en">{item.en}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Private Review Section */}
        {draft && (
          <div ref={reviewRef}>
          <SpotlightCard as="section" className="review" bracket shineBorder aria-labelledby="private-review">
            <h2 id="private-review">Private review</h2>
            {stale && <p role="alert">The clinic changed the offer. Review the latest offer before replying.</p>}

            {draft.raw && (
              <details>
                <summary>Original transcript</summary>
                <p lang="hi">{draft.raw}</p>
              </details>
            )}

            {draft.mappedFrom && draft.mappedFrom.length > 0 && (
              <div className="svara-bento-well" style={{ borderColor: "var(--border-strong)", marginBottom: "0.75rem", display: "grid", gap: "0.5rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                  <span className="font-mono" style={{ fontSize: "0.72rem", color: "var(--status-success)", fontWeight: 700 }}>
                    PERSONAL ALIAS LEXICON APPLIED
                  </span>
                  <button
                    type="button"
                    disabled={phase !== "idle"}
                    onClick={() => {
                      const rawDraft = candidate(draft.raw, current ?? undefined);
                      setDraft({
                        ...rawDraft,
                        turn_id: draft.turn_id,
                        revision: draft.revision + 1,
                        eventId: crypto.randomUUID(),
                        lexiconReverted: true,
                      });
                      setReadRevision(undefined);
                      setNotice("Reverted to raw transcript.");
                    }}
                    style={{ minHeight: "34px", fontSize: "0.75rem", padding: "0.25rem 0.7rem" }}
                  >
                    Undo mapping
                  </button>
                </div>
                <div style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                  <div><strong>Raw:</strong> <span lang="hi">{draft.raw}</span></div>
                  <div>
                    <strong>Mapped:</strong>{" "}
                    {draft.mappedFrom.map(m => `${m.matchedSpan} → ${m.canonicalEntity} (${m.method})`).join(" · ")}
                  </div>
                </div>
              </div>
            )}

            {draft.raw && !draft.mappedFrom?.length && (() => {
              const tokenCandidates = extractAliasCandidateTokens(draft.raw);
              const activeToken =
                selectedAliasToken && tokenCandidates.includes(selectedAliasToken)
                  ? selectedAliasToken
                  : tokenCandidates[0] ?? null;
              const scopedAliases = readAliases().filter(
                a => (a.clinicScope === clinicScope || a.clinicScope === "global") && a.enabled,
              );
              return (
                <div className="svara-bento-well" style={{ marginBottom: "0.75rem" }}>
                  <details style={{ marginBottom: 0 }}>
                    <summary style={{ fontSize: "0.82rem", color: "var(--text-primary)", cursor: "pointer" }}>
                      Map misheard doctor name without typing
                    </summary>
                    {tokenCandidates.length > 0 && (
                      <div style={{ marginTop: "0.55rem" }}>
                        <div className="font-mono" style={{ fontSize: "0.7rem", color: "var(--text-muted)", marginBottom: "0.35rem" }}>
                          1. MISHEARD WORD
                        </div>
                        <div className="actions" style={{ margin: "0 0 0.65rem" }}>
                          {tokenCandidates.map(tok => (
                            <button
                              key={tok}
                              type="button"
                              className={activeToken === tok ? "primary" : ""}
                              disabled={phase !== "idle"}
                              onClick={() => setSelectedAliasToken(tok)}
                              style={{ fontSize: "0.78rem", minHeight: "38px", padding: "0.25rem 0.65rem" }}
                            >
                              {tok}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    <div className="font-mono" style={{ fontSize: "0.7rem", color: "var(--text-muted)", marginBottom: "0.35rem" }}>
                      2. ASSIGN TO CLINIC ENTITY ({clinicScope})
                    </div>
                    <div className="actions" style={{ marginTop: "0.25rem" }}>
                      {scopedAliases.map(alias => (
                        <button
                          key={alias.id}
                          type="button"
                          disabled={phase !== "idle" || !activeToken}
                          onClick={() => {
                            if (!activeToken) return;
                            const updatedText = replaceTokenInText(draft.text || draft.raw, activeToken, alias.canonicalEntity);
                            addAlias(alias.canonicalEntity, activeToken, clinicScope, alias.scopeLabel);
                            revise({
                              text: updatedText,
                              mappedFrom: [{
                                aliasId: alias.id,
                                matchedSpan: activeToken,
                                canonicalEntity: alias.canonicalEntity,
                                method: "exact",
                                scopeLabel: alias.scopeLabel,
                              }],
                            });
                            setSelectedAliasToken(null);
                            setNotice(`Mapped "${activeToken}" → ${alias.canonicalEntity} (${clinicScope}) and saved alias.`);
                          }}
                          style={{ fontSize: "0.78rem", minHeight: "40px", padding: "0.3rem 0.65rem" }}
                        >
                          {activeToken ? `"${activeToken}" → ${alias.canonicalEntity}` : `Assign to ${alias.canonicalEntity}`}
                        </button>
                      ))}
                    </div>
                  </details>
                </div>
              );
            })()}

            {draft.raw && draft.intent !== "message" && (
              <button data-scan disabled={phase !== "idle"} onClick={() => revise({ intent: "message", text: draft.raw })}>
                Use my original words
              </button>
            )}

            {draft.intent === "message" && draft.offerId && (
              <p style={{ color: "var(--status-warning)", fontWeight: 600 }}>To change the appointment, choose an offer action.</p>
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

            {/* FreeLLMAPI Private Clarity Assist */}
            {(draft.text || draft.raw) && (
              <div style={{ margin: "0.65rem 0" }}>
                <button
                  type="button"
                  data-scan
                  disabled={phase !== "idle" || aiBusy}
                  onClick={() => void requestAiRepair()}
                  className="svara-dot-pill-btn"
                >
                  <span className="svara-dot-matrix" aria-hidden="true"><span /><span /><span /><span /></span>
                  <span>{aiBusy ? "Checking clarity privately…" : "AI clarity assist (Private)"}</span>
                </button>
                {aiRepair && (
                  <div className="svara-bento-well" style={{ marginTop: "0.65rem", borderColor: "var(--border-strong)", background: "var(--ice-mint)" }}>
                    <div className="font-mono" style={{ fontSize: "0.68rem", fontWeight: 700, color: "var(--emerald-deep)", marginBottom: "0.35rem" }}>
                      PRIVATE CLARITY SUGGESTION · {aiRepair.engine.toUpperCase()}
                    </div>
                    <p lang="hi" style={{ margin: "0 0 0.25rem", fontWeight: 700, color: "var(--emerald-deep)", fontSize: "1.05rem" }}>
                      {aiRepair.repaired}
                    </p>
                    <p style={{ margin: "0 0 0.65rem", fontSize: "0.82rem", color: "var(--text-primary)" }}>{aiRepair.note}</p>
                    <div className="actions" style={{ margin: 0 }}>
                      <button
                        type="button"
                        className="primary"
                        onClick={() => {
                          const updated = candidate(aiRepair.repaired, current ?? undefined);
                          revise({ ...updated, text: aiRepair.repaired });
                          setAiRepair(null);
                          setNotice("Applied private AI clarity suggestion.");
                        }}
                      >
                        Apply suggestion
                      </button>
                      <button type="button" onClick={() => setAiRepair(null)}>Dismiss</button>
                    </div>
                  </div>
                )}
              </div>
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
            {draft.intent === "counter" && requested && <p style={{ fontWeight: 700 }}>{displaySlot(requested)} · India time</p>}

            {/* Inline Hands-Free Spoken Approval Bar so users never get stranded above the fold */}
            {phase === "recording" && confirmMode.current && (
              <div className="svara-mint-band" style={{ padding: "1rem", borderRadius: "16px", marginBottom: "0.75rem" }}>
                <p style={{ margin: "0 0 0.65rem", fontWeight: 700, color: "var(--emerald-deep)" }}>
                  Listening for spoken approval (“हाँ भेज दो” to send, or “cancel”)…
                </p>
                <div className="actions" style={{ margin: 0 }}>
                  <button type="button" className="primary" data-scan onClick={finishRecording}>
                    Finish spoken approval
                  </button>
                  <button type="button" data-scan onClick={() => { stopWork(); setPhase("idle"); }}>
                    Cancel listening
                  </button>
                </div>
              </div>
            )}

            <div className="svara-bento-well" style={{ marginTop: "0.85rem", padding: "0.95rem" }}>
              <div className="actions" style={{ margin: 0 }}>
                <button data-scan disabled={!canSpeakStandalone} onClick={() => void readBack()}>
                  Read back privately
                </button>
                {personal && (phase === "playing" || canSpeakStandalone) && (
                  <button data-scan onClick={() => void fallbackToInstantVoice()}>
                    Instant eSpeak-NG fallback
                  </button>
                )}
                <button data-scan disabled={!canSpeakStandalone || personal} onClick={() => setReadRevision(draft.eventId)}>
                  I reviewed the caption
                </button>
                {inClinicCall && readRevision === draft.eventId && (
                  <button
                    data-scan
                    disabled={!reviewable || gateStatus.muted}
                    onClick={() => void beginRecording(null, true)}
                  >
                    {gateStatus.muted ? "Wait for echo guard…" : "Speak approval (hands-free)"}
                  </button>
                )}
                {inClinicCall ? (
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
                ) : (
                  <>
                    <Magnet>
                      <button
                        className="primary"
                        data-scan
                        disabled={!canSpeakStandalone}
                        onClick={() => void readBack()}
                      >
                        Speak aloud (In-room)
                      </button>
                    </Magnet>
                    <button
                      type="button"
                      data-scan
                      disabled={!approved}
                      onClick={() => {
                        void navigator.clipboard?.writeText(approved);
                        setNotice("Approved wording copied.");
                      }}
                    >
                      Copy wording
                    </button>
                  </>
                )}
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
            </div>
          </SpotlightCard>
          </div>
        )}

        {/* Polpharma Animated Clinical Pipeline Flow */}
        <PipelineFlow
          phase={phase}
          hasDraft={Boolean(draft)}
          reviewed={Boolean(draft && readRevision === draft.eventId)}
          connected={room.ready}
          waitMs={waitMs}
          lastEventStatus={appointmentLabel(room.state.appointment)}
        />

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
        <SpotlightCard as="section" bento bracket>
          <h2>Access preferences</h2>
          <div className="svara-bento-grid">
            <div className="svara-bento-well" style={{ display: "grid", gap: "0.95rem", padding: "1rem" }}>
              {voiceToken() && (
                <button
                  data-scan
                  disabled={phase !== "idle"}
                  aria-pressed={!personal}
                  onClick={() => {
                    setPersonal(!personal);
                    setReadRevision(undefined);
                  }}
                >
                  {personal ? "Instant eSpeak-NG fallback: OFF (using personal voice)" : "Instant eSpeak-NG fallback: ON (using standard voice)"}
                </button>
              )}

              {(!room.credentials || room.state.ended) && (
                <p style={{ margin: 0 }}>
                  <a className="button" href="/voice">My voice · conversations and messages</a>
                </p>
              )}

              <label>
                Phonetic lexicon clinic scope
                <select value={clinicScope} disabled={phase !== "idle"} onChange={event => setClinicScope(event.target.value)}>
                  <option value={DEFAULT_CLINIC_SCOPE}>Doctor selection · Clinic appointments</option>
                  <option value="pharmacy_only">Pharmacy / Prescription</option>
                  <option value="global">All clinic contexts</option>
                </select>
              </label>
            </div>

            <div className="svara-bento-well" style={{ display: "grid", gap: "0.95rem", padding: "1rem" }}>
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
            </div>

            <div className="svara-bento-well" style={{ padding: "1rem" }}>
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
        </SpotlightCard>

        {room.ready && (
          <div style={{ marginTop: "0.5rem" }}>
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
      <Footer />

      {/* Embedded Quick Phrase Library Modal */}
      {showPhrases && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(0, 56, 55, 0.52)",
            backdropFilter: "blur(16px)",
            WebkitBackdropFilter: "blur(16px)",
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
              maxWidth: "42rem",
              width: "100%",
              maxHeight: "88vh",
              overflowY: "auto",
              position: "relative",
              background: "var(--porcelain)",
              border: "1px solid var(--border-strong)",
              borderRadius: "24px",
              padding: "1.5rem",
              boxShadow: "0 28px 70px rgba(0, 56, 55, 0.25)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: "0.5rem" }}>
              <button
                type="button"
                onClick={() => {
                  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
                  gate.endPlayback();
                  setShowPhrases(false);
                }}
                className="svara-icon-btn"
                aria-label="Close"
              >
                ✕
              </button>
            </div>
            <PhraseLibrary
              standalone={false}
              gate={gate}
              onSelectPhrase={(text) => {
                if ("speechSynthesis" in window) window.speechSynthesis.cancel();
                gate.endPlayback();
                setDraft(candidate(text));
                setReadRevision(undefined);
                setShowPhrases(false);
              }}
            />
          </div>
        </div>
      )}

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
  const [health, setHealth] = useState<Record<string, string | number | boolean>>({});
  const [notice, setNotice] = useState("");
  const refresh = () => void api("/api/health").then(response => response.json()).then(setHealth)
    .catch(error => setNotice(errorMessage(error)));
  useEffect(refresh, []);
  return (
    <>
      <Navigation activeRoute="/lab" />
      <main>
        <div className="svara-page-header">
          <div>
            <div className="svara-kicker-row">
              <span className="svara-kicker-dot" aria-hidden="true" />
              <span className="font-mono svara-kicker-label">SPEECH DIAGNOSTICS LABORATORY</span>
            </div>
            <h1><ShinyText>Test the exchange</ShinyText></h1>
            <p style={{ margin: 0, maxWidth: "40rem" }}>
              Inspect live ASR, TTS, LLM assist, and Silero VAD cutoff timings side by side.
            </p>
          </div>
          <div className="actions" style={{ margin: 0 }}>
            <a className="button primary" href="/patient">Patient screen</a>
            <a className="button" href="/desk">Clinic desk</a>
          </div>
        </div>

        <TelemetryBar
          metrics={{
            endpointMs: readTiming(),
            refusalStatus: `ASR ${String(health.asr ?? "checking")} (q:${String(health.asr_queue_depth ?? 0)})`,
            wsConnected: health.app === "ready",
          }}
        />
        <SpotlightCard as="section" shineBorder bento bracket>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap", marginBottom: "0.85rem" }}>
            <h2 style={{ margin: 0 }}>Speech &amp; AI services</h2>
            <Magnet>
              <button onClick={refresh} style={{ minHeight: "40px", padding: "0.45rem 0.95rem", fontSize: "0.86rem" }}>
                Refresh status
              </button>
            </Magnet>
          </div>
          {notice && <p role="alert">{notice}</p>}
          <div className="svara-bento-well" style={{ padding: "0.85rem" }}>
            <dl style={{ margin: 0 }}>
              {Object.entries(health).map(([name, state]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{String(state)}</dd>
                </div>
              ))}
            </dl>
          </div>
        </SpotlightCard>
        <Comparison asrReady={health.asr === "ready"} />
        <SpotlightCard as="section" bento bracket>
          <h2>Sample recording</h2>
          <div className="svara-bento-well">
            <p style={{ marginTop: 0 }}>Hindi fixture with 1.5s internal pause. Clinic dates refer to the week beginning {REFERENCE_MONDAY}.</p>
            {health.sample === "ready" && <audio controls src="/api/sample.wav" />}
          </div>
        </SpotlightCard>
      </main>
      <Footer />
    </>
  );
}

function Home() {
  const [scan, setScan] = useState(false);
  useSwitch(scan, 2000);
  return <>
    <Navigation activeRoute="/" />
    <main><h1>Where would you like to talk?</h1>
      <div className="places">{scenes.map(scene => <a data-scan key={scene.id} href={`/voice?scene=${scene.id}`}>
        <strong>{scene.name}</strong><span>{scene.goal}</span></a>)}
        <a data-scan href="/patient"><strong>At the clinic</strong><span>Discuss an appointment with a receptionist on a second device.</span></a>
      </div><p><a data-scan href="/voice">My voice and free-form messages</a></p><a href="/lab">Test lab</a>
      <p><button data-scan aria-pressed={scan} onClick={() => setScan(!scan)}>{scan ? "Pause scanning" : "Start switch scanning"}</button></p>
    </main><Footer /></>;
}

function App() {
  let content = location.pathname === "/" ? <Home /> : <Patient />;
  if (location.pathname === "/voice") content = <VoiceStudio />;
  else if (location.pathname === "/phrases") content = <PhraseLibrary />;
  else if (location.pathname === "/decks") content = <DecksView />;
  else if (location.pathname === "/sos") content = <SosView />;
  else if (location.pathname === "/profile") content = <ProfileView />;
  else if (location.pathname === "/desk") content = <Desk />;
  else if (location.pathname === "/lab") content = <Lab />;

  return (
    <ClickSpark sparkColor="#16ABA9" sparkCount={8} duration={400}>
      {content}
    </ClickSpark>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
