import React, { useEffect, useState } from "react";
import { speakQuickText } from "./audio";
import { PlaybackGate } from "./playbackGate";
import { Navigation } from "./Navigation";
import { Footer } from "./Footer";
import { SpotlightCard } from "./SpotlightCard";
import { Magnet } from "./Magnet";
import { ShinyText } from "./ShinyText";

interface DeckPhrase {
  id: string;
  category: "Home" | "Transit" | "Family";
  hindi: string;
  english: string;
  icon: string;
}

const DEFAULT_DECK_PHRASES: DeckPhrase[] = [
  { id: "d-h1", category: "Home", hindi: "कृपया मुझे एक गिलास पानी दीजिए।", english: "Please give me a glass of water.", icon: "💧" },
  { id: "d-h2", category: "Home", hindi: "मुझे भूख लगी है, खाना तैयार है क्या?", english: "I am hungry, is food ready?", icon: "🍲" },
  { id: "d-h3", category: "Home", hindi: "कृपया थोड़ी अदरक वाली चाय बना दीजिए।", english: "Please make some ginger tea.", icon: "☕" },
  { id: "d-h4", category: "Home", hindi: "मुझे वॉशरूम जाना है, कृपया सहारा दीजिए।", english: "I need to go to the washroom, please assist.", icon: "🚻" },
  { id: "d-h5", category: "Home", hindi: "पंखा या एसी थोड़ा कम कर दीजिए, ठंड लग रही है।", english: "Lower the fan or AC, feeling cold.", icon: "❄️" },
  { id: "d-h6", category: "Home", hindi: "मैं थक गया हूँ, थोड़ी देर आराम करना चाहता हूँ।", english: "I am tired and want to rest for a while.", icon: "🛌" },

  { id: "d-t1", category: "Transit", hindi: "भैया, नज़दीकी मेट्रो स्टेशन चलिए।", english: "Please drive to the nearest metro station.", icon: "🚖" },
  { id: "d-t2", category: "Transit", hindi: "कितने पैसे हुए? कृपया यूपीआई क्यूआर कोड दिखाइए।", english: "How much? Please show the UPI QR code.", icon: "💳" },
  { id: "d-t3", category: "Transit", hindi: "गाड़ी थोड़ी धीरे चलाइए, मुझे झटका लग रहा है।", english: "Please drive slowly, feeling jolts.", icon: "🛑" },
  { id: "d-t4", category: "Transit", hindi: "केमिस्ट भैया, यह बीपी की दवा रिपीट कर दीजिए।", english: "Chemist, please refill this BP medication.", icon: "💊" },
  { id: "d-t5", category: "Transit", hindi: "कृपया थोड़ा रुकिए, मुझे बोलने में समय लगता है।", english: "Wait a moment, I take time to speak.", icon: "⏳" },
  { id: "d-t6", category: "Transit", hindi: "सामान गाड़ी की डिग्गी में रख दीजिए।", english: "Please place the bags in the trunk.", icon: "📦" },

  { id: "d-f1", category: "Family", hindi: "मेरी दवाई का समय हो गया है, कृपया दवा दीजिए।", english: "It is time for my medication, please give it.", icon: "⏰" },
  { id: "d-f2", category: "Family", hindi: "कृपया डॉक्टर शर्मा को एक बार फ़ोन लगा दीजिए।", english: "Please call Dr. Sharma once.", icon: "📞" },
  { id: "d-f3", category: "Family", hindi: "आज मुझे कल से काफ़ी बेहतर महसूस हो रहा है।", english: "I feel much better today than yesterday.", icon: "✨" },
  { id: "d-f4", category: "Family", hindi: "मुझे थोड़ी देर शांति से आराम करने दीजिए।", english: "Please let me rest quietly for a while.", icon: "🌿" },
  { id: "d-f5", category: "Family", hindi: "कृपया पास आकर बैठिए, मुझे बात करनी है।", english: "Please come sit close, I want to talk.", icon: "🤝" },
  { id: "d-f6", category: "Family", hindi: "घर पर सब कुशल-मंगल है ना?", english: "Is everyone at home doing well?", icon: "🏡" },
];

const BODY_PARTS = [
  { id: "head", label: "Head · सिर", hi: "सिर", en: "head" },
  { id: "chest", label: "Chest · सीना", hi: "सीने", en: "chest" },
  { id: "stomach", label: "Stomach · पेट", hi: "पेट", en: "stomach" },
  { id: "back", label: "Back · कमर", hi: "कमर", en: "back" },
  { id: "throat", label: "Throat · गला", hi: "गले", en: "throat" },
  { id: "joints", label: "Legs/Joints · पैर", hi: "पैरों और जोड़ों", en: "legs and joints" },
];

const SENSATIONS = [
  { id: "ache", label: "Dull ache · हल्का दर्द", hi: "लगातार दर्द", en: "persistent ache" },
  { id: "sharp", label: "Sharp · तेज़ चुभन", hi: "तेज़ चुभने वाला दर्द", en: "sharp pain" },
  { id: "burn", label: "Burning · जलन", hi: "जलन", en: "burning sensation" },
  { id: "heavy", label: "Pressure · भारीपन", hi: "भारीपन और दबाव", en: "heaviness and pressure" },
];

export const DecksView: React.FC = () => {
  const [gate] = useState(() => new PlaybackGate());
  const [activeTab, setActiveTab] = useState<"All" | "Pain" | "Home" | "Transit" | "Family">("All");
  const [search, setSearch] = useState("");
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [errorNotice, setErrorNotice] = useState("");

  const [bodyPart, setBodyPart] = useState(BODY_PARTS[0]);
  const [severity, setSeverity] = useState<number>(3);
  const [sensation, setSensation] = useState(SENSATIONS[0]);

  useEffect(() => () => gate.dispose(), [gate]);

  const severityHi =
    severity >= 4 ? "बहुत ज़्यादा" : severity === 3 ? "मध्यम" : "हल्का";
  const generatedPainSentence = `मेरे ${bodyPart.hi} में ${severityHi} ${sensation.hi} महसूस हो रहा है (तीव्रता ${severity}/5)।`;
  const generatedPainEnglish = `I am experiencing ${severity >= 4 ? "severe" : severity === 3 ? "moderate" : "mild"} ${sensation.en} in my ${bodyPart.en} (Intensity ${severity}/5).`;

  const speakText = async (id: string, text: string) => {
    setErrorNotice("");
    setSpeakingId(id);
    try {
      await speakQuickText(text, { gate });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        setErrorNotice(error instanceof Error ? error.message : "Speech playback failed.");
      }
    } finally {
      setSpeakingId(current => (current === id ? null : current));
    }
  };

  const copyText = (text: string) => {
    void navigator.clipboard?.writeText(text).then(() => {
      setNotice("Copied Hindi phrase to clipboard.");
      setTimeout(() => setNotice(""), 2500);
    }).catch(() => setErrorNotice("Clipboard access unavailable."));
  };

  const filtered = DEFAULT_DECK_PHRASES.filter(item => {
    if (activeTab !== "All" && activeTab !== "Pain" && item.category !== activeTab) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return item.hindi.toLowerCase().includes(q) || item.english.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <>
      <Navigation activeRoute="/decks" />
      <main>
        <div className="svara-page-header">
          <div>
            <div className="svara-kicker-row">
              <span className="svara-kicker-dot" aria-hidden="true" />
              <span className="font-mono svara-kicker-label">DAILY INDEPENDENCE DECKS</span>
            </div>
            <h1>
              <ShinyText>Situation Decks</ShinyText>
            </h1>
            <p style={{ margin: 0, maxWidth: "40rem" }}>
              Two-tap symptom communication and everyday Hindi phrases for home, transit, pharmacy, and caregiver support.
            </p>
          </div>
          <a href="/sos" className="svara-coral-nav-cta" data-scan>
            <span className="svara-kicker-dot" aria-hidden="true" />
            <span>Open Nightstand SOS</span>
          </a>
        </div>

        {notice && <p role="status" style={{ color: "var(--status-success)", fontWeight: 600 }}>{notice}</p>}
        {errorNotice && <p role="alert">{errorNotice}</p>}

        <div style={{ display: "grid", gap: "0.9rem" }}>
          <input
            type="search"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search everyday situations (e.g. water, metro, doctor, medicine)…"
            aria-label="Search decks"
          />

          <div className="svara-segmented">
            {(["All", "Pain", "Home", "Transit", "Family"] as const).map(tab => (
              <button
                key={tab}
                type="button"
                data-scan
                aria-pressed={activeTab === tab}
                onClick={() => setActiveTab(tab)}
                className={`svara-segmented-tab ${activeTab === tab ? "is-active" : ""}`.trim()}
              >
                {tab === "Pain" ? "Pain & Symptoms" : tab}
              </button>
            ))}
          </div>
        </div>

        {(activeTab === "All" || activeTab === "Pain") && (
          <SpotlightCard as="section" className="svara-mint-band" bracket shineBorder>
            <div className="svara-kicker-row">
              <span className="svara-kicker-dot" aria-hidden="true" />
              <span className="font-mono svara-kicker-label" style={{ color: "var(--emerald-deep)" }}>
                2-TAP SYMPTOM COMPOSER
              </span>
            </div>
            <h2 className="font-editorial" style={{ fontSize: "1.65rem", marginBottom: "0.75rem" }}>
              Describe pain or discomfort clearly
            </h2>

            <div style={{ display: "grid", gap: "1rem" }}>
              <div>
                <span className="font-mono" style={{ fontSize: "0.72rem", fontWeight: 700, color: "var(--emerald-deep)", display: "block", marginBottom: "0.4rem" }}>
                  1. LOCATION
                </span>
                <div className="svara-chip-grid">
                  {BODY_PARTS.map(part => (
                    <button
                      key={part.id}
                      type="button"
                      data-scan
                      onClick={() => setBodyPart(part)}
                      className={bodyPart.id === part.id ? "primary" : ""}
                      style={{ minHeight: "42px", padding: "0.45rem 0.85rem", fontSize: "0.84rem" }}
                    >
                      {part.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="font-mono" style={{ fontSize: "0.72rem", fontWeight: 700, color: "var(--emerald-deep)", display: "block", marginBottom: "0.4rem" }}>
                  2. INTENSITY (1–5) &amp; SENSATION
                </span>
                <div className="svara-chip-grid" style={{ marginBottom: "0.6rem" }}>
                  {[1, 2, 3, 4, 5].map(val => (
                    <button
                      key={val}
                      type="button"
                      data-scan
                      onClick={() => setSeverity(val)}
                      className={severity === val ? "primary" : ""}
                      style={{ minHeight: "42px", minWidth: "48px", padding: "0.4rem 0.75rem" }}
                    >
                      {val}
                    </button>
                  ))}
                </div>
                <div className="svara-chip-grid">
                  {SENSATIONS.map(item => (
                    <button
                      key={item.id}
                      type="button"
                      data-scan
                      onClick={() => setSensation(item)}
                      className={sensation.id === item.id ? "primary" : ""}
                      style={{ minHeight: "42px", padding: "0.45rem 0.85rem", fontSize: "0.84rem" }}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sentence" style={{ margin: "0.25rem 0" }}>
                <p lang="hi" style={{ margin: 0, fontSize: "1.2rem", fontWeight: 700, color: "var(--emerald-deep)" }}>
                  {generatedPainSentence}
                </p>
                <p style={{ margin: "0.3rem 0 0", fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                  {generatedPainEnglish}
                </p>
              </div>

              <div className="svara-card-action-row">
                <Magnet>
                  <button
                    type="button"
                    className="primary"
                    data-scan
                    onClick={() => void speakText("symptom-gen", generatedPainSentence)}
                  >
                    {speakingId === "symptom-gen" ? "Speaking aloud…" : "Speak to Doctor / Family"}
                  </button>
                </Magnet>
                <button type="button" data-scan onClick={() => copyText(generatedPainSentence)}>
                  Copy sentence
                </button>
              </div>
            </div>
          </SpotlightCard>
        )}

        {activeTab !== "Pain" && (
          <section>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "0.9rem" }}>
              <h2 style={{ margin: 0 }}>Quick Communication Tiles</h2>
              <span className="font-mono" style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                {filtered.length} tiles
              </span>
            </div>

            <div className="svara-bento-grid">
              {filtered.map(phrase => {
                const isSpeaking = speakingId === phrase.id;
                return (
                  <SpotlightCard key={phrase.id} as="article" bento bracket style={{ height: "100%" }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", height: "100%" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <span className="font-mono" style={{ fontSize: "0.68rem", fontWeight: 700, color: "var(--emerald-deep)", background: "var(--mist)", padding: "0.2rem 0.6rem", borderRadius: "9999px" }}>
                          {phrase.category}
                        </span>
                        <span style={{ fontSize: "1.3rem", lineHeight: 1 }} aria-hidden="true">{phrase.icon}</span>
                      </div>

                      <div className="svara-bento-well" style={{ padding: "0.85rem 1rem" }}>
                        <p lang="hi" style={{ margin: 0, fontSize: "1.02rem", fontWeight: 700, color: "var(--text-strong)" }}>
                          {phrase.hindi}
                        </p>
                        <p style={{ margin: "0.28rem 0 0", fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                          {phrase.english}
                        </p>
                      </div>

                      <div className="svara-card-action-row" style={{ marginTop: "auto" }}>
                        <button
                          type="button"
                          className="primary"
                          data-scan
                          onClick={() => void speakText(phrase.id, phrase.hindi)}
                          style={{ minHeight: "42px", padding: "0.42rem 0.9rem", fontSize: "0.84rem" }}
                        >
                          {isSpeaking ? "Speaking…" : "Speak"}
                        </button>
                        <button
                          type="button"
                          data-scan
                          onClick={() => copyText(phrase.hindi)}
                          style={{ minHeight: "42px", padding: "0.42rem 0.9rem", fontSize: "0.84rem" }}
                        >
                          Copy
                        </button>
                      </div>
                    </div>
                  </SpotlightCard>
                );
              })}
            </div>
          </section>
        )}
      </main>
      <Footer />
    </>
  );
};
