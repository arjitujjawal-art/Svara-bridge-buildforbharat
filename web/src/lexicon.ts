export interface PersonalAlias {
  id: string;
  spokenVariants: string[];
  canonicalEntity: string;
  clinicScope: string;
  scopeLabel: string;
  enabled: boolean;
  createdAt: string;
}

export type LexiconMatch = {
  aliasId: string;
  matchedSpan: string;
  canonicalEntity: string;
  method: "exact" | "phonetic";
  scopeLabel: string;
};

export type LexiconResult = {
  rawText: string;
  mappedText: string;
  applied: LexiconMatch[];
};

const ALIASES_KEY = "svara.user.aliases.v1";

export const DEFAULT_CLINIC_SCOPE = "doctor_selection";

export const INITIAL_ALIASES: PersonalAlias[] = [
  {
    id: "alias-deshmukh",
    canonicalEntity: "Dr. Deshmukh",
    clinicScope: DEFAULT_CLINIC_SCOPE,
    scopeLabel: "Doctor selection · Clinic appointments",
    spokenVariants: [
      "dr desmukh",
      "dr. desmukh",
      "desmukh",
      "dishmukh",
      "desh mukh",
      "देसमुख",
      "दिसमुख",
      "देशमुख",
      "डॉ देसमुख",
    ],
    enabled: true,
    createdAt: "2026-11-29",
  },
  {
    id: "alias-sharma",
    canonicalEntity: "Dr. Sharma",
    clinicScope: DEFAULT_CLINIC_SCOPE,
    scopeLabel: "Doctor selection · Clinic appointments",
    spokenVariants: ["sarma", "सरमा", "डॉ सरमा"],
    enabled: true,
    createdAt: "2026-11-29",
  },
  {
    id: "alias-apollo",
    canonicalEntity: "Apollo Clinic",
    clinicScope: DEFAULT_CLINIC_SCOPE,
    scopeLabel: "Doctor selection · Clinic appointments",
    spokenVariants: ["apolo", "apolo clinic", "अपोलो", "अप्पोलो"],
    enabled: true,
    createdAt: "2026-11-29",
  },
];

// Core Hindi/Hinglish scheduling words must never be rewritten by phonetic distance.
const RESERVED_WORDS = new Set([
  "सोमवार", "मंगलवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार", "रविवार",
  "somvar", "mangalvar", "budhvar", "guruvar", "shukravar", "shanivar", "ravivar",
  "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday",
  "नहीं", "नही", "nahi", "nahin", "हाँ", "हां", "haan", "lekin", "agar", "mil", "milega", "sakta",
  "सुबह", "दोपहर", "शाम", "रात", "subah", "dopahar", "shaam", "sham",
  "बजे", "baje", "एक", "दो", "तीन", "चार", "पाँच", "पांच", "छह", "सात", "आठ", "नौ", "दस", "ग्यारह", "बारह",
  "paanch", "panch", "chaar", "char", "saat", "aath", "gyarah", "barah",
  "doctor", "dr", "clinic", "dard", "dawa", "medicine", "appointment",
  "hai", "hain", "ho", "hoon", "tha", "thi", "the", "ko", "se", "ka", "ki", "ke", "me", "mein", "par", "pe",
  "milna", "baat", "karni", "karna", "chahiye", "please", "kripaya",
  "हैं", "है", "हूँ", "को", "से", "का", "की", "के", "में", "पर", "मिलना", "बात", "करनी", "चाहिए", "कृपया",
]);

export function extractAliasCandidateTokens(rawText: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of rawText.trim().split(/\s+/u)) {
    const clean = part.replace(/^[।.,!?]+|[।.,!?]+$/gu, "");
    const norm = normalizeSpan(clean);
    if (!clean || [...clean].length < 3 || RESERVED_WORDS.has(norm) || /^\d+$/.test(norm)) continue;
    if (!seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

export function replaceTokenInText(text: string, spokenToken: string, canonicalEntity: string): string {
  const parts = text.split(/(\s+)/);
  const targetNorm = normalizeSpan(spokenToken);
  return parts
    .map(part => {
      if (!part || /^\s+$/.test(part)) return part;
      const punct = part.match(/[।.,!?]+$/u)?.[0] ?? "";
      const core = part.slice(0, part.length - punct.length);
      return normalizeSpan(core) === targetNorm ? `${canonicalEntity}${punct}` : part;
    })
    .join("");
}

const DEVANAGARI_MAP: Record<string, string> = {
  "क": "k", "ख": "k", "ग": "g", "घ": "g", "ङ": "n",
  "च": "c", "छ": "c", "ज": "j", "झ": "j", "ञ": "n",
  "ट": "t", "ठ": "t", "ड": "d", "ढ": "d", "ण": "n",
  "त": "t", "थ": "t", "द": "d", "ध": "d", "न": "n",
  "प": "p", "फ": "p", "ब": "b", "भ": "b", "म": "m",
  "य": "y", "र": "r", "ल": "l", "व": "v",
  "श": "s", "ष": "s", "स": "s", "ह": "h",
  "क़": "k", "ख़": "k", "ग़": "g", "ज़": "j", "ड़": "d", "ढ़": "d", "फ़": "p",
  "ं": "n", "ँ": "n",
  "अ": "a", "आ": "a", "इ": "i", "ई": "i", "उ": "u", "ऊ": "u", "ए": "e", "ऐ": "e", "ओ": "o", "औ": "o",
};

const MATRA_STRIP = /[\u093e-\u094d\u0901-\u0903\u093c]/g;

export function normalizeSpan(text: string): string {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[।.,!?]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function phoneticKey(text: string): string {
  const clean = normalizeSpan(text).replace(MATRA_STRIP, "");
  let latin = "";
  for (const ch of clean) {
    if (DEVANAGARI_MAP[ch]) latin += DEVANAGARI_MAP[ch];
    else if (/[a-z]/.test(ch)) latin += ch;
  }
  const folded = latin
    .replace(/ph/g, "p")
    .replace(/bh/g, "b")
    .replace(/dh/g, "d")
    .replace(/th/g, "t")
    .replace(/kh/g, "k")
    .replace(/gh/g, "g")
    .replace(/sh/g, "s")
    .replace(/ch/g, "c")
    .replace(/zh/g, "j")
    .replace(/w/g, "v")
    .replace(/q/g, "k")
    .replace(/z/g, "j")
    .replace(/x/g, "ks")
    .replace(/([a-z])\1+/g, "$1");
  // Drop internal vowels after the first character to build a compact consonant skeleton.
  if (!folded) return "";
  return folded[0] + folded.slice(1).replace(/[aeiouh]/g, "");
}

function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = i - 1;
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[b.length];
}

function stripDoctorPrefix(text: string): string {
  return text.replace(/^(?:dr\.?|doctor|डॉ\.?|डॉक्टर)\s+/iu, "").trim();
}

const DOCTOR_PREFIX = /^(?:dr\.?|doctor|डॉ\.?|डॉक्टर)$/iu;

function matchAlias(
  span: string,
  aliases: readonly PersonalAlias[],
  scope: string,
): { alias: PersonalAlias; method: "exact" | "phonetic" } | null {
  const normalized = normalizeSpan(span);
  if (!normalized || RESERVED_WORDS.has(normalized)) return null;
  const tokens = normalized.split(" ");
  if (tokens.every(tok => RESERVED_WORDS.has(tok))) return null;
  // Never absorb any reserved grammar/preposition word (except leading doctor title) into a multi-word span.
  if (tokens.length > 1 && tokens.some((tok, idx) => RESERVED_WORDS.has(tok) && !(idx === 0 && DOCTOR_PREFIX.test(tok)))) {
    return null;
  }

  for (const alias of aliases) {
    if (!alias.enabled) continue;
    if (alias.clinicScope !== scope && alias.clinicScope !== "global") continue;
    const variants = alias.spokenVariants.map(normalizeSpan);
    if (variants.includes(normalized)) {
      return { alias, method: "exact" };
    }
  }

  const coreSpan = stripDoctorPrefix(normalized);
  if (RESERVED_WORDS.has(coreSpan)) return null;
  const key = phoneticKey(coreSpan);
  if (key.length < 4) return null;

  for (const alias of aliases) {
    if (!alias.enabled) continue;
    if (alias.clinicScope !== scope && alias.clinicScope !== "global") continue;
    // Skip phonetic rewrite if text already matches the canonical entity name verbatim.
    if (normalizeSpan(stripDoctorPrefix(alias.canonicalEntity)) === coreSpan) continue;
    const candidates = [
      stripDoctorPrefix(normalizeSpan(alias.canonicalEntity)),
      ...alias.spokenVariants.map(v => stripDoctorPrefix(normalizeSpan(v))),
    ];
    for (const candidate of candidates) {
      const targetKey = phoneticKey(candidate);
      if (targetKey.length < 4) continue;
      if (key === targetKey || (key.length >= 5 && key[0] === targetKey[0] && editDistance(key, targetKey) <= 1)) {
        return { alias, method: "phonetic" };
      }
    }
  }
  return null;
}

export function applyLexicon(
  rawText: string,
  aliases: readonly PersonalAlias[],
  scope: string = DEFAULT_CLINIC_SCOPE,
): LexiconResult {
  if (!rawText.trim() || !aliases.length) {
    return { rawText, mappedText: rawText, applied: [] };
  }
  // Tokenize alternating non-space tokens and whitespace so punctuation and spacing stay intact.
  const parts = rawText.split(/(\s+)/);
  const wordIndices: number[] = [];
  for (let i = 0; i < parts.length; i++) {
    if (parts[i] && !/^\s+$/.test(parts[i])) wordIndices.push(i);
  }

  const out: string[] = [];
  const applied: LexiconMatch[] = [];
  let cursor = 0;
  let w = 0;

  while (w < wordIndices.length) {
    const idx = wordIndices[w];
    while (cursor < idx) out.push(parts[cursor++]);

    let matched: { spanLen: number; hit: { alias: PersonalAlias; method: "exact" | "phonetic" }; rawSpan: string } | null = null;

    if (w + 1 < wordIndices.length) {
      const nextIdx = wordIndices[w + 1];
      const twoWordSpan = parts.slice(idx, nextIdx + 1).join("");
      const hit = matchAlias(twoWordSpan, aliases, scope);
      if (hit) {
        matched = { spanLen: 2, hit, rawSpan: twoWordSpan };
      }
    }

    if (!matched) {
      const oneWordSpan = parts[idx];
      const hit = matchAlias(oneWordSpan, aliases, scope);
      if (hit) {
        matched = { spanLen: 1, hit, rawSpan: oneWordSpan };
      }
    }

    if (matched) {
      const lastPart = matched.spanLen === 2 ? parts[wordIndices[w + 1]] : parts[idx];
      const trailingPunct = lastPart.match(/[।.,!?]+$/u)?.[0] ?? "";
      const cleanRaw = matched.rawSpan.slice(0, matched.rawSpan.length - trailingPunct.length);
      out.push(`${matched.hit.alias.canonicalEntity}${trailingPunct}`);
      applied.push({
        aliasId: matched.hit.alias.id,
        matchedSpan: cleanRaw,
        canonicalEntity: matched.hit.alias.canonicalEntity,
        method: matched.hit.method,
        scopeLabel: matched.hit.alias.scopeLabel,
      });
      cursor = (matched.spanLen === 2 ? wordIndices[w + 1] : idx) + 1;
      w += matched.spanLen;
    } else {
      out.push(parts[idx]);
      cursor = idx + 1;
      w += 1;
    }
  }
  while (cursor < parts.length) out.push(parts[cursor++]);

  return { rawText, mappedText: out.join(""), applied };
}

export function readAliases(): PersonalAlias[] {
  if (typeof localStorage === "undefined") return INITIAL_ALIASES;
  try {
    const raw = localStorage.getItem(ALIASES_KEY);
    if (!raw) {
      localStorage.setItem(ALIASES_KEY, JSON.stringify(INITIAL_ALIASES));
      return INITIAL_ALIASES;
    }
    return JSON.parse(raw) as PersonalAlias[];
  } catch {
    return INITIAL_ALIASES;
  }
}

export function saveAliases(aliases: PersonalAlias[]): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(ALIASES_KEY, JSON.stringify(aliases));
  } catch {
    // Graceful fallback when storage is disabled
  }
}

export function addAlias(
  canonicalEntity: string,
  spokenVariant: string,
  clinicScope: string = DEFAULT_CLINIC_SCOPE,
  scopeLabel = "Doctor selection · Clinic appointments",
): PersonalAlias[] {
  const current = readAliases();
  const cleanEntity = canonicalEntity.trim();
  const cleanVariant = spokenVariant.trim();
  const existing = current.find(
    item => item.clinicScope === clinicScope && normalizeSpan(item.canonicalEntity) === normalizeSpan(cleanEntity),
  );
  let updated: PersonalAlias[];
  if (existing) {
    const variants = existing.spokenVariants.includes(cleanVariant)
      ? existing.spokenVariants
      : [...existing.spokenVariants, cleanVariant];
    updated = current.map(item => (item.id === existing.id ? { ...item, spokenVariants: variants, enabled: true } : item));
  } else {
    const created: PersonalAlias = {
      id: `alias_${Date.now()}`,
      canonicalEntity: cleanEntity,
      spokenVariants: cleanVariant ? [cleanVariant] : [normalizeSpan(cleanEntity)],
      clinicScope,
      scopeLabel,
      enabled: true,
      createdAt: new Date().toISOString().split("T")[0],
    };
    updated = [created, ...current];
  }
  saveAliases(updated);
  return updated;
}

export function toggleAlias(id: string): PersonalAlias[] {
  const updated = readAliases().map(item => (item.id === id ? { ...item, enabled: !item.enabled } : item));
  saveAliases(updated);
  return updated;
}

export function deleteAlias(id: string): PersonalAlias[] {
  const updated = readAliases().filter(item => item.id !== id);
  saveAliases(updated);
  return updated;
}
