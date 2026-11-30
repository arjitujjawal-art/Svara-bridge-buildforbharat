import React, { useState } from "react";
import { UserProfile, readUserProfile, saveUserProfile } from "./profile";
import { SpotlightCard } from "./SpotlightCard";
import { Magnet } from "./Magnet";
import { ShinyText } from "./ShinyText";
import { DecryptedText } from "./DecryptedText";
import { readTiming, seconds } from "./timing";
import { voiceToken } from "./personal";

interface OnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStartCalibration: () => void;
}

const LANGUAGE_LABELS: Record<UserProfile["preferredLanguage"], string> = {
  hi: "Hindi (हिंदी)",
  hinglish: "Hinglish (Hindi + English)",
  en: "Indian English",
};

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  isOpen,
  onClose,
  onStartCalibration,
}) => {
  const [step, setStep] = useState<number>(1);
  const [profile, setProfile] = useState<UserProfile>(() => readUserProfile());
  const waitMs = readTiming();
  const hasVoice = Boolean(voiceToken());

  if (!isOpen) return null;

  const handleComplete = () => {
    saveUserProfile({ ...profile, onboarded: true });
    onClose();
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(0, 56, 55, 0.55)",
        backdropFilter: "blur(16px)",
        WebkitBackdropFilter: "blur(16px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 9998,
        padding: "1rem",
        overflowY: "auto",
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
    >
      <SpotlightCard
        bracket
        style={{
          width: "100%",
          maxWidth: "34rem",
          background: "var(--porcelain)",
          border: "1px solid var(--border-strong)",
          borderRadius: "24px",
          padding: "2rem",
          boxShadow: "0 28px 70px rgba(0, 56, 55, 0.25)",
          margin: "auto",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.4rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <span className="svara-kicker-dot" aria-hidden="true" />
            <span className="font-mono" style={{ fontSize: "0.72rem", color: "var(--emerald-deep)", letterSpacing: "0.1em", fontWeight: 700 }}>
              <DecryptedText text={`STEP 0${step} / 05`} speed={20} maxIterations={4} />
            </span>
          </div>
          <button
            type="button"
            onClick={handleComplete}
            className="svara-text-btn"
          >
            Skip setup
          </button>
        </div>

        {step === 1 && (
          <div>
            <p className="font-editorial" style={{ fontSize: "1.45rem", fontStyle: "italic", color: "var(--text-secondary)", margin: "0 0 0.35rem" }}>
              Your way of speaking deserves to be understood.
            </p>
            <h1 id="onboarding-title" style={{ fontSize: "1.95rem", margin: "0 0 1rem", color: "var(--emerald-deep)" }}>
              <ShinyText>Welcome to SvaraBridge</ShinyText>
            </h1>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.95rem", lineHeight: 1.65, marginBottom: "1.5rem" }}>
              Technology should adapt to how you speak — not the other way around. SvaraBridge listens through your natural pauses, applies your personal pronunciation map, and gives you private control over every word before sending.
            </p>
            <div className="actions" style={{ marginTop: "1.5rem" }}>
              <Magnet>
                <button type="button" className="primary" onClick={() => setStep(2)}>
                  Configure my preferences →
                </button>
              </Magnet>
            </div>
          </div>
        )}

        {step === 2 && (
          <div>
            <h2 id="onboarding-title" style={{ fontSize: "1.5rem", margin: "0 0 0.5rem" }}>
              How do you prefer to communicate?
            </h2>
            <p style={{ color: "var(--text-muted)", fontSize: "0.88rem", marginBottom: "1.25rem" }}>
              Choose your primary languages and preferred output format.
            </p>

            <div style={{ display: "grid", gap: "1rem" }}>
              <label>
                Preferred language
                <select
                  value={profile.preferredLanguage}
                  onChange={e => setProfile({ ...profile, preferredLanguage: e.target.value as any })}
                >
                  <option value="hi">Hindi (हिंदी)</option>
                  <option value="hinglish">Hinglish (Hindi + English mix)</option>
                  <option value="en">Indian English</option>
                </select>
              </label>

              <label>
                Primary expression method
                <select
                  value={profile.communicationMode}
                  onChange={e => setProfile({ ...profile, communicationMode: e.target.value as any })}
                >
                  <option value="voice">Speech first (Audio capture + VAD pause tolerance)</option>
                  <option value="text">Text first (Accessible typing + Saved phrases)</option>
                  <option value="dual">Dual mode (Flexible voice or typing)</option>
                </select>
              </label>

              <label>
                Spoken output voice
                <select
                  value={profile.voicePreference}
                  onChange={e => setProfile({ ...profile, voicePreference: e.target.value as any })}
                >
                  <option value="personal">Personalized AI Voice (requires voice studio enrollment)</option>
                  <option value="standard">Standard clear acoustic synthesis (Hindi Neural / eSpeak NG)</option>
                </select>
              </label>
            </div>

            <div className="actions" style={{ marginTop: "1.5rem" }}>
              <button type="button" onClick={() => setStep(1)}>Back</button>
              <Magnet>
                <button
                  type="button"
                  className="primary"
                  onClick={() => {
                    saveUserProfile(profile);
                    setStep(3);
                  }}
                >
                  Next: Speech pause cadence →
                </button>
              </Magnet>
            </div>
          </div>
        )}

        {step === 3 && (
          <div>
            <h2 id="onboarding-title" style={{ fontSize: "1.5rem", margin: "0 0 0.5rem" }}>
              Personal Pause Cadence
            </h2>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", lineHeight: 1.55, marginBottom: "1.15rem" }}>
              Most voice apps cut you off if you pause for 0.8 seconds. SvaraBridge listens patiently through your natural pauses without terminating your turn.
            </p>

            <div className="svara-bento-well" style={{ background: "var(--ice-mint)", marginBottom: "1.25rem", padding: "1.15rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                <span className="font-mono" style={{ fontSize: "0.72rem", color: "var(--emerald-deep)", fontWeight: 700 }}>CURRENT CADENCE TOLERANCE</span>
                <span className="font-mono svara-tabular-num" style={{ fontSize: "0.98rem", fontWeight: 700, color: "var(--emerald-deep)" }}>
                  {seconds(waitMs)}
                </span>
              </div>
              <p style={{ fontSize: "0.84rem", color: "var(--text-primary)", margin: "0.45rem 0 0" }}>
                Calibrating 3 short phrases calculates your median speech pause locally and customizes the endpoint detector.
              </p>
            </div>

            <div className="actions">
              <button type="button" onClick={() => setStep(2)}>Back</button>
              <button
                type="button"
                onClick={() => {
                  saveUserProfile(profile);
                  onClose();
                  onStartCalibration();
                }}
              >
                Record 3 sample phrases
              </button>
              <Magnet>
                <button type="button" className="primary" onClick={() => setStep(4)}>
                  Keep {seconds(waitMs)} &amp; Continue →
                </button>
              </Magnet>
            </div>
          </div>
        )}

        {step === 4 && (
          <div>
            <h2 id="onboarding-title" style={{ fontSize: "1.5rem", margin: "0 0 0.5rem" }}>
              Your Voice Identity
            </h2>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", lineHeight: 1.55, marginBottom: "1.15rem" }}>
              Speak in the voice that makes you recognizable to family and clinics — using consented pre-impairment recordings.
            </p>

            <div className="svara-bento-well" style={{ background: "var(--mist)", marginBottom: "1.25rem", padding: "1.15rem" }}>
              <span className="font-mono" style={{ fontSize: "0.72rem", color: hasVoice ? "var(--status-success)" : "var(--text-muted)", fontWeight: 700 }}>
                {hasVoice ? "● ACTIVE VOICE PROFILE DETECTED" : "○ NO PROFILE ENROLLED YET"}
              </span>
              <p style={{ fontSize: "0.86rem", color: "var(--text-primary)", margin: "0.45rem 0 0" }}>
                Upload 1 to 3 clear recordings in the <strong>Voice Studio</strong> to synthesize Hindi and English messages in your personal neural voice.
              </p>
            </div>

            <div className="actions">
              <button type="button" onClick={() => setStep(3)}>Back</button>
              <button type="button" onClick={() => { handleComplete(); location.pathname = "/voice"; }}>
                Open Voice Studio now
              </button>
              <Magnet>
                <button type="button" className="primary" onClick={() => setStep(5)}>
                  Finish setup →
                </button>
              </Magnet>
            </div>
          </div>
        )}

        {step === 5 && (
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: "2.4rem", marginBottom: "0.35rem", color: "var(--teal-cyan)" }} aria-hidden="true">◎</div>
            <h2 id="onboarding-title" style={{ fontSize: "1.6rem", margin: "0 0 0.5rem" }}>
              <ShinyText>Your Communication Space is Ready</ShinyText>
            </h2>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.95rem", lineHeight: 1.6, marginBottom: "1.5rem" }}>
              Take your time during pauses, inspect any transcript in Private Review, and approve every outgoing turn yourself.
            </p>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem", marginBottom: "1.5rem", textAlign: "left" }}>
              <div className="svara-bento-well">
                <span className="font-mono" style={{ fontSize: "0.68rem", color: "var(--text-muted)" }}>PAUSE TOLERANCE</span>
                <p className="svara-tabular-num" style={{ margin: "0.25rem 0 0", fontWeight: 700, fontSize: "0.92rem", color: "var(--emerald-deep)" }}>
                  {seconds(waitMs)}
                </p>
              </div>
              <div className="svara-bento-well">
                <span className="font-mono" style={{ fontSize: "0.68rem", color: "var(--text-muted)" }}>LANGUAGE</span>
                <p style={{ margin: "0.25rem 0 0", fontWeight: 700, fontSize: "0.92rem", color: "var(--emerald-deep)" }}>
                  {LANGUAGE_LABELS[profile.preferredLanguage]}
                </p>
              </div>
            </div>

            <div className="actions" style={{ justifyContent: "center" }}>
              <Magnet>
                <button type="button" className="primary" onClick={handleComplete} style={{ minWidth: "14rem" }}>
                  Enter SvaraBridge
                </button>
              </Magnet>
            </div>
          </div>
        )}
      </SpotlightCard>
    </div>
  );
};
