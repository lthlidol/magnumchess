"""Turns tools/fixacao/*.txt into data/library/fixacao.json: per concept, the step by step and the quick questions.

Format:  @concept   - step | step | step   ? question = right ; wrong ; wrong # why
"""
import json, pathlib, random
root = pathlib.Path(__file__).resolve().parent.parent
lib = root / "data" / "library"
index = json.loads((lib / "index.json").read_text())
known = {c["id"] for m in index["modules"] for c in json.loads((lib / m["file"]).read_text())}
out, cur = {}, None
for f in sorted((root / "tools" / "fixacao").glob("*.txt")):
    for n, line in enumerate(f.read_text().splitlines(), 1):
        where = f"{f.name}:{n}"
        if line.startswith("@"):
            cur = line[1:].strip()
            assert cur in known, f"{where} unknown concept {cur}"
            assert cur not in out, f"{where} repeated concept {cur}"
            out[cur] = {"steps": [], "ask": []}
        elif line.startswith("- "):
            out[cur]["steps"] = [s.strip() for s in line[2:].split(" | ")]
            assert len(out[cur]["steps"]) == 3, f"{where} needs 3 steps"
        elif line.startswith("? "):
            q, rest = line[2:].split(" = ", 1)
            opts, why = rest.split(" # ", 1)
            opts = [o.strip() for o in opts.split(" ; ")]
            assert len(set(opts)) == 3, f"{where} needs 3 different options"
            right = opts[0]
            random.Random(cur + q).shuffle(opts)  # same order on every build
            out[cur]["ask"].append({"id": f"{cur}-f{len(out[cur]['ask']) + 1}", "ask": q, "options": opts, "right": opts.index(right), "why": why.strip()})
        else:
            assert not line.strip(), f"{where} not understood"
assert not known - out.keys(), f"missing: {sorted(known - out.keys())}"
assert all(len(v["ask"]) == 3 for v in out.values()), [k for k, v in out.items() if len(v["ask"]) != 3]
(lib / "fixacao.json").write_text("{\n" + ",\n".join(f"{json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}" for k, v in out.items()) + "\n}\n")
print(len(out), "concepts,", sum(len(v["ask"]) for v in out.values()), "questions")
