import React, { useState } from "react";
import { Navigation } from "./Navigation";
import { SpotlightCard } from "./SpotlightCard";
import { Magnet } from "./Magnet";
import { ShinyText } from "./ShinyText";
import { DecryptedText } from "./DecryptedText";

interface DeckPhrase {
  id: string;
  category: "Home" | "Medical" | "Transit" | "Family";
  hindi: string;
  english: string;
  icon: string;
}

const DEFAULT_DECK_PHRASES: DeckPhrase[] = [
  // Home & Essentials
  { id: "d-h1", category: "Home", hindi: "कृपया मुझे एक गिलास पानी दीजिए।", english: "Please give me a glass of water.", icon: "💧" },
  { id: "d-h2", category: "Home", hindi: "मुझे भूख लगी है, खाना तैयार है क्या?", english: "I am hungry, is food ready?", icon: "🍲" },
  { id: "d-h3", category: "Home", hindi: "कृपया थोड़ा सा अदरक वाली चाय बना दीजिए।", english: "Please make some ginger tea.", icon: "☕" },
  { id: "d-h4", category: "Home", hindi: "मुझे वॉशरूम जाना है, सहारा दीजिए।", english: "I need to go to the washroom, please assist.", icon: "🚻" },
  { id: "d-h5", category: "Home", hindi: "पंखा या एसी थोड़ा कम कर दीजिए, ठंड लग रही है।", english: "Lower the fan/AC, feeling cold.", icon: "❄️" },
  { id: "d-h6", category: "Home", hindi: "मैं थक गया हूँ, थोड़ी देर सोना चाहता हूँ।", english: "I am tired, want to rest for a while.", icon: "🛌" },

  // Transit & Market (Auto, Shop, Chemist)
  { id: "d-t1", category: "Transit", hindi: "भैया, नज़दीकी मेट्रो स्टेशन चलिए।", english: "Brother, please go to the nearest metro station.", icon: "🚖" },
  { id: "d-t2", category: "Transit", hindi: "कितने पैसे हुए? ऑनलाइन पेमेंट का क्यूआर कोड दिखाइए।", english: "How much? Please show the UPI QR code.", icon: "💳" },
  { id: "d-t3", category: "Transit", hindi: "गाड़ी थोड़ी धीरे चलाइए, मुझे झटका लग रहा है।", english: "Please drive slowly, feeling jerks.", icon: "🛑" },
  { id: "d-t4", category: "Transit", hindi: "केमिस्ट भैया, यह बीपी की दवा रिपीट कर दीजिए।", english: "Chemist, please refill this BP medication.", icon: "💊" },
  { id: "d-t5", category: "Transit", hindi: "भैया थोड़ा रुकिए, मुझे बोलने में समय लगता है।", english: "Wait a moment, I take time to speak.", icon: "⏳" },
  { id: "d-t6", category: "Transit", hindi: "सामान गाड़ी की डिग्गी में रख दीजिए।", english: "Please place the bags in the boot/trunk.", icon: "📦" },

  // Caregiver & Family
  { id: "d-f1", category: "Family", hindi: "मेरी दवाई का समय हो गया है, कृपया दवा दीजिए।", english: "It's time for my medication, please give it.", icon: "⏰" },
  { id: "d-f2", category: "Family", hindi: "कृपया डॉ. शर्मा को एक बार फ़ोन लगा दीजिए।", english: "Please call Dr. Sharma once.", icon: "📞" },
  { id: "d-f3", category: "Family", hindi: "आज मुझे कल से काफ़ी बेहतर महसूस हो रहा है।", english: "I feel much better today than yesterday.", icon: "✨" },
  { id: "d-f4", category: "Family", hindi: "मुझे थोड़ी देर शांति से अकेले रहने दीजिए।", english: "Please let me stay in quiet alone for a while.", icon: "🌿" },
  { id: "d-f5", category: "Family", hindi: "कृपया पास आकर बैठिए, मुझे बात करनी है।", english: "Please come sit close, I want to talk.", icon: "🤝" },
  { id: "d-f6", category: "Family", hindi: "घर पर सब कुशल-मंगल है ना?", english: "Is everyone at home doing well?", icon: "🏡" },
];

export const DecksView: React.FC = () => {
  const [phrases, setPhrases] = useState<DeckPhrase[]>(DEFAULT_DECK_PHRASES);
  const [activeTab, setActiveTab] = useState<"All" | "Pain" | "Home" | "Transit" | "Family">("All");
  const [search, setSearch] = useState("");
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  // Interactive Pain Visualizer State
  const [selectedBodyPart, setSelectedBodyPart] = useState<string>("सिर (Head)");
  const [painLevel, setPainLevel] = useState<number>(3);
  const [painType, setPainType] = useState<string>("तेज़ चुभन (Sharp)");

  const bodyParts = [
    { label: "सिर (Head)", hi: "सिर", en: "head" },
    { label: "सीना (Chest)", hi: "सीने", en: "chest" },
    { label: "पेट (Stomach)", hi: "पेट", en: "stomach" },
    { label: "कमर (Back)", hi: "कमर", en: "back" },
    { label: "पैर (Leg)", hi: "पैर", en: "leg" },
    { label: "गला (Throat)", hi: "गले", en: "throat" },
  ];

  const painTypes = [
    { label: "चुभन (Sharp)", hi: "चुभन वाला" },
    { label: "मीठा दर्द (Dull ache)", hi: "हल्का धीमा" },
    { label: "भारीपन (Throbbing)", hi: "भारीपन वाला" },
    { label: "जलन (Burning)", hi: "जलन वाला" },
  ];

  const generatedPainSentence = `मेरे ${bodyParts.find(b => b.label === selectedBodyPart)?.hi || "शरीर"} में ${painTypes.find(t => t.label === painType)?.hi || ""} दर्द हो रहा है (तीव्रता: ${painLevel}/5)।`;
  const generatedPainEnglish = `Experiencing ${painType.split(" ")[1]?.replace("(", "").replace(")", "") || "pain"} in my ${bodyParts.find(b => b.label === selectedBodyPart)?.en || "body"} (Severity: ${painLevel}/5).`;

  const speakText = (id: string, text: string) => {
    setSpeakingId(id);
    try {
      if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = "hi-IN";
        utterance.rate = 0.9;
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

  const copyText = (text: string) => {
    void navigator.clipboard?.writeText(text);
    setNotice("Copied to clipboard.");
    setTimeout(() => setNotice(""), 3000);
  };

  const filtered = phrases.filter(p => {
    const matchesSearch = p.hindi.toLowerCase().includes(search.toLowerCase()) || p.english.toLowerCase().includes(search.toLowerCase());
    if (!matchesSearch) return false;
    if (activeTab === "All" || activeTab === "Pain") return true;
    return p.category === activeTab;
  });

  return (
    <>
      <Navigation activeRoute="/decks" />
      <main style={{ maxWidth: "46rem", margin: "0 auto", paddingBottom: "6rem" }}>
        {/* Header */}
        <div style={{ marginBottom: "1.25rem" }}>
          <p className="font-editorial" style={{ fontSize: "1.35rem", fontStyle: "italic", color: "var(--text-secondary)", margin: 0 }}>
            Everyday Life Situation Decks
          </p>
          <h1 style={{ margin: "0.25rem 0 0" }}>
            <ShinyText speed={5}>Daily Situation Decks</ShinyText>
          </h1>
          <p style={{ color: "var(--text-muted)", fontSize: "0.88rem", margin: "0.25rem 0 0" }}>
            High-contrast, 1-tap tiles for instant talking at home, with auto drivers, chemists, and symptoms.
          </p>
        </div>

        {notice && <p role="status" style={{ color: "var(--status-success)", fontWeight: 500 }}>{notice}</p>}

        {/* Tab Switcher */}
        <div
          style={{
            display: "flex",
            gap: "0.4rem",
            overflowX: "auto",
            paddingBottom: "0.5rem",
            marginBottom: "1.25rem",
          }}
        >
          {(["All", "Pain", "Home", "Transit", "Family"] as const).map(tab => (
            <button
              key={tab}
              type="button"
              data-scan
              onClick={() => setActiveTab(tab)}
              style={{
                padding: "0.45rem 1rem",
                borderRadius: "20px",
                fontSize: "0.85rem",
                fontWeight: 600,
                background: activeTab === tab ? "var(--pure-white)" : "var(--surface-base)",
                color: activeTab === tab ? "var(--pure-black)" : "var(--text-secondary)",
                border: "1px solid var(--border-subtle)",
                cursor: "pointer",
                whiteSpace: "nowrap",
                transition: "all 0.15s ease",
              }}
            >
              {tab === "Pain" ? "🩺 Pain & Symptoms" : tab === "Home" ? "🏡 Home" : tab === "Transit" ? "🚖 Auto & Chemist" : tab === "Family" ? "🤝 Family" : "✦ All Decks"}
            </button>
          ))}
        </div>

        {/* 1. Interactive Pain & Symptom Scale Builder (Visible on All or Pain tab) */}
        {(activeTab === "All" || activeTab === "Pain") && (
          <SpotlightCard
            as="section"
            spotlightColor="rgba(229, 115, 115, 0.12)"
            style={{
              background: "var(--surface-base)",
              border: "1px solid rgba(229, 115, 115, 0.3)",
              borderRadius: "24px",
              padding: "1.5rem",
              marginBottom: "1.75rem",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
              <h2 style={{ fontSize: "1.1rem", margin: 0, display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <span>🩺</span>
                <span>Pain & Symptoms Communicator</span>
              </h2>
              <span className="font-mono" style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>
                INTERACTIVE SCALE
              </span>
            </div>
            <p style={{ color: "var(--text-muted)", fontSize: "0.82rem", margin: "0 0 1rem" }}>
              Quickly express what hurts, where, and how intensely without having to spell or type.
            </p>

            {/* Body Part Selection */}
            <div style={{ marginBottom: "1rem" }}>
              <label style={{ fontSize: "0.82rem", color: "var(--text-secondary)", display: "block", marginBottom: "0.4rem" }}>
                Where does it hurt?
              </label>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
                {bodyParts.map(part => (
                  <button
                    key={part.label}
                    type="button"
                    onClick={() => setSelectedBodyPart(part.label)}
                    style={{
                      padding: "0.35rem 0.75rem",
                      borderRadius: "14px",
                      fontSize: "0.82rem",
                      background: selectedBodyPart === part.label ? "var(--surface-highlight)" : "transparent",
                      color: selectedBodyPart === part.label ? "var(--pure-white)" : "var(--text-muted)",
                      border: `1px solid ${selectedBodyPart === part.label ? "var(--pure-white)" : "var(--border-subtle)"}`,
                      cursor: "pointer",
                    }}
                  >
                    {part.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Pain Severity Level (1 - 5) */}
            <div style={{ marginBottom: "1rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.4rem" }}>
                <span style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                  Pain Severity Scale: <strong>{painLevel} / 5</strong>
                </span>
                <span style={{ fontSize: "0.78rem", color: painLevel >= 4 ? "var(--status-error)" : "var(--status-warning)", fontWeight: 600 }}>
                  {painLevel === 1 ? "Mild" : painLevel === 2 ? "Moderate" : painLevel === 3 ? "Uncomfortable" : painLevel === 4 ? "Severe" : "Very Severe"}
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={5}
                step={1}
                value={painLevel}
                onChange={e => setPainLevel(Number(e.target.value))}
                style={{ width: "100%", accentColor: painLevel >= 4 ? "var(--status-error)" : "var(--pure-white)", cursor: "pointer" }}
              />
            </div>

            {/* Pain Sensation Type */}
            <div style={{ marginBottom: "1.25rem" }}>
              <label style={{ fontSize: "0.82rem", color: "var(--text-secondary)", display: "block", marginBottom: "0.4rem" }}>
                Type of sensation:
              </label>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
                {painTypes.map(t => (
                  <button
                    key={t.label}
                    type="button"
                    onClick={() => setPainType(t.label)}
                    style={{
                      padding: "0.35rem 0.75rem",
                      borderRadius: "14px",
                      fontSize: "0.82rem",
                      background: painType === t.label ? "var(--surface-highlight)" : "transparent",
                      color: painType === t.label ? "var(--pure-white)" : "var(--text-muted)",
                      border: `1px solid ${painType === t.label ? "var(--pure-white)" : "var(--border-subtle)"}`,
                      cursor: "pointer",
                    }}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Generated Symptom Card */}
            <div
              style={{
                background: "rgba(0, 0, 0, 0.4)",
                border: "1px solid var(--border-subtle)",
                borderRadius: "16px",
                padding: "1rem",
                display: "flex",
                flexDirection: "column",
                gap: "0.75rem",
              }}
            >
              <div>
                <p lang="hi" style={{ margin: 0, fontSize: "1.05rem", fontWeight: 600, color: "var(--pure-white)" }}>
                  {generatedPainSentence}
                </p>
                <p style={{ margin: "0.25rem 0 0", fontSize: "0.82rem", color: "var(--text-muted)" }}>
                  {generatedPainEnglish}
                </p>
              </div>

              <div className="actions" style={{ justifyContent: "flex-start", margin: 0 }}>
                <Magnet>
                  <button
                    type="button"
                    className="primary"
                    data-scan
                    onClick={() => speakText("symptom-gen", generatedPainSentence)}
                    style={{ fontSize: "0.85rem", padding: "0.45rem 1rem" }}
                  >
                    {speakingId === "symptom-gen" ? "Speaking aloud…" : "🔊 Speak to Doctor/Family"}
                  </button>
                </Magnet>
                <button
                  type="button"
                  data-scan
                  onClick={() => copyText(generatedPainSentence)}
                  style={{ fontSize: "0.85rem", padding: "0.45rem 1rem" }}
                >
                  Copy sentence
                </button>
              </div>
            </div>
          </SpotlightCard>
        )}

        {/* 2. Situation Tile Grid */}
        <section>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "0.75rem" }}>
            <h2 style={{ fontSize: "1.1rem", margin: 0 }}>
              <ShinyText speed={5}>Quick Communication Tiles</ShinyText>
            </h2>
            <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
              {filtered.length} tiles
            </span>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
              gap: "0.75rem",
            }}
          >
            {filtered.map(phrase => {
              const isSpeaking = speakingId === phrase.id;
              return (
                <SpotlightCard
                  key={phrase.id}
                  as="article"
                  spotlightColor="rgba(255, 255, 255, 0.08)"
                  style={{
                    background: "var(--surface-base)",
                    border: "1px solid var(--border-subtle)",
                    borderRadius: "18px",
                    padding: "1rem",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    gap: "0.75rem",
                  }}
                >
                  <div style={{ display: "flex", gap: "0.75rem", alignItems: "flex-start" }}>
                    <span style={{ fontSize: "1.4rem", lineHeight: 1 }}>{phrase.icon}</span>
                    <div>
                      <p lang="hi" style={{ margin: 0, fontSize: "0.95rem", fontWeight: 600, color: "var(--pure-white)" }}>
                        {phrase.hindi}
                      </p>
                      <p style={{ margin: "0.2rem 0 0", fontSize: "0.78rem", color: "var(--text-muted)" }}>
                        {phrase.english}
                      </p>
                    </div>
                  </div>

                  <div className="actions" style={{ justifyContent: "flex-start", margin: 0 }}>
                    <Magnet>
                      <button
                        type="button"
                        data-scan
                        onClick={() => speakText(phrase.id, phrase.hindi)}
                        style={{
                          fontSize: "0.8rem",
                          padding: "0.35rem 0.85rem",
                          borderRadius: "10px",
                          background: isSpeaking ? "var(--status-success)" : "var(--surface-highlight)",
                          color: "var(--pure-white)",
                          border: "1px solid var(--border-subtle)",
                          cursor: "pointer",
                        }}
                      >
                        {isSpeaking ? "Speaking…" : "🔊 Speak"}
                      </button>
                    </Magnet>
                    <button
                      type="button"
                      data-scan
                      onClick={() => copyText(phrase.hindi)}
                      style={{
                        fontSize: "0.8rem",
                        padding: "0.35rem 0.85rem",
                        borderRadius: "10px",
                        background: "transparent",
                        color: "var(--text-muted)",
                        border: "1px solid var(--border-subtle)",
                        cursor: "pointer",
                      }}
                    >
                      Copy
                    </button>
                  </div>
                </SpotlightCard>
              );
            })}
          </div>
        </section>
      </main>
    </>
  );
};
