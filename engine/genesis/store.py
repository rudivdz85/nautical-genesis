"""Everything Genesis remembers: voices, scripts, takes and pronunciations, in one SQLite file."""
import json
import sqlite3
import threading
import uuid
from pathlib import Path

STOCK = Path(__file__).parent.parent / "voices"

_SCHEMA = """
CREATE TABLE IF NOT EXISTS voices (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL, language TEXT NOT NULL,
  origin TEXT NOT NULL CHECK (origin IN ('stock', 'designed', 'cloned')), engine TEXT NOT NULL,
  ref TEXT, audio TEXT, transcript TEXT, consent TEXT, consent_at TEXT,
  created TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (origin != 'cloned' OR consent IS NOT NULL));
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY, title TEXT NOT NULL,
  created TEXT NOT NULL DEFAULT (datetime('now')), updated TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS passages (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects ON DELETE CASCADE, position INTEGER NOT NULL,
  text TEXT NOT NULL, voice_id TEXT NOT NULL, settings TEXT NOT NULL,
  take_id TEXT REFERENCES takes ON DELETE SET NULL);
CREATE TABLE IF NOT EXISTS takes (
  id TEXT PRIMARY KEY, passage_id TEXT REFERENCES passages ON DELETE SET NULL, text TEXT NOT NULL,
  voice_id TEXT NOT NULL, voice_name TEXT NOT NULL, settings TEXT NOT NULL, file TEXT NOT NULL, seconds REAL NOT NULL,
  contour TEXT NOT NULL, guessed TEXT NOT NULL, heard TEXT, created TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS passages_by_project ON passages (project_id, position);
CREATE INDEX IF NOT EXISTS takes_by_passage ON takes (passage_id);
CREATE TABLE IF NOT EXISTS pronunciations (word TEXT PRIMARY KEY, say TEXT NOT NULL);
"""
_JSON = ("settings", "contour", "guessed", "heard")


def _new_id() -> str:
    return uuid.uuid4().hex


def _read(row: sqlite3.Row) -> dict:
    return {k: json.loads(row[k]) if k in _JSON and row[k] else row[k] for k in row.keys()}


class Store:
    def __init__(self, root: Path):
        self.root = Path(root)
        self.root.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        self._db = sqlite3.connect(self.root / "genesis.db", check_same_thread=False)
        self._db.row_factory = sqlite3.Row
        self._db.execute("PRAGMA journal_mode = WAL")
        self._db.execute("PRAGMA foreign_keys = ON")
        self._db.executescript(_SCHEMA)
        with self._lock, self._db:
            for v in json.loads((STOCK / "stock.json").read_text()):
                audio = str(STOCK / v["audio"]) if v.get("audio") else None
                self._db.execute("INSERT OR REPLACE INTO voices (id, name, description, language, origin, engine, ref, audio, transcript) "
                                 "VALUES (?, ?, ?, ?, 'stock', ?, ?, ?, ?)",
                                 (v["id"], v["name"], v["description"], v["language"], v["engine"], v.get("ref"), audio, v.get("transcript")))

    def _all(self, sql: str, *args) -> list[dict]:
        with self._lock:
            return [_read(r) for r in self._db.execute(sql, args)]

    def _one(self, sql: str, *args) -> dict:
        if not (rows := self._all(sql, *args)):
            raise KeyError(args[0])
        return rows[0]

    def _write(self, sql: str, *args) -> None:
        """Run one change; raise KeyError if it touched nothing."""
        with self._lock, self._db:
            if not self._db.execute(sql, args).rowcount:
                raise KeyError(args[-1])

    # Voices
    def voices(self) -> list[dict]:
        return self._all("SELECT * FROM voices ORDER BY origin = 'stock', created DESC, rowid")

    def voice(self, id: str) -> dict:
        return self._one("SELECT * FROM voices WHERE id = ?", id)

    def add_voice(self, *, name: str, description: str, language: str, origin: str, audio: str, transcript: str, consent: str | None) -> dict:
        if origin == "cloned" and not (consent or "").strip():
            raise ValueError("Confirm that the speaker agreed before cloning their voice.")
        id = _new_id()
        self._write("INSERT INTO voices (id, name, description, language, origin, engine, audio, transcript, consent, consent_at) "
                    "VALUES (?, ?, ?, ?, ?, 'clone', ?, ?, ?, CASE WHEN ? THEN datetime('now') END)",
                    id, name, description, language, origin, audio, transcript, consent, bool(consent))
        return self.voice(id)

    def delete_voice(self, id: str) -> None:
        if self.voice(id)["origin"] == "stock":
            raise ValueError("Built-in voices cannot be deleted.")
        self._write("DELETE FROM voices WHERE id = ?", id)

    # Projects
    def projects(self) -> list[dict]:
        return self._all("SELECT p.*, COUNT(s.id) AS passage_count, COUNT(s.take_id) AS ready_count "
                         "FROM projects p LEFT JOIN passages s ON s.project_id = p.id GROUP BY p.id ORDER BY p.updated DESC, p.rowid DESC")

    def project(self, id: str) -> dict:
        project = self._one("SELECT * FROM projects WHERE id = ?", id)
        takes = {t["id"]: t for t in self._all("SELECT t.* FROM takes t JOIN passages s ON s.take_id = t.id WHERE s.project_id = ?", id)}
        passages = self._all("SELECT * FROM passages WHERE project_id = ? ORDER BY position", id)
        return project | {"passages": [p | {"take": takes.get(p["take_id"])} for p in passages]}

    def add_project(self, title: str) -> dict:
        id = _new_id()
        self._write("INSERT INTO projects (id, title) VALUES (?, ?)", id, title)
        return self.project(id)

    def rename_project(self, id: str, title: str) -> None:
        self._write("UPDATE projects SET title = ?, updated = datetime('now') WHERE id = ?", title, id)

    def delete_project(self, id: str) -> None:
        self._write("DELETE FROM projects WHERE id = ?", id)

    def save_script(self, project_id: str, passages: list[dict]) -> dict:
        """Replace the script. Passages sent with their id keep their takes; takes of removed passages stay in history."""
        with self._lock, self._db:
            self.project(project_id)
            existing = {r["id"] for r in self._db.execute("SELECT id FROM passages WHERE project_id = ?", (project_id,))}
            kept = {p["id"] for p in passages if p.get("id")}
            for id in kept - existing:  # new ids may come from the editor, but never from another script
                if self._all("SELECT id FROM passages WHERE id = ?", id):
                    raise KeyError(id)
            self._db.executemany("DELETE FROM passages WHERE id = ?", [(id,) for id in existing - kept])
            self._db.executemany(
                "INSERT INTO passages (id, project_id, position, text, voice_id, settings) VALUES (?, ?, ?, ?, ?, ?) "
                "ON CONFLICT (id) DO UPDATE SET position = excluded.position, text = excluded.text, "
                "voice_id = excluded.voice_id, settings = excluded.settings",
                [(p.get("id") or _new_id(), project_id, i, p["text"], p["voice_id"], json.dumps(p["settings"])) for i, p in enumerate(passages)])
            self._db.execute("UPDATE projects SET updated = datetime('now') WHERE id = ?", (project_id,))
        return self.project(project_id)

    def passage(self, id: str) -> dict:
        return self._one("SELECT * FROM passages WHERE id = ?", id)

    # Takes
    def takes(self, search: str = "", limit: int = 100, offset: int = 0) -> list[dict]:
        return self._all("SELECT * FROM takes WHERE instr(lower(text || ' ' || voice_name), lower(?)) ORDER BY created DESC, rowid DESC LIMIT ? OFFSET ?",
                         search, limit, offset)

    def passage_takes(self, passage_id: str) -> list[dict]:
        return self._all("SELECT * FROM takes WHERE passage_id = ? ORDER BY created DESC, rowid DESC", passage_id)

    def take(self, id: str) -> dict:
        return self._one("SELECT * FROM takes WHERE id = ?", id)

    def add_take(self, passage_id: str | None, *, text: str, voice_id: str, settings: dict, file: str, seconds: float,
                 contour: list, guessed: list[str]) -> dict:
        id = _new_id()
        with self._lock, self._db:
            # The passage may have been deleted while its audio was being made; the take is still kept.
            if passage_id and not self._all("SELECT id FROM passages WHERE id = ?", passage_id):
                passage_id = None
            self._db.execute("INSERT INTO takes (id, passage_id, text, voice_id, voice_name, settings, file, seconds, contour, guessed) "
                             "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                             (id, passage_id, text, voice_id, self.voice(voice_id)["name"], json.dumps(settings), file, seconds,
                              json.dumps(contour), json.dumps(guessed)))
            self._db.execute("UPDATE passages SET take_id = ? WHERE id = ?", (id, passage_id))
        return self.take(id)

    def choose_take(self, id: str) -> None:
        self._write("UPDATE passages SET take_id = ?1 WHERE id = (SELECT passage_id FROM takes WHERE id = ?1)", id)

    def set_heard(self, id: str, heard: dict) -> dict:
        self._write("UPDATE takes SET heard = ? WHERE id = ?", json.dumps(heard), id)
        return self.take(id)

    def delete_take(self, id: str) -> None:
        self._write("DELETE FROM takes WHERE id = ?", id)

    # Pronunciations
    def pronunciations(self) -> dict[str, str]:
        return {r["word"]: r["say"] for r in self._all("SELECT * FROM pronunciations ORDER BY word COLLATE NOCASE")}

    def set_pronunciation(self, word: str, say: str) -> None:
        self._write("INSERT INTO pronunciations VALUES (?, ?) ON CONFLICT (word) DO UPDATE SET say = excluded.say", word, say)

    def delete_pronunciation(self, word: str) -> None:
        self._write("DELETE FROM pronunciations WHERE word = ?", word)
