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
import { Footer } from "./Footer";
import {
  addAlias,
  DEFAULT_CLINIC_SCOPE,
  deleteAlias,
  PersonalAlias,
  readAliases,
  toggleAlias,
} from "./lexicon";
import { Calibration } from "./Calibration";
import { OnboardingModal } from "./OnboardingModal";

interface ProfileViewProps {
  onStartCalibration?: () => void;
  onOpenOnboarding?: () => void;
}

const PREF_STORAGE_KEYS = [
  "svara.patient.timing",
  "svara.user.profile.v1",
  "svara.user.vocab.v1",
  "svara.user.phrases.v1",
  "svara.user.aliases.v1",
];

export const ProfileView: React.FC<ProfileViewProps> = ({
  onStartCalibration,
  onOpenOnboarding,
}) => {
  const [profile, setProfile] = useState<UserProfile>(() => readUserProfile());
  const [vocab, setVocab] = useState<VocabularyItem[]>(() => readVocabulary());
  const [aliases, setAliases] = useState<PersonalAlias[]>(() => readAliases());
  const [aliasEntity, setAliasEntity] = useState("");
  const [aliasVariant, setAliasVariant] = useState("");
  const [aliasScope, setAliasScope] = useState(DEFAULT_CLINIC_SCOPE);
  const [showAddAlias, setShowAddAlias] = useState(false);
  const [waitMs, setWaitMs] = useState<number>(() => readTiming());
  const [calibrating, setCalibrating] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [newTerm, setNewTerm] = useState("");
  const [newCategory, setNewCategory] = useState<VocabularyItem["category"]>("medical");
  const [newNotes, setNewNotes] = useState("");
  const [showAddVocab, setShowAddVocab] = useState(false);
  const [notice, setNotice] = useState("");
  const hasVoice = Boolean(voiceToken());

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
    setVocab(deleteVocabularyItem(id));
    setNotice("Vocabulary term removed.");
    setTimeout(() => setNotice(""), 3000);
  };

  if (calibrating) {
    return (
      <>
        <Navigation activeRoute="/profile" />
        <main>
          <Calibration
            onApply={val => {
              handleSaveWait(val);
              setCalibrating(false);
            }}
            onExit={() => setCalibrating(false)}
          />
        </main>
        <Footer />
      </>
    );
  }

  return (
    <>
      <Navigation activeRoute="/profile" />
      <main>
        <div className="svara-page-header">
          <div>
            <div className="svara-kicker-row">
              <span className="svara-kicker-dot" aria-hidden="true" />
              <span className="font-mono svara-kicker-label">ADAPTIVE SETTINGS &amp; IDENTITY</span>
            </div>
            <h1>
              <ShinyText>Communication Profile</ShinyText>
            </h1>
            <p style={{ margin: 0, maxWidth: "40rem" }}>
              Your speech cadence tolerance, reversible phonetic alias lexicon, personalized vocabulary, and privacy guarantees.
            </p>
          </div>

          <button
            type="button"
            onClick={() => (onOpenOnboarding ? onOpenOnboarding() : setShowOnboarding(true))}
            className="svara-dot-pill-btn"
          >
            <span className="svara-dot-matrix" aria-hidden="true"><span /><span /><span /><span /></span>
            <span>Re-run guided tour</span>
          </button>
        </div>

        {notice && <p role="status" style={{ color: "var(--status-success)", fontWeight: 600 }}>{notice}</p>}

        <div className="svara-bento-grid">
          {/* 1. Speech Cadence Profile */}
          <SpotlightCard as="section" bento bracket style={{ gridColumn: "1 / -1" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: "0.5rem" }}>
              <h2>Speech Cadence &amp; Pause Tolerance</h2>
              <span
                className="font-mono svara-tabular-num"
                style={{
                  fontSize: "0.75rem",
                  fontWeight: 700,
                  background: "var(--ice-mint)",
                  color: "var(--emerald-deep)",
                  border: "1px solid var(--border-strong)",
                  padding: "0.28rem 0.78rem",
                  borderRadius: "9999px",
                }}
              >
                <DecryptedText text={`TOLERANCE: ${seconds(waitMs)}`} speed={25} maxIterations={4} />
              </span>
            </div>

            <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", lineHeight: 1.6 }}>
              Conventional voice systems cut off speech after 0.8 seconds of silence. SvaraBridge buffers pre-roll audio and continues listening through your natural pauses without truncating your sentences.
            </p>

            <div className="svara-bento-well" style={{ display: "grid", gap: "0.75rem", padding: "1rem", marginBottom: "1rem" }}>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.78rem", marginBottom: "0.3rem", color: "var(--text-muted)" }}>
                  <span>Conventional ASR cutoff</span>
                  <span className="font-mono svara-tabular-num">0.8 s</span>
                </div>
                <div style={{ height: "8px", borderRadius: "9999px", background: "rgba(0, 84, 83, 0.08)", overflow: "hidden" }}>
                  <div style={{ width: "20%", height: "100%", borderRadius: "9999px", background: "var(--coral)" }} />
                </div>
              </div>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.78rem", marginBottom: "0.3rem", color: "var(--emerald-deep)", fontWeight: 700 }}>
                  <span>SvaraBridge cadence guard</span>
                  <span className="font-mono svara-tabular-num">{seconds(waitMs)}</span>
                </div>
                <div style={{ height: "8px", borderRadius: "9999px", background: "rgba(22, 171, 169, 0.16)", overflow: "hidden" }}>
                  <div
                    style={{
                      width: `${waitMs === 0 ? 100 : Math.min(100, Math.max(20, Math.round((waitMs / 4000) * 100)))}%`,
                      height: "100%",
                      borderRadius: "9999px",
                      background: "linear-gradient(90deg, #005453 0%, #16ABA9 100%)",
                      transition: "width 240ms cubic-bezier(0.16, 1, 0.3, 1)",
                    }}
                  />
                </div>
              </div>
            </div>

            <div style={{ display: "grid", gap: "1rem" }}>
              <label>
                Pause before finishing a recording
                <select value={waitMs} onChange={e => handleSaveWait(Number(e.target.value))}>
                  {![0, 2500, DEFAULT_WAIT, 3500, 4000].includes(waitMs) && (
                    <option value={waitMs}>{seconds(waitMs)}</option>
                  )}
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
                    type="button"
                    className="primary"
                    data-scan
                    onClick={() => (onStartCalibration ? onStartCalibration() : setCalibrating(true))}
                  >
                    Find my pause time (3-phrase calibration)
                  </button>
                </Magnet>
                {waitMs !== DEFAULT_WAIT && (
                  <button type="button" data-scan onClick={() => handleSaveWait(DEFAULT_WAIT)}>
                    Reset pause preference
                  </button>
                )}
              </div>
            </div>
          </SpotlightCard>

          {/* 2. Personal Vocabulary */}
          <SpotlightCard as="section" bento bracket>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.65rem", flexWrap: "wrap", marginBottom: "0.5rem" }}>
              <h2 style={{ margin: 0 }}>Personal Vocabulary &amp; Contacts</h2>
              <button
                type="button"
                onClick={() => setShowAddVocab(!showAddVocab)}
                style={{ minHeight: "38px", padding: "0.38rem 0.85rem", fontSize: "0.84rem" }}
              >
                {showAddVocab ? "Cancel" : "+ Add term"}
              </button>
            </div>

            <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", lineHeight: 1.5, marginBottom: "1rem" }}>
              Names, clinic contacts, and medication terms anchored during private clarity assistance.
            </p>

            {showAddVocab && (
              <form onSubmit={handleAddVocab} className="svara-bento-well" style={{ marginBottom: "1rem", padding: "1rem" }}>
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

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "0.85rem" }}>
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
                <div key={item.id} className="svara-bento-well" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem" }}>
                  <div>
                    <span className="font-mono" style={{ fontSize: "0.66rem", fontWeight: 700, color: "var(--emerald-deep)", textTransform: "uppercase" }}>
                      {item.category}
                    </span>
                    <p style={{ margin: "0.15rem 0 0", fontWeight: 700, color: "var(--text-strong)" }}>
                      {item.term}
                    </p>
                    {item.notes && (
                      <p style={{ margin: "0.1rem 0 0", fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                        {item.notes}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    aria-label={`Delete ${item.term}`}
                    onClick={() => handleDeleteVocab(item.id)}
                    className="svara-icon-btn"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          </SpotlightCard>

          {/* 2b. Personal Phonetic Alias Lexicon */}
          <SpotlightCard as="section" bento bracket shineBorder>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.65rem", marginBottom: "0.5rem" }}>
              <div>
                <span className="font-mono" style={{ fontSize: "0.66rem", fontWeight: 700, color: "var(--teal-cyan)", textTransform: "uppercase", letterSpacing: "0.08em", display: "block" }}>
                  Voice Profile &amp; Pronunciation Map
                </span>
                <h2 style={{ marginBottom: 0 }}>Personal Phonetic Alias Lexicon</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowAddAlias(!showAddAlias)}
                style={{ minHeight: "38px", padding: "0.38rem 0.85rem", fontSize: "0.84rem" }}
              >
                {showAddAlias ? "Cancel" : "+ Add alias"}
              </button>
            </div>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", lineHeight: 1.5, marginBottom: "1rem" }}>
              Reversible, clinic-scoped pronunciation mappings for doctor and clinic names. Private review always displays the raw transcript alongside the mapped entity with one-tap undo.
            </p>
            {showAddAlias && (
              <form
                onSubmit={e => {
                  e.preventDefault();
                  if (!aliasEntity.trim() || !aliasVariant.trim()) return;
                  const scopeLabel = aliasScope === DEFAULT_CLINIC_SCOPE
                    ? "Doctor selection · Clinic appointments"
                    : "Pharmacy / General clinic";
                  setAliases(addAlias(aliasEntity, aliasVariant, aliasScope, scopeLabel));
                  setAliasEntity("");
                  setAliasVariant("");
                  setShowAddAlias(false);
                  setNotice("Phonetic alias saved.");
                  setTimeout(() => setNotice(""), 3000);
                }}
                className="svara-bento-well"
                style={{ marginBottom: "1rem", padding: "1rem" }}
              >
                <label>
                  Canonical Doctor / Entity Name
                  <input
                    type="text"
                    required
                    value={aliasEntity}
                    onChange={e => setAliasEntity(e.target.value)}
                    placeholder="e.g. Dr. Deshmukh"
                  />
                </label>
                <label>
                  Spoken Pronunciation / ASR Variant
                  <input
                    type="text"
                    required
                    value={aliasVariant}
                    onChange={e => setAliasVariant(e.target.value)}
                    placeholder="e.g. देसमुख or dishmukh"
                  />
                </label>
                <label>
                  Clinic Scope
                  <select value={aliasScope} onChange={e => setAliasScope(e.target.value)}>
                    <option value={DEFAULT_CLINIC_SCOPE}>Doctor selection · Clinic appointments</option>
                    <option value="pharmacy_only">Pharmacy / Prescription</option>
                    <option value="global">All clinic contexts</option>
                  </select>
                </label>
                <div className="actions">
                  <button type="submit" className="primary">Save alias</button>
                  <button type="button" onClick={() => setShowAddAlias(false)}>Cancel</button>
                </div>
              </form>
            )}
            <div style={{ display: "grid", gap: "0.6rem" }}>
              {aliases.map(alias => (
                <div
                  key={alias.id}
                  className="svara-bento-well"
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "0.4rem",
                    opacity: alias.enabled ? 1 : 0.6,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                    <span className="font-mono" style={{ fontSize: "0.66rem", fontWeight: 700, color: "var(--emerald-deep)", textTransform: "uppercase" }}>
                      {alias.scopeLabel}
                    </span>
                    <div style={{ display: "flex", gap: "0.35rem", alignItems: "center" }}>
                      <button
                        type="button"
                        onClick={() => setAliases(toggleAlias(alias.id))}
                        style={{
                          fontSize: "0.72rem",
                          minHeight: "30px",
                          padding: "0.2rem 0.6rem",
                          background: alias.enabled ? "var(--ice-mint)" : "var(--porcelain)",
                          color: alias.enabled ? "var(--emerald-deep)" : "var(--text-muted)",
                        }}
                      >
                        {alias.enabled ? "Enabled" : "Disabled"}
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${alias.canonicalEntity}`}
                        onClick={() => setAliases(deleteAlias(alias.id))}
                        className="svara-icon-btn"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                  <p style={{ margin: 0, fontWeight: 700, color: "var(--text-strong)" }}>
                    {alias.canonicalEntity}
                  </p>
                  <p className="font-mono" style={{ margin: 0, fontSize: "0.75rem", color: "var(--text-secondary)", overflowWrap: "anywhere" }}>
                    Variants: {alias.spokenVariants.join(", ")}
                  </p>
                </div>
              ))}
            </div>
          </SpotlightCard>

          {/* 3. Voice Identity Status */}
          <SpotlightCard as="section" bento bracket shineBorder>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: "0.5rem" }}>
              <h2>Voice Identity Status</h2>
              <span
                className="font-mono"
                style={{
                  fontSize: "0.72rem",
                  fontWeight: 700,
                  padding: "0.25rem 0.7rem",
                  borderRadius: "9999px",
                  background: hasVoice ? "var(--ice-mint)" : "var(--mist)",
                  color: hasVoice ? "var(--emerald-deep)" : "var(--text-secondary)",
                  border: "1px solid var(--border-strong)",
                }}
              >
                {hasVoice ? "● ENROLLED" : "○ NOT ENROLLED"}
              </span>
            </div>

            <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", lineHeight: 1.55 }}>
              {hasVoice
                ? "This browser holds the key to your voice profile on the app server. Outgoing clinic calls and messages can synthesize in your recognizable voice."
                : "No personal voice enrolled yet. Upload 1 to 3 recordings of your natural speech in Voice Studio to synthesize messages in your own voice."}
            </p>

            <div className="actions">
              <a className="button primary" href="/voice">
                {hasVoice ? "Open Voice Studio & preview" : "Enroll my voice in Voice Studio"}
              </a>
            </div>
          </SpotlightCard>

          {/* 4. Privacy & Autonomous Controls */}
          <SpotlightCard as="section" bento bracket style={{ gridColumn: "1 / -1" }}>
            <h2>Privacy &amp; Control Guarantees</h2>
            <ul style={{ listStyle: "none", display: "grid", gap: "0.75rem", margin: "0.75rem 0" }}>
              <li style={{ fontSize: "0.9rem", color: "var(--text-secondary)", display: "flex", gap: "0.55rem" }}>
                <span style={{ color: "var(--status-success)", fontWeight: 700 }}>✓</span>
                The clinic receives your message after you approve it. The app server processes speech and any requested assistance.
              </li>
              <li style={{ fontSize: "0.9rem", color: "var(--text-secondary)", display: "flex", gap: "0.55rem" }}>
                <span style={{ color: "var(--status-success)", fontWeight: 700 }}>✓</span>
                Raw reference recordings are processed temporarily in RAM and discarded after feature extraction.
              </li>
              <li style={{ fontSize: "0.9rem", color: "var(--text-secondary)", display: "flex", gap: "0.55rem" }}>
                <span style={{ color: "var(--status-success)", fontWeight: 700 }}>✓</span>
                Speech pause calibration audio is measured locally in WebAudio/Silero and immediately discarded.
              </li>
            </ul>

            <div className="actions" style={{ marginTop: "1.25rem", borderTop: "1px solid var(--border-subtle)", paddingTop: "1rem" }}>
              <button
                type="button"
                onClick={() => {
                  if (window.confirm("Reset vocabulary, saved phrases, aliases, and timing preferences to defaults? Your enrolled personal voice token will be kept.")) {
                    for (const key of PREF_STORAGE_KEYS) {
                      try { localStorage.removeItem(key); } catch {}
                    }
                    setWaitMs(DEFAULT_WAIT);
                    setProfile(readUserProfile());
                    setVocab(readVocabulary());
                    setAliases(readAliases());
                    setNotice("Local preferences reset to defaults (personal voice key preserved).");
                  }
                }}
                style={{
                  color: "var(--status-error)",
                  background: "var(--status-error-bg)",
                  border: "1px solid var(--status-error-border)",
                }}
              >
                Reset local data &amp; preferences
              </button>
            </div>
          </SpotlightCard>
        </div>
      </main>
      <Footer />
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
