"""HTTP API. Run with: uv run python -m genesis"""
import os
import shutil
import uuid
from collections.abc import Iterator
from pathlib import Path
from typing import Annotated, Literal
from urllib.parse import urlparse

import numpy as np
from fastapi import FastAPI, Form, Query, Request, Response, UploadFile
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from pydantic import BaseModel, Field
from scipy.io import wavfile
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .audio import decode, export, join, pitch_contour, trim
from .store import Store
from .text import apply_pronunciations, compare, split_passages, words_of

RATE = 24000
MAX_UPLOAD = 50 * 1024 * 1024
LANGUAGES = {"english": "en", "chinese": "zh", "japanese": "ja", "korean": "ko", "german": "de", "french": "fr",
             "russian": "ru", "portuguese": "pt", "spanish": "es", "italian": "it"}
Language = Literal[tuple(LANGUAGES)]
Format = Literal["wav", "mp3", "flac", "m4a"]
Name = Annotated[str, Field(min_length=1, max_length=80)]


class Settings(BaseModel):
    speed: float = Field(1.0, ge=0.5, le=2.0)
    temperature: float | None = Field(None, ge=0, le=1.5)
    seed: int | None = Field(None, ge=0, le=2**32 - 1)


class Passage(BaseModel):
    id: str | None = Field(None, pattern=r"^[0-9a-f-]{32,36}$")
    text: str = Field(max_length=600)
    voice_id: str
    settings: Settings = Settings()


class Script(BaseModel):
    title: Name
    passages: list[Passage] = Field(max_length=5000)


class NewProject(BaseModel):
    title: Name


class SplitRequest(BaseModel):
    text: str = Field(max_length=1_000_000)


class SpeakRequest(BaseModel):
    text: str = Field(min_length=1, max_length=100_000)
    voice_id: str
    settings: Settings = Settings()


class DesignRequest(BaseModel):
    description: str = Field(min_length=10, max_length=1000)
    sample: str = Field(min_length=40, max_length=400)
    language: Language = "english"
    seed: int = Field(0, ge=0, le=2**32 - 1)


class DesignedVoice(BaseModel):
    preview_id: uuid.UUID
    name: Name
    description: str = Field("", max_length=1000)
    sample: str = Field(min_length=40, max_length=400)
    language: Language = "english"


class Pronunciation(BaseModel):
    say: str = Field(pattern=r"\S", max_length=200)


def create_app(store: Store, speech, hosts: list[str]) -> FastAPI:
    app = FastAPI(title="Nautical Genesis", version="0.1.0")
    audio_dir = store.root / "audio"
    audio_dir.mkdir(exist_ok=True)
    previews = store.root / "previews"  # voices tried but not kept; emptied at every start
    shutil.rmtree(previews, ignore_errors=True)
    previews.mkdir()

    @app.middleware("http")
    async def refuse_other_websites(request: Request, call_next):
        # The web app's proxy always sends its own Host, and puts the name the browser asked for in x-forwarded-host.
        origin, asked = request.headers.get("origin"), request.headers.get("x-forwarded-host")
        if (origin and urlparse(origin).hostname not in hosts) or (asked and urlparse(f"//{asked}").hostname not in hosts):
            return JSONResponse({"detail": "Requests from other websites are not allowed."}, 403)
        return await call_next(request)

    app.add_middleware(TrustedHostMiddleware, allowed_hosts=hosts)
    app.add_exception_handler(KeyError, lambda _, e: JSONResponse({"detail": "Not found."}, 404))
    app.add_exception_handler(ValueError, lambda _, e: JSONResponse({"detail": str(e)}, 400))
    app.add_exception_handler(RuntimeError, lambda _, e: JSONResponse({"detail": str(e)}, 500))

    def save_audio(audio: np.ndarray, folder: Path = audio_dir) -> str:
        name = f"{uuid.uuid4()}.wav"
        wavfile.write(folder / name, RATE, _pcm(audio))
        return name

    def load_take(take: dict) -> np.ndarray:
        return wavfile.read(audio_dir / take["file"])[1].astype(np.float32) / 32767

    def voice_or_none(id: str) -> dict | None:
        return next((v for v in store.voices() if v["id"] == id), None)

    def speak(text: str, voice: dict, settings: Settings, on_guess=lambda words: None) -> Iterator[np.ndarray]:
        spoken = apply_pronunciations(text, store.pronunciations())
        return speech.speak(spoken, voice, settings.speed, settings.temperature, settings.seed, on_guess)

    def speak_long(body: SpeakRequest) -> Iterator[list[np.ndarray]]:
        voice = store.voice(body.voice_id)
        return ((speak(p, voice, body.settings)) for p in split_passages(body.text))

    def stream(chunks: Iterator[np.ndarray]) -> StreamingResponse:
        """Raw 16-bit mono PCM. The first chunk is made before replying, so early failures are proper errors."""
        first = next(chunks, None)
        if first is None:
            raise ValueError("There was nothing to say in that text.")

        def body():
            yield _pcm(first).tobytes()
            for chunk in chunks:
                yield _pcm(chunk).tobytes()
        return StreamingResponse(body(), media_type="audio/pcm", headers={"X-Sample-Rate": str(RATE)})

    def download(audio: np.ndarray, format: str, name: str) -> Response:
        types = {"wav": "audio/wav", "mp3": "audio/mpeg", "flac": "audio/flac", "m4a": "audio/mp4"}
        return Response(export(audio, RATE, format), media_type=types[format],
                        headers={"Content-Disposition": f'attachment; filename="{name}.{format}"'})

    # Speak directly, without a project
    @app.post("/speak")
    def speak_file(body: SpeakRequest, format: Format = "mp3"):
        return download(join([np.concatenate(list(p)) for p in speak_long(body)], RATE), format, "speech")

    @app.post("/speak/stream")
    def speak_stream(body: SpeakRequest):
        return stream(chunk for passage in speak_long(body) for chunk in passage)

    # Voices
    @app.get("/voices")
    def voices():
        return [_public(v) for v in store.voices()]

    @app.post("/voices/design")
    def design_voice(body: DesignRequest):
        audio = trim(speech.design(body.description, body.sample, body.language, body.seed).result(), RATE)
        if len(audio) < RATE:
            raise ValueError("That description did not produce a usable voice. Try again or reword it.")
        return {"preview_id": save_audio(audio, previews).removesuffix(".wav")}

    @app.get("/previews/{preview_id}")
    def preview(preview_id: uuid.UUID):
        return _file(previews / f"{preview_id}.wav")

    @app.post("/voices")
    def keep_designed_voice(body: DesignedVoice):
        preview, path = previews / f"{body.preview_id}.wav", audio_dir / f"{uuid.uuid4()}.wav"
        if not preview.exists():
            raise KeyError(str(body.preview_id))
        shutil.copy(preview, path)
        return _public(store.add_voice(name=body.name, description=body.description, language=body.language, origin="designed",
                                       audio=str(path), transcript=body.sample, consent=None))

    @app.post("/voices/clone")
    def clone_voice(file: UploadFile, name: Annotated[str, Form(min_length=1, max_length=80)], language: Annotated[Language, Form()],
                    consent: Annotated[str, Form(max_length=500)] = "", description: Annotated[str, Form(max_length=1000)] = "",
                    transcript: Annotated[str, Form(max_length=1000)] = ""):
        if not consent.strip():
            raise ValueError("Confirm that the speaker agreed before cloning their voice.")
        data = file.file.read(MAX_UPLOAD + 1)
        if len(data) > MAX_UPLOAD:
            raise ValueError("That file is over 50 MB. Upload a shorter recording.")
        audio = trim(decode(data, RATE), RATE)
        if not 3 <= len(audio) / RATE <= 30:
            raise ValueError("Use a recording with between 3 and 30 seconds of speech.")
        path = audio_dir / save_audio(audio)
        words = transcript.strip() or speech.transcribe(str(path), LANGUAGES[language]).result()
        if not words:
            path.unlink()
            raise ValueError("No speech was found in that recording.")
        return _public(store.add_voice(name=name, description=description, language=language, origin="cloned", audio=str(path),
                                       transcript=words, consent=consent))

    @app.delete("/voices/{id}", status_code=204)
    def delete_voice(id: str):
        path = store.voice(id)["audio"]
        store.delete_voice(id)
        Path(path).unlink(missing_ok=True)

    # Projects
    @app.get("/projects")
    def projects():
        return store.projects()

    @app.post("/projects")
    def add_project(body: NewProject):
        return store.add_project(body.title)

    @app.get("/projects/{id}")
    def project(id: str):
        return store.project(id)

    @app.put("/projects/{id}")
    def save_project(id: str, body: Script):
        # A deleted voice stays on the passages that used it until another is picked, so it must not block saving.
        for voice_id in {p.voice_id for p in body.passages} - {p["voice_id"] for p in store.project(id)["passages"]}:
            store.voice(voice_id)
        store.rename_project(id, body.title)
        return store.save_script(id, [p.model_dump() for p in body.passages])

    @app.delete("/projects/{id}", status_code=204)
    def delete_project(id: str):
        store.delete_project(id)

    @app.get("/projects/{id}/export")
    def export_project(id: str, format: Format = "mp3", pause: Annotated[float, Query(ge=0, le=3)] = 0.35):
        passages = [p for p in store.project(id)["passages"] if p["text"].strip()]
        if unready := sum(p["take"] is None for p in passages):
            raise ValueError(f"{unready} passage{'s have' if unready > 1 else ' has'} no audio yet. Generate first, then export.")
        return download(join([load_take(p["take"]) for p in passages], RATE, pause), format, "nautical-genesis")

    @app.post("/split")
    def split(body: SplitRequest):
        return split_passages(body.text)

    # Takes
    @app.post("/passages/{id}/takes")
    def generate(id: str):
        """Stream a new take as it is made. It is saved, and chosen for the passage, once complete."""
        passage = store.passage(id)
        voice, guessed = voice_or_none(passage["voice_id"]), []
        if not voice:
            raise ValueError("The voice for this passage was deleted. Pick another voice, then generate.")
        respelled = set(" ".join(store.pronunciations().values()).split())

        def chunks():
            parts = []
            for chunk in speak(passage["text"], voice, Settings(**passage["settings"]), guessed.extend):
                parts.append(chunk)
                yield chunk
            if not parts:
                return
            audio = trim(np.concatenate(parts), RATE)
            if not len(audio):
                raise ValueError("The voice made no sound.")  # the reply has begun, so this cuts the connection
            store.add_take(id, text=passage["text"], voice_id=voice["id"], settings=passage["settings"], file=save_audio(audio),
                           seconds=len(audio) / RATE, contour=pitch_contour(audio, RATE),
                           guessed=[w for w in guessed if w not in respelled])
        return stream(chunks())

    @app.get("/passages/{id}/takes")
    def passage_takes(id: str):
        return store.passage_takes(id)

    @app.get("/takes")
    def takes(search: str = "", limit: Annotated[int, Query(ge=1, le=500)] = 100, offset: Annotated[int, Query(ge=0)] = 0):
        return store.takes(search, limit, offset)

    @app.get("/takes/{id}/audio")
    def take_audio(id: str, format: Format | None = None):
        take = store.take(id)
        return download(load_take(take), format, f"take-{id[:8]}") if format else _file(audio_dir / take["file"])

    @app.post("/takes/{id}/choose", status_code=204)
    def choose_take(id: str):
        store.choose_take(id)

    @app.post("/takes/{id}/check")
    def check_take(id: str):
        """Transcribe the take and list script words that were not heard."""
        take = store.take(id)
        voice = voice_or_none(take["voice_id"])  # without one, the language is worked out from the audio
        heard = speech.transcribe(str(audio_dir / take["file"]), voice and LANGUAGES[voice["language"]]).result()
        entries = store.pronunciations()
        spelling = {part: word for word, say in entries.items() if word in take["text"] for part in words_of(say)}
        result = compare(apply_pronunciations(take["text"], entries), heard, spelling.keys())
        missing = list(dict.fromkeys(spelling.get(w, w) for w in result["missing"]))
        return store.set_heard(id, {**result, "text": heard, "missing": missing})

    @app.delete("/takes/{id}", status_code=204)
    def delete_take(id: str):
        path = audio_dir / store.take(id)["file"]
        store.delete_take(id)
        path.unlink(missing_ok=True)

    # Pronunciations
    @app.get("/pronunciations")
    def pronunciations():
        return store.pronunciations()

    @app.put("/pronunciations/{word}", status_code=204)
    def set_pronunciation(word: Annotated[str, Field(max_length=100)], body: Pronunciation):
        store.set_pronunciation(word, body.say)

    @app.delete("/pronunciations/{word}", status_code=204)
    def delete_pronunciation(word: str):
        store.delete_pronunciation(word)

    @app.get("/voices/{id}/sample")
    def voice_sample(id: str):
        """A short recording of the voice. Built-in model voices record theirs the first time."""
        voice = store.voice(id)
        if voice["audio"]:
            return _file(Path(voice["audio"]))
        path = audio_dir / f"sample-{id}.wav"
        if not path.exists():
            line = "The tide tables were wrong again, so we waited on the slipway and talked about nothing."
            wavfile.write(path, RATE, _pcm(trim(np.concatenate(list(speech.speak(line, voice))), RATE)))
        return _file(path)

    return app


def _pcm(audio: np.ndarray) -> np.ndarray:
    return (np.clip(audio, -1, 1) * 32767).astype("<i2")


def _file(path: Path) -> FileResponse:
    if not path.exists():
        raise KeyError(path.name)
    return FileResponse(path, media_type="audio/wav")


def _public(voice: dict) -> dict:
    """Leave out file paths, and say which controls this voice really supports."""
    controls = ["speed"] if voice["engine"] == "kokoro" else ["temperature", "seed"]
    return {k: voice[k] for k in ("id", "name", "description", "language", "origin", "created")} | {"controls": controls}


def allowed_hosts() -> list[str]:
    return os.environ.get("GENESIS_HOSTS", "127.0.0.1,localhost").split(",")
