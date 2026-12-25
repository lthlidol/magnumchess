"use strict";
// Biblioteca: loads data/library/*.json and keeps the study rules (progress, review, search). No screen code here.
(function (MC) {
  const DAY = 86400000;
  // challenge number -> offline puzzle themes that train the same thing
  const PUZZLES = { 1: ["mateIn1"], 3: ["hangingPiece"], 4: ["fork"], 5: ["pin"], 8: ["skewer", "discoveredAttack", "trappedPiece"], 10: ["promotion"], 11: ["mateIn2"], 20: ["mateIn3"] };
  const PIECES = { P: "peão", N: "cavalo", B: "bispo", R: "torre", Q: "dama", K: "rei" };
  const sid = (x) => "lib:" + x.id; // key in the spaced-repetition store
  let loading = null;

  const L = {
    index: null, all: [], byId: {}, exercises: [], exById: {}, integrated: [], PIECES,

    // practice = extra exercises of a concept, each with its own level: they train, but the concept page and its mastery do not ask for them
    // integrated = one position asked in steps, each step measuring one competency
    fill(index, lists, practice, integrated) {
      L.index = index;
      L.all = index.modules.flatMap((m, i) => lists[i].map((c) => Object.assign(c, { module: m })));
      L.byId = Object.fromEntries(L.all.map((c) => [c.id, c]));
      L.all.forEach((c) => c.exercises.forEach((x) => Object.assign(x, { concept: c, level: c.level })));
      practice.forEach((x) => (x.concept = L.byId[x.concept]));
      L.exercises = [...L.all.flatMap((c) => c.exercises), ...practice];
      L.integrated = integrated.map((g) => ({ ...g, steps: g.steps.map((s) => ({ ...s, id: `${g.id}-${s.comp}`, start: g.start, level: g.level, comps: [s.comp], step: true })) }));
      L.exById = Object.fromEntries([...L.exercises, ...L.integrated.flatMap((g) => g.steps)].map((x) => [x.id, x]));
    },
    load() {
      const json = async (f) => { const r = await fetch(f); if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); };
      return (loading = loading || json("data/library/index.json")
        .then(async (index) => {
          const [skills, practice, integrated, course, ...lists] = await Promise.all([json("data/library/competencies.json"), json("data/library/pratica.json"), json("data/library/integrados.json"), json("data/library/curso.json"), ...index.modules.map((m) => json("data/library/" + m.file))]);
          L.fill(index, lists, practice, integrated);
          MC.skills.fill(skills);
          MC.course.fill(course);
        })
        .catch((e) => { loading = null; throw e; })); // the next visit retries
    },

    // start = FEN, or SAN moves from the initial position
    game(start) {
      const g = new Chess();
      if (start.includes("/")) g.load(start);
      else start.split(" ").filter(Boolean).forEach((s) => g.move(s));
      return g;
    },

    // An answer counts only the first time and when its review is due: repeating at once proves nothing.
    counts(x) { const st = MC.srs.state(sid(x)); return !st || st.due <= Date.now(); },
    // ok = right at the first try, without help. Returns {counted, days until it comes back}
    record(x, ok, ms) {
      if (x.puzzle) {
        if (!MC.srs.state(x.id)) MC.profile.rate(x.puzzle.themes, x.puzzle.rating, ok);
        MC.profile.bump("puzzlesTried");
        MC.profile.bump("puzzlesSolved");
        MC.srs.record(x.id, ok);
        MC.profile.evidence({ id: x.id, ok, by: "puz", d: MC.ratingLevel(x.puzzle.rating), t: x.puzzle.themes });
        return { counted: true };
      }
      if (x.step) { MC.profile.evidence({ id: x.id, ok, by: "lib" }); return { counted: true }; } // not in the spaced review: a step alone makes no sense
      const counted = L.counts(x);
      if (counted) { MC.srs.record(sid(x), ok); MC.profile.study(x.concept.id, x.id, ok, ms); }
      MC.profile.evidence({ id: x.id, ok, by: "lib" });
      return { counted, days: Math.max(0, Math.ceil((MC.srs.state(sid(x)).due - Date.now()) / DAY)) };
    },

    // "novo", "estudando", "rever" (something is due) or "dominado" (every exercise right twice, on different days)
    state(c, srs = MC.srs.all()) {
      const st = c.exercises.map((x) => srs[sid(x)]);
      if (!st.some(Boolean)) return "novo";
      if (st.some((s) => s && s.due <= Date.now())) return "rever";
      return st.every((s) => s && s.box >= 3) ? "dominado" : "estudando";
    },
    // missed and not recovered yet, ready to be tried again
    errors: () => MC.srs.errors(L.exercises, sid),
    due() { const srs = MC.srs.all(); return L.exercises.filter((x) => srs[sid(x)] && srs[sid(x)].due <= Date.now()); },

    // what to study now: reviews first, then the easiest new concept whose prerequisites were started
    suggest() {
      const srs = MC.srs.all(), is = (c, s) => L.state(c, srs) === s;
      const review = L.all.find((c) => is(c, "rever"));
      if (review) return { c: review, why: "Está na hora de rever" };
      const next = L.all.filter((c) => is(c, "novo") && c.requires.every((id) => !is(L.byId[id], "novo"))).sort((a, b) => a.level - b.level)[0];
      return next ? { c: next, why: "Próximo conceito novo" } : null;
    },

    // f = {q, module, level, piece, type, state}; empty = any. Name matches come first.
    search(f) {
      const q = MC.plain((f.q || "").trim()), srs = MC.srs.all();
      const names = (c) => MC.plain([c.name, c.intl, ...c.aka].join(" "));
      const rest = (c) => MC.plain([c.module.title, c.module.subs[c.sub], c.type, ...c.pieces.map((p) => PIECES[p]), L.index.levels[c.level - 1], c.def].join(" "));
      const hits = L.all.filter((c) => (!f.module || c.module.id === f.module) && (!f.level || c.level === +f.level) && (!f.piece || c.pieces.includes(f.piece)) &&
        (!f.type || c.type === f.type) && (!f.state || L.state(c, srs) === f.state));
      return q ? [...hits.filter((c) => names(c).includes(q)), ...hits.filter((c) => !names(c).includes(q) && rest(c).includes(q))] : hits;
    },

    // exercises of one challenge (null = every one), up to a level, with the offline puzzles of the same theme
    pool(task, level, puzzles) { // puzzles come unconverted: fromPuzzle only for the one shown
      const own = L.exercises.filter((x) => (!level || x.level <= level) && (task === null || x.task === task));
      const themes = PUZZLES[task] || [];
      return own.concat(puzzles.filter((p) => (!level || MC.ratingLevel(p.rating) <= level) && p.themes.some((t) => themes.includes(t))).map((p) => ({ id: p.id, puzzle: p, level: MC.ratingLevel(p.rating), task })));
    },
    // the challenge a puzzle belongs to, from its theme
    taskOf: (p) => +Object.keys(PUZZLES).find((t) => PUZZLES[t].some((h) => p.themes.includes(h))),
    fromPuzzle(p, task) {
      const g = new Chess(p.fen);
      const sans = p.solution.map((u) => g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" }).san);
      return { id: p.id, puzzle: p, level: MC.ratingLevel(p.rating), task, kind: "move", start: p.fen, accept: [sans[0]], then: sans.slice(1), ask: `${L.index.challenges[task]}. ${p.fen.split(" ")[1] === "w" ? "Brancas" : "Pretas"} jogam.`, why: "Solução: " + sans.join(" ") + "." };
    },
  };
  MC.library = L;
})(window.MC);
