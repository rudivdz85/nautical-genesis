"""The engine as a process that may run all day."""
import os
import socket
import subprocess
import sys
import time

from genesis import speech


def test_a_large_model_is_released_when_idle_and_kept_while_used(monkeypatch):
    loads = []
    monkeypatch.setattr(speech, "load_speaker", lambda repo: loads.append(repo) or object())
    monkeypatch.setattr(speech, "IDLE_SECONDS", 0.4, raising=False)
    engine = speech.Speech()
    for _ in range(4):
        engine._worker.submit(engine._load, speech.CLONE).result()
        time.sleep(0.2)
    assert loads == [speech.CLONE]
    time.sleep(0.6)
    assert engine._large == ("", None)


def test_a_second_engine_stops_before_touching_the_first_ones_previews(tmp_path):
    preview = tmp_path / "previews" / "unsaved.wav"
    preview.parent.mkdir()
    preview.write_bytes(b"a voice being tried")
    with socket.create_server(("127.0.0.1", 0)) as first:
        env = {**os.environ, "GENESIS_DATA": str(tmp_path), "GENESIS_PORT": str(first.getsockname()[1])}
        second = subprocess.run([sys.executable, "-m", "genesis"], env=env, capture_output=True, timeout=60)
    assert second.returncode != 0 and preview.exists()
