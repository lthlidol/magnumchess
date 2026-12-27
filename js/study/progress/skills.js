"use strict";
// The 15 competencies: evidence, score, stages, goals and recommendations. No screen code here.
// Every number comes from answers kept in the profile (`evid`); the method is described in docs/competencias.md.
(function (MC) {
  const DAY = 86400000;
  const MIN = 5, PROOF = { items: 12, days: 3, gap: 7, score: 70 };
  const CEILING = [25, 40, 55, 70, 85, 100]; // best possible score by hardest level already cleared (0 = none)
  const HALF_LIFE = 60 * DAY; // an answer from two months ago weighs half
  const dayOf = (at) => new Date(at).toLocaleDateString("en-CA");
  const distinct = (a) => new Set(a).size;

  let rows = { src: null, by: {} }; // answers already read, by competency

  const S = {
    levels: [], list: [], byId: {}, MIN, PROOF, CEILING,

    fill(data) {
      rows.src = null;
      S.levels = data.levels;
      S.list = data.list;
      S.byId = Object.fromEntries(S.list.map((c) => [c.id, c]));
      const all = MC.library.exercises;
      const stars = Object.values(MC.library.exById).filter((x) => x.kind === "stars"); // of the lessons: they are not in the list, and their answers count too
      [...all, ...stars].forEach((x) => (x.comps = S.list.filter((c) => c.concepts.includes(x.concept.id) || c.tasks.includes(x.task)).map((c) => c.id)));
      S.list.forEach((c) => (c.items = all.filter((x) => !x.drill && x.comps.includes(c.id))));
    },
    measurable: (c) => c.items.length + c.themes.length > 0,

    // saved answer -> {at, id, ok, by, level, kind: "r" recognise | "a" apply, comps}; null = content that no longer exists
    read(e) {
      if (e.by === "lib") {
        const x = MC.library.exById[e.id];
        return x ? { ...e, level: x.level, kind: x.kind === "move" || x.kind === "line" ? "a" : "r", comps: x.comps } : null;
      }
      return { ...e, level: e.d, kind: e.by === "vis" ? "r" : "a", comps: S.list.filter((c) => c.themes.some((t) => e.t.includes(t))).map((c) => c.id) };
    },
    // the profile replaces the list at every answer, so the same list means the same rows
    evidence(c, until = Infinity) {
      const src = MC.profile.get().evid;
      if (rows.src !== src) {
        rows = { src, by: Object.fromEntries(S.list.map((k) => [k.id, []])) };
        src.map(S.read).filter(Boolean).forEach((e) => { e.day = dayOf(e.at); e.comps.forEach((id) => rows.by[id].push(e)); });
      }
      return rows.by[c.id].filter((e) => e.at <= until);
    },

    // everything known about one competency at a moment
    stats(c, until = Date.now()) {
      const all = S.evidence(c, until), first = {}, last = new Map();
      let kept = false;
      for (const e of all) { // oldest first
        first[e.id] = first[e.id] || e.at;
        if (e.ok && e.at - first[e.id] >= PROOF.gap * DAY) kept = true;
        last.delete(e.id);
        last.set(e.id, e); // only the latest answer to each exercise counts, so repeating one adds nothing
      }
      const items = [...last.values()].slice(-60);
      let sum = 0, right = 0;
      items.forEach((e) => { const w = (1 + (e.level - 1) / 4) * Math.pow(0.5, (until - e.at) / HALF_LIFE); sum += w; if (e.ok) right += w; });
      let cleared = 0;
      for (let d = 1; d <= 5; d++) {
        const hard = items.filter((e) => e.level >= d), ok = hard.filter((e) => e.ok).length;
        if (ok >= 3 && ok / hard.length >= 0.6) cleared = d;
      }
      const score = items.length >= MIN ? Math.round((CEILING[cleared] * right) / sum) : null;
      const days = distinct(all.map((e) => e.day));
      const proven = items.length >= PROOF.items && days >= PROOF.days && kept;
      const state = !S.measurable(c) ? "planejada" : score === null ? "sem dados" : proven && score >= PROOF.score ? "dominada" : "em desenvolvimento";
      const recent = all.slice(-5);
      return { items, n: items.length, ok: items.filter((e) => e.ok).length, score, cleared, days, kept, proven, state, recent: recent.length, wrong: recent.filter((e) => !e.ok).length };
    },

    // [{at, score}] one point for each day with answers
    history(c) {
      const ends = new Map(S.evidence(c).map((e) => [e.day, e.at]));
      return [...ends.values()].slice(-30).map((at) => ({ at, score: S.stats(c, at).score })).filter((p) => p.score !== null);
    },

    // learn, recognise, apply: half of the available content, at most 10. The fourth stage is the proof.
    stages(c, st = S.stats(c)) {
      const p = MC.profile.get(), target = (n) => Math.min(10, Math.ceil(n / 2));
      const seen = c.concepts.filter((id) => p.seen[id] || p.library[id]).length + c.lessons.filter((id) => p.lessons[id]).length;
      const right = (kind) => st.items.filter((e) => e.ok && e.kind === kind).length;
      const own = (move) => c.items.filter((x) => (x.kind === "move") === move).length;
      const row = (id, title, done, need) => ({ id, title, done: Math.min(done, need), need, ok: done >= need });
      return [
        row("aprender", "Aprender", seen, target(c.concepts.length + c.lessons.length)),
        row("reconhecer", "Reconhecer", right("r"), target(own(false))),
        row("aplicar", "Aplicar", right("a"), target(own(true) + (c.themes.length ? 20 : 0))),
        { id: "dominar", title: "Dominar", ok: st.state === "dominada" },
      ].filter((s) => s.need !== 0);
    },

    // easiest concept of this competency not seen yet, prerequisites first
    nextConcept(c) {
      const p = MC.profile.get(), seen = (id) => p.seen[id] || p.library[id];
      const left = c.concepts.map((id) => MC.library.byId[id]).filter((k) => !seen(k.id)).sort((a, b) => a.level - b.level);
      return left.find((k) => k.requires.every(seen)) || left[0] || null;
    },

    // level to train now: one above the hardest already cleared
    target: (c) => Math.min(5, S.stats(c).cleared + 1),
    pool(c, level, puzzles) {
      return c.items.concat(puzzles.filter((p) => p.themes.some((t) => c.themes.includes(t))).map((p) => ({ id: p.id, puzzle: p, level: MC.ratingLevel(p.rating) })))
        .filter((x) => !level || x.level <= level);
    },

    // first development level with a competency still below 40; planned ones do not hold anyone back
    levelNow() {
      const low = S.list.filter((c) => S.measurable(c) && (S.stats(c).score || 0) < 40).map((c) => c.level);
      return low.length ? Math.min(...low) : S.levels.length;
    },
    overall() {
      const scores = S.list.map((c) => S.stats(c).score).filter((s) => s !== null);
      return { n: scores.length, score: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null };
    },

    // up to three [{c, why}], most urgent first, each competency once
    recommend() {
      const now = S.levelNow(), due = MC.library.due();
      const rows = S.list.filter(S.measurable).map((c) => ({ c, st: S.stats(c), due: due.filter((x) => x.comps.includes(c.id)).length }));
      const urgent = (r) => r.c.level <= now && r.st.score < 40; // holds back the current level
      const picks = [
        ...rows.filter((r) => r.st.wrong >= 2).sort((a, b) => b.st.wrong - a.st.wrong || a.c.level - b.c.level).slice(0, 1)
          .map((r) => ({ c: r.c, why: `Você errou ${r.st.wrong} das últimas ${r.st.recent} respostas.` })),
        ...rows.filter((r) => r.due).sort((a, b) => b.due - a.due).slice(0, 1)
          .map((r) => ({ c: r.c, why: r.due > 1 ? `${r.due} exercícios já podem ser revistos.` : "Um exercício já pode ser revisto." })),
        ...rows.filter((r) => r.st.score === null && r.c.level <= now)
          .map((r) => ({ c: r.c, why: `${r.st.n ? (MIN - r.st.n === 1 ? "Falta 1 resposta para ter nota" : `Faltam ${MIN - r.st.n} respostas para ter nota`) : "Ainda sem dados"}. Faz parte de: ${S.levels[r.c.level - 1].title.toLowerCase()}.` })),
        ...rows.filter((r) => r.st.score !== null && r.st.state !== "dominada").sort((a, b) => urgent(b) - urgent(a) || a.st.score - b.st.score)
          .map((r) => ({ c: r.c, why: `Está entre as suas notas mais baixas: ${r.st.score} de 100.` })),
      ];
      return picks.filter((p, i) => picks.findIndex((x) => x.c === p.c) === i).slice(0, 3);
    },

    // ---- diagnostic: 4 blocks, one per development level. diag = {at, end, answers}, answers in the format of `evid` ----
    // {n, ok, level} for each competency in the diagnostic; level = difficulty of its next question
    tally(answers) {
      const t = {};
      answers.map(S.read).filter(Boolean).forEach((e) => e.comps.forEach((id) => {
        const r = (t[id] = t[id] || { n: 0, ok: 0, level: e.level });
        r.n++;
        if (e.ok) r.ok++;
        r.level = Math.min(5, Math.max(1, e.ok ? Math.max(r.level, e.level) + 1 : Math.min(r.level, e.level) - 1));
      }));
      return t;
    },
    // next question of a block (1 to 4), or null when each of its competencies has MIN answers or no exercise left
    question(answers, block, puzzles) {
      const t = S.tally(answers), used = new Set(answers.map((e) => e.id)), count = (id) => (t[id] ? t[id].n : 0);
      const open = S.list.filter((c) => c.level === block && S.measurable(c) && count(c.id) < MIN)
        .map((c) => ({ c, pool: S.pool(c, 0, puzzles).filter((x) => !used.has(x.id)) })).filter((r) => r.pool.length);
      if (!open.length) return null;
      const { c, pool } = open.sort((a, b) => count(a.c.id) - count(b.c.id))[0];
      const levels = Object.values(t).map((r) => r.level);
      const want = t[c.id] ? t[c.id].level : levels.length ? Math.round(levels.reduce((a, b) => a + b, 0) / levels.length) : 1;
      const best = (list, f) => { const v = list.map(f), m = Math.max(...v); return list.filter((x, i) => v[i] === m); };
      const known = new Set(MC.profile.get().evid.map((e) => e.id));
      const comps = (x) => x.comps || S.list.filter((k) => k.themes.some((h) => x.puzzle.themes.includes(h))).map((k) => k.id);
      let left = best(pool, (x) => -Math.abs(x.level - want)); // right difficulty, then not seen before, then useful to more competencies
      left = best(left, (x) => (known.has(x.id) ? 0 : 1));
      left = best(left, (x) => comps(x).filter((id) => count(id) < MIN).length);
      return left[(Math.random() * left.length) | 0];
    },
    // competencies with a score, best first
    ranking: () => S.list.map((c) => ({ c, st: S.stats(c) })).filter((r) => r.st.score !== null).sort((a, b) => b.st.score - a.st.score),

    // ---- goals: profile.goals = [{c, i, at, done}], i = position in the competency's list ----
    goal(g) {
      const def = S.byId[g.c].goals[g.i];
      const right = [...new Map(S.evidence(S.byId[g.c], g.done || Infinity).filter((e) => e.at >= g.at && e.ok && e.level >= def.level).map((e) => [e.id, e])).values()];
      const days = right.map((e) => e.day);
      const perDay = [...new Set(days)].map((d) => ({ day: d, n: days.filter((x) => x === d).length }));
      return { def, right: right.length, perDay, reached: right.length >= def.right && perDay.length >= def.days };
    },
    goals() {
      const list = MC.profile.get().goals.filter((g) => S.byId[g.c] && S.byId[g.c].goals[g.i]);
      const fresh = list.filter((g) => !g.done && S.goal(g).reached);
      if (fresh.length) { fresh.forEach((g) => (g.done = Date.now())); MC.profile.save(); }
      return list;
    },
    addGoal(c, i) { MC.profile.set("goals", [{ c: c.id, i, at: Date.now(), done: 0 }, ...MC.profile.get().goals]); },
    dropGoal(g) { MC.profile.set("goals", MC.profile.get().goals.filter((x) => x !== g)); },
  };
  MC.skills = S;
})(window.MC);
