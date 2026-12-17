import re

import pytest

from genesis.text import apply_pronunciations, compare, split_passages


def squash(s):
    return re.sub(r"\s+", "", s)


@pytest.mark.parametrize("text", [
    "One. Two! Three?",
    "Dr. Okafor paid $4.75 at 9 a.m. for lunch. Then she left.",
    "word " * 400,
    "x" * 900,
    "First paragraph.\n\nSecond paragraph, with a \"quoted end.\" And more.",
    "今日は晴れです。明日は雨でしょう。" * 30,
])
def test_split_loses_nothing_and_respects_limit(text):
    parts = split_passages(text, limit=200)
    assert squash("".join(parts)) == squash(text)
    assert all(0 < len(p) <= 200 for p in parts)


def test_split_keeps_abbreviations_and_decimals_together():
    parts = split_passages("Dr. Okafor paid $4.75 for lunch. Mrs. Lind paid nothing.", limit=40)
    assert parts == ["Dr. Okafor paid $4.75 for lunch.", "Mrs. Lind paid nothing."]


def test_split_never_joins_paragraphs():
    assert split_passages("Short.\n\nAlso short.") == ["Short.", "Also short."]


def test_split_blank_is_empty():
    assert split_passages(" \n\n ") == []


def test_pronunciations_match_whole_words_once():
    entries = {"Cam": "Kam", "Kam": "WRONG", "SQL": "sequel"}
    assert apply_pronunciations("Cam's SQL camera, MySQL.", entries) == "Kam's sequel camera, MySQL."


def test_pronunciations_prefer_longest_and_allow_symbols():
    entries = {"New": "Noo", "New York": "Noo Yawk", "C++": "see plus plus"}
    assert apply_pronunciations("New York uses C++.", entries) == "Noo Yawk uses see plus plus."


def test_compare_ignores_case_and_punctuation():
    assert compare("The kettle clicked off.", "the kettle, clicked off") == {"error_rate": 0.0, "missing": []}


def test_compare_reports_dropped_names():
    result = compare("Siobhan and Thandeka flew home.", "and flew home.")
    assert result["missing"] == ["Siobhan", "Thandeka"]
    assert result["error_rate"] == pytest.approx(0.4)


def test_compare_catches_invented_words():
    assert compare("Hello there.", "Hello there my good friend")["error_rate"] == 1.5


def test_compare_accepts_spelling_variants_but_not_different_words():
    assert compare("The colour of Thandeka's boat", "The color of Thandika's boat")["missing"] == []
    assert compare("They can't sail at fifteen knots", "They can sail at fifty knots")["missing"] == ["can't", "fifteen"]


def test_compare_treats_digits_and_number_words_alike():
    assert compare("Eleven chairs, nine people, forty minutes.", "11 chairs, 9 people, 40 minutes.")["missing"] == []
    assert compare("On the 3rd, 1,250 people came.", "On the third, one thousand two hundred and fifty people came.")["missing"] == []
    assert compare("It opened in 1984.", "It opened in 1985.")["missing"] == ["1984"]


def test_compare_accepts_words_that_run_together():
    assert compare("Glass is slow to make.", "Glasses slow to make.")["missing"] == []
    assert compare("The red light stays on.", "The light stays on.")["missing"] == ["red"]


def test_a_dropped_word_does_not_hide_the_word_heard_after_it():
    assert compare("the old harbour wall", "the harbor wall")["missing"] == ["old"]
