"use strict";
// Curso: four stages of courses built from the Biblioteca, each closed by an exam. No screen code here.
(function (MC) {
  const STOP = 3; // topics in one stop of the trail, at most
  // one course as a trail: stops of two or three topics, a review of the whole course, and the exam
  function split(course) {
    const all = course.concepts, n = Math.ceil(all.length / STOP), stops = [];
    for (let i = 0; i < n; i++) {
      const concepts = all.slice(Math.round((i * all.length) / n), Math.round(((i + 1) * all.length) / n));
      const s = { course, kind: "topicos", concepts, lessons: [...new Set(concepts.map((c) => c.lesson).filter(Boolean))] };
      concepts.forEach((c) => (c.stop = s));
      stops.push(s);
    }
    return [...stops, { course, kind: "revisao" }, { course, kind: "prova" }];
  }

  // answers that counted in the topics of a stop
  function sums(s) {
    const lib = MC.profile.get().library, all = s.concepts.map((c) => lib[c.id]).filter(Boolean), add = (k) => all.reduce((t, x) => t + x[k], 0);
    return { ok: add("ok"), n: add("n"), min: Math.max(1, Math.round(add("ms") / 60000)) };
  }

  // a topic still asks for the player: never begun, or with its lesson left halfway
  const waits = (c, srs) => MC.library.state(c, srs) === "novo" || (!!c.unit && !!MC.keep && (MC.keep.get("unit") || {}).id === c.id);

  const K = {
    ROOK: ["finais-torre", "corte-rei", "torre-atras", "lucena", "philidor", "vancura", "lado-longo", "torre-vs-peao", "quatro-tres"],
    stages: [], free: [], list: [], byId: {}, books: [], pass: 0, questions: 0,

    // a topic entry is a whole subcategory ("taticas/linhas") or one concept ("centro"), which then leaves its subcategory
    fill(data) {
      const L = MC.library, single = new Set(data.stages.flatMap((s) => s.courses).flatMap((c) => c.topics).filter((t) => !t.includes("/")));
      const topics = (t) => (t.includes("/") ? L.all.filter((c) => c.module.id + "/" + c.sub === t && !single.has(c.id)) : [L.byId[t]]);
      Object.assign(K, { stages: data.stages, books: data.books, pass: data.pass, questions: data.questions, list: data.stages.flatMap((s) => s.courses) });
      K.byId = Object.fromEntries(K.list.map((c) => [c.id, c]));
      K.list.forEach((course) => {
        const all = course.topics.flatMap(topics), out = new Set();
        const add = (c) => { if (out.has(c)) return; c.requires.map((id) => L.byId[id]).filter((r) => all.includes(r)).forEach(add); out.add(c); };
        all.forEach(add); // what a topic needs comes before it
        course.concepts = [...out];
        course.concepts.forEach((c) => (c.course = course));
        course.stops = split(course);
      });
      // one exam for a whole stage, for those who already know it
      K.stages.forEach((y, i) => (y.exam = { id: `etapa-${i + 1}`, name: y.title, stage: y, size: 20, pass: .8, concepts: y.courses.flatMap((c) => c.concepts) }));
      K.free = [{ id: "especial-torre", name: "Finais de torre", free: true, size: 12, pass: .8, concepts: K.ROOK.map((id) => L.byId[id]) },
        ...K.list.map((c) => ({ id: "rever-" + c.id, name: c.name + ", de novo", free: true, of: c, size: 6, pass: .8, concepts: c.concepts }))];
    },

    // free = an exam that belongs to no stage: the specialisation, and the short one that checks an old subject again
    find: (id) => K.byId[id] || [...K.stages.map((y) => y.exam), ...K.free].find((e) => e.id === id),
    // subjects passed two months ago or more, and not checked since; oldest first
    recycle: (now = Date.now()) => K.free.filter((e) => e.of && K.passed(e.of)).map((e) => ({ e, at: Math.max(K.result(e.of).at, (K.result(e) || { at: 0 }).at) })).filter((x) => now - x.at >= 60 * 86400000).sort((a, b) => a.at - b.at),
    result: (course) => MC.profile.get().exams[course.id],
    passed: (course) => (course.stage ? course.stage.courses.every(K.passed) : !!(K.result(course) || {}).pass),
    // 1 = every topic begun, 2 = more than half of the exercises, 3 = all of them, with nothing missed left open
    stars(s, srs = MC.srs.all()) {
      const d = s.concepts.map((c) => MC.library.done(c, srs)), n = d.reduce((t, x) => t + x.n, 0), of = d.reduce((t, x) => t + x.of, 0);
      return s.concepts.some((c) => MC.library.state(c, srs) === "novo") ? 0 : 1 + (n > of / 2) + (n === of && !d.some((x) => x.open));
    },
    waits,
    // A course opens by mastery: the one before it passed in the exam, or with every topic begun and OPEN of the answers right.
    // What was already begun never closes, and the exam of a closed course is the way in for those who know it
    OPEN: .7,
    rate(course) { const lib = MC.profile.get().library, all = course.concepts.map((c) => lib[c.id]).filter(Boolean), n = all.reduce((t, x) => t + x.n, 0); return n ? all.reduce((t, x) => t + x.ok, 0) / n : 0; },
    unlocked(course, srs = MC.srs.all()) {
      const prev = K.list[K.list.indexOf(course) - 1];
      return !prev || K.passed(course) || K.passed(prev) || K.started(course, srs) > 0 || (K.started(prev, srs) === prev.concepts.length && K.rate(prev) >= K.OPEN);
    },
    started(course, srs = MC.srs.all()) { return course.concepts.filter((c) => MC.library.state(c, srs) !== "novo").length; },

    // first course without a passed exam: its next new topic, or the exam when none is left. null = every exam passed
    next() {
      const course = K.list.find((c) => !K.passed(c));
      if (!course) return null;
      const srs = MC.srs.all();
      return { course, c: course.concepts.find((c) => waits(c, srs)) || null };
    },
    // the answers of one course whose review is due, missed ones included
    due: (course) => MC.library.due().filter((x) => MC.library.hands(x) && x.concept.course === course),
    // "feita", "atual" (the one next step) or "adiante". A passed exam closes every stop before it; a review is only an offer, never the next step
    stopState(s, srs = MC.srs.all(), n = K.next()) {
      const novo = (c) => waits(c, srs);
      if (n && n.course === s.course && (n.c ? n.c.stop === s : s.kind === "prova")) return "atual";
      if (K.passed(s.course)) return "feita";
      return s.kind === "topicos" && !s.concepts.some(novo) ? "feita" : "adiante";
    },
    // what a closed stop gives: "reconhecer Garfo e Espeto; usar Cálculo". missed = exercises that will come back
    gain(s) {
      const VERB = { "padrão": "reconhecer", regra: "aplicar", "técnica": "usar", final: "jogar", abertura: "jogar", "princípio": "seguir", conceito: "explicar", pensamento: "usar" }, by = {}, srs = MC.srs.all();
      s.concepts.forEach((c) => (by[VERB[c.type]] = by[VERB[c.type]] || []).push(c.name));
      const list = new Intl.ListFormat("pt-BR");
      return { text: Object.entries(by).map(([v, names]) => `${v} ${list.format(names)}`).join("; "), ...sums(s), missed: s.concepts.flatMap((c) => c.path).filter((x) => (srs["lib:" + x.id] || {}).miss).length };
    },
    after: (c) => c.course.concepts[c.course.concepts.indexOf(c) + 1] || null,

    // questions spread over the topics: a second one from a topic only after every topic gave one
    exam(course, rnd = Math.random) {
      const mix = (a) => a.map((x) => [rnd(), x]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
      const piles = mix(course.concepts).map((c) => mix(MC.library.exercises.filter((x) => x.concept === c && !x.drill && MC.library.hands(x)))), out = [];
      for (let i = 0; piles.some((p) => p[i]); i++) piles.forEach((p) => p[i] && out.push(p[i]));
      return out.slice(0, course.size || K.questions);
    },
    needed: (n, course = K) => Math.ceil(n * (course.pass || K.pass)),
    // a passed exam stays passed
    finish(course, ok, n) {
      const pass = ok >= K.needed(n, course);
      if (course.of) MC.profile.set("exams." + course.id, { ok, n, pass, at: Date.now() }); // every check counts from its own day
      else if (course.stage) { if (pass) course.stage.courses.filter((c) => !K.passed(c)).forEach((c) => MC.profile.set("exams." + c.id, { ok, n, pass, at: Date.now() })); }
      else if (pass || !K.passed(course)) MC.profile.set("exams." + course.id, { ok, n, pass, at: Date.now() });
      return pass;
    },
  };
  MC.course = K;
})(window.MC);
