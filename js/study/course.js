"use strict";
// Curso: four stages of courses built from the Biblioteca, each closed by an exam. No screen code here.
(function (MC) {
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
