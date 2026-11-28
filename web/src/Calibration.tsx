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
    try {
      const pcm = await recorder.finishSamples();
      job.signal.throwIfAborted();
      const { measure } = await import("./vad");
      const trace = await measure(pcm, job.signal);
      job.signal.throwIfAborted();
      const pauses = internalPauses(trace);
      setSamples(prior => [...prior, pauses]);
      setNotice(pauses.length ? "Pause measured." : "No internal pause found in that phrase.");
    } catch (error) {
      if (!job.signal.aborted) setNotice(error instanceof Error ? error.message : "Could not measure the phrase.");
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
        setNotice(error instanceof Error ? error.message : "Could not open the microphone.");
        setPhase("idle");
      }
    }
  }

  const done = samples.length === phrases.length;
  const wait = calibratedWait(samples);

  return (
    <section aria-label="Pause calibration" style={{ maxWidth: "34rem", margin: "2rem auto" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "0.5rem" }}>
        <h2>Find my pause time</h2>
        <span className="font-mono" style={{ fontSize: "0.72rem", color: "var(--text-muted)", letterSpacing: "0.1em" }}>
          CADENCE CALIBRATION
        </span>
      </div>
      <p style={{ color: "var(--text-secondary)", fontSize: "0.92rem", lineHeight: 1.6 }}>
        Say three short phrases at your own pace. Use the examples or your own words. Audio is measured privately in this browser and discarded.
      </p>

      {/* Progress Bars */}
      <div style={{ display: "flex", gap: "0.5rem", margin: "1.25rem 0" }}>
        {[0, 1, 2].map(idx => (
          <div
            key={idx}
            style={{
              flex: 1,
              height: "4px",
              borderRadius: "9999px",
              background: idx < samples.length ? "var(--pure-white)" : "var(--surface-highlight)",
              transition: "background var(--duration-medium) var(--ease-out)",
            }}
          />
        ))}
      </div>

      {!done && (
        <SpotlightCard
          spotlightColor="rgba(255, 255, 255, 0.12)"
          style={{ background: "var(--surface-elevated)", border: "1px solid var(--border-subtle)", borderRadius: "18px", padding: "1.5rem", margin: "1rem 0" }}
        >
          <h3 style={{ margin: "0 0 0.5rem", color: "var(--text-muted)" }}>
            Phrase {samples.length + 1} of 3
          </h3>
          <p lang="hi" className="sentence" style={{ fontSize: "1.35rem", textAlign: "center", margin: "1rem 0" }}>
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
          spotlightColor="rgba(255, 255, 255, 0.15)"
          style={{ background: "var(--surface-elevated)", border: "1px solid var(--border-strong)", borderRadius: "18px", padding: "1.5rem", margin: "1rem 0" }}
        >
          {wait !== null ? (
            <>
              <p style={{ fontSize: "1.05rem", color: "var(--pure-white)", margin: "0 0 1rem" }}>
                Suggested wait after speech ends: <strong>{seconds(wait)}</strong>.
              </p>
              <Magnet>
                <button className="primary" data-scan onClick={() => onApply(wait)}>
                  Use suggested wait
                </button>
              </Magnet>
            </>
          ) : (
            <p style={{ margin: 0, color: "var(--text-secondary)" }}>
              More pauses between words are needed to estimate your timing. Try again or keep your current setting.
            </p>
          )}
        </SpotlightCard>
      )}

      <div className="actions" style={{ marginTop: "1rem" }}>
        {samples.length > 0 && phase === "idle" && (
          <button data-scan onClick={() => { setSamples(previous => previous.slice(0, -1)); setNotice(""); }}>
            Redo last phrase
          </button>
        )}
        {done && (
          <button data-scan onClick={() => { setSamples([]); setNotice(""); }}>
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
