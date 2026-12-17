# Nautical Genesis: technical design

Product decisions live in PRODUCT.md. This file records how it is built and why.

## Shape

- `engine/`: Python service (FastAPI, MLX). Generates speech and owns all data: SQLite plus audio files in `engine/data/`.
- `web/`: Next.js interface. Holds no data and calls the engine over HTTP.

Moving to a cloud GPU means moving `engine/` and pointing `web/` at its new address. MLX only runs on Apple chips, so the model adapter must be replaced at that point; the HTTP API stays the same.

## Models (measured on an Apple M2 with 16 GB, 17 December 2026)

| Use | Model | Speed | Licence |
|---|---|---|---|
| Stock voices | Kokoro-82M bf16 | 8.5-11.7x real time | Apache 2.0 |
| Cloned voices | Qwen3-TTS 0.6B Base 8-bit | 1.1-1.5x real time, first audio 1.4 s when streamed | Apache 2.0 |
| Designing voices | Qwen3-TTS 1.7B VoiceDesign 8-bit | 0.9-1.1x real time | Apache 2.0 |
| Checking | Whisper large-v3-turbo | not measured | MIT, per the OpenAI model card |

Only one large model stays in memory at a time. It is released after 10 minutes without use, because the engine can run all day (`./genesis login on`); the next passage in a cloned or designed voice then takes a few seconds longer to start. Kokoro stays loaded. MLX's cache of freed memory is capped at 256 MB: without the cap, memory between requests reached 3.4 GB and peaked at 5.3 GB on long text.

## Approaches considered

1. Local models behind our own service (chosen): private, free per use, can move later.
2. Front end for a hosted speech API: quickest, but costs per character and sends scripts away.
3. Everything inside the Next.js server: one process, but the speech models need Python.

## Rules

- Long scripts are split into passages at sentence ends. Each passage keeps its own takes.
- No word is dropped silently. Words the model cannot pronounce get a fallback and a visible warning.
- Finished audio can be transcribed and compared with the script; mismatches are flagged.
- Final exports are loudness-normalised once, to -16 LUFS with a -1 dBTP ceiling.
- Cloning requires a recorded confirmation that the speaker consented.
- espeak-ng is not used: it is GPL, which conflicts with selling a closed product.
