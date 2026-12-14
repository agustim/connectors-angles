# Connectors & adverbs — English audio

One MP3 per entry of [`../connectors.txt`](../connectors.txt): **135 files, English only**
(the Catalan half of each line is not spoken).

- **Voice:** `en-GB-SoniaNeural` (Microsoft Edge neural voice, British English), rate `-8%` for learners.
- **Format:** MP3, mono, ~2.1 MB total, 5.2 minutes of audio.
- **Naming:** `NNN-slug.mp3`, numbered in the same order as `connectors.txt`.
  e.g. `001-in-the-first-place-first-firstly.mp3`, `016-but.mp3`, `135-now-and-then.mp3`.

## Index

| File | Contents |
| --- | --- |
| `index.tsv` | `file`, `english`, `spoken`, `catalan`, `duration_s`, `engine` — one row per file |
| `index.json` | Same data as JSON, for apps / flashcards |

## How the text was prepared for speech

The glossary uses `/` for alternatives and a few grammatical placeholders, which read badly
aloud, so the spoken text differs slightly from the written entry:

| Written | Spoken |
| --- | --- |
| `next / then / later` | `next, then, later` |
| `to begin / start with` | `to begin with, to start with` |
| `in some / most cases` | `in some cases, in most cases` |
| `on / for business` | `on business, for business` |
| `the reason why SVC` | `the reason why` |
| `the reason for NOUN` | `the reason for` |
| `however, nevertheless, (and) yet` | `however, nevertheless, and yet` |

Every such case is visible in the `spoken` column of the index.

## Regenerating

```sh
python3 scripts/make_voices.py            # skips files that already exist
python3 scripts/make_voices.py --force    # regenerate everything
```

Needs `edge-tts` (≥ 7.4 — older releases fail with `403 WSServerHandshakeError`), `ffmpeg` and
`ffprobe`:

```sh
python3 -m venv .ttsvenv && .ttsvenv/bin/pip install -U edge-tts
```

The script picks up `.ttsvenv/bin/edge-tts` automatically. Any entry the online service refuses
is retried, then falls back to offline `espeak-ng`; the `engine` column records which was used
(all 135 files here are `edge-tts`).
