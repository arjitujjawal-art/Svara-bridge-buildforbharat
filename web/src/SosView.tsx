import React, { useState, useEffect, useRef } from "react";
import { Navigation } from "./Navigation";
import { SpotlightCard } from "./SpotlightCard";
import { Magnet } from "./Magnet";
import { ShinyText } from "./ShinyText";
import { DecryptedText } from "./DecryptedText";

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
  const [alarmActive, setAlarmActive] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [timeStr, setTimeStr] = useState("");
  const [dateStr, setDateStr] = useState("");
  const audioCtxRef = useRef<AudioContext | null>(null);
  const intervalRef = useRef<number | null>(null);

  // Digital Nightstand Clock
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

  // Emergency Acoustic Buzzer/Chime for Caregivers in another room
  const startChime = () => {
    try {
      const ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      audioCtxRef.current = ctx;
      setAlarmActive(true);

      let toggle = false;
      const playBeep = () => {
        if (!audioCtxRef.current || audioCtxRef.current.state === "closed") return;
        const osc = audioCtxRef.current.createOscillator();
        const gain = audioCtxRef.current.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(toggle ? 880 : 660, audioCtxRef.current.currentTime);
        gain.gain.setValueAtTime(0.4, audioCtxRef.current.currentTime);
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
    }
  };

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

  useEffect(() => {
    return () => {
      stopChime();
    };
  }, []);

  // Text-To-Speech Speak Aloud
  const speakText = (id: string, text: string) => {
    setSpeakingId(id);
    try {
      if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = "hi-IN";
        utterance.rate = 0.85;
        utterance.pitch = 1.0;
        utterance.onend = () => setSpeakingId(null);
        utterance.onerror = () => setSpeakingId(null);
        window.speechSynthesis.speak(utterance);
      } else {
        setSpeakingId(null);
      }
    } catch {
      setSpeakingId(null);
    }
  };

  return (
    <>
      <Navigation activeRoute="/sos" />
      <main style={{ maxWidth: "42rem", margin: "0 auto", paddingBottom: "6rem" }}>
        {/* Nightstand Ambient Clock Header */}
        <div
          style={{
            textAlign: "center",
            padding: "1.25rem 0 1rem",
            borderBottom: "1px solid var(--border-subtle)",
            marginBottom: "1.5rem",
          }}
        >
          <span
            className="font-mono"
            style={{
              fontSize: "0.75rem",
              letterSpacing: "0.15em",
              color: "var(--text-muted)",
              textTransform: "uppercase",
            }}
          >
            <DecryptedText text="NIGHTSTAND MODE · HIGH CONTRAST" speed={25} maxIterations={4} />
          </span>
          <div
            className="font-mono"
            style={{
              fontSize: "3.2rem",
              fontWeight: 700,
              letterSpacing: "-0.03em",
              color: "var(--pure-white)",
              margin: "0.25rem 0 0",
              lineHeight: 1.1,
            }}
          >
            {timeStr || "12:00 AM"}
          </div>
          <div style={{ fontSize: "0.9rem", color: "var(--text-secondary)", marginTop: "0.25rem" }}>
            {dateStr}
          </div>
        </div>

        {/* Big Emergency Alert Buzzer Button */}
        <section style={{ textAlign: "center", marginBottom: "2rem" }}>
          <div
            style={{
              background: alarmActive ? "rgba(229, 115, 115, 0.12)" : "var(--surface-base)",
              border: `2px solid ${alarmActive ? "var(--status-error)" : "var(--border-strong)"}`,
              borderRadius: "28px",
              padding: "1.75rem 1.25rem",
              transition: "all 0.3s ease",
              boxShadow: alarmActive ? "0 0 40px rgba(229, 115, 115, 0.3)" : "none",
            }}
          >
            <div style={{ fontSize: "1rem", color: alarmActive ? "var(--status-error)" : "var(--text-secondary)", marginBottom: "0.75rem", fontWeight: 600 }}>
              {alarmActive ? "🔊 LOUD CARE CHIME ACTIVE" : "CAREGIVER CALL BELL"}
            </div>
            <p style={{ color: "var(--text-muted)", fontSize: "0.85rem", maxWidth: "26rem", margin: "0 auto 1.25rem" }}>
              Plays a continuous loud alert through your phone speaker to call family members or caregivers from another room.
            </p>
            <Magnet>
              <button
                type="button"
                data-scan
                onClick={alarmActive ? stopChime : startChime}
                style={{
                  minHeight: "64px",
                  padding: "0.85rem 2.25rem",
                  fontSize: "1.1rem",
                  fontWeight: 700,
                  borderRadius: "18px",
                  background: alarmActive ? "var(--status-error)" : "var(--pure-white)",
                  color: alarmActive ? "#FFFFFF" : "var(--pure-black)",
                  border: "none",
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.6rem",
                  boxShadow: "0 8px 24px rgba(0, 0, 0, 0.5)",
                }}
              >
                <span>{alarmActive ? "⏹ STOP CHIME" : "🚨 RING CAREGIVER CHIME"}</span>
              </button>
            </Magnet>
          </div>
        </section>

        {/* High-Contrast Quick Emergency Words */}
        <section>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "0.75rem" }}>
            <h2 style={{ fontSize: "1.15rem", margin: 0 }}>
              <ShinyText speed={5}>Urgent Phrases</ShinyText>
            </h2>
            <span style={{ fontSize: "0.75rem", color: "var(--text-muted)", fontWeight: 500 }}>
              Tap any phrase to speak immediately
            </span>
          </div>

          <div style={{ display: "grid", gap: "0.75rem" }}>
            {EMERGENCY_TILES.map((tile) => {
              const isSpeaking = speakingId === tile.id;
              return (
                <SpotlightCard
                  key={tile.id}
                  as="article"
                  spotlightColor={tile.urgent ? "rgba(235, 87, 87, 0.15)" : "rgba(255, 255, 255, 0.1)"}
                  style={{
                    background: "var(--surface-base)",
                    border: `1px solid ${tile.urgent ? "rgba(235, 87, 87, 0.35)" : "var(--border-subtle)"}`,
                    borderRadius: "18px",
                    padding: "1rem 1.25rem",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "1rem",
                  }}
                >
                  <div>
                    <p
                      lang="hi"
                      style={{
                        margin: 0,
                        fontSize: "1.05rem",
                        fontWeight: 600,
                        color: tile.urgent ? "#FFA8A8" : "var(--pure-white)",
                      }}
                    >
                      {tile.hindi}
                    </p>
                    <p style={{ margin: "0.2rem 0 0", fontSize: "0.82rem", color: "var(--text-muted)" }}>
                      {tile.english}
                    </p>
                  </div>

                  <Magnet>
                    <button
                      type="button"
                      data-scan
                      onClick={() => speakText(tile.id, tile.hindi)}
                      style={{
                        minHeight: "44px",
                        padding: "0.45rem 1rem",
                        borderRadius: "12px",
                        background: isSpeaking ? "var(--status-success)" : "var(--surface-highlight)",
                        border: "1px solid var(--border-subtle)",
                        color: "var(--pure-white)",
                        fontSize: "0.85rem",
                        fontWeight: 600,
                        whiteSpace: "nowrap",
                        cursor: "pointer",
                      }}
                    >
                      {isSpeaking ? "Speaking…" : "🔊 Speak"}
                    </button>
                  </Magnet>
                </SpotlightCard>
              );
            })}
          </div>
        </section>
      </main>
    </>
  );
};
