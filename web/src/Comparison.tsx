import { useEffect, useRef, useState } from "react";
import { transcribe, wav } from "./audio";
import { findBoundary, FRAME_MS, FRAME_SAMPLES } from "./endpoint";
import { api, createRoom, Credentials } from "./relay";
import { DEFAULT_WAIT, readTiming } from "./timing";
import { SpotlightCard } from "./SpotlightCard";
import { Magnet } from "./Magnet";

type Run = { label: string; cutoff: number; url: string; transcript: string };

export function Comparison({ asrReady }: { asrReady: boolean }) {
  const [runs, setRuns] = useState<Run[]>([]);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const room = useRef<Credentials | null>(null);
  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach(URL.revokeObjectURL), []);

  async function compare(source: Promise<ArrayBuffer>) {
    setBusy(true);
    setRuns([]);
    urls.current.forEach(URL.revokeObjectURL);
    urls.current = [];
    setStatus("Decoding the recording and measuring speech frames…");
    try {
      const decoder = new OfflineAudioContext(1, 16000, 16000);
      const decoded = await decoder.decodeAudioData(await source);
      if (decoded.duration > 30) throw new Error("Choose a recording up to 30 seconds.");
      const samples = new Float32Array(decoded.length);
      for (let channel = 0; channel < decoded.numberOfChannels; channel++) {
        decoded.getChannelData(channel).forEach((sample, index) => {
          samples[index] += sample / decoded.numberOfChannels;
        });
      }
      const { measure } = await import("./vad");
      const trace = await measure(samples);
      setStatus("Comparing cutoffs on the same Silero frame trace…");

      const settings: [string, number][] = [["Fixed 800 ms", 800], ["Longer 3,000 ms", DEFAULT_WAIT]];
      const savedWait = readTiming();
      if (savedWait > 0 && savedWait !== DEFAULT_WAIT) {
        settings.push([`My pause time · ${savedWait.toLocaleString("en-IN")} ms`, savedWait]);
      }
      for (const [label, wait] of settings) {
        const boundary = findBoundary(trace, wait);
        if (!boundary) throw new Error("The detector found no speech in this recording.");
        const clip = wav(samples.subarray(boundary.start * FRAME_SAMPLES, boundary.end * FRAME_SAMPLES));
        const url = URL.createObjectURL(clip);
        urls.current.push(url);
        let transcript = "Recognition unavailable.";
        if (asrReady) {
          try {
            room.current ??= await createRoom();
            const result = await transcribe(room.current, crypto.randomUUID(), 1, clip, new AbortController().signal);
            transcript = result.raw_text || "No words returned.";
          } catch (error) {
            transcript = error instanceof Error ? error.message : "Recognition failed.";
          }
        }
        setRuns(previous => [...previous, {
          label, cutoff: Math.min(decoded.duration, boundary.end * FRAME_MS / 1000), url, transcript,
        }]);
      }
      setStatus("Comparison complete.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Comparison failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h2>Compare one recording</h2>
      <p>
        Each setting uses the same speech probabilities and recognition settings. The demo fixture is synthetic Hindi with a 1.5-second internal pause.
      </p>

      <div className="actions" style={{ marginBottom: "1rem" }}>
        <Magnet>
          <button
            className="primary"
            disabled={busy}
            onClick={() => void compare(
              api("/api/sample.wav").then(response => response.arrayBuffer()),
            )}
          >
            Compare sample recording
          </button>
        </Magnet>
      </div>

      <label style={{ marginBottom: "1rem" }}>
        Or choose an audio file
        <input
          type="file"
          accept="audio/*"
          disabled={busy}
          onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            if (file.size > 12_000_000) {
              setStatus("Choose an audio file smaller than 12 MB.");
              return;
            }
            void compare(file.arrayBuffer());
          }}
        />
      </label>

      {status && <p role="status">{status}</p>}

      {runs.length > 0 && (
        <div style={{ display: "grid", gap: "1rem", marginTop: "1rem" }}>
          {runs.map(run => (
            <SpotlightCard
              as="article"
              key={run.label}
              spotlightColor="rgba(255, 255, 255, 0.1)"
              style={{
                background: "var(--surface-elevated)",
                border: "1px solid var(--border-subtle)",
                borderRadius: "16px",
                padding: "1.25rem",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap" }}>
                <h3 style={{ margin: "0 0 0.25rem", color: "var(--pure-white)" }}>{run.label}</h3>
                <span
                  className="font-mono"
                  style={{
                    fontSize: "0.75rem",
                    fontWeight: 600,
                    color: "var(--pure-white)",
                    background: "var(--surface-highlight)",
                    border: "1px solid var(--border-subtle)",
                    padding: "0.2rem 0.6rem",
                    borderRadius: "6px",
                  }}
                >
                  Endpoint: {run.cutoff.toFixed(2)}s
                </span>
              </div>
              <p style={{ margin: "0.35rem 0 0.75rem", fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                Cut at {run.cutoff.toFixed(2)} seconds
              </p>
              <audio controls aria-label={`${run.label} excerpt`} src={run.url} />
              <div
                style={{
                  background: "var(--surface-base)",
                  border: "1px solid var(--border-subtle)",
                  borderRadius: "10px",
                  padding: "0.75rem 1rem",
                  marginTop: "0.75rem",
                }}
              >
                <span className="font-mono" style={{ fontSize: "0.7rem", color: "var(--text-muted)", textTransform: "uppercase" }}>
                  ASR TRANSCRIPT
                </span>
                <p style={{ margin: "0.25rem 0 0", fontWeight: 500, color: "var(--text-primary)" }}>
                  {run.transcript}
                </p>
              </div>
            </SpotlightCard>
          ))}
        </div>
      )}
    </section>
  );
}
