#!/usr/bin/env python3
"""Records the fixed lines of Magno (data/falas.json) with the claude-voice skill and lists them in data/vozes.json.

Needs the skill installed and an ElevenLabs key saved by its own setup. The key is read by the skill and never enters the project.
    python3 tools/voz.py              shows how many characters are missing
    python3 tools/voz.py gravar       records them (uses credits of the account)
"""
import glob, hashlib, importlib.util, json, os, sys, threading

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
LIST = os.path.join(ROOT, "data", "vozes.json")

lines = [t for ts in json.load(open(os.path.join(ROOT, "data", "falas.json"), encoding="utf-8")).values() for t in ts]
known = json.load(open(LIST, encoding="utf-8"))
missing = [t for t in lines if t not in known]
print(f"{len(lines)} falas, faltam {len(missing)} ({sum(map(len, missing))} caracteres)")
if sys.argv[1:] != ["gravar"] or not missing:
    sys.exit()

found = sorted(glob.glob(os.path.expanduser("~/.claude/plugins/cache/animaecho/claude-voice/*/skills/claude-voice/elevenlabs.py")))
if not found:
    sys.exit("Instale antes a skill claude-voice.")
spec = importlib.util.spec_from_file_location("elevenlabs_skill", found[-1])
skill = importlib.util.module_from_spec(spec)
spec.loader.exec_module(skill)

key, cfg = skill.api_key(), skill.load_config()  # stops here, with instructions, when there is no key
os.makedirs(os.path.join(ROOT, "audio"), exist_ok=True)
for text in missing:
    name = f"audio/{hashlib.sha1(text.encode()).hexdigest()[:12]}.mp3"
    try:
        sound = skill.synthesize(text, cfg.get("voice_id", skill.DEFAULT_VOICE), cfg.get("model_id", skill.DEFAULT_MODEL), key, threading.Event())
    except skill.VoiceError as e:
        sys.exit(str(e))
    with open(os.path.join(ROOT, name), "wb") as f:
        f.write(sound)
    known[text] = name
    with open(LIST, "w", encoding="utf-8") as f:  # after each one, so a stop in the middle loses nothing
        json.dump({t: known[t] for t in lines if t in known}, f, ensure_ascii=False, indent=0)
    print(name, text)
