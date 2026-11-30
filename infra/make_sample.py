import asyncio
import io
import shutil
import struct
import subprocess
import tempfile
import wave
from pathlib import Path

PARTS = ("शुक्रवार शाम पाँच बजे नहीं।", "सोमवार चार बजे मिल सकता है?")


def trim_silence(pcm: bytes, threshold: int = 320, pad_frames: int = 800) -> bytes:
    count = len(pcm) // 2
    if not count:
        return pcm
    samples = struct.unpack(f"<{count}h", pcm[: count * 2])
    first = next((i for i, v in enumerate(samples) if abs(v) >= threshold), 0)
    last = count - 1 - next((i for i, v in enumerate(reversed(samples)) if abs(v) >= threshold), 0)
    if last <= first:
        return pcm
    start = max(0, first - pad_frames)
    end = min(count, last + 1 + pad_frames)
    trimmed = pcm[start * 2 : end * 2]
    return trimmed + (b"\0" if len(trimmed) % 2 else b"")


async def synth_edge(parts: tuple[str, ...]) -> list[bytes]:
    import av  # type: ignore
    import edge_tts  # type: ignore

    out: list[bytes] = []
    for text in parts:
        comm = edge_tts.Communicate(text, voice="hi-IN-SwaraNeural")
        mp3_buf = io.BytesIO()
        async for chunk in comm.stream():
            if chunk.get("type") == "audio":
                mp3_buf.write(chunk["data"])
        mp3_buf.seek(0)
        container = av.open(mp3_buf)
        resampler = av.AudioResampler(format="s16", layout="mono", rate=16000)
        pcm = bytearray()
        for frame in container.decode(audio=0):
            for resampled in resampler.resample(frame):
                pcm.extend(resampled.to_ndarray().tobytes())
        out.append(trim_silence(bytes(pcm)))
    return out


def synth_espeak(parts: tuple[str, ...]) -> list[bytes]:
    frames: list[bytes] = []
    with tempfile.TemporaryDirectory() as path:
        for index, text in enumerate(parts):
            file = Path(path) / f"{index}.wav"
            subprocess.run(["espeak-ng", "-v", "hi", "-s", "145", "-w", file, text], check=True)
            pcm = subprocess.check_output(
                ["ffmpeg", "-loglevel", "error", "-i", file, "-ar", "16000", "-ac", "1",
                 "-c:a", "pcm_s16le", "-f", "s16le", "-"],
            )
            # Remove eSpeak's trailing padding before inserting a known 1.5 s gap.
            pcm = pcm.rstrip(b"\0")
            if len(pcm) % 2:
                pcm += b"\0"
            frames.append(pcm)
    return frames


def main() -> None:
    if shutil.which("espeak-ng") and shutil.which("ffmpeg"):
        frames = synth_espeak(PARTS)
    else:
        frames = asyncio.run(synth_edge(PARTS))

    out_path = Path("assets/sample.wav")
    if not out_path.parent.exists() and (Path(__file__).resolve().parent.parent / "assets").is_dir():
        out_path = Path(__file__).resolve().parent.parent / "assets" / "sample.wav"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    # 0.30s leading pad, exact 1.50s internal pause (48,000 bytes = 24,000 samples), 0.20s tail.
    lead = b"\0" * (16000 * 2 * 3 // 10)
    gap = b"\0" * 48000
    tail = b"\0" * (16000 * 2 * 2 // 10)
    with wave.open(str(out_path), "wb") as target:
        target.setparams((1, 2, 16000, 0, "NONE", "not compressed"))
        target.writeframes(lead + gap.join(frames) + tail)


if __name__ == "__main__":
    main()
