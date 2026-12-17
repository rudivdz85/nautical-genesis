"""Trimming, joining and pitch tracking for generated speech. Audio is mono float32 in -1..1."""
import json
import subprocess
import tempfile
from pathlib import Path

import numpy as np


def trim(audio: np.ndarray, rate: int, floor_db: float = -45, margin: float = 0.03) -> np.ndarray:
    """Drop leading and trailing silence, measured against the loudest sample."""
    peak = np.abs(audio).max(initial=0)
    loud = np.flatnonzero(np.abs(audio) > peak * 10 ** (floor_db / 20))
    if not len(loud):
        return audio[:0]
    pad = int(rate * margin)
    return audio[max(loud[0] - pad, 0):loud[-1] + pad + 1]


def join(passages: list[np.ndarray], rate: int, pause: float = 0.25) -> np.ndarray:
    """Trim each passage, fade its edges so joins never click, and put a pause between them."""
    fade = np.linspace(0, 1, int(rate * 0.01), dtype=np.float32)
    gap = np.zeros(int(rate * pause), dtype=np.float32)
    parts = []
    for passage in passages:
        part = trim(passage, rate).copy()
        if len(part) < 2 * len(fade):
            continue
        part[:len(fade)] *= fade
        part[-len(fade):] *= fade[::-1]
        parts += [gap, part]
    return np.concatenate(parts[1:]) if parts else np.zeros(0, dtype=np.float32)


def pitch_contour(audio: np.ndarray, rate: int, hop: float = 0.05) -> list[float | None]:
    """Semitones from the speaker's median pitch every `hop` seconds; None where there is no voice."""
    size, low, high = int(rate * 0.05), rate // 400, rate // 70
    if len(audio) < size:
        return []
    window = np.hanning(size)
    frames = np.lib.stride_tricks.sliding_window_view(audio, size)[::int(rate * hop)]
    frames = (frames - frames.mean(axis=1, keepdims=True)) * window

    def autocorrelate(x):
        return np.fft.irfft(np.abs(np.fft.rfft(x, 2 * size)) ** 2)[..., :high + 1]

    energy = autocorrelate(frames)
    power = energy[:, 0]
    score = energy / np.maximum(power[:, None], 1e-9) / (autocorrelate(window) / autocorrelate(window)[0])
    best = score[:, low:high].max(axis=1)
    middle = score[:, low:high]
    peaks = (middle >= score[:, low - 1:high - 1]) & (middle >= score[:, low + 1:high + 1])
    # The first strong peak is the true period; later ones are its multiples.
    strong = peaks & (middle >= 0.85 * best[:, None])
    voiced = strong.any(axis=1) & (best > 0.5) & (power > 1e-3 * power.max(initial=0))
    if not voiced.any():
        return [None] * len(frames)
    hz = rate / (strong.argmax(axis=1) + low)
    semitones = 12 * np.log2(hz / np.median(hz[voiced]))
    return [round(float(s), 1) if v else None for s, v in zip(semitones, voiced)]


_CODECS = {"wav": ["-c:a", "pcm_s16le"], "flac": ["-c:a", "flac", "-sample_fmt", "s16"],
           "mp3": ["-c:a", "libmp3lame", "-b:a", "192k"], "m4a": ["-c:a", "aac", "-b:a", "192k"]}
_UPLOADS = "wav,mp3,flac,ogg,aac,aiff,mov,mp4,m4a,matroska,webm"


def _ffmpeg(*args: str, data: bytes | None = None) -> subprocess.CompletedProcess:
    try:
        return subprocess.run(["ffmpeg", "-hide_banner", "-nostdin" if data is None else "-y", *args],
                              input=data, capture_output=True, check=True, timeout=600)
    except FileNotFoundError:
        raise RuntimeError("ffmpeg is not installed. Install it with: brew install ffmpeg") from None


def export(audio: np.ndarray, rate: int, format: str) -> bytes:
    """Encode finished audio at -16 LUFS with a -1 dBTP ceiling. Measures first, then applies one steady gain."""
    if not len(audio):
        raise ValueError("There is no audio to export yet.")
    source = ["-f", "f32le", "-ar", str(rate), "-ac", "1", "-i", "pipe:0"]
    data, target = audio.astype("<f4").tobytes(), "loudnorm=I=-16:TP=-1:LRA=11"
    log = _ffmpeg(*source, "-af", f"{target}:print_format=json", "-f", "null", "-", data=data).stderr.decode()
    m = json.loads(log[log.rindex("{"):log.rindex("}") + 1])
    if "inf" not in m["input_i"]:
        target += (f":linear=true:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}"
                   f":measured_thresh={m['input_thresh']}:offset={m['target_offset']}")
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder) / f"out.{format}"
        _ffmpeg(*source, "-af", target, "-ar", "44100", *_CODECS[format], str(path), data=data)
        return path.read_bytes()


def decode(upload: bytes, rate: int) -> np.ndarray:
    """Read an uploaded recording as mono audio, up to two minutes of it, since a small file can unpack to gigabytes.

    Only plain audio containers are accepted.
    """
    with tempfile.NamedTemporaryFile() as file:
        file.write(upload)
        file.flush()
        try:
            raw = _ffmpeg("-protocol_whitelist", "file", "-format_whitelist", _UPLOADS, "-i", file.name,
                          "-map", "0:a:0", "-t", "120", "-ar", str(rate), "-ac", "1", "-f", "f32le", "pipe:1").stdout
        except subprocess.CalledProcessError:
            raise ValueError("That file could not be read as audio. Try a WAV, MP3, M4A or FLAC file.") from None
    return np.frombuffer(raw, dtype="<f4").copy()
