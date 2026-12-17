import io

import numpy as np
import pytest
from scipy.io import wavfile

from genesis.audio import decode, join, pitch_contour, trim

RATE = 24000


def voice(hz, seconds=0.5):
    t = np.arange(int(RATE * seconds)) / RATE
    return (sum(np.sin(2 * np.pi * hz * k * t) / k for k in range(1, 6)) * 0.2).astype(np.float32)


def quiet(seconds):
    return np.zeros(int(RATE * seconds), dtype=np.float32)


@pytest.mark.parametrize("hz", [90, 140, 220, 330])
def test_steady_pitch_is_flat(hz):
    notes = [n for n in pitch_contour(voice(hz), RATE) if n is not None]
    assert len(notes) > 5
    assert max(map(abs, notes)) < 0.5


def test_octave_step_is_twelve_semitones():
    notes = [n for n in pitch_contour(np.concatenate([voice(110), voice(220)]), RATE) if n is not None]
    assert notes[-2] - notes[1] == pytest.approx(12, abs=0.5)


def test_silence_has_no_notes():
    assert set(pitch_contour(quiet(0.5), RATE)) == {None}
    assert pitch_contour(quiet(0.001), RATE) == []


def test_trim_removes_outer_silence_only():
    speech = np.concatenate([voice(150), quiet(0.3), voice(150)])
    out = trim(np.concatenate([quiet(1), speech, quiet(2)]), RATE)
    assert len(out) / RATE == pytest.approx(len(speech) / RATE, abs=0.1)


def test_trim_of_silence_is_empty():
    assert len(trim(quiet(1), RATE)) == 0


def test_join_puts_the_pause_between_and_not_after():
    out = join([voice(150), voice(200)], RATE, pause=0.25)
    assert len(out) / RATE == pytest.approx(1.25, abs=0.1)
    assert abs(out[0]) < 0.01 and abs(out[-1]) < 0.01


def test_join_of_nothing_is_empty():
    assert len(join([], RATE)) == 0


def test_decode_stops_reading_very_long_recordings():
    file = io.BytesIO()
    wavfile.write(file, 8000, np.zeros(8000 * 600, dtype=np.int16))
    assert len(decode(file.getvalue(), 8000)) == 8000 * 120
