import json
import os
import re
import time
from typing import Literal

import httpx
from pydantic import Field, StringConstraints
from typing import Annotated

from .protocol import Payload


class AssistRequest(Payload):
    mode: Literal["repair", "replies"]
    text: Annotated[str, StringConstraints(max_length=600)] = ""
    offer_display: Annotated[str, StringConstraints(max_length=160)] = ""
    clinic_scope: Annotated[str, StringConstraints(max_length=64)] = ""
    vocabulary: Annotated[list[Annotated[str, StringConstraints(max_length=80)]], Field(max_length=16)] = []


def _extract_json_object(raw: str) -> dict | None:
    text = raw.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text, flags=re.IGNORECASE | re.DOTALL).strip()
    start = text.find("{")
    end = text.rfind("}")
    if start < 0 or end <= start:
        return None
    try:
        parsed = json.loads(text[start : end + 1])
        return parsed if isinstance(parsed, dict) else None
    except json.JSONDecodeError:
        return None


def _heuristic_repair(text: str, vocabulary: list[str]) -> tuple[str, str]:
    cleaned = re.sub(r"\s+", " ", text).strip()
    # Collapse accidental immediate word stutters ("नहीं नहीं" or "चार चार") only when duplicated verbatim.
    cleaned = re.sub(r"\b(\S+)(?:\s+\1\b)+", r"\1", cleaned, flags=re.IGNORECASE)
    for term in vocabulary:
        parts = term.strip().split()
        if not parts:
            continue
        for token in parts:
            if len(token) >= 4:
                cleaned = re.sub(rf"\b{re.escape(token)}\b", token, cleaned, flags=re.IGNORECASE)
    if cleaned and cleaned[-1] not in "।.!?":
        cleaned += "।" if re.search(r"[\u0900-\u097f]", cleaned) else "."
    note = "Normalized spacing and punctuation locally without changing times or negations."
    return cleaned, note


def _deterministic_replies(offer_display: str) -> list[dict[str, str]]:
    slot_hint = f" ({offer_display})" if offer_display else ""
    return [
        {
            "label": "Confirm offered slot",
            "text": "हाँ, यह समय मेरे लिए बिल्कुल ठीक है।",
            "intent_hint": f"Accept{slot_hint}",
        },
        {
            "label": "Request morning slot",
            "text": "नहीं, यह समय ठीक नहीं है। क्या सुबह दस बजे मिल सकता है?",
            "intent_hint": "Counteroffer · morning",
        },
        {
            "label": "Request evening slot",
            "text": "नहीं, क्या सोमवार शाम चार बजे मिल सकता है?",
            "intent_hint": "Counteroffer · afternoon/evening",
        },
    ]


class Assist:
    def __init__(self) -> None:
        self.freellmapi_origin = os.environ.get("SVARA_FREELLMAPI_ORIGIN", "").rstrip("/")
        self.freellmapi_key = os.environ.get("SVARA_FREELLMAPI_KEY", "")
        self.freellmapi_model = os.environ.get("SVARA_FREELLMAPI_MODEL", "auto")
        self.ollama_origin = os.environ.get("SVARA_OLLAMA_ORIGIN", "").rstrip("/")
        self.ollama_model = os.environ.get("SVARA_OLLAMA_MODEL", "llama3.1:latest")

    async def health(self) -> tuple[str, str]:
        if self.freellmapi_origin and self.freellmapi_key:
            try:
                async with httpx.AsyncClient(timeout=0.8, trust_env=False) as client:
                    resp = await client.get(f"{self.freellmapi_origin}/readyz")
                    if resp.is_success:
                        return "ready", f"freellmapi ({self.freellmapi_model})"
            except httpx.HTTPError:
                pass
        if self.ollama_origin:
            try:
                async with httpx.AsyncClient(timeout=0.8, trust_env=False) as client:
                    resp = await client.get(f"{self.ollama_origin}/api/tags")
                    if resp.is_success:
                        return "ready", f"ollama ({self.ollama_model})"
            except httpx.HTTPError:
                pass
        return "offline-fallback", "deterministic-local"

    async def _chat(self, system: str, user: str) -> tuple[str, str] | None:
        messages = [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ]
        if self.freellmapi_origin and self.freellmapi_key:
            try:
                async with httpx.AsyncClient(timeout=12.0, trust_env=False) as client:
                    resp = await client.post(
                        f"{self.freellmapi_origin}/v1/chat/completions",
                        headers={"Authorization": f"Bearer {self.freellmapi_key}"},
                        json={
                            "model": self.freellmapi_model,
                            "messages": messages,
                            "temperature": 0.1,
                            "max_tokens": 260,
                        },
                    )
                    if resp.is_success:
                        data = resp.json()
                        content = data["choices"][0]["message"]["content"]
                        model_used = data.get("model", self.freellmapi_model)
                        if isinstance(content, str) and content.strip():
                            return content.strip(), f"freellmapi ({model_used})"
            except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError):
                pass

        if self.ollama_origin:
            try:
                async with httpx.AsyncClient(timeout=14.0, trust_env=False) as client:
                    resp = await client.post(
                        f"{self.ollama_origin}/api/chat",
                        json={
                            "model": self.ollama_model,
                            "messages": messages,
                            "stream": False,
                            "format": "json",
                            "options": {"temperature": 0.1},
                        },
                    )
                    if resp.is_success:
                        data = resp.json()
                        content = data.get("message", {}).get("content", "")
                        if isinstance(content, str) and content.strip():
                            return content.strip(), f"ollama ({self.ollama_model})"
            except (httpx.HTTPError, KeyError, TypeError, ValueError):
                pass
        return None

    async def run(self, body: AssistRequest) -> dict:
        started = time.monotonic()
        vocab_hint = ", ".join(body.vocabulary[:12]) if body.vocabulary else "none"
        scope_hint = body.clinic_scope or "clinic_appointments"

        if body.mode == "repair":
            source = body.text.strip()
            if not source:
                return {
                    "repaired": "",
                    "note": "Enter or dictate a message first to check clarity.",
                    "engine": "none",
                    "latency_ms": 0,
                }
            system = (
                "You assist an adult with dysarthria in an Indian clinic conversation. "
                "Clean up ASR typos, stuttering repetitions, and punctuation in the patient's Hindi/Hinglish draft. "
                "STRICT RULES: Preserve every negation (नहीं/nahi/no), every weekday, every number/time, and every doctor/clinic name verbatim in meaning. "
                "Never invent times or add unrequested facts. "
                "Respond ONLY with valid JSON: {\"repaired\": \"...\", \"note\": \"short English summary\"}."
            )
            user = (
                f"Context: {scope_hint}. Offer open: {body.offer_display or 'none'}. "
                f"Personal vocabulary anchors: {vocab_hint}. "
                f"Patient raw transcript: {source}"
            )
            llm = await self._chat(system, user)
            if llm:
                raw_reply, engine = llm
                parsed = _extract_json_object(raw_reply)
                if parsed and isinstance(parsed.get("repaired"), str) and parsed["repaired"].strip():
                    repaired = parsed["repaired"].strip()[:600]
                    note = str(parsed.get("note") or "Clarified privately via AI assist.").strip()[:200]
                    return {
                        "repaired": repaired,
                        "note": note,
                        "engine": engine,
                        "latency_ms": round((time.monotonic() - started) * 1000),
                    }
            repaired, note = _heuristic_repair(source, list(body.vocabulary))
            return {
                "repaired": repaired[:600],
                "note": note,
                "engine": "local-heuristic",
                "latency_ms": round((time.monotonic() - started) * 1000),
            }

        # mode == "replies"
        system = (
            "You suggest 3 brief, respectful patient replies in natural Hindi (Devanagari) for an Indian medical clinic conversation. "
            "If an appointment offer is open, include 1 acceptance, 1 polite counteroffer asking for a morning slot, and 1 counteroffer or clinician question. "
            "Respond ONLY with valid JSON: {\"replies\": [{\"label\": \"short English label\", \"text\": \"Hindi sentence\", \"intent_hint\": \"short hint\"}]}."
        )
        user = (
            f"Clinic context: {scope_hint}. Current offer: {body.offer_display or 'general inquiry'}. "
            f"Patient vocabulary: {vocab_hint}. Patient draft so far: {body.text.strip() or 'none'}."
        )
        llm = await self._chat(system, user)
        if llm:
            raw_reply, engine = llm
            parsed = _extract_json_object(raw_reply)
            items = parsed.get("replies") if parsed else None
            if isinstance(items, list):
                valid = []
                for item in items[:3]:
                    if isinstance(item, dict) and isinstance(item.get("text"), str) and item["text"].strip():
                        valid.append({
                            "label": str(item.get("label") or "Suggested reply").strip()[:48],
                            "text": item["text"].strip()[:240],
                            "intent_hint": str(item.get("intent_hint") or "Private draft").strip()[:64],
                        })
                if valid:
                    return {
                        "replies": valid,
                        "engine": engine,
                        "latency_ms": round((time.monotonic() - started) * 1000),
                    }
        return {
            "replies": _deterministic_replies(body.offer_display),
            "engine": "local-templates",
            "latency_ms": round((time.monotonic() - started) * 1000),
        }
