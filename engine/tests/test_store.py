import pytest

from genesis.store import Store


@pytest.fixture
def store(tmp_path):
    return Store(tmp_path)


def passage(text, voice="maren", **extra):
    return {"text": text, "voice_id": voice, "settings": {"speed": 1.0}, **extra}


def take(store, passage_id, text="Hello."):
    return store.add_take(passage_id, text=text, voice_id="maren", settings={"speed": 1.0}, file="a.wav",
                          seconds=1.5, contour=[0.0, None, 2.5], guessed=["Okafor"])


def test_stock_voices_are_there_and_not_duplicated_on_restart(tmp_path):
    first = Store(tmp_path).voices()
    assert {"maren", "corvin", "harriet"} <= {v["id"] for v in first}
    assert len(Store(tmp_path).voices()) == len(first)


def test_script_round_trip_keeps_order_and_ids(store):
    project = store.add_project("Inlet")
    a, b = store.save_script(project["id"], [passage("One."), passage("Two.")])["passages"]
    swapped = store.save_script(project["id"], [passage("Two.", id=b["id"]), passage("One.", id=a["id"])])
    assert [p["id"] for p in swapped["passages"]] == [b["id"], a["id"]]


def test_takes_survive_edits_and_deletion_of_their_passage(store):
    project = store.add_project("Inlet")
    [p] = store.save_script(project["id"], [passage("Hello.")])["passages"]
    t = take(store, p["id"])
    [edited] = store.save_script(project["id"], [passage("Changed.", id=p["id"])])["passages"]
    assert edited["take"]["id"] == t["id"] and edited["take"]["text"] == "Hello."
    store.save_script(project["id"], [])
    assert [h["id"] for h in store.takes()] == [t["id"]]
    store.delete_project(project["id"])
    assert len(store.takes()) == 1


def test_new_take_is_chosen_and_an_older_one_can_be_restored(store):
    project = store.add_project("Inlet")
    [p] = store.save_script(project["id"], [passage("Hello.")])["passages"]
    old, new = take(store, p["id"]), take(store, p["id"])
    assert store.project(project["id"])["passages"][0]["take"]["id"] == new["id"]
    store.choose_take(old["id"])
    chosen = store.project(project["id"])["passages"][0]["take"]
    assert chosen["id"] == old["id"] and chosen["contour"] == [0.0, None, 2.5] and chosen["guessed"] == ["Okafor"]


def test_a_script_cannot_take_over_another_projects_passage(store):
    one, two = store.add_project("One"), store.add_project("Two")
    [p] = store.save_script(one["id"], [passage("Mine.")])["passages"]
    with pytest.raises(KeyError):
        store.save_script(two["id"], [passage("Stolen.", id=p["id"])])
    assert store.project(one["id"])["passages"][0]["text"] == "Mine."


def test_cloned_voice_needs_consent(store):
    voice = dict(name="Guest", description="", language="english", audio="g.wav", transcript="Hi there.")
    with pytest.raises(ValueError):
        store.add_voice(origin="cloned", consent=None, **voice)
    saved = store.add_voice(origin="cloned", consent="I have the speaker's permission.", **voice)
    assert saved["consent"] and saved["consent_at"]


def test_stock_voices_cannot_be_deleted_but_own_voices_can(store):
    with pytest.raises(ValueError):
        store.delete_voice("maren")
    mine = store.add_voice(origin="designed", consent=None, name="New", description="", language="english", audio="n.wav", transcript="Hi.")
    store.delete_voice(mine["id"])
    assert mine["id"] not in {v["id"] for v in store.voices()}


def test_unknown_ids_raise(store):
    for call in (store.project, store.take, store.voice, store.choose_take, store.delete_project):
        with pytest.raises(KeyError):
            call("nope")


def test_pronunciations(store):
    store.set_pronunciation("Siobhan", "Shi-vawn")
    store.set_pronunciation("Siobhan", "Shivawn")
    assert store.pronunciations() == {"Siobhan": "Shivawn"}
    store.delete_pronunciation("Siobhan")
    assert store.pronunciations() == {}


def test_the_editor_may_choose_ids_for_new_passages(store):
    project = store.add_project("Inlet")
    [p] = store.save_script(project["id"], [passage("New.", id="a" * 32)])["passages"]
    assert p["id"] == "a" * 32
