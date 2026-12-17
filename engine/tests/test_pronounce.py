import pytest

from genesis.pronounce import guess


@pytest.mark.parametrize("word, sounds", [("blick", "blˈɪk"), ("Okafor", "ˈOkəfɔɹ"), ("Kubernetes", None), ("Gqeberha", None), ("Zoë", None)])
def test_guess_gives_sounds_for_unknown_words(word, sounds):
    result = guess(word)
    assert result and "ˈ" in result
    if word == "blick":
        assert result == sounds


def test_guess_admits_when_it_cannot():
    assert guess("東京") is None
    assert guess("42") is None
