# Nautical Genesis

A voice studio that runs on your own Mac. Paste in a script and it reads it aloud, passage by passage. Scripts, voices and audio stay on the machine.

![The studio: a script in four passages, each with its melody drawn as square notes on a red staff, and voice and speed controls on the right](docs/studio.png)

*Each passage shows the pitch of its own audio, so a flat or odd reading is visible before you play it.*

## Decisions worth reading

**Only the bad passage gets redone.** Long scripts split at sentence ends, and every passage keeps its own takes. See [`text.py`](engine/genesis/text.py) and [`store.py`](engine/genesis/store.py).

**It checks its own work.** A second model listens to each take and writes down what it heard. Words from the script that are missing get flagged. See `check_take` in [`app.py`](engine/genesis/app.py).

**Consent is enforced twice.** Cloning a voice needs a recorded confirmation that the speaker agreed. The API refuses without one, and so does the database itself.

**It has to fit on a 16 GB laptop.** Only one large model stays loaded, and it's released after 10 minutes without use. Capping the cache of freed memory fixed a peak of 5.3 GB on long text. The measured speeds and memory are in [docs/design.md](docs/design.md).

**Other websites can't use it.** The engine has no login because it only listens on this Mac, so it checks where each request came from and refuses pages from elsewhere.

## Start

    ./genesis

Then open http://localhost:3000. Press Ctrl+C to stop.

Needs an Apple silicon Mac, [uv](https://docs.astral.sh/uv/), Node 24 with pnpm, and ffmpeg (`brew install ffmpeg`). Speech models download the first time each is used, about 7 GB in total.

## Keep the engine running

    ./genesis login on     # start the speech engine now and at every login
    ./genesis login off    # stop it, and stop starting it at login

Use this when other apps on this Mac speak through Genesis. It runs the engine without the studio, loads the voice Sabine so the first request is quick, and uses about 0.6 GB of memory between requests. `./genesis` then uses that engine and leaves it running when you press Ctrl+C. Run `./genesis login on` again after updating Genesis or changing the engine's code.

The engine's output is thrown away, because the speech libraries can print parts of the text they read. To see errors, turn the login start off and run the engine yourself.

## What it does

- **Scripts:** paste text, pick a voice for each passage, and redo any one of them. Earlier takes are kept.
- **Melody:** the real pitch of each take, drawn as notes on a staff.
- **Voices:** built in, designed from a description, or cloned from 3 to 30 seconds of speech with the speaker's consent.
- **Automatic check:** transcribes each new take and flags script words it did not hear.
- **Pronunciation:** spell a word the way it sounds; every voice uses it.
- **Export:** MP3, WAV, FLAC or M4A at -16 LUFS.

## How it's built

| Folder | What it is |
|---|---|
| `engine/` | Python, FastAPI and MLX. Runs the speech models and owns all the data, in SQLite |
| `web/` | Next.js, React, Tailwind CSS and Anime.js. Holds no data and talks to the engine over HTTP |

The idea, the structure and the decisions are mine. Claude writes the code and stops at checkpoints I set, and nothing moves on until the step matches what I decided.

## Use it from code

The engine listens on http://127.0.0.1:8757, with live documentation at `/docs`.

    curl -X POST "http://127.0.0.1:8757/speak?format=mp3" \
      -H "content-type: application/json" \
      -d '{"text": "Hello from Genesis.", "voice_id": "maren"}' -o hello.mp3

`POST /speak/stream` returns 16-bit mono PCM at 24 kHz while it is being made. It stores neither the text nor the audio.

## Develop

    cd engine && uv run python -m pytest     # 67 engine tests
    cd engine && uv run python -m genesis    # engine only
    cd web && pnpm dev                       # studio with live reload
    cd web && pnpm vitest run                # 5 studio tests

Settings: `GENESIS_DATA` (data folder, default `engine/data`), `GENESIS_PORT`, `GENESIS_HOSTS` (allowed host names), `GENESIS_WARM` (id of a voice to load at start), and `GENESIS_ENGINE` (engine address used by the studio, read when it is built). They apply to an engine you start yourself, not to the one started at login.

The engine has no login and only accepts connections from this Mac. Add one before hosting it anywhere else. See [docs/design.md](docs/design.md) for how it is built and [PRODUCT.md](PRODUCT.md) for what it is for.

## Licence

© 2026 Rudi van der Zee. You're welcome to read it. It isn't licensed for reuse. The speech models keep their own licences, listed in [docs/design.md](docs/design.md).
