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

  const K = {
    stages: [], list: [], byId: {}, books: [], pass: 0, questions: 0,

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
    },

    result: (course) => MC.profile.get().exams[course.id],
    passed: (course) => !!(K.result(course) || {}).pass,
    started(course, srs = MC.srs.all()) { return course.concepts.filter((c) => MC.library.state(c, srs) !== "novo").length; },

    // first course without a passed exam: its next new topic, or the exam when none is left. null = every exam passed
    next() {
      const course = K.list.find((c) => !K.passed(c));
      if (!course) return null;
      const srs = MC.srs.all();
      return { course, c: course.concepts.find((c) => MC.library.state(c, srs) === "novo") || null };
    },
    // the answers of one course whose review is due, missed ones included
    due: (course) => MC.library.due().filter((x) => x.concept.course === course),
    // "feita", "atual" (the one next step) or "adiante". A passed exam closes every stop before it; a review is only an offer, never the next step
    stopState(s, srs = MC.srs.all(), n = K.next()) {
      const novo = (c) => MC.library.state(c, srs) === "novo";
      if (n && n.course === s.course && (n.c ? n.c.stop === s : s.kind === "prova")) return "atual";
      if (K.passed(s.course)) return "feita";
      return s.kind === "topicos" && !s.concepts.some(novo) ? "feita" : "adiante";
    },
    // what a closed stop gives: "reconhecer Garfo e Espeto; usar Cálculo". missed = exercises that will come back
    gain(s) {
      const VERB = { "padrão": "reconhecer", regra: "aplicar", "técnica": "usar", final: "jogar", abertura: "jogar", "princípio": "seguir", conceito: "explicar", pensamento: "usar" }, by = {}, srs = MC.srs.all();
      s.concepts.forEach((c) => (by[VERB[c.type]] = by[VERB[c.type]] || []).push(c.name));
      const list = new Intl.ListFormat("pt-BR");
      return { text: Object.entries(by).map(([v, names]) => `${v} ${list.format(names)}`).join("; "), missed: s.concepts.flatMap((c) => c.exercises).filter((x) => (srs["lib:" + x.id] || {}).miss).length };
    },
    after: (c) => c.course.concepts[c.course.concepts.indexOf(c) + 1] || null,

    // questions spread over the topics: a second one from a topic only after every topic gave one
    exam(course, rnd = Math.random) {
      const mix = (a) => a.map((x) => [rnd(), x]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
      const piles = mix(course.concepts).map((c) => mix(MC.library.exercises.filter((x) => x.concept === c))), out = [];
      for (let i = 0; piles.some((p) => p[i]); i++) piles.forEach((p) => p[i] && out.push(p[i]));
      return out.slice(0, K.questions);
    },
    needed: (n) => Math.ceil(n * K.pass),
    // a passed exam stays passed
    finish(course, ok, n) {
      const pass = ok >= K.needed(n);
      if (pass || !K.passed(course)) MC.profile.set("exams." + course.id, { ok, n, pass, at: Date.now() });
      return pass;
    },
  };
  MC.course = K;
})(window.MC);
