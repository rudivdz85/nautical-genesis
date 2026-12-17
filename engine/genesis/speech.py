"""Runs the speech models. All model work happens on one thread, because MLX state is tied to its thread."""
import queue
import sys
import threading
import types
from collections.abc import Callable, Iterator
from concurrent.futures import Future, ThreadPoolExecutor

import misaki
import mlx.core as mx
import numpy as np

from .pronounce import guess

RATE = 24000
KOKORO = "mlx-community/Kokoro-82M-bf16"
CLONE = "mlx-community/Qwen3-TTS-12Hz-0.6B-Base-8bit"
DESIGN = "mlx-community/Qwen3-TTS-12Hz-1.7B-VoiceDesign-8bit"
LISTEN = "mlx-community/whisper-large-v3-turbo"
LISTEN_PROCESSOR = "openai/whisper-large-v3-turbo"
IDLE_SECONDS = 600

_guessed: list[str] = []


class _Fallback:
    """Takes the place of misaki's espeak-ng fallback, which is GPL, and records every word it guesses."""

    def __init__(self, british: bool = False):
        self.british = british

    def __call__(self, token):
        _guessed.append(token.text)
        return guess(token.text, self.british), 2


_espeak = types.ModuleType("misaki.espeak")
_espeak.EspeakFallback = _Fallback
sys.modules["misaki.espeak"] = misaki.espeak = _espeak

from mlx_audio.stt.utils import load_model as load_listener  # noqa: E402
from mlx_audio.tts.utils import load_model as load_speaker  # noqa: E402


class Speech:
    def __init__(self):
        self._worker = ThreadPoolExecutor(1, thread_name_prefix="speech")
        self._kokoro = None
        self._large: tuple[str, object] = ("", None)
        self._idle = threading.Timer(0, lambda: None)
        mx.set_cache_limit(256 * 1024 * 1024)  # MLX otherwise keeps gigabytes of freed memory

    def speak(self, text: str, voice: dict, speed: float = 1.0, temperature: float | None = None,
              seed: int | None = None, on_guess: Callable[[list[str]], None] = lambda words: None) -> Iterator[np.ndarray]:
        """Yield audio chunks as they are made. `on_guess` receives words whose pronunciation was guessed."""
        chunks: queue.Queue = queue.Queue()
        stopped = threading.Event()

        def work():
            try:
                _guessed.clear()
                if seed is not None:
                    mx.random.seed(seed)
                for result in self._generate(text, voice, speed, temperature):
                    if stopped.is_set():
                        return
                    chunks.put(_samples(result))
                on_guess(list(dict.fromkeys(_guessed)))
            except Exception as error:
                chunks.put(error)
            finally:
                chunks.put(None)

        self._worker.submit(work)
        try:
            while (chunk := chunks.get()) is not None:
                if isinstance(chunk, Exception):
                    raise chunk
                yield chunk
        finally:
            stopped.set()

    def design(self, description: str, sample: str, language: str, seed: int) -> Future:
        """Make a new voice speaking `sample`, from a written description."""
        def work():
            mx.random.seed(seed)
            results = self._load(DESIGN).generate(text=sample, instruct=description, lang_code=language, max_tokens=_cap(sample))
            return np.concatenate([_samples(r) for r in results])
        return self._worker.submit(work)

    def transcribe(self, path: str, language: str | None = None) -> Future:
        return self._worker.submit(lambda: self._load(LISTEN).generate(path, language=language).text.strip())

    def _generate(self, text, voice, speed, temperature):
        if voice["engine"] == "kokoro":
            self._kokoro = self._kokoro or load_speaker(KOKORO)
            return self._kokoro.generate(text=text, voice=voice["ref"], speed=speed, lang_code=voice["ref"][0])
        return self._load(CLONE).generate(text=text, ref_audio=voice["audio"], ref_text=voice["transcript"],
                                          lang_code=voice["language"], temperature=temperature, max_tokens=_cap(text),
                                          stream=True, streaming_interval=0.32)

    def _load(self, repo: str):
        """Keep one large model in memory at a time, and none once it has been idle for a while."""
        self._idle.cancel()
        self._idle = threading.Timer(IDLE_SECONDS, lambda: self._worker.submit(self._release))
        self._idle.daemon = True
        self._idle.start()
        if self._large[0] != repo:
            self._release()
            if repo == LISTEN:
                from transformers import WhisperProcessor
                model = load_listener(repo)
                model._processor = WhisperProcessor.from_pretrained(LISTEN_PROCESSOR)
            else:
                model = load_speaker(repo)
            self._large = (repo, model)
        return self._large[1]

    def _release(self):
        self._large = ("", None)
        mx.clear_cache()


def _cap(text: str) -> int:
    """Token ceiling (12.5 per second of audio), so a runaway generation stops."""
    return 100 + 4 * len(text)


def _samples(result) -> np.ndarray:
    return np.array(result.audio.astype(mx.float32)).reshape(-1)
