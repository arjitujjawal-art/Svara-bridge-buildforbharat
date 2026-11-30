import asyncio
import importlib.util
import io
import os
import shutil
import time
import wave
from collections import deque
from dataclasses import dataclass
from pathlib import Path

import httpx

from .rooms import RoomError

MAX_FRAMES = 30 * 16000
MAX_WAV = MAX_FRAMES * 2 + 4096

_CONTAINER_SAMPLE = Path("/app/assets/sample.wav")
_LOCAL_SAMPLE = Path(__file__).resolve().parent.parent / "assets" / "sample.wav"
SAMPLE = Path(os.environ.get("SVARA_SAMPLE", str(_CONTAINER_SAMPLE if _CONTAINER_SAMPLE.is_file() else _LOCAL_SAMPLE)))

HINDI_ASR_PROMPT = "नमस्ते। क्लिनिक अपॉइंटमेंट संवाद। शुक्रवार, सोमवार, चार, पाँच, सात बजे, सुबह, शाम। हिंदी और हिंग्लिश।"


@dataclass(frozen=True)
class Audio:
    wav: bytes
    frames: int


def read_audio(data: bytes) -> Audio:
    if len(data) > MAX_WAV:
        raise RoomError("audio_too_large", "Use up to 30 seconds of audio.", 413)

    try:
        with wave.open(io.BytesIO(data), "rb") as source:
            frames = source.getnframes()
            if not (
                source.getframerate() == 16000
                and source.getnchannels() == 1
                and source.getsampwidth() == 2
                and 0 < frames <= MAX_FRAMES
            ):
                raise ValueError("wrong format")
            pcm = source.readframes(frames)
            if len(pcm) != frames * 2:
                raise ValueError("truncated PCM")
    except (EOFError, ValueError, wave.Error) as exc:
        raise RoomError("invalid_audio", "Send a 16 kHz mono PCM WAV up to 30 seconds.", 422) from exc

    if not any(pcm):
        raise RoomError("silent_audio", "No speech was captured. Try again.", 422)

    # Forward one canonical PCM chunk to the recogniser.
    result = io.BytesIO()
    with wave.open(result, "wb") as target:
        target.setparams((1, 2, 16000, frames, "NONE", "not compressed"))
        target.writeframes(pcm)
    return Audio(result.getvalue(), frames)


def _module_available(name: str) -> bool:
    return importlib.util.find_spec(name) is not None


def _cached_whisper_repo() -> str | None:
    if not _module_available("faster_whisper"):
        return None
    override = os.environ.get("SVARA_LOCAL_WHISPER_MODEL", "").strip()
    hub = Path.home() / ".cache" / "huggingface" / "hub"
    candidates = [override] if override else ["Systran/faster-whisper-small", "Systran/faster-whisper-base"]
    for repo in candidates:
        if not repo:
            continue
        cache_dir = hub / ("models--" + repo.replace("/", "--"))
        if cache_dir.is_dir() and any(cache_dir.rglob("model.bin")):
            return repo
    return None


def _register_torch_cuda_dlls() -> None:
    if os.name != "nt" or not _module_available("torch"):
        return
    try:
        import torch  # type: ignore

        lib_dir = Path(torch.__file__).resolve().parent / "lib"
        if lib_dir.is_dir():
            os.add_dll_directory(str(lib_dir))
            path_val = os.environ.get("PATH", "")
            if str(lib_dir) not in path_val:
                os.environ["PATH"] = f"{lib_dir}{os.pathsep}{path_val}"
    except Exception:
        pass


class Speech:
    def __init__(self) -> None:
        self.asr_origin = os.environ.get("SVARA_ASR_ORIGIN", "").rstrip("/")
        self.freellmapi_origin = os.environ.get("SVARA_FREELLMAPI_ORIGIN", "").rstrip("/")
        self.freellmapi_key = os.environ.get("SVARA_FREELLMAPI_KEY", "")
        self.asr_model = os.environ.get("SVARA_ASR_MODEL", "base")
        self.asr_max_queue = max(0, int(os.environ.get("SVARA_ASR_QUEUE_MAX", "3")))
        self.asr_queue_wait = float(os.environ.get("SVARA_ASR_QUEUE_WAIT_S", "25"))
        self.asr_busy = False
        self._asr_waiters: deque[asyncio.Future[None]] = deque()
        self.last_queue_ms = 0
        self.last_infer_ms = 0
        self.last_asr_engine = ""
        self.last_tts_engine = "espeak-ng"
        self.tts_jobs = 0
        self.espeak = shutil.which("espeak-ng")
        self.edge_tts_available = _module_available("edge_tts") and _module_available("av")
        self._whisper_model = None
        self._whisper_repo: str | None = None
        self._whisper_device = "cpu"

    def _local_whisper_repo(self) -> str | None:
        if self._whisper_repo:
            return self._whisper_repo
        return _cached_whisper_repo()

    def _has_asr_backend(self) -> bool:
        return bool(self.asr_origin or (self.freellmapi_origin and self.freellmapi_key) or self._local_whisper_repo())

    async def _probe_freellmapi(self) -> bool:
        if not (self.freellmapi_origin and self.freellmapi_key):
            return False
        try:
            async with httpx.AsyncClient(timeout=0.8, trust_env=False) as client:
                response = await client.get(f"{self.freellmapi_origin}/readyz")
                return response.is_success
        except httpx.HTTPError:
            return False

    async def health(self) -> dict:
        asr = "unconfigured"
        asr_engine = "none"
        if self.asr_origin:
            asr = "unavailable"
            asr_engine = f"whisper.cpp ({self.asr_model})"
            try:
                async with httpx.AsyncClient(timeout=1.0, trust_env=False) as client:
                    response = await client.get(f"{self.asr_origin}/health")
                    if response.is_success:
                        asr = "ready"
            except httpx.HTTPError:
                pass
        else:
            local_repo = self._local_whisper_repo()
            if await self._probe_freellmapi():
                asr = "ready"
                asr_engine = "freellmapi (whisper-large-v3-turbo)"
            elif local_repo:
                asr = "ready"
                asr_engine = f"{local_repo} (local)"
            elif self.freellmapi_origin and self.freellmapi_key:
                asr = "unavailable"
                asr_engine = "freellmapi (offline)"

        tts = "unavailable"
        tts_engine = "none"
        if self.espeak:
            tts = "ready"
            tts_engine = "espeak-ng"
        elif self.edge_tts_available:
            tts = "ready"
            tts_engine = "edge-tts (hi-IN-SwaraNeural)"

        return {
            "app": "ready",
            "asr": asr,
            "asr_model": self.asr_model,
            "asr_engine": asr_engine,
            "asr_busy": self.asr_busy,
            "asr_queue_depth": len(self._asr_waiters),
            "asr_queue_max": self.asr_max_queue,
            "tts": tts,
            "tts_engine": tts_engine,
            "sample": "ready" if SAMPLE.is_file() else "unavailable",
        }

    def _release_asr_slot(self) -> None:
        while self._asr_waiters:
            waiter = self._asr_waiters.popleft()
            if not waiter.done():
                self.asr_busy = True
                waiter.set_result(None)
                return
        self.asr_busy = False

    async def transcribe(self, audio: Audio) -> str:
        if not self._has_asr_backend():
            raise RoomError("asr_unavailable", "Local recognition is unavailable. Try a saved phrase.", 503)
        queued_at = time.monotonic()
        if self.asr_busy:
            active_waiters = sum(1 for item in self._asr_waiters if not item.done())
            if active_waiters >= self.asr_max_queue:
                raise RoomError("asr_busy", "The recogniser queue is full. Retry this recording shortly.", 429)
            waiter = asyncio.get_running_loop().create_future()
            self._asr_waiters.append(waiter)
            try:
                await asyncio.wait_for(waiter, timeout=self.asr_queue_wait)
            except TimeoutError as exc:
                if waiter in self._asr_waiters:
                    self._asr_waiters.remove(waiter)
                if waiter.done() and not waiter.cancelled():
                    self._release_asr_slot()
                raise RoomError("asr_busy", "The recogniser timed out waiting in queue. Retry shortly.", 429) from exc
            except BaseException:
                if waiter in self._asr_waiters:
                    self._asr_waiters.remove(waiter)
                if waiter.done() and not waiter.cancelled():
                    self._release_asr_slot()
                raise
        else:
            self.asr_busy = True
        self.last_queue_ms = round((time.monotonic() - queued_at) * 1000)
        infer_started = time.monotonic()
        job = asyncio.create_task(self.infer(audio))
        # A cancelled browser request must not open another slot while upstream still runs.
        job.add_done_callback(self.finish_asr)
        text = await asyncio.shield(job)
        self.last_infer_ms = round((time.monotonic() - infer_started) * 1000)
        return text

    def finish_asr(self, job: asyncio.Task) -> None:
        self._release_asr_slot()
        if not job.cancelled():
            job.exception()

    def _transcribe_local_whisper(self, wav_bytes: bytes, repo: str) -> str:
        import numpy as np
        from faster_whisper import WhisperModel  # type: ignore

        if self._whisper_model is None or self._whisper_repo != repo:
            _register_torch_cuda_dlls()
            loaded = None
            device_used = "cpu"
            try:
                import ctranslate2  # type: ignore

                if ctranslate2.get_cuda_device_count() > 0:
                    candidate = WhisperModel(repo, device="cuda", compute_type="float16", local_files_only=True)
                    # Verify cuBLAS/cuDNN libraries are genuinely usable before caching CUDA model.
                    list(candidate.transcribe(np.zeros(8000, dtype=np.float32), language="hi")[0])
                    loaded = candidate
                    device_used = "cuda"
            except Exception:
                loaded = None
            if loaded is None:
                loaded = WhisperModel(repo, device="cpu", compute_type="int8", local_files_only=True)
                device_used = "cpu"
            self._whisper_model = loaded
            self._whisper_repo = repo
            self._whisper_device = device_used

        with wave.open(io.BytesIO(wav_bytes), "rb") as src:
            pcm = src.readframes(src.getnframes())
        samples = np.frombuffer(pcm, dtype="<i2").astype(np.float32) / 32768.0
        segments, _ = self._whisper_model.transcribe(
            samples,
            language="hi",
            task="transcribe",
            beam_size=5,
            temperature=0.0,
            initial_prompt=HINDI_ASR_PROMPT,
        )
        text = " ".join(seg.text.strip() for seg in segments if seg.text.strip()).strip()
        self.last_asr_engine = f"{repo} ({self._whisper_device})"
        return text[:2000]

    async def infer(self, audio: Audio) -> str:
        if self.asr_origin:
            try:
                async with httpx.AsyncClient(timeout=45.0, trust_env=False) as client:
                    response = await client.post(
                        f"{self.asr_origin}/inference",
                        data={"language": "hi", "translate": "false", "response_format": "json",
                              "temperature": "0.0", "temperature_inc": "0.0"},
                        files={"file": ("turn.wav", audio.wav, "audio/wav")},
                    )
                    response.raise_for_status()
                    text = response.json()["text"]
                    if not isinstance(text, str):
                        raise ValueError("invalid recogniser response")
                    self.last_asr_engine = f"whisper.cpp ({self.asr_model})"
                    return text.strip()[:2000]
            except (httpx.HTTPError, ValueError, KeyError, TypeError) as exc:
                raise RoomError("asr_unavailable", "Recognition failed. Retry or use a saved phrase.", 503) from exc

        if self.freellmapi_origin and self.freellmapi_key:
            try:
                async with httpx.AsyncClient(timeout=30.0, trust_env=False) as client:
                    response = await client.post(
                        f"{self.freellmapi_origin}/v1/audio/transcriptions",
                        headers={"Authorization": f"Bearer {self.freellmapi_key}"},
                        data={
                            "model": "whisper-large-v3-turbo",
                            "language": "hi",
                            "prompt": HINDI_ASR_PROMPT,
                            "response_format": "json",
                            "temperature": "0.0",
                        },
                        files={"file": ("turn.wav", audio.wav, "audio/wav")},
                    )
                    if response.is_success:
                        text = response.json().get("text")
                        if isinstance(text, str):
                            provider = response.headers.get("X-Provider", "freellmapi")
                            model_id = response.headers.get("X-Model", "whisper-large-v3-turbo")
                            self.last_asr_engine = f"{provider}/{model_id}"
                            return text.strip()[:2000]
            except (httpx.HTTPError, ValueError, KeyError, TypeError):
                pass

        local_repo = self._local_whisper_repo()
        if local_repo:
            try:
                return await asyncio.to_thread(self._transcribe_local_whisper, audio.wav, local_repo)
            except Exception as exc:
                raise RoomError("asr_unavailable", "Local Whisper recognition failed. Retry or use a saved phrase.", 503) from exc

        raise RoomError("asr_unavailable", "Recognition failed. Retry or use a saved phrase.", 503)

    async def _synthesize_edge_tts(self, text: str, language: str) -> bytes:
        import av  # type: ignore
        import edge_tts  # type: ignore

        comm = edge_tts.Communicate(text, voice="en-IN-NeerjaNeural" if language == "en" else "hi-IN-SwaraNeural")
        mp3_buf = io.BytesIO()
        async for chunk in comm.stream():
            if chunk.get("type") == "audio":
                mp3_buf.write(chunk["data"])
        if mp3_buf.tell() == 0:
            raise ValueError("empty edge-tts audio stream")
        mp3_buf.seek(0)

        def decode_wav() -> bytes:
            container = av.open(mp3_buf)
            resampler = av.AudioResampler(format="s16", layout="mono", rate=16000)
            pcm = bytearray()
            for frame in container.decode(audio=0):
                for resampled in resampler.resample(frame):
                    pcm.extend(resampled.to_ndarray().tobytes())
            if not pcm:
                raise ValueError("empty decoded PCM")
            out = io.BytesIO()
            with wave.open(out, "wb") as target:
                target.setparams((1, 2, 16000, 0, "NONE", "not compressed"))
                target.writeframes(bytes(pcm))
            return out.getvalue()

        return await asyncio.to_thread(decode_wav)

    async def synthesize(self, text: str, language: str = "hi") -> bytes:
        if not self.espeak and not self.edge_tts_available:
            raise RoomError("tts_unavailable", "Hindi server speech is unavailable.", 503)
        if self.tts_jobs >= 2:
            raise RoomError("tts_busy", "Speech is busy. Retry playback shortly.", 429)
        self.tts_jobs += 1
        process = None
        try:
            if self.espeak:
                process = await asyncio.create_subprocess_exec(
                    self.espeak, "-v", language, "-s", "145", "--stdin", "--stdout",
                    stdin=asyncio.subprocess.PIPE,
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.DEVNULL,
                )
                wav, _ = await asyncio.wait_for(process.communicate(text.encode("utf-8")), 8)
                if process.returncode or not wav.startswith(b"RIFF"):
                    raise RoomError("tts_failed", "Speech failed. Try playback again.", 503)
                # Streaming WAV headers carry sentinel lengths; use the finished buffer sizes.
                if wav[36:40] == b"data":
                    wav = (wav[:4] + (len(wav) - 8).to_bytes(4, "little") + wav[8:40]
                           + (len(wav) - 44).to_bytes(4, "little") + wav[44:])
                self.last_tts_engine = "espeak-ng"
                return wav

            wav = await asyncio.wait_for(self._synthesize_edge_tts(text, language), 15)
            self.last_tts_engine = "edge-tts"
            return wav
        except RoomError:
            raise
        except Exception as exc:
            raise RoomError("tts_failed", "Speech failed. Try playback again.", 503) from exc
        finally:
            if process is not None and process.returncode is None:
                try:
                    process.kill()
                except ProcessLookupError:
                    pass
                await process.wait()
            self.tts_jobs -= 1
