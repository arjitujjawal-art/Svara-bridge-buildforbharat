import { useEffect, useRef, useState } from "react";
import { Recorder } from "./audio";
import { calibratedWait, internalPauses } from "./endpoint";
import { seconds } from "./timing";
import { SpotlightCard } from "./SpotlightCard";
import { Magnet } from "./Magnet";

const phrases = [
  "आज शाम मुझे क्लिनिक जाना है।",
  "सोमवार को चार बजे आ सकता हूँ।",
  "कृपया समय दोबारा बताइए।",
];

export function Calibration({ onApply, onExit }: { onApply: (wait: number) => void; onExit: () => void }) {
  const [samples, setSamples] = useState<number[][]>([]);
  const [phase, setPhase] = useState<"idle" | "starting" | "listening" | "measuring">("idle");
  const [notice, setNotice] = useState("");
  const [errorNotice, setErrorNotice] = useState("");
  const capture = useRef<Recorder | null>(null);
  const task = useRef<AbortController | null>(null);

  function interrupt() {
    task.current?.abort();
    task.current = null;
    capture.current?.stop();
    capture.current = null;
  }

  useEffect(() => {
    function pause() {
      if (task.current) {
        interrupt();
        setNotice("Recording stopped. You can retry this phrase.");
        setPhase("idle");
      }
    }
    const visibility = () => { if (document.hidden) pause(); };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", pause);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", pause);
      interrupt();
    };
  }, []);

  async function finish() {
    const job = task.current;
    const recorder = capture.current;
    if (!job || !recorder) return;
    capture.current = null;
    setPhase("measuring");
    setErrorNotice("");
    try {
      const pcm = await recorder.finishSamples();
      job.signal.throwIfAborted();
      let peak = 0;
      for (let i = 0; i < pcm.length; i++) {
        const v = Math.abs(pcm[i]);
        if (v > peak) peak = v;
      }
      if (peak < 0.004) {
        setErrorNotice("Microphone captured silence. Speak the phrase clearly and try again.");
        return;
      }
      const { measure } = await import("./vad");
      const trace = await measure(pcm, job.signal);
      job.signal.throwIfAborted();
      if (!trace.some(prob => prob >= 0.55)) {
        setErrorNotice("No speech detected in that recording. Please speak the phrase with a brief pause and retry.");
        return;
      }
      const pauses = internalPauses(trace);
      setSamples(prior => [...prior, pauses]);
      setNotice(pauses.length ? "Pause measured." : "Speech captured (no internal pause gap found in this phrase).");
    } catch (error) {
      if (!job.signal.aborted) setErrorNotice(error instanceof Error ? error.message : "Could not measure the phrase.");
    } finally {
      if (task.current === job) {
        task.current = null;
        setPhase("idle");
      }
    }
  }

  async function record() {
    if (task.current) return;
    const job = new AbortController();
    task.current = job;
    setPhase("starting");
    setNotice("");
    setErrorNotice("");
    try {
      const recorder = await Recorder.start(() => void finish(), 0, setNotice, job.signal);
      if (job.signal.aborted) recorder.stop();
      else {
        capture.current = recorder;
        setPhase("listening");
      }
    } catch (error) {
      if (!job.signal.aborted) {
        task.current = null;
        setErrorNotice(error instanceof Error ? error.message : "Could not open the microphone.");
        setPhase("idle");
      }
    }
  }

  const done = samples.length === phrases.length;
  const wait = calibratedWait(samples);

  return (
    <section aria-label="Pause calibration" className="svara-lab-bracket" style={{ maxWidth: "36rem", margin: "1rem auto" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.5rem" }}>
        <div>
          <div className="svara-kicker-row">
            <span className="svara-kicker-dot" aria-hidden="true" />
            <span className="font-mono svara-kicker-label">CADENCE CALIBRATION</span>
          </div>
          <h2 style={{ margin: 0 }}>Find my pause time</h2>
        </div>
        <span className="font-mono" style={{ fontSize: "0.75rem", color: "var(--emerald-deep)", fontWeight: 700 }}>
          {samples.length} / 3 PHRASES
        </span>
      </div>
      <p style={{ fontSize: "0.92rem", lineHeight: 1.6 }}>
        Say three short phrases at your own pace. Use the examples or your own words. Audio is measured privately in this browser and discarded.
      </p>

      <div style={{ display: "flex", gap: "0.5rem", margin: "1.1rem 0" }}>
        {[0, 1, 2].map(idx => (
          <div
            key={idx}
            style={{
              flex: 1,
              height: "7px",
              borderRadius: "9999px",
              background: idx < samples.length ? "var(--emerald-deep)" : "var(--mist)",
              border: "1px solid var(--border-subtle)",
              transition: "background var(--duration-medium) var(--ease-out)",
            }}
          />
        ))}
      </div>

      {errorNotice && <p role="alert">{errorNotice}</p>}

      {!done && (
        <SpotlightCard
          bracket
          style={{
            background: "var(--mist)",
            padding: "1.4rem",
            margin: "1rem 0",
          }}
        >
          <h3 style={{ margin: "0 0 0.5rem", color: "var(--text-secondary)" }}>
            Phrase {samples.length + 1} of 3
          </h3>
          <p lang="hi" className="sentence" style={{ fontSize: "1.3rem", textAlign: "center", margin: "0.85rem 0 1.15rem" }}>
            {phrases[samples.length]}
          </p>
          <div className="actions">
            {phase === "listening" ? (
              <Magnet>
                <button className="primary" data-scan onClick={() => void finish()}>
                  Finish phrase
                </button>
              </Magnet>
            ) : (
              <Magnet>
                <button className="primary" data-scan disabled={phase !== "idle"} onClick={() => void record()}>
                  Record phrase
                </button>
              </Magnet>
            )}
          </div>
        </SpotlightCard>
      )}

      <p role="status">
        {phase === "measuring" ? "Measuring pauses…" : phase === "starting" ? "Opening microphone…" : notice}
      </p>

      {done && (
        <SpotlightCard
          className="svara-mint-band"
          bracket
          style={{
            padding: "1.5rem",
            margin: "1rem 0",
          }}
        >
          {wait !== null ? (
            <>
              <p style={{ fontSize: "1.05rem", color: "var(--emerald-deep)", margin: "0 0 1rem" }}>
                Suggested wait after speech ends: <strong className="font-mono">{seconds(wait)}</strong>.
              </p>
              <Magnet>
                <button className="primary" data-scan onClick={() => onApply(wait)}>
                  Use suggested wait
                </button>
              </Magnet>
            </>
          ) : (
            <p style={{ margin: 0, color: "var(--emerald-deep)" }}>
              More pauses between words are needed to estimate your timing. Try again or keep your current setting.
            </p>
          )}
        </SpotlightCard>
      )}

      <div className="actions" style={{ marginTop: "1rem" }}>
        {samples.length > 0 && phase === "idle" && (
          <button data-scan onClick={() => { setSamples(previous => previous.slice(0, -1)); setNotice(""); setErrorNotice(""); }}>
            Redo last phrase
          </button>
        )}
        {done && (
          <button data-scan onClick={() => { setSamples([]); setNotice(""); setErrorNotice(""); }}>
            Start calibration again
          </button>
        )}
        <button data-scan onClick={() => { interrupt(); onExit(); }}>
          Cancel calibration
        </button>
      </div>
    </section>
  );
}
