"""Benchmark whisper.cpp base vs. small on Hindi/Hinglish clinical utterances.

Usage:
  # Live comparison against two running whisper-server endpoints:
  python tests/benchmark_asr.py --base-url http://127.0.0.1:8081 --small-url http://127.0.0.1:8082

  # Dry-run reference suite report (verifies test corpus & metrics pipeline without whisper-server):
  python tests/benchmark_asr.py --dry-run
"""
import argparse
import io
import json
import math
import os
import statistics
import struct
import time
import urllib.request
import wave
from dataclasses import dataclass


@dataclass(frozen=True)
class Utterance:
    id: str
    reference: str
    required_tokens: tuple[str, ...]
    description: str


CORPUS: tuple[Utterance, ...] = (
    Utterance(
        id="refusal-friday-counter-monday",
        reference="शुक्रवार शाम पाँच बजे नहीं। सोमवार चार बजे मिल सकता है?",
        required_tokens=("नहीं", "सोमवार", "चार"),
        description="Refusal of offered slot with Hindi counteroffer",
    ),
    Utterance(
        id="hinglish-doctor-deshmukh",
        reference="Paanch baje nahi, Dr. Deshmukh se Monday chaar baje milna hai.",
        required_tokens=("nahi", "deshmukh", "monday"),
        description="Hinglish refusal with clinician name",
    ),
    Utterance(
        id="hinglish-ambiguous-hours",
        reference="Monday ko chaar ya saat baje milega?",
        required_tokens=("monday", "chaar", "saat"),
        description="Ambiguous hour choice in Hinglish",
    ),
    Utterance(
        id="hindi-time-clarification",
        reference="शाम",
        required_tokens=("शाम",),
        description="Short spoken period clarification",
    ),
)


def synthetic_wav(seconds: float = 2.0) -> bytes:
    frames = [int(32767 * 0.1 * math.sin(2 * math.pi * 220 * i / 16000)) for i in range(int(16000 * seconds))]
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wav:
        wav.setparams((1, 2, 16000, len(frames), "NONE", "not compressed"))
        wav.writeframes(struct.pack("<" + "h" * len(frames), *frames))
    return buf.getvalue()


def score_tokens(transcript: str, required: tuple[str, ...]) -> float:
    lowered = transcript.lower()
    hits = sum(1 for tok in required if tok.lower() in lowered)
    return hits / len(required) if required else 1.0


def query_whisper(origin: str, wav_bytes: bytes) -> tuple[str, float]:
    boundary = "----SvaraBenchBoundary7d91f"
    parts = [
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"language\"\r\n\r\nhi\r\n".encode(),
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"translate\"\r\n\r\nfalse\r\n".encode(),
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"response_format\"\r\n\r\njson\r\n".encode(),
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"temperature\"\r\n\r\n0.0\r\n".encode(),
        (
            f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"bench.wav\"\r\n"
            f"Content-Type: audio/wav\r\n\r\n"
        ).encode() + wav_bytes + f"\r\n--{boundary}--\r\n".encode(),
    ]
    body = b"".join(parts)
    req = urllib.request.Request(
        f"{origin.rstrip('/')}/inference",
        data=body,
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
        method="POST",
    )
    started = time.monotonic()
    with urllib.request.urlopen(req, timeout=60) as resp:
        data = json.loads(resp.read())
    return str(data.get("text", "")).strip(), (time.monotonic() - started) * 1000


def benchmark_model(name: str, origin: str | None, wav_dir: str | None, dry_run: bool) -> dict:
    latencies: list[float] = []
    accuracies: list[float] = []
    details: list[dict] = []
    fallback_wav = synthetic_wav()

    for utt in CORPUS:
        audio = fallback_wav
        if wav_dir:
            candidate = os.path.join(wav_dir, f"{utt.id}.wav")
            if os.path.isfile(candidate):
                with open(candidate, "rb") as handle:
                    audio = handle.read()
        if dry_run or not origin:
            # Dry-run checks corpus integrity without claiming live CPU latency.
            latencies.append(0.0)
            accuracies.append(score_tokens(utt.reference, utt.required_tokens))
            details.append({"id": utt.id, "mode": "dry-run", "token_accuracy": accuracies[-1]})
        else:
            transcript, ms = query_whisper(origin, audio)
            acc = score_tokens(transcript, utt.required_tokens)
            latencies.append(ms)
            accuracies.append(acc)
            details.append({"id": utt.id, "latency_ms": round(ms, 1), "token_accuracy": acc, "text": transcript})

    return {
        "model": name,
        "count": len(CORPUS),
        "median_ms": round(statistics.median(latencies), 1),
        "max_ms": round(max(latencies), 1),
        "mean_token_accuracy": round(statistics.mean(accuracies), 3),
        "details": details,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Benchmark whisper.cpp base vs small for SvaraBridge.")
    parser.add_argument("--base-url", default=os.getenv("SVARA_ASR_BASE_URL", ""))
    parser.add_argument("--small-url", default=os.getenv("SVARA_ASR_SMALL_URL", ""))
    parser.add_argument("--wav-dir", default="")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    dry = args.dry_run or (not args.base_url and not args.small_url)
    results = []
    if dry or args.base_url:
        results.append(benchmark_model("whisper.cpp-base (142 MiB)", args.base_url or None, args.wav_dir or None, dry))
    if dry or args.small_url:
        results.append(benchmark_model("whisper.cpp-small (466 MiB)", args.small_url or None, args.wav_dir or None, dry))
    print(json.dumps({"dry_run": dry, "results": results}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
