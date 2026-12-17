# Nautical Genesis

Turn scripts into natural speech on your own Mac. Scripts, voices and audio stay on this machine.

## Start

    ./genesis

Then open http://localhost:3000. Press Ctrl+C to stop.

Needs an Apple silicon Mac, [uv](https://docs.astral.sh/uv/), Node 24 with pnpm, and ffmpeg (`brew install ffmpeg`). Speech models download the first time each is used, about 7 GB in total.

## What it does

- **Scripts:** paste text and it splits into passages. Redo one passage without touching the rest. Earlier takes are kept.
- **Melody:** each passage shows the real pitch of its audio as notes on a staff.
- **Voices:** built in, designed from a description, or cloned from 3 to 30 seconds of speech with the speaker's consent.
- **Automatic check:** transcribes each new take and flags script words it did not hear.
- **Pronunciation:** spell a word the way it sounds; every voice uses it.
- **Export:** MP3, WAV, FLAC or M4A at -16 LUFS.

## Use it from code

The engine listens on http://127.0.0.1:8757, with live documentation at `/docs`.

    curl -X POST "http://127.0.0.1:8757/speak?format=mp3" \
      -H "content-type: application/json" \
      -d '{"text": "Hello from Genesis.", "voice_id": "maren"}' -o hello.mp3

`POST /speak/stream` returns 16-bit mono PCM at 24 kHz while it is being made.

## Develop

    cd engine && uv run python -m pytest     # engine tests
    cd engine && uv run python -m genesis    # engine only
    cd web && pnpm dev                       # studio with live reload
    cd web && pnpm vitest run                # studio tests

Settings: `GENESIS_DATA` (data folder, default `engine/data`), `GENESIS_PORT`, `GENESIS_HOSTS` (allowed host names), and `GENESIS_ENGINE` (engine address used by the studio, read when it is built).

The engine has no login and only accepts connections from this Mac. Add one before hosting it anywhere else. See [docs/design.md](docs/design.md) for how it is built and [PRODUCT.md](PRODUCT.md) for what it is for.
