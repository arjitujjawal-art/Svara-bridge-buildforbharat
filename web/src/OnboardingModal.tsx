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
        backgroundColor: "rgba(5, 5, 5, 0.88)",
        backdropFilter: "blur(12px)",
        WebkitBackdropFilter: "blur(12px)",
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
        spotlightColor="rgba(255, 255, 255, 0.14)"
        style={{
          width: "100%",
          maxWidth: "32rem",
          background: "var(--surface-base)",
          border: "1px solid var(--border-strong)",
          borderRadius: "24px",
          padding: "2rem",
          boxShadow: "0 24px 64px rgba(0, 0, 0, 0.8)",
          margin: "auto",
        }}
      >
        {/* Step Indicator Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem" }}>
          <span className="font-mono" style={{ fontSize: "0.72rem", color: "var(--text-muted)", letterSpacing: "0.1em" }}>
            <DecryptedText text={`STEP 0${step} / 05`} speed={20} maxIterations={4} />
          </span>
          <button
            onClick={handleComplete}
            style={{
              background: "transparent",
              border: "none",
              color: "var(--text-secondary)",
              fontSize: "0.85rem",
              cursor: "pointer",
              padding: "0.25rem 0.5rem",
            }}
          >
            Skip setup
          </button>
        </div>

        {/* Step 1: Welcome */}
        {step === 1 && (
          <div>
            <p className="font-editorial" style={{ fontSize: "1.6rem", fontStyle: "italic", color: "var(--text-secondary)", margin: "0 0 0.5rem" }}>
              Your way of speaking deserves to be understood.
            </p>
            <h1 id="onboarding-title" style={{ fontSize: "1.75rem", margin: "0 0 1rem" }}>
              <ShinyText speed={5}>Welcome to SvaraBridge</ShinyText>
            </h1>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.95rem", lineHeight: 1.6, marginBottom: "1.5rem" }}>
              Technology should adapt to how you speak — not the other way around. SvaraBridge listens through your natural pauses, learns your vocabulary, and gives you private control over every message before it is spoken aloud.
            </p>
            <div className="actions" style={{ marginTop: "2rem" }}>
              <Magnet>
                <button className="primary" onClick={() => setStep(2)}>
                  Configure my preferences →
                </button>
              </Magnet>
            </div>
          </div>
        )}

        {/* Step 2: Communication Preferences */}
        {step === 2 && (
          <div>
            <h2 id="onboarding-title" style={{ fontSize: "1.4rem", margin: "0 0 0.5rem" }}>
              How do you prefer to communicate?
            </h2>
            <p style={{ color: "var(--text-muted)", fontSize: "0.88rem", marginBottom: "1.5rem" }}>
              Choose your primary languages and comfortable output format.
            </p>

            <div style={{ display: "grid", gap: "1.25rem" }}>
              <label>
                Preferred language
                <select
                  value={profile.preferredLanguage}
                  onChange={e => setProfile({ ...profile, preferredLanguage: e.target.value as any })}
                >
                  <option value="hi">हिंदी (Hindi)</option>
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
                  <option value="standard">Standard clear acoustic synthesis (eSpeak NG Hindi)</option>
                </select>
              </label>
            </div>

            <div className="actions" style={{ marginTop: "2rem" }}>
              <button onClick={() => setStep(1)}>Back</button>
              <Magnet>
                <button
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

        {/* Step 3: Speech Pause Calibration */}
        {step === 3 && (
          <div>
            <h2 id="onboarding-title" style={{ fontSize: "1.4rem", margin: "0 0 0.5rem" }}>
              Personal Pause Cadence
            </h2>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", lineHeight: 1.5, marginBottom: "1.25rem" }}>
              Most voice apps cut you off if you pause for 0.8 seconds. SvaraBridge listens patiently through your natural pauses without terminating your turn.
            </p>

            <div style={{ background: "var(--surface-elevated)", border: "1px solid var(--border-subtle)", borderRadius: "16px", padding: "1.25rem", marginBottom: "1.5rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                <span className="font-mono" style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>CURRENT CADENCE TOLERANCE</span>
                <span className="font-mono" style={{ fontSize: "0.95rem", fontWeight: 700, color: "var(--pure-white)" }}>
                  {seconds(waitMs)}
                </span>
              </div>
              <p style={{ fontSize: "0.82rem", color: "var(--text-muted)", margin: "0.5rem 0 0" }}>
                Calibrating 3 sample phrases calculates your median speech pause and customizes the endpoint detector for you.
              </p>
            </div>

            <div className="actions" style={{ marginTop: "1rem" }}>
              <button onClick={() => setStep(2)}>Back</button>
              <button
                onClick={() => {
                  saveUserProfile(profile);
                  onClose();
                  onStartCalibration();
                }}
              >
                Record 3 sample phrases
              </button>
              <Magnet>
                <button className="primary" onClick={() => setStep(4)}>
                  Keep {seconds(waitMs)} & Continue →
                </button>
              </Magnet>
            </div>
          </div>
        )}

        {/* Step 4: Voice Identity Reconstruction */}
        {step === 4 && (
          <div>
            <h2 id="onboarding-title" style={{ fontSize: "1.4rem", margin: "0 0 0.5rem" }}>
              Your Voice Identity
            </h2>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", lineHeight: 1.5, marginBottom: "1.25rem" }}>
              What if a change in your ability to speak did not mean losing the voice that makes you recognizable to family and clinics?
            </p>

            <div style={{ background: "var(--surface-elevated)", border: "1px solid var(--border-subtle)", borderRadius: "16px", padding: "1.25rem", marginBottom: "1.5rem" }}>
              <span className="font-mono" style={{ fontSize: "0.72rem", color: hasVoice ? "var(--status-success)" : "var(--text-muted)" }}>
                {hasVoice ? "● ACTIVE VOICE PROFILE DETECTED" : "○ NO PROFILE ENROLLED YET"}
              </span>
              <p style={{ fontSize: "0.85rem", color: "var(--text-primary)", margin: "0.5rem 0 0" }}>
                You can upload 1 to 3 clear audio recordings of your natural voice in the <strong>Voice Studio</strong> to create a personalized Chatterbox neural voice.
              </p>
            </div>

            <div className="actions" style={{ marginTop: "1rem" }}>
              <button onClick={() => setStep(3)}>Back</button>
              <button onClick={() => { handleComplete(); location.pathname = "/voice"; }}>
                Open Voice Studio now
              </button>
              <Magnet>
                <button className="primary" onClick={() => setStep(5)}>
                  Finish setup →
                </button>
              </Magnet>
            </div>
          </div>
        )}

        {/* Step 5: Completion */}
        {step === 5 && (
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: "2.5rem", marginBottom: "0.5rem" }}>◎</div>
            <h2 id="onboarding-title" style={{ fontSize: "1.5rem", margin: "0 0 0.5rem" }}>
              <ShinyText speed={4}>Your Communication Space is Ready</ShinyText>
            </h2>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.95rem", lineHeight: 1.6, marginBottom: "1.75rem" }}>
              You are in full control. Take your time during pauses, review any draft privately, and communicate with confidence.
            </p>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem", marginBottom: "2rem", textAlign: "left" }}>
              <div style={{ background: "var(--surface-elevated)", padding: "0.85rem", borderRadius: "12px", border: "1px solid var(--border-subtle)" }}>
                <span className="font-mono" style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>PAUSE TOLERANCE</span>
                <p style={{ margin: "0.25rem 0 0", fontWeight: 700, fontSize: "0.9rem" }}>{seconds(waitMs)}</p>
              </div>
              <div style={{ background: "var(--surface-elevated)", padding: "0.85rem", borderRadius: "12px", border: "1px solid var(--border-subtle)" }}>
                <span className="font-mono" style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>LANGUAGE</span>
                <p style={{ margin: "0.25rem 0 0", fontWeight: 700, fontSize: "0.9rem", textTransform: "capitalize" }}>{profile.preferredLanguage}</p>
              </div>
            </div>

            <div className="actions" style={{ justifyContent: "center" }}>
              <Magnet>
                <button className="primary" onClick={handleComplete} style={{ minWidth: "14rem" }}>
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
