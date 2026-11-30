import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyLexicon,
  DEFAULT_CLINIC_SCOPE,
  extractAliasCandidateTokens,
  INITIAL_ALIASES,
  phoneticKey,
  replaceTokenInText,
} from "../src/lexicon.ts";

test("maps atypical Devanagari and Hinglish pronunciations of Dr. Deshmukh", () => {
  for (const raw of [
    "Monday ko देसमुख se milna hai.",
    "Dr. dishmukh se appointment chahiye",
    "देशमुख के पास चार बजे मिल सकता है?",
    "desh mukh se baat karni hai",
  ]) {
    const result = applyLexicon(raw, INITIAL_ALIASES, DEFAULT_CLINIC_SCOPE);
    assert.match(result.mappedText, /Dr\. Deshmukh/, raw);
    assert.equal(result.rawText, raw);
    assert.equal(result.applied[0]?.canonicalEntity, "Dr. Deshmukh");
  }
});

test("enforces clinic scope and preserves unrelated scheduling phrases verbatim", () => {
  const unrelated = "शुक्रवार शाम पाँच बजे नहीं। सोमवार चार बजे मिल सकता है?";
  const kept = applyLexicon(unrelated, INITIAL_ALIASES, DEFAULT_CLINIC_SCOPE);
  assert.equal(kept.mappedText, unrelated);
  assert.equal(kept.applied.length, 0);

  // Surrounding prepositions like "ko" and already-well-formed "doctor Sharma" stay intact
  const surrounded = applyLexicon("Monday ko देसमुख se milna hai.", INITIAL_ALIASES, DEFAULT_CLINIC_SCOPE);
  assert.equal(surrounded.mappedText, "Monday ko Dr. Deshmukh se milna hai.");
  const conditional = "Haan, lekin Monday ko agar doctor Sharma hain";
  assert.equal(applyLexicon(conditional, INITIAL_ALIASES, DEFAULT_CLINIC_SCOPE).mappedText, conditional);

  // Different clinic scope must not trigger doctor_selection aliases
  const outOfScope = applyLexicon("desmukh se milna hai", INITIAL_ALIASES, "pharmacy_only");
  assert.equal(outOfScope.mappedText, "desmukh se milna hai");
  assert.equal(outOfScope.applied.length, 0);
});

test("phonetic skeleton aligns Devanagari and Latin variants", () => {
  assert.equal(phoneticKey("देसमुख"), phoneticKey("deshmukh"));
  assert.equal(phoneticKey("शर्मा"), phoneticKey("sharma"));
});

test("extractAliasCandidateTokens ignores Hindi/Hinglish auxiliary words and replaces in-place", () => {
  const raw = "Monday ko desmukh se milna hai.";
  const candidates = extractAliasCandidateTokens(raw);
  assert.deepEqual(candidates, ["desmukh"]);
  assert.equal(replaceTokenInText(raw, "desmukh", "Dr. Deshmukh"), "Monday ko Dr. Deshmukh se milna hai.");
});
