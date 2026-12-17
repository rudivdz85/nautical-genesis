# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Builder's call, following the owner's other recent apps: Next.js, React, Tailwind CSS 4, Anime.js 5, Vitest, pnpm. Speech generation runs in a separate Python service.

## Users

The owner, working alone on their own Mac, turning written scripts into finished voice audio. Confirmed: single user first, with the option to sell it later.

## Product Purpose

Nautical Genesis turns text into natural, expressive speech: choose or create a voice, shape the delivery, generate, fix only the passages that need it, and export. Success is audio good enough to publish, in a workflow with the same range of capability as the leading commercial voice studios.

## Positioning

Speech is generated on the user's own machine. Scripts and voice samples do not leave it, and a retry costs nothing.

## Operating Context

- Runs locally on an Apple M2 with 16 GB of memory.
- The speech engine is a separate service behind an HTTP API, so it can move to a GPU server without changing the app (confirmed: "Mac now, cloud-ready").
- Disk space is tight. Start with compact models; add larger ones after the owner frees space.

## Capabilities and Constraints

Confirmed:

- Only models whose code and weights both permit commercial use.
- No accounts, billing or usage limits in the first version.

Planned for the first version (builder's call, from the capability research):

- Script editor with voice, model, delivery controls, speed and seed.
- Voice library with search, filters and previews.
- Voice cloning from a short sample, only after the user confirms they have the speaker's consent.
- Long scripts split into passages that can be regenerated one at a time.
- Pronunciation dictionary.
- Generation history with replay, reuse of settings and download.
- A documented HTTP API, including streaming.

Out of the first version: dubbing, sound effects, voice changing, standalone transcription, team features.

Settled while building (builder's calls):

- Speech models are listed in docs/design.md. The chosen voice decides the model, so there is no separate model menu.
- Built-in voices speak English. Designed and cloned voices speak English, Chinese, Japanese, Korean, German, French, Russian, Portuguese, Spanish or Italian.
- Voices can be designed from a text description.

## Brand Commitments

- Name: Nautical Genesis.
- Original identity, interface, copy and voices. Other voice products are references for capability only, never for look, wording or voice names.

## Evidence on Hand

None yet: no users, testimonials, benchmarks or sample audio. Do not invent any. Speed and quality figures must come from measurements on the owner's machine.

## Product Principles

1. The script is the centre of the work; controls serve it.
2. Never make someone redo good audio to fix bad audio.
3. Say what the engine can actually do. Hide controls a model does not support.
4. A cloned voice belongs to a person. Consent comes before cloning.
