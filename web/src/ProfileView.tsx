import React, { useState } from "react";
import {
  UserProfile,
  readUserProfile,
  saveUserProfile,
  readVocabulary,
  addVocabularyItem,
  deleteVocabularyItem,
  VocabularyItem,
} from "./profile";
import { readTiming, saveTiming, seconds, DEFAULT_WAIT } from "./timing";
import { voiceToken } from "./personal";
import { SpotlightCard } from "./SpotlightCard";
import { Magnet } from "./Magnet";
import { ShinyText } from "./ShinyText";
import { DecryptedText } from "./DecryptedText";
import { Navigation } from "./Navigation";
import { Calibration } from "./Calibration";
import { OnboardingModal } from "./OnboardingModal";

interface ProfileViewProps {
  onStartCalibration?: () => void;
  onOpenOnboarding?: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  onStartCalibration,
  onOpenOnboarding,
}) => {
  const [profile, setProfile] = useState<UserProfile>(() => readUserProfile());
  const [vocab, setVocab] = useState<VocabularyItem[]>(() => readVocabulary());
  const [waitMs, setWaitMs] = useState<number>(() => readTiming());
  const [calibrating, setCalibrating] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [newTerm, setNewTerm] = useState("");
  const [newCategory, setNewCategory] = useState<VocabularyItem["category"]>("medical");
  const [newNotes, setNewNotes] = useState("");
  const [showAddVocab, setShowAddVocab] = useState(false);
  const [notice, setNotice] = useState("");
  const hasVoice = Boolean(voiceToken());

  const handleUpdateProfile = (changes: Partial<UserProfile>) => {
    const updated = saveUserProfile(changes);
    setProfile(updated);
    setNotice("Preferences saved.");
    setTimeout(() => setNotice(""), 3000);
  };

  const handleSaveWait = (val: number) => {
    saveTiming(val);
    setWaitMs(val);
    setNotice(`Pause preference updated to ${seconds(val)}.`);
    setTimeout(() => setNotice(""), 3000);
  };

  const handleAddVocab = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTerm.trim()) return;
    const updated = addVocabularyItem(newTerm, newCategory, newNotes.trim() || undefined);
    setVocab(updated);
    setNewTerm("");
    setNewNotes("");
    setShowAddVocab(false);
    setNotice("Vocabulary term added.");
    setTimeout(() => setNotice(""), 3000);
  };

  const handleDeleteVocab = (id: string) => {
    const updated = deleteVocabularyItem(id);
    setVocab(updated);
    setNotice("Vocabulary term removed.");
    setTimeout(() => setNotice(""), 3000);
  };

  if (calibrating) {
    return (
      <main>
        <Calibration
          onApply={val => {
            handleSaveWait(val);
            setCalibrating(false);
          }}
          onExit={() => setCalibrating(false)}
        />
      </main>
    );
  }

  return (
    <>
      <Navigation activeRoute="/profile" />
      <main>
        {/* Profile Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "1rem", marginBottom: "1.5rem" }}>
          <div>
            <p className="font-editorial" style={{ fontSize: "1.4rem", fontStyle: "italic", color: "var(--text-secondary)", margin: 0 }}>
              Adaptive settings & identity
            </p>
            <h1 style={{ margin: "0.25rem 0 0" }}>
              <ShinyText speed={5}>Communication Profile</ShinyText>
            </h1>
            <p style={{ color: "var(--text-muted)", fontSize: "0.88rem", margin: "0.25rem 0 0" }}>
              Your speech cadence, personalized vocabulary, voice settings, and privacy controls.
            </p>
          </div>

          <button
            onClick={() => (onOpenOnboarding ? onOpenOnboarding() : setShowOnboarding(true))}
            style={{ fontSize: "0.85rem", padding: "0.5rem 1rem" }}
          >
            Re-run guided tour
          </button>
        </div>

        {notice && <p role="status" style={{ color: "var(--status-success)", fontWeight: 500 }}>{notice}</p>}

        {/* 1. Speech Cadence Profile */}
        <SpotlightCard
          as="section"
          spotlightColor="rgba(255, 255, 255, 0.09)"
          style={{
            background: "var(--surface-base)",
            border: "1px solid var(--border-subtle)",
            borderRadius: "20px",
            padding: "1.5rem",
            marginBottom: "1.5rem",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: "0.5rem" }}>
            <h2>Speech Cadence & Pause Tolerance</h2>
            <span className="font-mono" style={{ fontSize: "0.75rem", background: "var(--surface-highlight)", color: "var(--pure-white)", padding: "0.25rem 0.6rem", borderRadius: "6px" }}>
              <DecryptedText text={`TOLERANCE: ${seconds(waitMs)}`} speed={25} maxIterations={4} />
            </span>
          </div>

          <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", lineHeight: 1.6, margin: "0.5rem 0 1rem" }}>
            Conventional voice systems cut off speech after 0.8 seconds of silence. SvaraBridge buffers pre-roll audio and continues listening through your natural pauses without truncating your sentences.
          </p>

          <div style={{ display: "grid", gap: "1rem" }}>
            <label>
              Pause before finishing a recording
              <select
                value={waitMs}
                onChange={e => handleSaveWait(Number(e.target.value))}
              >
                <option value={DEFAULT_WAIT}>Default 3.0 seconds (clamped)</option>
                <option value={2500}>2.5 seconds</option>
                <option value={3500}>3.5 seconds</option>
                <option value={4000}>4.0 seconds (extended)</option>
                <option value={0}>Manual finish only</option>
              </select>
            </label>

            <div className="actions">
              <Magnet>
                <button
                  className="primary"
                  data-scan
                  onClick={() => (onStartCalibration ? onStartCalibration() : setCalibrating(true))}
                >
                  Find my pause time (3-phrase calibration)
                </button>
              </Magnet>
              {waitMs !== DEFAULT_WAIT && (
                <button data-scan onClick={() => handleSaveWait(DEFAULT_WAIT)}>
                  Reset pause preference
                </button>
              )}
            </div>
          </div>
        </SpotlightCard>

        {/* 2. Personal Vocabulary */}
        <SpotlightCard
          as="section"
          spotlightColor="rgba(255, 255, 255, 0.09)"
          style={{
            background: "var(--surface-base)",
            border: "1px solid var(--border-subtle)",
            borderRadius: "20px",
            padding: "1.5rem",
            marginBottom: "1.5rem",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
            <h2>Personal Vocabulary & Contacts</h2>
            <Magnet>
              <button
                onClick={() => setShowAddVocab(!showAddVocab)}
                style={{ fontSize: "0.85rem", padding: "0.4rem 0.8rem" }}
              >
                {showAddVocab ? "Cancel" : "+ Add term"}
              </button>
            </Magnet>
          </div>

          <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", lineHeight: 1.5, marginBottom: "1.25rem" }}>
            Names, clinic contacts, and medication terms that standard speech recognizers tend to mishear. SvaraBridge uses these approved anchors during contextual interpretation.
          </p>

          {showAddVocab && (
            <form onSubmit={handleAddVocab} style={{ background: "var(--surface-elevated)", border: "1px solid var(--border-subtle)", borderRadius: "14px", padding: "1.25rem", marginBottom: "1.25rem", display: "grid", gap: "1rem" }}>
              <label>
                Term or Name
                <input
                  type="text"
                  required
                  value={newTerm}
                  onChange={e => setNewTerm(e.target.value)}
                  placeholder="e.g. Dr. Verma, Amlodipine 5mg"
                />
              </label>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "1rem" }}>
                <label>
                  Category
                  <select value={newCategory} onChange={e => setNewCategory(e.target.value as any)}>
                    <option value="medical">Medical / Prescription</option>
                    <option value="contact">Contact / Clinic</option>
                    <option value="phrase">Special phrase</option>
                  </select>
                </label>

                <label>
                  Notes (optional)
                  <input
                    type="text"
                    value={newNotes}
                    onChange={e => setNewNotes(e.target.value)}
                    placeholder="e.g. Cardiologist at clinic"
                  />
                </label>
              </div>

              <div className="actions">
                <button type="submit" className="primary">Save term</button>
                <button type="button" onClick={() => setShowAddVocab(false)}>Cancel</button>
              </div>
            </form>
          )}

          <div style={{ display: "grid", gap: "0.6rem" }}>
            {vocab.map(item => (
              <div
                key={item.id}
                style={{
                  background: "var(--surface-elevated)",
                  border: "1px solid var(--border-subtle)",
                  borderRadius: "12px",
                  padding: "0.75rem 1rem",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <div>
                  <span className="font-mono" style={{ fontSize: "0.68rem", color: "var(--text-muted)", textTransform: "uppercase" }}>
                    {item.category}
                  </span>
                  <p style={{ margin: "0.15rem 0 0", fontWeight: 600, color: "var(--pure-white)" }}>
                    {item.term}
                  </p>
                  {item.notes && (
                    <p style={{ margin: "0.1rem 0 0", fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                      {item.notes}
                    </p>
                  )}
                </div>

                <button
                  onClick={() => handleDeleteVocab(item.id)}
                  style={{
                    background: "transparent",
                    border: "none",
                    color: "var(--text-muted)",
                    fontSize: "0.8rem",
                    cursor: "pointer",
                  }}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        </SpotlightCard>

        {/* 3. Voice Identity Status */}
        <SpotlightCard
          as="section"
          spotlightColor="rgba(255, 255, 255, 0.09)"
          style={{
            background: "var(--surface-base)",
            border: "1px solid var(--border-subtle)",
            borderRadius: "20px",
            padding: "1.5rem",
            marginBottom: "1.5rem",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <h2>Voice Identity Status</h2>
            <span className="font-mono" style={{ fontSize: "0.75rem", color: hasVoice ? "var(--status-success)" : "var(--text-muted)" }}>
              {hasVoice ? "● ENROLLED" : "○ NOT ENROLLED"}
            </span>
          </div>

          <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", lineHeight: 1.5, margin: "0.5rem 0 1rem" }}>
            {hasVoice
              ? "Your voice features are stored locally with an encrypted access key. Outgoing clinic calls and messages can synthesize in your recognizable voice."
              : "No personal voice enrolled yet. You can upload 1 to 3 recordings of your natural speech to synthesize out-loud messages in your voice."}
          </p>

          <div className="actions">
            <a className="button primary" href="/voice">
              {hasVoice ? "Open Voice Studio & preview" : "Enroll my voice in Voice Studio"}
            </a>
          </div>
        </SpotlightCard>

        {/* 4. Privacy & Autonomous Controls */}
        <SpotlightCard
          as="section"
          spotlightColor="rgba(255, 255, 255, 0.09)"
          style={{
            background: "var(--surface-base)",
            border: "1px solid var(--border-subtle)",
            borderRadius: "20px",
            padding: "1.5rem",
          }}
        >
          <h2>Privacy & Control Guarantees</h2>
          <ul style={{ listStyle: "none", display: "grid", gap: "0.75rem", margin: "1rem 0" }}>
            <li style={{ fontSize: "0.88rem", color: "var(--text-secondary)", display: "flex", gap: "0.5rem" }}>
              <span style={{ color: "var(--status-success)" }}>✓</span>
              Private drafts stay strictly confidential on this device until you explicitly tap "Approve and send".
            </li>
            <li style={{ fontSize: "0.88rem", color: "var(--text-secondary)", display: "flex", gap: "0.5rem" }}>
              <span style={{ color: "var(--status-success)" }}>✓</span>
              Raw reference recordings are processed temporarily in RAM and never shared with external advertisers.
            </li>
            <li style={{ fontSize: "0.88rem", color: "var(--text-secondary)", display: "flex", gap: "0.5rem" }}>
              <span style={{ color: "var(--status-success)" }}>✓</span>
              Speech pause calibration audio is analyzed locally in WebAudio and immediately discarded.
            </li>
          </ul>

          <div className="actions" style={{ marginTop: "1.5rem", borderTop: "1px solid var(--border-subtle)", paddingTop: "1rem" }}>
            <button
              onClick={() => {
                if (window.confirm("Reset all personal vocabulary and local preferences to default?")) {
                  localStorage.clear();
                  setWaitMs(DEFAULT_WAIT);
                  setProfile(readUserProfile());
                  setVocab(readVocabulary());
                  setNotice("Local preferences reset to defaults.");
                }
              }}
              style={{ color: "var(--status-error)" }}
            >
              Reset local data & preferences
            </button>
          </div>
        </SpotlightCard>
      </main>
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
};
