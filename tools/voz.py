#!/usr/bin/env python3
"""Records the fixed lines of Magno (data/magno/falas.json) with Piper, offline, and lists them in data/magno/vozes.json.

Only new or changed lines are recorded; recordings of lines that no longer exist are removed.
Run it with the Python that has piper-tts installed; it also needs ffmpeg. See docs/desenvolvimento.md.
    python tools/voz.py <voice.onnx>
"""
import hashlib, io, json, subprocess, sys, wave
from pathlib import Path

from piper_tts import PiperVoice

ROOT = Path(__file__).resolve().parent.parent
LIST, AUDIO = ROOT / "data/magno/vozes.json", ROOT / "assets/audio/magno"
PITCH = .85  # below 1 is deeper: Magno is an old stone tower

if len(sys.argv) != 2:
    sys.exit(__doc__)
voice = PiperVoice.load(sys.argv[1])
lines = [t for ts in json.loads((ROOT / "data/magno/falas.json").read_text("utf-8")).values() for t in ts]
AUDIO.mkdir(parents=True, exist_ok=True)
takes = {}
for text in lines:
    out = AUDIO / f"{hashlib.sha1(text.encode()).hexdigest()[:12]}.mp3"
    takes[text] = out.relative_to(ROOT).as_posix()
    if out.exists():
        continue
    raw = io.BytesIO()
    with wave.open(raw, "wb") as w:
        voice.synthesize_wav(text, w)
    rate = voice.config.sample_rate
    # playing slower lowers the pitch; atempo gives the speed back
    deeper = f"asetrate={int(rate * PITCH)},aresample={rate},atempo={1 / PITCH:.4f}"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "wav", "-i", "-", "-af", deeper, "-ac", "1", "-b:a", "48k", str(out)], input=raw.getvalue(), check=True)
    print(out.name, text)
for old in AUDIO.glob("*.mp3"):
    if old.relative_to(ROOT).as_posix() not in takes.values():
        old.unlink()
LIST.write_text(json.dumps(takes, ensure_ascii=False, indent=0) + "\n", "utf-8")
print(f"{len(takes)} falas gravadas")
