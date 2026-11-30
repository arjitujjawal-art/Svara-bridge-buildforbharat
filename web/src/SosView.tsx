import React, { useState, useEffect, useRef } from "react";
import { speakQuickText } from "./audio";
import { PlaybackGate } from "./playbackGate";
import { Navigation } from "./Navigation";
import { Footer } from "./Footer";
import { Magnet } from "./Magnet";

interface EmergencyTile {
  id: string;
  hindi: string;
  english: string;
  urgent: boolean;
}

const EMERGENCY_TILES: EmergencyTile[] = [
  {
    id: "sos-1",
    hindi: "कृपया तुरंत यहाँ आइए, मुझे सहायता चाहिए!",
    english: "Please come here immediately, I need help!",
    urgent: true,
  },
  {
    id: "sos-2",
    hindi: "मुझे साँस लेने में तकलीफ़ हो रही है।",
    english: "I am having difficulty breathing.",
    urgent: true,
  },
  {
    id: "sos-3",
    hindi: "मुझे चक्कर आ रहे हैं और संतुलन नहीं बन रहा।",
    english: "I feel dizzy and cannot balance.",
    urgent: true,
  },
  {
    id: "sos-4",
    hindi: "सीने या सिर में बहुत तेज़ दर्द हो रहा है।",
    english: "Severe pain in chest or head.",
    urgent: true,
  },
  {
    id: "sos-5",
    hindi: "मेरी आपातकालीन दवाई कृपया तुरंत दीजिए।",
    english: "Please bring my emergency medication.",
    urgent: false,
  },
  {
    id: "sos-6",
    hindi: "कृपया डॉक्टर या एम्बुलेंस को कॉल कीजिए।",
    english: "Please call the doctor or ambulance.",
    urgent: true,
  },
  {
    id: "sos-7",
    hindi: "मैं बिस्तर से उठ नहीं पा रहा हूँ, सहारा दीजिए।",
    english: "I cannot get out of bed, need assistance.",
    urgent: false,
  },
  {
    id: "sos-8",
    hindi: "सब ठीक है, बस थोड़ा पानी चाहिए।",
    english: "Everything is okay, just need water.",
    urgent: false,
  },
];

export const SosView: React.FC = () => {
  const [gate] = useState(() => new PlaybackGate());
  const [alarmActive, setAlarmActive] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState("");
  const [timeStr, setTimeStr] = useState("");
  const [dateStr, setDateStr] = useState("");
  const audioCtxRef = useRef<AudioContext | null>(null);
  const intervalRef = useRef<number | null>(null);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTimeStr(now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true }));
      setDateStr(now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short" }));
    };
    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => clearInterval(timer);
  }, []);

  const stopChime = () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setAlarmActive(false);
  };

  const startChime = () => {
    setErrorNotice("");
    try {
      const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtor();
      audioCtxRef.current = ctx;
      setAlarmActive(true);

      let toggle = false;
      const playBeep = () => {
        if (!audioCtxRef.current || audioCtxRef.current.state === "closed") return;
        const osc = audioCtxRef.current.createOscillator();
        const gain = audioCtxRef.current.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(toggle ? 880 : 660, audioCtxRef.current.currentTime);
        gain.gain.setValueAtTime(0.38, audioCtxRef.current.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtxRef.current.currentTime + 0.35);
        osc.connect(gain);
        gain.connect(audioCtxRef.current.destination);
        osc.start();
        osc.stop(audioCtxRef.current.currentTime + 0.35);
        toggle = !toggle;
      };

      playBeep();
      intervalRef.current = window.setInterval(playBeep, 450);
    } catch {
      setAlarmActive(false);
      setErrorNotice("Could not start acoustic chime in this browser.");
    }
  };

  useEffect(() => () => {
    stopChime();
    gate.dispose();
  }, [gate]);

  const speakText = async (id: string, text: string) => {
    setErrorNotice("");
    setSpeakingId(id);
    try {
      await speakQuickText(text, { gate });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        setErrorNotice(error instanceof Error ? error.message : "Could not speak this phrase aloud.");
      }
    } finally {
      setSpeakingId(current => (current === id ? null : current));
    }
  };

  return (
    <>
      <Navigation activeRoute="/sos" />
      <main>
        <section className="svara-sos-stage" aria-label="Nightstand Emergency Mode">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "1rem" }}>
            <div>
              <div className="svara-kicker-row">
                <span className="svara-kicker-dot" aria-hidden="true" />
                <span className="font-mono svara-kicker-label" style={{ color: "var(--ice-mint)" }}>
                  NIGHTSTAND SOS · LOW-LIGHT CARE MODE
                </span>
              </div>
              <h1 style={{ color: "#FFFFFF", marginBottom: "0.25rem" }}>
                Nightstand &amp; Caregiver Alert
              </h1>
              <p style={{ color: "var(--ice-mint)", margin: 0 }}>
                High-contrast bedside controls to alert family or speak urgent requests with one tap.
              </p>
            </div>
            <div className="svara-sos-clock">
              <div className="font-mono svara-sos-time">{timeStr || "—"}</div>
              <div className="font-mono svara-sos-date">{dateStr}</div>
            </div>
          </div>

          {errorNotice && <p role="alert">{errorNotice}</p>}

          <div className={`svara-sos-chime-panel ${alarmActive ? "is-ringing" : ""}`}>
            <span className="font-mono" style={{ fontSize: "0.78rem", letterSpacing: "0.1em", fontWeight: 700, color: alarmActive ? "#FFB4AF" : "var(--ice-mint)" }}>
              {alarmActive ? "LOUD CAREGIVER CHIME ACTIVE" : "CAREGIVER CALL BELL"}
            </span>
            <p style={{ color: "rgba(255, 255, 255, 0.88)", maxWidth: "28rem", margin: "0.45rem auto 1.15rem", fontSize: "0.92rem" }}>
              Plays a continuous alternating tone through your device speaker to alert caregivers in another room.
            </p>
            <Magnet>
              <button
                type="button"
                data-scan
                onClick={alarmActive ? stopChime : startChime}
                className={alarmActive ? "svara-sos-stop-btn" : "svara-sos-ring-btn"}
              >
                {alarmActive ? "STOP CAREGIVER CHIME" : "RING CAREGIVER CHIME"}
              </button>
            </Magnet>
          </div>

          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "0.85rem", flexWrap: "wrap", gap: "0.5rem" }}>
              <h2 style={{ color: "#FFFFFF", margin: 0 }}>Urgent Bedside Phrases</h2>
              <span className="font-mono" style={{ fontSize: "0.72rem", color: "var(--ice-mint)" }}>
                TAP TO SPEAK IMMEDIATELY
              </span>
            </div>

            <div style={{ display: "grid", gap: "0.75rem" }}>
              {EMERGENCY_TILES.map(tile => {
                const isSpeaking = speakingId === tile.id;
                return (
                  <article
                    key={tile.id}
                    className={`svara-sos-tile ${tile.urgent ? "is-urgent" : ""}`}
                  >
                    <div>
                      <p lang="hi" style={{ margin: 0, fontSize: "1.08rem", fontWeight: 700, color: "#FFFFFF" }}>
                        {tile.hindi}
                      </p>
                      <p style={{ margin: "0.22rem 0 0", fontSize: "0.84rem", color: "var(--ice-mint)" }}>
                        {tile.english}
                      </p>
                    </div>

                    <button
                      type="button"
                      data-scan
                      onClick={() => void speakText(tile.id, tile.hindi)}
                      className={tile.urgent ? "svara-coral-pill-btn" : "svara-sos-speak-btn"}
                    >
                      {isSpeaking ? "Speaking…" : "Speak"}
                    </button>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
};
