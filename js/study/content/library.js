"use strict";
// Biblioteca: loads data/library/*.json and keeps the study rules (progress, review, search). No screen code here.
(function (MC) {
  const DAY = 86400000;
  // challenge number -> offline puzzle themes that train the same thing
  const PUZZLES = { 1: ["mateIn1"], 3: ["hangingPiece"], 4: ["fork"], 5: ["pin"], 8: ["skewer", "discoveredAttack", "trappedPiece"], 10: ["promotion"], 11: ["mateIn2"], 20: ["mateIn3"] };
  const PIECES = { P: "peão", N: "cavalo", B: "bispo", R: "torre", Q: "dama", K: "rei" };
  const HANDS = ["move", "square", "line", "stars"], hands = (x) => HANDS.includes(x.kind); // answered on the board, and not by marking an option
  const LEAST = 4; // board exercises a topic should have; those with fewer practise their own example too
  const sid = (x) => "lib:" + x.id; // key in the spaced-repetition store
  let loading = null;

  // Each example again, without arrow or text: first the shuffled moves are put in order, then the whole line is played from memory
  function replays(c) {
    return c.examples.flatMap((e, i) => {
      const moves = e.game ? L.index.games[e.game].moves.split(" ") : e.line, line = e.game ? moves.slice(e.ply, e.ply + 8) : moves.slice(0, 10), n = i ? i + 1 : "";
      if (line.length < 2) return [];
      const base = { concept: c, level: c.level, extra: true, drill: true, task: 0, start: e.game ? moves.slice(0, e.ply).join(" ") : e.start, line, why: `Sequência: ${line.join(" ")}. ${c.summary[i % c.summary.length]}.` };
      const from = c.examples.length > 1 ? `o exemplo ${i + 1}` : "o exemplo";
      return [...(line.length > 3 ? [{ ...base, id: c.id + "-ordem" + n, kind: "order", ask: `Ponha em ordem os lances d${from}. Clique no primeiro, depois no segundo, até o fim.` }] : []),
        { ...base, id: c.id + "-memoria" + n, kind: "line", ask: `De memória: repita ${from} no tabuleiro, com os lances dos dois lados.` }];
    });
  }
  // "1. e4 e5 2. Nf3", from the move number `from` of the game
  const numbered = (moves, from) => moves.slice(from).map((m, i) => ((from + i) % 2 ? (i ? "" : `${(from + i + 1) / 2}… `) : `${(from + i) / 2 + 1}. `) + m).join(" ");
  // For a topic with few board exercises, taken from its examples: each move (but not the mistake it shows, `slip`), the way to the position, and the squares that matter
  function fromExamples(c) {
    const out = [];
    c.examples.forEach((e, i) => {
      const moves = e.game ? L.index.games[e.game].moves.split(" ") : [], start = e.game ? moves.slice(0, e.ply).join(" ") : e.start, line = (e.game ? moves.slice(e.ply) : e.line).slice(0, LEAST), n = i ? i + 1 : "";
      const base = { concept: c, level: c.level, extra: true, drill: true, task: 0, rule: true, why: e.text }, g = L.game(start), side = () => (g.turn() === "w" ? "as brancas" : "as pretas");
      line.forEach((san, k) => { if (k !== e.slip) out.push({ ...base, id: `${c.id}-lance${n}-${k + 1}`, kind: "move", start: g.fen(), accept: [san], then: [], ask: `No exemplo, o que ${side()} jogaram aqui? Faça o lance.` }); g.move(san); });
      const way = start.includes("/") ? [] : start.split(" ").filter(Boolean), skip = Math.max(0, way.length - 8);
      if (way.length > 1) out.push({ ...base, id: `${c.id}-caminho${n}`, kind: "line", start: way.slice(0, skip).join(" "), line: way.slice(skip), ask: `Leia e jogue: ${numbered(way, skip)}.` });
      if ((e.marks || []).length) out.push({ ...base, id: `${c.id}-casas${n}`, kind: "square", start, squares: e.marks, ask: "O exemplo destacou algumas casas. Clique em uma delas." });
    });
    return out;
  }
  // idea, board, board, idea, board...: never two talks in a row while there is something to play
  function arrange(c, asks, again) {
    const e = c.examples[0], g = e.game && L.index.games[e.game], start = g ? g.moves.split(" ").slice(0, e.ply).join(" ") : e.start;
    const talk = asks.map((x) => ({ ...x, concept: c, level: c.level, extra: true, drill: true, idea: true, task: 0, kind: "choice", start })), play = [...c.extra, ...again], out = [];
    const each = Math.max(1, Math.round(play.length / (talk.length + 1)));
    while (talk.length || play.length) out.push(...play.splice(0, talk.length ? each : play.length), ...talk.splice(0, 1));
    return out;
  }

  // what a lesson shows before it asks: each example, one move at a time, with the scale where a trade is weighed;
  // a sum of pieces to build; and the way to think, in short steps
  function looks(c, toys) {
    const shows = c.examples.map((e, i) => {
      const g = e.game && L.index.games[e.game], moves = g ? g.moves.split(" ") : e.line, trade = !i && toys.trade[c.id];
      return { id: `${c.id}:ver${i || ""}`, kind: "show", concept: c, start: g ? moves.slice(0, e.ply).join(" ") : e.start, line: g ? moves.slice(e.ply, e.ply + 6) : e.line, marks: e.marks || [], first: i ? "Mais um exemplo da mesma ideia." : c.def, last: (g ? `${g.title}: ${g.players}. ` : "") + e.text, ...(trade && { trade }) };
    });
    return [...shows, ...(toys.build[c.id] ? [{ ...toys.build[c.id], id: c.id + ":montar", kind: "build", concept: c }] : []), ...(c.steps.length ? [{ id: c.id + ":pensar", kind: "think", concept: c, list: c.steps }] : [])];
  }
  const LESSON = 8; // exercises in one lesson: first the new ones and those due for review
  function lesson(c) {
    const srs = MC.srs.all(), due = (x) => { const s = srs[sid(x)]; return !s || s.miss || s.due <= Date.now(); };
    const now = new Set([...c.path.filter(due), ...c.path.filter((x) => !due(x))].slice(0, LESSON)), ask = c.path.filter((x) => now.has(x)), [first, ...rest] = c.looks, again = rest.filter((x) => x.kind === "show"), half = Math.ceil(ask.length / 2);
    return [first, ...rest.filter((x) => x.kind !== "show"), ...ask.slice(0, half), ...again, ...ask.slice(half)];
  }

  const L = {
    hands,
    index: null, all: [], byId: {}, exercises: [], exById: {}, integrated: [], PIECES,

    // practice = extra exercises of a concept, each with its own level: they train, but the concept page and its mastery do not ask for them
    // integrated = one position asked in steps, each step measuring one competency
    // units = topics whose lesson (screen #licao) was made by hand: its exercises in order, some of them with stars, which live only there. The others are put together by lesson()
    // toys = where the scale helps (js/screens/learn/scale.js): trade, build and side
    // training = board exercises made by tools/treino.js; fixing = steps and quick questions of tools/fixacao
    fill(index, lists, practice, integrated, training = [], fixing = {}, units = {}, toys = { trade: {}, build: {}, side: {} }) {
      L.index = index;
      L.all = index.modules.flatMap((m, i) => lists[i].map((c) => Object.assign(c, { module: m })));
      L.byId = Object.fromEntries(L.all.map((c) => [c.id, c]));
      L.all.forEach((c) => c.exercises.forEach((x) => Object.assign(x, { concept: c, level: c.level })));
      practice.forEach((x) => (x.concept = L.byId[x.concept]));
      L.all.forEach((c) => { c.steps = (fixing[c.id] || {}).steps || []; c.extra = []; });
      training.forEach((x) => { const c = L.byId[x.concept]; c.extra.push(Object.assign(x, { concept: c, level: c.level, extra: true, drill: x.kind === "line", task: x.task ?? (x.kind !== "move" ? 0 : x.accept[0].endsWith("#") && !x.then.length ? 1 : 2) })); });
      L.all.forEach((c) => {
        c.extra = arrange(c, ((fixing[c.id] || {}).ask || []), replays(c)); const more = practice.filter((x) => x.concept === c && hands(x)).slice(0, 4), n = [...c.exercises, ...c.extra, ...more].filter(hands).length;
        if (n < LEAST) c.extra.push(...fromExamples(c).slice(0, LEAST - n));
        c.path = [...c.exercises, ...c.extra, ...more].filter(hands); // what the lesson and the page of the topic ask: only the board
      });
      L.exercises = [...L.all.flatMap((c) => [...c.exercises, ...c.extra]), ...practice];
      L.integrated = integrated.map((g) => ({ ...g, steps: g.steps.map((s) => ({ ...s, id: `${g.id}-${s.comp}`, start: g.start, level: g.level, comps: [s.comp], step: true })) }));
      L.exById = Object.fromEntries([...L.exercises, ...L.integrated.flatMap((g) => g.steps)].map((x) => [x.id, x]));
      Object.entries(units).forEach(([id, u]) => {
        const c = L.byId[id];
        u.stars.forEach((x) => (L.exById[x.id] = Object.assign(x, { concept: c, level: c.level, kind: "stars", extra: true, drill: true, task: 0 })));
        c.unit = { name: u.name, own: true, steps: [...new Set([...u.steps.map((k) => L.exById[k]).filter(hands), ...c.path])].slice(0, Math.max(6, u.steps.filter((k) => hands(L.exById[k])).length)) };
      });
      Object.entries(toys.side).forEach(([id, x]) => (L.exById[id].side = x));
      L.all.forEach((c) => { c.looks = looks(c, toys); if (!c.unit) c.unit = { name: c.name, get steps() { return lesson(c); } }; });
    },
    load() {
      const json = async (f) => { const r = await fetch(f); if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); };
      return (loading = loading || json("data/library/index.json")
        .then(async (index) => {
          const [toys, units, skills, training, fixing, practice, integrated, course, ...lists] = await Promise.all([json("data/library/balanca.json"), json("data/library/licoes.json"), json("data/library/competencies.json"), json("data/library/treino.json"), json("data/library/fixacao.json"), json("data/library/pratica.json"), json("data/library/integrados.json"), json("data/library/curso.json"), ...index.modules.map((m) => json("data/library/" + m.file))]);
          L.fill(index, lists, practice, integrated, training, fixing, units, toys);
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

    // exercises from the easiest to the hardest, or the other way: a square to click, then a move, then a whole line
    sorted(list, down) {
      const hard = (x) => x.level * 10 + { square: 0, stars: 1, move: 3, line: 6 }[x.kind] + (x.then || []).length;
      return list.map((x, i) => [hard(x) * (down ? -1 : 1), i, x]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
    },

    // what is left of a lesson in the new order; an explanation keeps its place, and what comes after it stays after
    reorder(list, down) {
      const stop = list.findIndex((x) => !x.level), n = stop < 0 ? list.length : stop;
      return [...L.sorted(list.slice(0, n), down), ...list.slice(n)];
    },

    // Stars: one piece alone, no opponent. The game in which only that piece moves, and always it
    solo(fen) {
      const g = L.game(fen), all = g.moves, piece = (fen.match(/[RBNQK]/) || [])[0].toLowerCase();
      g.moves = (o = {}) => { const list = all({ ...o, verbose: true }).filter((m) => m.piece === piece); return o.verbose ? list : list.map((m) => m.san); };
      return g;
    },
    // the shortest way to every star, as moves
    route(fen, stars) {
      const still = (f) => { const p = f.split(" "); p[1] = "w"; p[3] = "-"; p[4] = 0; p[5] = 1; return p.join(" "); }, seen = new Set();
      let front = [{ fen: still(fen), left: stars, way: [] }];
      while (front.length) {
        const next = [];
        for (const s of front) for (const m of L.solo(s.fen).moves({ verbose: true })) {
          const g = L.game(s.fen); g.move(m);
          const n = { fen: still(g.fen()), left: s.left.filter((x) => x !== m.to), way: [...s.way, m] }, key = n.fen + n.left;
          if (!n.left.length) return n.way;
          if (!seen.has(key)) { seen.add(key); next.push(n); }
        }
        front = next;
      }
      return [];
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
      if (x.step) { MC.events.add("lib", { id: x.id, ok }); MC.profile.evidence({ id: x.id, ok, by: "lib" }); return { counted: true }; } // not in the spaced review: a step alone makes no sense
      const counted = L.counts(x);
      if (counted) { MC.srs.record(sid(x), ok, x.extra ? MC.srs.EXTRA : undefined); MC.profile.study(x.concept.id, x.id, ok, ms); }
      MC.profile.evidence({ id: x.id, ok, by: "lib" });
      return { counted, days: Math.max(0, Math.ceil((MC.srs.state(sid(x)).due - Date.now()) / DAY)) };
    },

    // "novo", "estudando", "rever" (something is due) or "dominado" (every exercise right twice, on different days)
    state(c, srs = MC.srs.all()) {
      const own = c.exercises.filter(hands), all = [...c.exercises, ...c.extra], got = (list) => list.every((x) => MC.srs.firm(srs[sid(x)]));
      if (!all.some((x) => srs[sid(x)])) return "novo";
      if (all.some((x) => hands(x) && srs[sid(x)] && srs[sid(x)].due <= Date.now())) return "rever";
      // a topic mastered when it still asked questions with options stays mastered
      return got(own.length ? own : c.path.slice(0, LEAST)) || got(c.exercises) ? "dominado" : "estudando";
    },
    // how many exercises of the topic were done, and whether a missed one still waits
    done(c, srs = MC.srs.all()) { const st = c.path.map((x) => srs[sid(x)]).filter(Boolean); return { n: st.length, of: c.path.length, open: st.some((s) => s.miss) }; },
    // the right answer, in words
    answer: (x) => (x.kind === "move" ? x.accept.join(" ou ") : x.kind === "square" ? x.squares.join(", ") : x.kind === "choice" ? x.options[x.right] : x.line.join(" ")),
    // missed and not recovered yet, ready to be tried again
    errors: () => MC.srs.errors(L.exercises, sid),
    // of those, what belongs to the review of the day
    review() { const srs = MC.srs.all(); return L.due().filter((x) => hands(x) && MC.srs.ready(srs[sid(x)])); },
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
      const own = L.exercises.filter((x) => !x.drill && (!level || x.level <= level) && (task === null || x.task === task));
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
