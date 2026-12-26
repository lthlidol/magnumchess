#!/usr/bin/env python3
"""Records Magno's voice with Piper, offline: the tips of data/magno/falas.json and the lessons read aloud ("Ouvir").

Only new or changed texts are recorded; recordings of texts that no longer exist are removed.
Run it with the Python that has piper-tts installed; it also needs ffmpeg and node. See docs/desenvolvimento.md.
    python tools/voz.py dicas <voice.onnx> [pitch]
    python tools/voz.py aulas <voice.onnx> [pitch] [stages of the course]
pitch: 1 = as recorded, lower = deeper
"""
import hashlib, io, json, re, subprocess, sys, wave
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LETTER = dict(zip("abcdefgh", ["á", "bê", "cê", "dê", "é", "éfe", "gê", "agá"]))
NUMBER = dict(zip("12345678", ["um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito"]))
PIECE = {"K": "rei", "Q": "dama", "R": "torre", "B": "bispo", "N": "cavalo"}
OLD = {"T": "torre", "C": "cavalo", "B": "bispo", "D": "dama", "R": "rei"}
square = lambda s: f"{LETTER[s[0]]} {NUMBER[s[1]]}"


def move(m):
    piece, origin, takes, to, promo, sign = m.groups()
    out = [PIECE.get(piece, "")] + [LETTER.get(c) or NUMBER[c] for c in origin or ""] + (["captura", "em"] if takes else []) + [square(to)]
    if promo:
        out += ["e vira", PIECE[promo]]
    return " ".join(w for w in out if w) + {"+": ", xeque", "#": ", mate"}.get(sign, "")


def spoken(text):
    """The text as it is said: moves and squares in full, signs by name."""
    text = text.replace("O x é captura, + é xeque, # é mate, O-O é roque curto e O-O-O, longo", "O xis é captura, o sinal de mais é xeque, o jogo da velha é mate, zero zero é roque curto e zero zero zero, longo")
    text = text.replace("K rei, Q dama, R torre, B bispo, N cavalo", "cá, rei; quê, dama; érre, torre; bê, bispo; ene, cavalo").replace("R, D, T, B e C", "érre, dê, tê, bê e cê")
    text = text.replace("o R internacional (rook, torre) com o R de rei", "o érre internacional, de torre, com o érre de rei")
    text = text.replace("(TD, CD, BD, D, R, BR, CR, TR)", "(torre da dama, cavalo da dama, bispo da dama, dama, rei, bispo do rei, cavalo do rei, torre do rei)")
    text = text.replace("P4R e C3BR", "peão quatro do rei e cavalo três bispo do rei").replace("4R é", "quatro do rei é").replace("(a até h)", "(de á até agá)")
    text = re.sub(r" ?\((O-O-O|O-O)\)", "", text).replace("O-O-O", "roque longo").replace("O-O", "roque curto").replace("FIDE", "Fide")
    text = re.sub(r"\b([a-h][1-8])-([a-h][1-8])\b", lambda m: f"{square(m[1])}, {square(m[2])}", text)
    text = re.sub(r"\.\.\.(?=[KQRBN]?[a-h]?x?[a-h][1-8])", "", text) # "...d5" is a move of the black pieces
    text = re.sub(r"\b\d+\.(?:\.\.|…)? ?(?=[KQRBN]?[a-h1-8]?x?[a-h][1-8])", "", text)
    text = re.sub(r"\b([KQRBN])?([a-h]?[1-8]?)(x)?([a-h][1-8])(?:=([QRBN]))?([+#])?(?!\w)", move, text)
    # single letters are files. "a" and "e" are also common words, so only the known sentences count
    text = re.sub(r"\b(peão|peões|coluna|colunas|passado|do|no|pelo|e) ([bcdfgh])\b(?! \d)", lambda m: f"{m[1]} {LETTER[m[2]]}", text)
    for a, b in (("peão e já passou", "peão é já passou"), ("coluna e para as pretas", "coluna é para as pretas"), ("peão a. ", "peão á. "), ("(ou a)", "(ou á)"), ("Peões a e bê", "Peões á e bê")):
        text = text.replace(a, b)
    return text


def main():
    from piper_tts import PiperVoice
    kind, model, pitch = sys.argv[1], sys.argv[2], float(sys.argv[3]) if len(sys.argv) > 3 else 1
    voice = PiperVoice.load(model)
    rate = voice.config.sample_rate

    def record(text, out, kbps):
        raw = io.BytesIO()
        with wave.open(raw, "wb") as w:
            voice.synthesize_wav(text, w)
        # playing slower lowers the pitch; atempo gives the speed back
        fx = f"asetrate={int(rate * pitch)},aresample={rate},atempo={1 / pitch:.4f},loudnorm=I=-19:TP=-2,aresample=24000"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "wav", "-i", "-", "-af", fx, "-ac", "1", "-b:a", kbps, str(out)], input=raw.getvalue(), check=True)

    sha = lambda t: hashlib.sha1(t.encode()).hexdigest()[:12]
    if kind == "dicas":
        table, audio = ROOT / "data/magno/vozes.json", ROOT / "assets/audio/magno"
        lines = [t for ts in json.loads((ROOT / "data/magno/falas.json").read_text("utf-8")).values() for t in ts]
        takes = {t: (audio / f"{sha(t)}.mp3").relative_to(ROOT).as_posix() for t in lines}
        todo = [(t, ROOT / f, "48k") for t, f in takes.items() if not (ROOT / f).exists()]
        keep = {ROOT / f for f in takes.values()}
    else:
        table, audio = ROOT / "data/magno/aulas.json", ROOT / "assets/audio/aulas"
        texts = json.loads(subprocess.run(["node", str(ROOT / "tools/leituras.js"), *sys.argv[4:5]], capture_output=True, text=True, check=True).stdout)
        takes, old = {k: sha(t) for k, t in texts.items()}, json.loads(table.read_text("utf-8"))
        todo = [(spoken(t), audio / f"{k}.mp3", "32k") for k, t in texts.items() if old.get(k) != takes[k] or not (audio / f"{k}.mp3").exists()]
        keep = {audio / f"{k}.mp3" for k in takes}
    audio.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(2) as pool: # Piper already uses more than one core
        list(pool.map(lambda x: record(*x), todo))
    for f in set(audio.glob("*.mp3")) - keep:
        f.unlink()
    table.write_text(json.dumps(takes, ensure_ascii=False, indent=0) + "\n", "utf-8")
    print(f"{len(todo)} gravados, {len(takes)} no total")


if __name__ == "__main__":
    if sys.argv[1:] == ["ler"]: # {key: text} on the input, as spoken on the output: used by the tests
        sys.exit(print(json.dumps({k: spoken(t) for k, t in json.load(sys.stdin).items()}, ensure_ascii=False)))
    if len(sys.argv) < 3 or sys.argv[1] not in ("dicas", "aulas"):
        sys.exit(__doc__)
    main()
