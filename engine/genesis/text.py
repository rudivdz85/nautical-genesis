"""Splitting scripts into passages, applying pronunciations, and checking audio transcripts."""
import re
from collections.abc import Iterator, Set
from difflib import SequenceMatcher

from num2words import num2words

_END = re.compile(r"""[.!?…]+["'”’)\]]*\s+|[。！？]+[」』”’]*\s*""")
_CLAUSE = re.compile(r"[,;:]\s+|[，、；：—–]")
_TITLES = {"dr", "mr", "mrs", "ms", "prof", "st", "vs", "fig", "e.g", "i.e"}
_NUMBER = re.compile(r"(\d{1,3}(?:,\d{3})+|\d{1,15})(st|nd|rd|th)?")
_WORD = re.compile(r"\d{1,3}(?:,\d{3})+(?!\d)|[\u3040-\u30ff\u3400-\u9fff]|[^\W_\u3040-\u30ff\u3400-\u9fff]+(?:'[^\W_]+)*")
_SPOKEN = {"dr": "doctor", "mr": "mister", "mrs": "missus"}


def split_passages(text: str, limit: int = 240) -> list[str]:
    """Split at paragraph and sentence ends, then group short sentences up to `limit` characters."""
    passages = []
    for paragraph in re.split(r"\s*\n\s*", text.strip()):
        current = ""
        for piece in (p for s in _sentences(paragraph) for p in _fit(s, limit)):
            gap = "" if current[-1:] in "。！？」』" else " "
            if current and len(current) + len(gap) + len(piece) <= limit:
                current += gap + piece
            else:
                if current:
                    passages.append(current)
                current = piece
        if current:
            passages.append(current)
    return passages


def _sentences(paragraph: str) -> Iterator[str]:
    start = 0
    for end in _END.finditer(paragraph):
        if end.group()[0] == ".":
            word = paragraph[start:end.start()].split(" ")[-1].lstrip("(\"'“‘").lower()
            if word in _TITLES or paragraph[end.end():end.end() + 1].islower():
                continue
        yield paragraph[start:end.end()].strip()
        start = end.end()
    if paragraph[start:].strip():
        yield paragraph[start:].strip()


def _fit(sentence: str, limit: int) -> Iterator[str]:
    while len(sentence) > limit:
        cut = max((m.end() for m in _CLAUSE.finditer(sentence[:limit])), default=0)
        if cut < limit // 3:
            cut = sentence.rfind(" ", 0, limit + 1)
        if cut <= 0:
            cut = limit
        yield sentence[:cut].strip()
        sentence = sentence[cut:].strip()
    if sentence:
        yield sentence


def apply_pronunciations(text: str, entries: dict[str, str]) -> str:
    """Replace whole words in one pass, longest first, so replacements are never replaced again."""
    words = sorted(filter(None, entries), key=len, reverse=True)
    if not words:
        return text
    pattern = r"(?<!\w)(?:" + "|".join(map(re.escape, words)) + r")(?!\w)"
    return re.sub(pattern, lambda m: entries[m.group()], text)


def compare(script: str, heard: str, respelled: Set[str] = frozenset()) -> dict:
    """Word error rate of a transcript against the script, plus the script words that did not match.

    A transcript cannot know how `respelled` words are written, so they only count when nothing was heard in their place.
    """
    wanted, spoken = _words(script), _words(heard)
    errors, missing = 0, {}
    matcher = SequenceMatcher(None, [w for w, _ in wanted], [w for w, _ in spoken], autojunk=False)
    for op, i1, i2, j1, j2 in matcher.get_opcodes():
        if op == "equal" or _alike("".join(w for w, _ in wanted[i1:i2]), "".join(w for w, _ in spoken[j1:j2])):
            continue
        # Transcripts spell names and British words their own way, so near-identical spellings count as correct.
        close = {i for i in range(i1, i2) if any(_alike(wanted[i][0], w) for w, _ in spoken[j1:j2])}
        if op == "replace":
            close |= {i for i in range(i1, i2) if wanted[i][1].group() in respelled}
        errors += max(max(i2 - i1, j2 - j1) - len(close), 0)
        missing |= {wanted[i][1].start(): wanted[i][1].group() for i in range(i1, i2) if i not in close}
    return {"error_rate": errors / max(len(wanted), 1), "missing": list(missing.values())}


def _alike(a: str, b: str) -> bool:
    return SequenceMatcher(None, a, b).ratio() >= 0.85


def words_of(text: str) -> list[str]:
    return [m.group() for _, m in _words(text)]


def _words(text: str) -> list[tuple[str, re.Match]]:
    """Each word as it is spoken, paired with where it came from. Digits become number words."""
    pairs = []
    for match in _WORD.finditer(text.replace("’", "'")):
        word = match.group().casefold()
        if number := _NUMBER.fullmatch(word):
            kind = "ordinal" if number[2] else "cardinal"
            word = num2words(int(number[1].replace(",", "")), to=kind).replace("-", " ").replace(",", "").replace(" and ", " ")
        pairs += [(_SPOKEN.get(w, w), match) for w in word.split()]
    return pairs
