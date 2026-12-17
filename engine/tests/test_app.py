import io
from concurrent.futures import Future

import numpy as np
import pytest
from fastapi.testclient import TestClient
from scipy.io import wavfile

from genesis.app import RATE, create_app
from genesis.store import Store

TONE = (0.3 * np.sin(2 * np.pi * 180 * np.arange(RATE * 4) / RATE)).astype(np.float32)


def done(value):
    future = Future()
    future.set_result(value)
    return future


class FakeSpeech:
    """Stands in for the models: one second of tone per call, in two chunks."""
    said, fail, guesses, heard = [], False, ["Okafor"], "hello there"

    def speak(self, text, voice, speed=1.0, temperature=None, seed=None, on_guess=lambda words: None):
        if self.fail:
            raise RuntimeError("The model could not start.")
        self.said.append(text)
        yield TONE[:RATE // 2]
        yield TONE[RATE // 2:RATE]
        on_guess(self.guesses)

    def design(self, description, sample, language, seed):
        return done(TONE)

    def transcribe(self, path, language=None):
        return done(self.heard)


@pytest.fixture
def speech():
    fake = FakeSpeech()
    fake.said = []
    return fake


@pytest.fixture
def api(tmp_path, speech):
    return TestClient(create_app(Store(tmp_path), speech, ["testserver", "localhost"]))


def script(api, *texts):
    project = api.post("/projects", json={"title": "Inlet"}).json()
    body = {"title": "Inlet", "passages": [{"text": t, "voice_id": "maren"} for t in texts]}
    return api.put(f"/projects/{project['id']}", json=body).json()


def upload(seconds):
    file = io.BytesIO()
    wavfile.write(file, RATE, (np.resize(TONE, int(RATE * seconds)) * 32767).astype(np.int16))
    return {"file": ("me.wav", file.getvalue(), "audio/wav")}


def test_generate_streams_audio_then_saves_the_take(api):
    project = script(api, "Hello there.")
    reply = api.post(f"/passages/{project['passages'][0]['id']}/takes")
    assert reply.status_code == 200 and len(reply.content) == RATE * 2
    take = api.get(f"/projects/{project['id']}").json()["passages"][0]["take"]
    assert take["seconds"] == pytest.approx(1, abs=0.1) and take["guessed"] == ["Okafor"] and take["contour"]
    assert api.get(f"/takes/{take['id']}/audio").content[:4] == b"RIFF"
    assert api.post(f"/takes/{take['id']}/check").json()["heard"]["missing"] == []


def test_failed_generation_is_an_error_and_saves_nothing(api, speech):
    project = script(api, "Hello there.")
    speech.fail = True
    reply = api.post(f"/passages/{project['passages'][0]['id']}/takes")
    assert reply.status_code == 500 and "could not start" in reply.json()["detail"]
    assert api.get("/takes").json() == []


def test_pronunciations_change_what_is_said_but_not_the_script(api, speech):
    api.put("/pronunciations/Siobhan", json={"say": "Shivawn"})
    project = script(api, "Siobhan left.")
    api.post(f"/passages/{project['passages'][0]['id']}/takes")
    assert speech.said == ["Shivawn left."]
    assert api.get("/takes").json()[0]["text"] == "Siobhan left."


def test_export_refuses_gaps_then_joins_everything(api):
    project = script(api, "One.", "Two.")
    assert "2 passages have no audio" in api.get(f"/projects/{project['id']}/export").json()["detail"]
    for p in project["passages"]:
        api.post(f"/passages/{p['id']}/takes")
    reply = api.get(f"/projects/{project['id']}/export?format=wav&pause=0.5")
    rate, audio = wavfile.read(io.BytesIO(reply.content))
    assert len(audio) / rate == pytest.approx(2.5, abs=0.15)


@pytest.mark.parametrize("format, magic", [("mp3", (b"ID3", b"\xff\xfb")), ("flac", (b"fLaC",)), ("wav", (b"RIFF",))])
def test_speak_returns_each_format(api, format, magic):
    reply = api.post(f"/speak?format={format}", json={"text": "Hello.", "voice_id": "linnea"})
    assert reply.status_code == 200 and reply.content.startswith(magic)


def test_speaking_directly_stores_nothing(api, tmp_path):
    """Other apps on this Mac speak private text through this route."""
    def stored():  # -shm holds SQLite's locks, which change on every read
        return {p: p.read_bytes() for p in tmp_path.rglob("*") if p.is_file() and not p.name.endswith("-shm")}
    before = stored()
    reply = api.post("/speak/stream", json={"text": "A private line. And another.", "voice_id": "sabine"})
    assert reply.status_code == 200 and reply.content
    assert stored() == before and api.get("/takes").json() == []


def test_cloning_needs_consent_and_a_sensible_recording(api):
    form = {"name": "Me", "language": "english"}
    assert "agreed" in api.post("/voices/clone", data=form, files=upload(5)).json()["detail"]
    form["consent"] = "This is my own voice."
    assert "between 3 and 30" in api.post("/voices/clone", data=form, files=upload(1)).json()["detail"]
    junk = {"file": ("x.wav", b"not audio", "audio/wav")}
    assert "could not be read" in api.post("/voices/clone", data=form, files=junk).json()["detail"]
    voice = api.post("/voices/clone", data=form, files=upload(5)).json()
    assert voice["origin"] == "cloned" and "audio" not in voice
    assert api.delete(f"/voices/{voice['id']}").status_code == 204


def test_designed_voice_can_be_kept(api):
    sample = "We waited on the slipway until the water came up again."
    preview = api.post("/voices/design", json={"description": "A calm, deep voice.", "sample": sample}).json()["preview_id"]
    assert api.get(f"/previews/{preview}").status_code == 200
    voice = api.post("/voices", json={"preview_id": preview, "name": "Calm", "sample": sample}).json()
    assert voice["origin"] == "designed" and voice["controls"] == ["temperature", "seed"]


def test_other_websites_are_refused(api):
    assert api.get("/voices", headers={"origin": "https://evil.example"}).status_code == 403
    assert api.get("/voices", headers={"host": "evil.example"}).status_code == 400
    assert api.get("/voices", headers={"origin": "http://localhost:3000"}).status_code == 200


def test_bad_input_is_explained(api):
    assert api.get("/projects/nope").status_code == 404
    assert api.post("/speak", json={"text": "Hi.", "voice_id": "nope"}).status_code == 404
    assert api.post("/speak/stream", json={"text": "  ", "voice_id": "maren"}).status_code == 400
    assert api.delete("/voices/maren").status_code == 400


def test_words_with_a_set_pronunciation_are_not_reported_as_problems(api, speech):
    api.put("/pronunciations/Siobhan", json={"say": "Shivawn"})
    project = script(api, "Siobhan met Okafor there.")
    speech.guesses = ["Shivawn", "Okafor"]
    speech.heard = "Shivan met there"
    api.post(f"/passages/{project['passages'][0]['id']}/takes")
    [take] = api.get("/takes").json()
    assert take["guessed"] == ["Okafor"]
    assert api.post(f"/takes/{take['id']}/check").json()["heard"]["missing"] == ["Okafor"]


def test_a_hyphenated_respelling_is_not_flagged_when_something_was_heard(api, speech):
    api.put("/pronunciations/Gqeberha", json={"say": "Keh-bear-ha"})
    project = script(api, "The bridge at Gqeberha was built.")
    api.post(f"/passages/{project['passages'][0]['id']}/takes")
    [take] = api.get("/takes").json()
    for heard, missing in (("The bridge at Cabella was built.", []), ("The bridge at was built.", ["Gqeberha"])):
        speech.heard = heard
        assert api.post(f"/takes/{take['id']}/check").json()["heard"]["missing"] == missing


def test_a_respelled_word_that_was_dropped_is_reported_by_its_real_spelling(api, speech):
    api.put("/pronunciations/Siobhan", json={"say": "Shivawn"})
    project = script(api, "Siobhan left early.")
    speech.heard = "left early"
    api.post(f"/passages/{project['passages'][0]['id']}/takes")
    [take] = api.get("/takes").json()
    assert api.post(f"/takes/{take['id']}/check").json()["heard"]["missing"] == ["Siobhan"]


def cloned(api):
    form = {"name": "Me", "language": "english", "consent": "This is my own voice."}
    return api.post("/voices/clone", data=form, files=upload(5)).json()["id"]


def test_a_script_survives_its_voice_being_deleted(api):
    project, voice = script(api, "Hello there."), cloned(api)
    body = {"title": "Inlet", "passages": [{"id": project["passages"][0]["id"], "text": "Hello there.", "voice_id": voice}]}
    url, takes = f"/projects/{project['id']}", f"/passages/{project['passages'][0]['id']}/takes"
    assert api.put(url, json=body).status_code == 200
    api.post(takes)
    api.delete(f"/voices/{voice}")

    body["passages"][0]["text"] = "Hello again."
    body["passages"].append({"text": "Added below it.", "voice_id": voice})
    assert [p["text"] for p in api.put(url, json=body).json()["passages"]] == ["Hello again.", "Added below it."]
    assert "was deleted" in api.post(takes).json()["detail"]
    assert api.post(f"/takes/{api.get('/takes').json()[0]['id']}/check").status_code == 200

    body["passages"][0]["voice_id"] = "never-existed"
    assert api.put(url, json=body).status_code == 404


def test_silence_is_a_failure_not_a_take(api, speech):
    project = script(api, "Hello there.")
    speech.speak = lambda *args: iter([np.zeros(RATE, dtype=np.float32)])
    with pytest.raises(RuntimeError) as failure:  # the reply has started, so the connection is cut
        api.post(f"/passages/{project['passages'][0]['id']}/takes")
    assert "made no sound" in str(failure.value.__cause__.__cause__)
    assert api.get("/takes").json() == []


def test_voices_kept_from_one_preview_do_not_share_audio(api):
    sample = "We waited on the slipway until the water came up again."
    preview = api.post("/voices/design", json={"description": "A calm, deep voice.", "sample": sample}).json()["preview_id"]
    first, second = (api.post("/voices", json={"preview_id": preview, "name": n, "sample": sample}).json()["id"] for n in ("Calm", "Deep"))
    api.delete(f"/voices/{first}")
    assert api.get(f"/voices/{second}/sample").status_code == 200


def test_a_website_posing_as_this_computer_is_refused(api):
    """DNS rebinding through the web app: its proxy reports the name the browser really used."""
    assert api.get("/projects", headers={"x-forwarded-host": "evil.example:3000"}).status_code == 403
    assert api.get("/projects", headers={"x-forwarded-host": "localhost:3000"}).status_code == 200


def test_a_pronunciation_cannot_be_blank(api):
    assert api.put("/pronunciations/Siobhan", json={"say": "  "}).status_code == 422
