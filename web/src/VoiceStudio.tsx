import { useEffect, useRef, useState } from "react";
import { Recorder, transcribe } from "./audio";
import { prepareReferences, rememberVoice, renderVoice, voiceHeaders, voiceToken } from "./personal";
import { api, ApiError, createRoom, Credentials } from "./relay";
import { useSwitch } from "./useSwitch";
import { Navigation } from "./Navigation";
import { SpotlightCard } from "./SpotlightCard";
import { Magnet } from "./Magnet";
import { DecryptedText } from "./DecryptedText";
import { CircularText } from "./CircularText";
import { ShinyText } from "./ShinyText";

type Lang = "hi" | "en";
type AudioClip = { id: string; url: string; blob: Blob };

export function VoiceStudio() {
  const [token, setToken] = useState(voiceToken);
  const [files, setFiles] = useState<File[]>([]);
  const [consent, setConsent] = useState(false);
  const [text, setText] = useState("");
  const [language, setLanguage] = useState<Lang>("hi");
  const [clip, setClip] = useState<AudioClip | null>(null);
  const [approved, setApproved] = useState(false);
  const [heard, setHeard] = useState(false);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [status, setStatus] = useState<{model: string; phone_destination: string | null; profile_id: string | null}>();
  const [scan, setScan] = useState(false);
  const [recording, setRecording] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const player = useRef<HTMLAudioElement>(null);
  const capture = useRef<Recorder | null>(null);
  const captureJob = useRef<AbortController | null>(null);
  const room = useRef<Credentials | null>(null);
  useSwitch(scan, 2000);
  const locked = !!busy || recording;

  const phrases = language === "hi"
    ? ["कृपया थोड़ा रुकिए।", "मुझे पानी चाहिए।", "मैं कुछ कहना चाहता हूँ।"]
    : ["Please give me a moment.", "I need some water.", "I have something to say."];

  function refresh() {
    void api("/api/voice/status", { headers: token ? voiceHeaders(token) : {} })
      .then(r => r.json())
      .then(setStatus)
      .catch(e => setNotice(e.message));
  }

  useEffect(refresh, [token]);

  useEffect(() => {
    const key = voiceToken();
    if (key) {
      void fetch("/api/voice/profile", { headers: voiceHeaders(key) }).then(response => {
        if (response.status === 401 && voiceToken() === key) {
          rememberVoice("");
          setToken("");
          setNotice("Your previous profile is unavailable. Enroll again to continue.");
        }
      }).catch(() => {});
    }

    function stopCapture() {
      captureJob.current?.abort();
      capture.current?.stop();
      capture.current = null;
      setRecording(false);
    }
    const hide = () => { if (document.hidden) stopCapture(); };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", stopCapture);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", stopCapture);
      stopCapture();
    };
  }, []);

  useEffect(() => () => { if (clip) URL.revokeObjectURL(clip.url); }, [clip]);

  function invalidate() {
    setClip(null);
    setApproved(false);
    setHeard(false);
  }

  function edit(value: string) {
    setText(value);
    invalidate();
  }

  async function work(label: string, action: () => Promise<void>) {
    setBusy(label);
    setNotice("");
    try {
      await action();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Please retry.");
    } finally {
      setBusy("");
    }
  }

  async function enroll() {
    if (!consent) return;
    const wav = await prepareReferences(files);
    const response = await api("/api/voice/profile", {
      method: "POST",
      body: wav,
      headers: { "Content-Type": "audio/wav", "X-Voice-Consent": "own-voice-v1" },
    });
    const value = (await response.json()).token as string;
    rememberVoice(value);
    setToken(value);
    setConsent(false);
    setFiles([]);
    setNotice("Your voice profile is ready. Try a short message and listen to it.");
  }

  async function finish() {
    const recorder = capture.current;
    const job = captureJob.current;
    if (!recorder || !job) return;
    const signal = job.signal;
    capture.current = null;
    setRecording(false);
    await work("Recognising speech…", async () => {
      const audio = await recorder.finish();
      const turn = crypto.randomUUID();
      async function recognise() {
        signal.throwIfAborted();
        room.current ??= await createRoom();
        return transcribe(room.current, turn, 1, audio, signal);
      }
      const result = await recognise().catch(error => {
        if (!(error instanceof ApiError) || error.code !== "room_missing") throw error;
        room.current = null;
        return recognise();
      });
      job.signal.throwIfAborted();
      if (result.turn_id !== turn || result.revision !== 1 || !result.raw_text.trim()) {
        throw new Error("No usable reply. Type, select a phrase, or record again.");
      }
      edit(result.raw_text);
    });
  }

  async function record() {
    const job = new AbortController();
    player.current?.pause();
    captureJob.current = job;
    const recorder = await Recorder.start(() => void finish(), 0, setNotice, job.signal);
    if (job.signal.aborted) {
      recorder.stop();
      return;
    }
    capture.current = recorder;
    setRecording(true);
  }

  function file() {
    return new File([clip!.blob], "SvaraBridge-personal-AI-voice.wav", { type: "audio/wav" });
  }

  return (
    <>
      <Navigation activeRoute="/voice" />
      <main>
        {/* Studio Editorial Header */}
        <div style={{ textAlign: "center", margin: "0.5rem 0 1rem" }}>
          <p className="font-editorial" style={{ fontSize: "1.45rem", fontStyle: "italic", color: "var(--text-secondary)", margin: "0 0 0.25rem" }}>
            Your voice. Your identity.
          </p>
          <h1><ShinyText speed={5}>My voice</ShinyText></h1>
          <p role="status" style={{ margin: 0 }}>
            {busy || notice || "Consented neural voice laboratory & delivery studio."}
          </p>
          {status && (
            <div style={{ marginTop: "0.75rem" }}>
              <span
                className="font-mono"
                style={{
                  fontSize: "0.72rem",
                  padding: "0.3rem 0.75rem",
                  borderRadius: "9999px",
                  fontWeight: 600,
                  letterSpacing: "0.08em",
                  background: status.model === "installed" ? "var(--surface-highlight)" : "var(--status-warning-bg)",
                  color: status.model === "installed" ? "var(--pure-white)" : "var(--status-warning)",
                  border: `1px solid ${status.model === "installed" ? "var(--border-subtle)" : "var(--status-warning-border)"}`,
                }}
              >
                <DecryptedText
                  text={status.model === "installed" ? "CHATTERBOX NEURAL READY" : "MODEL UNAVAILABLE"}
                  speed={30}
                  maxIterations={5}
                />
              </span>
            </div>
          )}
        </div>

        {status?.model === "unavailable" && (
          <p role="alert">
            The personal voice model is unavailable. <button onClick={refresh}>Check again</button>
          </p>
        )}

        {/* 1. GUIDED ENROLLMENT (When no profile exists) */}
        {!token ? (
          <SpotlightCard as="section" className="svara-hero-card" spotlightColor="rgba(255, 255, 255, 0.08)" style={{ textAlign: "left" }}>
            <h2>Create a voice profile</h2>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.92rem", lineHeight: 1.6 }}>
              Choose one to three clear recordings of yourself from before your speech changed. Trim them to your voice alone. The app takes up to 15 seconds total, divided across the beginnings of your clips.
            </p>
            
            <div style={{ display: "grid", gap: "1.25rem", margin: "1.25rem 0" }}>
              <label>
                Reference recordings
                <input
                  type="file"
                  accept="audio/*"
                  multiple
                  disabled={locked}
                  onChange={e => setFiles(Array.from(e.target.files ?? []))}
                />
              </label>

              {files.length > 0 && (
                <div style={{ background: "var(--surface-elevated)", padding: "0.75rem 1rem", borderRadius: "12px", border: "1px solid var(--border-subtle)" }}>
                  <span className="font-mono" style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                    {files.length} {files.length === 1 ? "recording" : "recordings"} selected: {files.map(f => f.name).join(", ")}
                  </span>
                </div>
              )}

              <label style={{ display: "flex", alignItems: "flex-start", gap: "0.75rem", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={consent}
                  disabled={locked}
                  onChange={e => setConsent(e.target.checked)}
                  style={{ width: "20px", height: "20px", marginTop: "2px", accentColor: "var(--pure-white)" }}
                />
                <span style={{ fontSize: "0.88rem", color: "var(--text-primary)", lineHeight: 1.5 }}>
                  This is my voice. I consent to this server processing the recordings and storing a voice profile so I can generate speech.
                </span>
              </label>
            </div>

            <p style={{ fontSize: "0.82rem", color: "var(--text-muted)", marginBottom: "1.25rem" }}>
              The server discards the uploaded recording after processing. This browser holds the access key. You can delete the profile here.
            </p>

            <Magnet>
              <button
                data-scan
                className="primary"
                disabled={locked || !consent || files.length < 1 || files.length > 3 || status?.model !== "installed"}
                onClick={() => void work("Learning your voice…", enroll)}
              >
                Create my voice
              </button>
            </Magnet>
          </SpotlightCard>
        ) : (
          /* 2. ENROLLED VOICE STUDIO WORKSPACE */
          <>
            {/* Visual Voice Signature Fingerprint (Endel Radial Pattern) with CircularText */}
            <div style={{ textAlign: "center", margin: "1rem 0 1.25rem" }}>
              <div
                style={{
                  width: "130px",
                  height: "130px",
                  borderRadius: "50%",
                  border: "1px dashed var(--border-strong)",
                  margin: "0 auto 0.75rem",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  position: "relative",
                  background: "radial-gradient(circle, rgba(255,255,255,0.06) 0%, transparent 70%)",
                }}
              >
                <div style={{ position: "absolute", inset: -18, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <CircularText
                    text=" • VERIFIED VOICE • 24KHZ MONO • "
                    radius={65}
                    spinDuration={24}
                    onHover="speedUp"
                  />
                </div>
                <div style={{ width: "80px", height: "80px", borderRadius: "50%", border: "1px solid var(--border-subtle)" }} />
                <div style={{ position: "absolute", width: "40px", height: "40px", borderRadius: "50%", background: "rgba(255,255,255,0.12)" }} />
                <span style={{ position: "absolute", fontSize: "1.2rem", color: "var(--pure-white)" }}>◎</span>
              </div>
              <span className="font-mono" style={{ fontSize: "0.72rem", color: "var(--text-muted)", letterSpacing: "0.1em" }}>
                <DecryptedText text="NEURAL VOICE SIGNATURE ACTIVE" speed={25} maxIterations={5} />
              </span>
            </div>

            {/* Compose Deck */}
            <SpotlightCard as="section" spotlightColor="rgba(255, 255, 255, 0.08)">
              <h2>Compose a message</h2>

              <div style={{ display: "grid", gap: "1rem" }}>
                <label>
                  Spoken language
                  <select disabled={locked} value={language} onChange={e => { setLanguage(e.target.value as Lang); invalidate(); }}>
                    <option value="hi">Hindi</option>
                    <option value="en">English</option>
                  </select>
                </label>

                <label>
                  What would you like to say?
                  <textarea
                    value={text}
                    maxLength={600}
                    disabled={locked}
                    onChange={e => edit(e.target.value)}
                    placeholder={language === "hi" ? "यहाँ लिखें या बोलें…" : "Type or speak here…"}
                  />
                </label>

                <div>
                  <span style={{ fontSize: "0.85rem", fontWeight: 500, color: "var(--text-muted)", display: "block", marginBottom: "0.5rem" }}>
                    Quick phrases
                  </span>
                  <div className="actions">
                    {phrases.map(phrase => (
                      <button data-scan key={phrase} disabled={locked} onClick={() => edit(phrase)}>
                        {phrase}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="actions" style={{ marginTop: "0.5rem" }}>
                  {recording ? (
                    <Magnet>
                      <button className="primary" data-scan onClick={() => void finish()}>
                        Finish speaking
                      </button>
                    </Magnet>
                  ) : (
                    <button data-scan disabled={locked} onClick={() => void work("Opening microphone…", record)}>
                      Dictate in Hindi or Hinglish
                    </button>
                  )}
                  <Magnet>
                    <button
                      data-scan
                      className="primary"
                      disabled={locked || !text.trim() || status?.model !== "installed"}
                      onClick={() => void work("Generating your speech…", async () => {
                        invalidate();
                        const id = await renderVoice(token, text.trim(), language);
                        const blob = await (await api(`/api/voice/renders/${id}`, { headers: voiceHeaders(token) })).blob();
                        setClip({ id, blob, url: URL.createObjectURL(blob) });
                      })}
                    >
                      Generate private preview
                    </button>
                  </Magnet>
                </div>
              </div>
            </SpotlightCard>

            {/* Audio Synthesis & Review Deck */}
            {clip && (
              <SpotlightCard as="section" className="review" spotlightColor="rgba(255, 255, 255, 0.1)">
                <h2>{approved ? "Approved personal audio" : "Review generated speech"}</h2>
                <p className="sentence">{text}</p>
                
                <div style={{ margin: "1rem 0" }}>
                  <audio
                    key={clip.id}
                    ref={player}
                    controls
                    controlsList="nodownload"
                    src={clip.url}
                    onEnded={() => setHeard(true)}
                  />
                </div>

                <div className="actions">
                  <button data-scan disabled={locked} onClick={() => void player.current?.play().catch(e => setNotice(e.message))}>
                    {approved ? "Speak aloud" : "Play private preview"}
                  </button>
                  {!approved && (
                    <Magnet>
                      <button
                        data-scan
                        className="primary"
                        disabled={locked || !heard}
                        onClick={() => void work("Approving…", async () => {
                          await api(`/api/voice/renders/${clip.id}/approve`, { method: "POST", headers: voiceHeaders(token) });
                          setApproved(true);
                        })}
                      >
                        Approve this audio
                      </button>
                    </Magnet>
                  )}
                </div>

                <p style={{ fontSize: "0.82rem", color: "var(--text-muted)", marginTop: "0.5rem" }}>
                  Listen for the intended words and a voice you recognise.
                </p>

                {approved && (
                  <div className="actions" style={{ marginTop: "1rem", borderTop: "1px solid var(--border-subtle)", paddingTop: "1rem" }}>
                    <a className="button" href={clip.url} download="SvaraBridge-personal-AI-voice.wav">
                      Download voice message
                    </a>
                    {navigator.canShare?.({ files: [file()] }) && (
                      <button data-scan disabled={locked} onClick={() => void work("Sharing…", async () => {
                        await navigator.share({ files: [file()], title: "My AI-generated voice message" });
                      })}>
                        Share voice message
                      </button>
                    )}
                    {status?.phone_destination ? (
                      <button data-scan disabled={locked} onClick={() => void work("Requesting call…", async () => {
                        const response = await api(`/api/voice/renders/${clip.id}/call`, { method: "POST", headers: voiceHeaders(token) });
                        setNotice("Call status: " + (await response.json()).status);
                      })}>
                        Call {status.phone_destination} and play message
                      </button>
                    ) : (
                      <p style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
                        Phone delivery needs a configured calling account and destination.
                      </p>
                    )}
                  </div>
                )}
              </SpotlightCard>
            )}

            {/* Profile Security & Management */}
            <section>
              <h2>Voice profile</h2>
              {status?.profile_id && (
                <details style={{ background: "var(--surface-elevated)", padding: "0.75rem 1rem", borderRadius: "12px", marginBottom: "1rem" }}>
                  <summary style={{ cursor: "pointer", fontWeight: 500, color: "var(--text-secondary)" }}>Phone setup identifier</summary>
                  <code className="font-mono" style={{ display: "block", marginTop: "0.5rem", wordBreak: "break-all", color: "var(--text-primary)" }}>
                    {status.profile_id}
                  </code>
                </details>
              )}

              {deleting ? (
                <div style={{ background: "var(--status-error-bg)", border: "1px solid var(--status-error-border)", borderRadius: "16px", padding: "1.25rem" }}>
                  <p style={{ color: "var(--status-error)", fontWeight: 500, margin: "0 0 1rem" }}>
                    Delete the stored voice features and invalidate hosted clips? Files already shared may be retained by recipients.
                  </p>
                  <div className="actions">
                    <button
                      className="primary"
                      disabled={locked}
                      onClick={() => void work("Deleting…", async () => {
                        await api("/api/voice/profile", { method: "DELETE", headers: voiceHeaders(token) });
                        rememberVoice("");
                        setToken("");
                        invalidate();
                        setText("");
                        setDeleting(false);
                        setNotice("Voice profile deleted.");
                      })}
                    >
                      Delete my voice profile
                    </button>
                    <button disabled={locked} onClick={() => setDeleting(false)}>
                      Keep profile
                    </button>
                  </div>
                </div>
              ) : (
                <button disabled={locked} onClick={() => setDeleting(true)}>
                  Remove profile
                </button>
              )}
            </section>
          </>
        )}

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "1rem" }}>
          <button data-scan aria-pressed={scan} onClick={() => setScan(!scan)}>
            {scan ? "Pause scanning" : "Start switch scanning"}
          </button>
          <a className="button" href="/patient">
            Clinic call
          </a>
        </div>
      </main>
    </>
  );
}
