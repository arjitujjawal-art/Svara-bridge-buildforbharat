export interface UserProfile {
  name: string;
  preferredLanguage: "hi" | "en" | "hinglish";
  communicationMode: "voice" | "text" | "dual";
  voicePreference: "personal" | "standard";
  onboarded: boolean;
}

export interface VocabularyItem {
  id: string;
  term: string;
  category: "medical" | "contact" | "phrase";
  notes?: string;
  dateAdded: string;
}

export interface SavedPhrase {
  id: string;
  text: string;
  category: "Everyday" | "Healthcare" | "Assistance" | "Questions" | "Personal";
  translation?: string;
  favorite: boolean;
}

const PROFILE_KEY = "svara.user.profile.v1";
const VOCAB_KEY = "svara.user.vocab.v1";
const PHRASES_KEY = "svara.user.phrases.v1";

export const DEFAULT_PROFILE: UserProfile = {
  name: "Patient",
  preferredLanguage: "hi",
  communicationMode: "voice",
  voicePreference: "personal",
  onboarded: false,
};

export const INITIAL_VOCABULARY: VocabularyItem[] = [
  { id: "v1", term: "Sharma doctor", category: "contact", notes: "Primary neurologist at clinic", dateAdded: "2026-11-28" },
  { id: "v2", term: "BP ki dawa", category: "medical", notes: "Amlodipine daily prescription", dateAdded: "2026-11-28" },
  { id: "v3", term: "Apollo clinic", category: "contact", notes: "Local healthcare provider", dateAdded: "2026-11-28" },
  { id: "v4", term: "Ghar bhej dijiye", category: "phrase", notes: "Home pharmacy delivery instruction", dateAdded: "2026-11-28" },
];

export const INITIAL_PHRASES: SavedPhrase[] = [
  {
    id: "p1",
    text: "कृपया मुझे थोड़ा समय दीजिए।",
    translation: "Please give me a moment.",
    category: "Everyday",
    favorite: true,
  },
  {
    id: "p2",
    text: "मैं समझ गया, क्या आप दोहरा सकते हैं?",
    translation: "I understand. Could you repeat that?",
    category: "Everyday",
    favorite: true,
  },
  {
    id: "p3",
    text: "हाँ, बिल्कुल ठीक है।",
    translation: "Yes, that works perfectly.",
    category: "Everyday",
    favorite: false,
  },
  {
    id: "p4",
    text: "नहीं, धन्यवाद।",
    translation: "No, thank you.",
    category: "Everyday",
    favorite: false,
  },
  {
    id: "p5",
    text: "BP ki dawa ghar bhej dijiye.",
    translation: "Please deliver blood pressure medicine to home.",
    category: "Healthcare",
    favorite: true,
  },
  {
    id: "p6",
    text: "Sharma doctor se follow-up appointment chahiye.",
    translation: "Need a follow-up appointment with Dr. Sharma.",
    category: "Healthcare",
    favorite: true,
  },
  {
    id: "p7",
    text: "कृपया समय दोबारा बताइए।",
    translation: "Please repeat the offered appointment time.",
    category: "Healthcare",
    favorite: true,
  },
  {
    id: "p8",
    text: "मुझे सहायता की आवश्यकता है।",
    translation: "I need assistance.",
    category: "Assistance",
    favorite: true,
  },
  {
    id: "p9",
    text: "कृपया थोड़ा धीरे बोलिए।",
    translation: "Please speak a little slower.",
    category: "Assistance",
    favorite: false,
  },
  {
    id: "p10",
    text: "मैं अभी बोल नहीं पा रहा हूँ, कृपया टेक्स्ट पढ़ें।",
    translation: "I prefer communicating through text right now.",
    category: "Assistance",
    favorite: false,
  },
  {
    id: "p11",
    text: "और कोई समय उपलब्ध है क्या?",
    translation: "Is another slot or time available?",
    category: "Questions",
    favorite: true,
  },
  {
    id: "p12",
    text: "दवा लेने का सही समय क्या है?",
    translation: "What is the correct schedule to take this medicine?",
    category: "Questions",
    favorite: false,
  },
];

export function readUserProfile(): UserProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return DEFAULT_PROFILE;
    return { ...DEFAULT_PROFILE, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PROFILE;
  }
}

export function saveUserProfile(profile: Partial<UserProfile>): UserProfile {
  const current = readUserProfile();
  const updated = { ...current, ...profile };
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(updated));
  } catch {
    // Graceful fallback
  }
  return updated;
}

export function readVocabulary(): VocabularyItem[] {
  try {
    const raw = localStorage.getItem(VOCAB_KEY);
    if (!raw) {
      localStorage.setItem(VOCAB_KEY, JSON.stringify(INITIAL_VOCABULARY));
      return INITIAL_VOCABULARY;
    }
    return JSON.parse(raw);
  } catch {
    return INITIAL_VOCABULARY;
  }
}

export function saveVocabulary(items: VocabularyItem[]): void {
  try {
    localStorage.setItem(VOCAB_KEY, JSON.stringify(items));
  } catch {
    // Graceful fallback
  }
}

export function addVocabularyItem(term: string, category: VocabularyItem["category"], notes?: string): VocabularyItem[] {
  const current = readVocabulary();
  const newItem: VocabularyItem = {
    id: "v_" + Date.now(),
    term: term.trim(),
    category,
    notes,
    dateAdded: new Date().toISOString().split("T")[0],
  };
  const updated = [newItem, ...current];
  saveVocabulary(updated);
  return updated;
}

export function deleteVocabularyItem(id: string): VocabularyItem[] {
  const current = readVocabulary();
  const updated = current.filter(item => item.id !== id);
  saveVocabulary(updated);
  return updated;
}

export function readSavedPhrases(): SavedPhrase[] {
  try {
    const raw = localStorage.getItem(PHRASES_KEY);
    if (!raw) {
      localStorage.setItem(PHRASES_KEY, JSON.stringify(INITIAL_PHRASES));
      return INITIAL_PHRASES;
    }
    return JSON.parse(raw);
  } catch {
    return INITIAL_PHRASES;
  }
}

export function saveSavedPhrases(phrases: SavedPhrase[]): void {
  try {
    localStorage.setItem(PHRASES_KEY, JSON.stringify(phrases));
  } catch {
    // Graceful fallback
  }
}

export function addSavedPhrase(text: string, category: SavedPhrase["category"], translation?: string): SavedPhrase[] {
  const current = readSavedPhrases();
  const newPhrase: SavedPhrase = {
    id: "p_" + Date.now(),
    text: text.trim(),
    category,
    translation,
    favorite: false,
  };
  const updated = [newPhrase, ...current];
  saveSavedPhrases(updated);
  return updated;
}

export function togglePhraseFavorite(id: string): SavedPhrase[] {
  const current = readSavedPhrases();
  const updated = current.map(p => (p.id === id ? { ...p, favorite: !p.favorite } : p));
  saveSavedPhrases(updated);
  return updated;
}

export function deleteSavedPhrase(id: string): SavedPhrase[] {
  const current = readSavedPhrases();
  const updated = current.filter(p => p.id !== id);
  saveSavedPhrases(updated);
  return updated;
}
