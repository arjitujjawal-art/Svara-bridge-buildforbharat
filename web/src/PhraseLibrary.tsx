import React, { useState } from "react";
import {
  SavedPhrase,
  readSavedPhrases,
  addSavedPhrase,
  togglePhraseFavorite,
  deleteSavedPhrase,
} from "./profile";
import { SpotlightCard } from "./SpotlightCard";
import { Magnet } from "./Magnet";
import { ShinyText } from "./ShinyText";
import { DecryptedText } from "./DecryptedText";
import { Navigation } from "./Navigation";

interface PhraseLibraryProps {
  onSelectPhrase?: (text: string) => void;
  standalone?: boolean;
}

export const PhraseLibrary: React.FC<PhraseLibraryProps> = ({
  onSelectPhrase,
  standalone = true,
}) => {
  const [phrases, setPhrases] = useState<SavedPhrase[]>(() => readSavedPhrases());
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string>("All");
  const [newText, setNewText] = useState("");
  const [newCategory, setNewCategory] = useState<SavedPhrase["category"]>("Everyday");
  const [newTranslation, setNewTranslation] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  const categories = ["All", "Favorites", "Everyday", "Healthcare", "Assistance", "Questions", "Personal"];

  const filtered = phrases.filter((phrase) => {
    const matchesSearch =
      phrase.text.toLowerCase().includes(search.toLowerCase()) ||
      (phrase.translation && phrase.translation.toLowerCase().includes(search.toLowerCase()));
    if (!matchesSearch) return false;
    if (category === "All") return true;
    if (category === "Favorites") return phrase.favorite;
    return phrase.category === category;
  });

  const handleSpeak = (phrase: SavedPhrase) => {
    setSpeakingId(phrase.id);
    try {
      if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(phrase.text);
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

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newText.trim()) return;
    const updated = addSavedPhrase(newText, newCategory, newTranslation.trim() || undefined);
    setPhrases(updated);
    setNewText("");
    setNewTranslation("");
    setShowAdd(false);
    setNotice("New phrase added.");
    setTimeout(() => setNotice(""), 3000);
  };

  const handleToggleFavorite = (id: string) => {
    const updated = togglePhraseFavorite(id);
    setPhrases(updated);
  };

  const handleDelete = (id: string) => {
    const updated = deleteSavedPhrase(id);
    setPhrases(updated);
    setNotice("Phrase removed.");
    setTimeout(() => setNotice(""), 3000);
  };

  const content = (
    <main>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "1rem", marginBottom: "1.5rem" }}>
        <div>
          <p className="font-editorial" style={{ fontSize: "1.4rem", fontStyle: "italic", color: "var(--text-secondary)", margin: 0 }}>
            Quick communication library
          </p>
          <h1 style={{ margin: "0.25rem 0 0" }}>
            <ShinyText speed={5}>Saved Phrases</ShinyText>
          </h1>
          <p style={{ color: "var(--text-muted)", fontSize: "0.88rem", margin: "0.25rem 0 0" }}>
            Tap any phrase to speak it aloud, insert into a conversation, or use with a single switch.
          </p>
        </div>

        <Magnet>
          <button
            className="primary"
            onClick={() => setShowAdd(!showAdd)}
            style={{ minHeight: "44px" }}
          >
            {showAdd ? "Close form" : "+ Add phrase"}
          </button>
        </Magnet>
      </div>

      {notice && <p role="status" style={{ color: "var(--status-success)", fontWeight: 500 }}>{notice}</p>}

      {/* Add Custom Phrase Form */}
      {showAdd && (
        <SpotlightCard
          spotlightColor="rgba(255, 255, 255, 0.12)"
          style={{
            background: "var(--surface-elevated)",
            border: "1px solid var(--border-strong)",
            borderRadius: "18px",
            padding: "1.5rem",
            marginBottom: "1.5rem",
          }}
        >
          <h2 style={{ fontSize: "1.2rem", margin: "0 0 1rem" }}>Create a personal phrase</h2>
          <form onSubmit={handleAdd} style={{ display: "grid", gap: "1rem" }}>
            <label>
              Phrase in Hindi, Hinglish, or English
              <input
                type="text"
                required
                value={newText}
                onChange={e => setNewText(e.target.value)}
                placeholder="उदा. मुझे थोड़ा पानी चाहिए।"
              />
            </label>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "1rem" }}>
              <label>
                Category
                <select
                  value={newCategory}
                  onChange={e => setNewCategory(e.target.value as any)}
                >
                  <option value="Everyday">Everyday</option>
                  <option value="Healthcare">Healthcare</option>
                  <option value="Assistance">Assistance</option>
                  <option value="Questions">Questions</option>
                  <option value="Personal">Personal</option>
                </select>
              </label>

              <label>
                Meaning / Translation (optional)
                <input
                  type="text"
                  value={newTranslation}
                  onChange={e => setNewTranslation(e.target.value)}
                  placeholder="e.g. I need some water."
                />
              </label>
            </div>

            <div className="actions" style={{ marginTop: "0.5rem" }}>
              <Magnet>
                <button type="submit" className="primary">Save to library</button>
              </Magnet>
              <button type="button" onClick={() => setShowAdd(false)}>Cancel</button>
            </div>
          </form>
        </SpotlightCard>
      )}

      {/* Search & Category Filter Bar */}
      <div style={{ display: "grid", gap: "1rem", marginBottom: "1.5rem" }}>
        <input
          type="search"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search phrases or English translations…"
          aria-label="Search phrases"
        />

        <div style={{ display: "flex", gap: "0.5rem", overflowX: "auto", paddingBottom: "0.25rem" }}>
          {categories.map(cat => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={category === cat ? "primary" : ""}
              style={{
                fontSize: "0.8rem",
                padding: "0.4rem 0.9rem",
                borderRadius: "9999px",
                whiteSpace: "nowrap",
                border: category === cat ? "1px solid var(--pure-white)" : "1px solid var(--border-subtle)",
              }}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Phrases Grid */}
      <div style={{ display: "grid", gap: "0.85rem" }}>
        {filtered.length === 0 ? (
          <p style={{ color: "var(--text-muted)", textAlign: "center", padding: "2rem 0" }}>
            No phrases found in this category.
          </p>
        ) : (
          filtered.map(phrase => (
            <SpotlightCard
              key={phrase.id}
              spotlightColor="rgba(255, 255, 255, 0.09)"
              style={{
                background: "var(--surface-base)",
                border: "1px solid var(--border-subtle)",
                borderRadius: "16px",
                padding: "1.15rem 1.25rem",
                display: "flex",
                flexDirection: "column",
                gap: "0.5rem",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "1rem" }}>
                <div>
                  <span className="font-mono" style={{ fontSize: "0.68rem", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                    {phrase.category}
                  </span>
                  <p lang="hi" style={{ fontSize: "1.15rem", fontWeight: 600, color: "var(--pure-white)", margin: "0.25rem 0 0" }}>
                    {phrase.text}
                  </p>
                  {phrase.translation && (
                    <p style={{ fontSize: "0.85rem", color: "var(--text-secondary)", margin: "0.2rem 0 0" }}>
                      {phrase.translation}
                    </p>
                  )}
                </div>

                <button
                  onClick={() => handleToggleFavorite(phrase.id)}
                  aria-label={phrase.favorite ? "Unmark favorite" : "Mark favorite"}
                  style={{
                    background: "transparent",
                    border: "none",
                    color: phrase.favorite ? "var(--status-warning)" : "var(--text-muted)",
                    fontSize: "1.2rem",
                    cursor: "pointer",
                    padding: "0.2rem",
                  }}
                >
                  {phrase.favorite ? "★" : "☆"}
                </button>
              </div>

              <div className="actions" style={{ marginTop: "0.5rem", justifyContent: "flex-start" }}>
                <Magnet>
                  <button
                    className="primary"
                    data-scan
                    onClick={() => handleSpeak(phrase)}
                    style={{ fontSize: "0.85rem", padding: "0.5rem 1rem" }}
                  >
                    {speakingId === phrase.id ? "Speaking aloud…" : "🔊 Speak aloud"}
                  </button>
                </Magnet>

                {onSelectPhrase ? (
                  <button
                    data-scan
                    onClick={() => onSelectPhrase(phrase.text)}
                    style={{ fontSize: "0.85rem", padding: "0.5rem 1rem" }}
                  >
                    Insert in message
                  </button>
                ) : (
                  <button
                    data-scan
                    onClick={() => {
                      void navigator.clipboard?.writeText(phrase.text);
                      setNotice("Copied to clipboard.");
                      setTimeout(() => setNotice(""), 2000);
                    }}
                    style={{ fontSize: "0.85rem", padding: "0.5rem 1rem" }}
                  >
                    Copy text
                  </button>
                )}

                <button
                  onClick={() => handleDelete(phrase.id)}
                  style={{
                    background: "transparent",
                    border: "none",
                    color: "var(--text-muted)",
                    fontSize: "0.8rem",
                    marginLeft: "auto",
                    cursor: "pointer",
                  }}
                >
                  Delete
                </button>
              </div>
            </SpotlightCard>
          ))
        )}
      </div>
    </main>
  );

  if (!standalone) return content;

  return (
    <>
      <Navigation activeRoute="/phrases" />
      {content}
    </>
  );
};
