#!/usr/bin/env python3
"""
Generate one English TTS audio file per entry in sources/connectors.txt.

Each non-empty line of connectors.txt has the form:

    <english expressions>; <catalan translation>

Only the English part is spoken (the Catalan half is ignored). One MP3 per line,
numbered in document order, plus an index.tsv / README.md describing every file.

Usage:
    python3 scripts/make_voices.py [--voice en-GB-SoniaNeural] [--rate -8%]
                                   [--jobs 4] [--force]

Requires the `edge-tts` CLI on PATH (or in .ttsvenv/bin). Falls back to
espeak-ng + ffmpeg for any entry the online service refuses.
"""

from __future__ import annotations

import argparse
import concurrent.futures as futures
import csv
import json
import os
import re
import shutil
import subprocess
import sys
import time
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "sources" / "connectors.txt"
OUTDIR = ROOT / "sources" / "voices"

# Hand-tuned spoken forms. The document uses "/" for alternatives, which reads
# badly as "a, b" in some lines, and marks grammatical slots with SVC / NOUN.
OVERRIDES = {
    "the reason why SVC": "the reason why",
    "the reason for NOUN": "the reason for",
    # Slash alternatives that need the shared words repeated to be intelligible.
    "to begin / start with": "to begin with, to start with",
    "in some / most cases": "in some cases, in most cases",
    "on / for business": "on business, for business",
}


def spoken_form(english: str) -> str:
    """Turn a glossary line into something that sounds natural when read aloud."""
    text = english.strip()
    if text in OVERRIDES:
        return OVERRIDES[text]

    # Drop grammatical placeholders used in the document.
    text = re.sub(r"\bSVC\b", "", text)
    text = re.sub(r"\bNOUN\b", "", text)
    # "(and) yet" -> "and yet"; any remaining brackets just disappear.
    text = text.replace("(", "").replace(")", "")
    # "a / b" marks alternatives: a comma gives a natural pause between them.
    text = re.sub(r"\s*/\s*", ", ", text)
    text = re.sub(r"\s+", " ", text).strip(" ,;")
    return text


def slugify(english: str, maxlen: int = 58) -> str:
    text = unicodedata.normalize("NFKD", english)
    text = text.replace("&", " and ")
    text = re.sub(r"['’]", "", text)
    text = re.sub(r"[^A-Za-z0-9]+", "-", text).strip("-").lower()
    if len(text) > maxlen:
        text = text[:maxlen].rstrip("-")
    return text or "entry"


def parse_source() -> list[dict]:
    entries = []
    for raw in SOURCE.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line:
            continue
        if ";" in line:
            english, catalan = line.split(";", 1)
        else:
            english, catalan = line, ""
        english = english.strip()
        catalan = catalan.strip()
        if not english:
            continue
        entries.append(
            {
                "english": english,
                "spoken": spoken_form(english),
                "catalan": catalan,
            }
        )
    return entries


def find_edge_tts() -> str | None:
    local = ROOT / ".ttsvenv" / "bin" / "edge-tts"
    if local.is_file() and os.access(local, os.X_OK):
        return str(local)
    return shutil.which("edge-tts")


def probe_duration(path: Path) -> float:
    try:
        out = subprocess.run(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration",
             "-of", "csv=p=0", str(path)],
            capture_output=True, text=True, timeout=30,
        )
        return float(out.stdout.strip() or 0)
    except Exception:
        return 0.0


def synth_edge(edge: str, text: str, voice: str, rate: str, out: Path) -> None:
    tmp = out.with_suffix(".part.mp3")
    cmd = [edge, "-t", text, "-v", voice, f"--rate={rate}", "--write-media", str(tmp)]
    res = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
    if res.returncode != 0 or not tmp.exists() or tmp.stat().st_size < 1024:
        tmp.unlink(missing_ok=True)
        raise RuntimeError(f"edge-tts failed: {(res.stderr or res.stdout).strip()[:300]}")
    tmp.replace(out)


def synth_espeak(text: str, out: Path, voice: str = "en-gb", speed: int = 150) -> None:
    wav = out.with_suffix(".part.wav")
    subprocess.run(
        ["espeak-ng", "-v", voice, "-s", str(speed), "-w", str(wav), text],
        check=True, capture_output=True, timeout=60,
    )
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-i", str(wav), "-codec:a", "libmp3lame",
         "-q:a", "4", str(out)],
        check=True, capture_output=True, timeout=120,
    )
    wav.unlink(missing_ok=True)


def make_one(entry: dict, edge: str | None, voice: str, rate: str, force: bool) -> dict:
    out = OUTDIR / entry["file"]
    if out.exists() and not force and probe_duration(out) > 0.3:
        entry["engine"] = entry.get("engine", "edge-tts")
        entry["duration"] = round(probe_duration(out), 2)
        entry["status"] = "cached"
        return entry

    last_err = ""
    if edge:
        for attempt in range(4):
            try:
                synth_edge(edge, entry["spoken"], voice, rate, out)
                entry["engine"] = "edge-tts"
                break
            except Exception as exc:  # noqa: BLE001 - retried, then falls back
                last_err = str(exc)
                time.sleep(1.5 * (attempt + 1))
        else:
            edge = None

    if not out.exists() or out.stat().st_size < 1024:
        if shutil.which("espeak-ng"):
            synth_espeak(entry["spoken"], out)
            entry["engine"] = "espeak-ng"
            last_err = last_err or "espeak fallback"
        else:
            entry["status"] = "failed"
            entry["error"] = last_err
            entry["engine"] = "none"
            return entry

    entry["duration"] = round(probe_duration(out), 2)
    entry["status"] = "ok" if entry.get("engine") == "edge-tts" else "fallback"
    return entry


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--voice", default="en-GB-SoniaNeural")
    ap.add_argument("--rate", default="-8%")
    ap.add_argument("--jobs", type=int, default=4)
    ap.add_argument("--force", action="store_true", help="regenerate existing files")
    args = ap.parse_args()

    entries = parse_source()
    width = max(3, len(str(len(entries))))
    for i, entry in enumerate(entries, start=1):
        entry["n"] = i
        entry["file"] = f"{i:0{width}d}-{slugify(entry['english'])}.mp3"

    OUTDIR.mkdir(parents=True, exist_ok=True)
    edge = find_edge_tts()
    print(f"{len(entries)} entries -> {OUTDIR}", flush=True)
    print(f"engine: {'edge-tts ' + args.voice if edge else 'espeak-ng fallback'}", flush=True)

    done = 0
    results = []
    with futures.ThreadPoolExecutor(max_workers=args.jobs) as pool:
        futs = [pool.submit(make_one, e, edge, args.voice, args.rate, args.force) for e in entries]
        for fut in futures.as_completed(futs):
            entry = fut.result()
            results.append(entry)
            done += 1
            if done % 10 == 0 or done == len(entries):
                print(f"  {done}/{len(entries)}", flush=True)

    results.sort(key=lambda e: e["n"])

    with (OUTDIR / "index.tsv").open("w", encoding="utf-8", newline="") as fh:
        w = csv.writer(fh, delimiter="\t", lineterminator="\n")
        w.writerow(["file", "english", "spoken", "catalan", "duration_s", "engine"])
        for e in results:
            w.writerow([e["file"], e["english"], e["spoken"], e["catalan"],
                        e.get("duration", 0), e.get("engine", "")])

    (OUTDIR / "index.json").write_text(
        json.dumps(
            [{k: e.get(k) for k in ("n", "file", "english", "spoken", "catalan",
                                    "duration", "engine", "status")} for e in results],
            ensure_ascii=False, indent=2,
        ) + "\n",
        encoding="utf-8",
    )

    total = sum(e.get("duration", 0) for e in results)
    bad = [e for e in results if e.get("status") in ("failed", "fallback")]
    print(f"\ndone: {len(results)} files, {total/60:.1f} min of audio")
    if bad:
        print("needs attention:", ", ".join(e["file"] for e in bad))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
