"""Guess how an unknown English word sounds from its spelling, as the phonemes Kokoro expects.

Uses the letter-to-sound network from g2p-en (Apache 2.0) without importing the package,
which would download extra data.
"""
import re
import unicodedata
from functools import cache
from importlib.util import find_spec
from pathlib import Path

import numpy as np

_LETTERS = ["<pad>", "<unk>", "</s>", *"abcdefghijklmnopqrstuvwxyz"]
_VOWELS = {"AA": "ɑ", "AE": "æ", "AH": "ʌ", "AO": "ɔ", "AW": "W", "AY": "I", "EH": "ɛ", "ER": "ɜɹ", "EY": "A",
           "IH": "ɪ", "IY": "i", "OW": "O", "OY": "Y", "UH": "ʊ", "UW": "u"}
_CONSONANTS = {"B": "b", "CH": "ʧ", "D": "d", "DH": "ð", "F": "f", "G": "ɡ", "HH": "h", "JH": "ʤ", "K": "k", "L": "l",
               "M": "m", "N": "n", "NG": "ŋ", "P": "p", "R": "ɹ", "S": "s", "SH": "ʃ", "T": "t", "TH": "θ", "V": "v",
               "W": "w", "Y": "j", "Z": "z", "ZH": "ʒ"}
_STRESS = {"0": "", "1": "ˈ", "2": "ˌ"}
_SOUNDS = ["<pad>", "<unk>", "<s>", "</s>", *sorted([v + s for v in _VOWELS for s in "012"] + ["UW"] + list(_CONSONANTS))]


@cache
def _weights() -> dict[str, np.ndarray]:
    weights = dict(np.load(Path(find_spec("g2p_en").submodule_search_locations[0]) / "checkpoint20.npz"))
    assert len(weights["dec_emb"]) == len(_SOUNDS) and len(weights["enc_emb"]) == len(_LETTERS)
    return weights


def _step(w: dict, side: str, x: np.ndarray, h: np.ndarray) -> np.ndarray:
    """One step of a gated recurrent unit."""
    a = w[f"{side}_w_ih"] @ x + w[f"{side}_b_ih"]
    b = w[f"{side}_w_hh"] @ h + w[f"{side}_b_hh"]
    n = len(h)
    reset, keep = 1 / (1 + np.exp(-(a[:n] + b[:n]))), 1 / (1 + np.exp(-(a[n:2 * n] + b[n:2 * n])))
    return (1 - keep) * np.tanh(a[2 * n:] + reset * b[2 * n:]) + keep * h


def guess(word: str, british: bool = False) -> str | None:
    """Phonemes for `word`, or None if it has no Latin letters to work from."""
    letters = re.sub(r"[^a-z]", "", unicodedata.normalize("NFD", word).lower())
    if not letters:
        return None
    w = _weights()
    h = np.zeros(w["enc_w_hh"].shape[1], dtype=np.float32)
    for letter in [*letters, "</s>"]:
        h = _step(w, "enc", w["enc_emb"][_LETTERS.index(letter)], h)
    sound, out = _SOUNDS.index("<s>"), ""
    for _ in range(2 * len(letters) + 5):
        h = _step(w, "dec", w["dec_emb"][sound], h)
        sound = int(np.argmax(w["fc_w"] @ h + w["fc_b"]))
        name = _SOUNDS[sound]
        if name == "</s>":
            break
        if name in _CONSONANTS:
            out += _CONSONANTS[name]
        elif name[:2] in _VOWELS:
            stress = name[2:] or "0"
            vowel = "ə" if name == "AH0" else "əɹ" if name == "ER0" else _VOWELS[name[:2]]
            out += _STRESS[stress] + ("Q" if british and vowel == "O" else vowel)
    return out or None
