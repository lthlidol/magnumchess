"use strict";
// Local profile + settings + progress in localStorage. No accounts, no network.
(function (MC) {
  const KEY = "mc_profile_v1";
  const DEFAULT = {
    name: "",
    settings: { theme: "dark", motion: null }, // motion: true/false = chosen, null = follow the system
    stats: { puzzlesSolved: 0, puzzlesTried: 0, gamesReviewed: 0, gamesPlayed: 0, visSolved: 0, calcSolved: 0 },
    lessons: {}, // lesson id -> true when finished
    library: {}, // concept id -> {ok, n, ms, last}: answers that counted
    libLog: [], // {at, ex, ok}, newest first, up to 200
    evid: [], // answers behind the competency scores, oldest first: {at, id, ok, by, d: level, t: themes}; Biblioteca answers need only the id
    seen: {}, // concept id -> true when its example was followed
    games: [], // last 50 analysed games of Treino, newest first: {at, flag, n, ms, bad, fast, again, phases}
    exams: {}, // course id -> {ok, n, pass, at}: last exam, or the one that passed
    goals: [], // {c: competency, i: goal number, at, done}
    elo: { r: 800, n: 0 }, // training rating and how many results shaped it
    themes: {}, // puzzle theme -> {ok, n}
    days: {}, // local "YYYY-MM-DD" -> true when something was studied
    diary: [], // {at: epochMs, text}, newest first
    diag: null, // {at, end, answers}: answers in the format of `evid`, end = 0 while unfinished. {at, areas} is the old 12-question test
    habits: {}, // competency -> answers of the self-report, 0 to 2 or null
  };

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      const p = Object.assign(structuredClone(DEFAULT), saved);
      // profile from before the competencies: its Biblioteca answers are evidence too
      if (saved && !saved.evid) p.evid = p.libLog.map((e) => ({ at: e.at, id: e.ex, ok: e.ok, by: "lib" })).reverse();
      p.settings = Object.assign({}, DEFAULT.settings, p.settings);
      p.stats = Object.assign({}, DEFAULT.stats, p.stats);
      return p;
    } catch (e) {
      return structuredClone(DEFAULT);
    }
  }

  let data = load();
  const dayKey = (d) => d.toLocaleDateString("en-CA"); // local date as YYYY-MM-DD

  const P = {
    get: () => data,
    save() { try { localStorage.setItem(KEY, JSON.stringify(data)); return true; } catch (e) { return false; } },
    set(path, value) {
      const parts = path.split(".");
      let o = data;
      for (let i = 0; i < parts.length - 1; i++) o = o[parts[i]];
      o[parts[parts.length - 1]] = value;
      return P.save();
    },
    bump(statKey, by) {
      data.stats[statKey] = (data.stats[statKey] || 0) + (by || 1);
      if (statKey !== "puzzlesTried") data.days[dayKey(new Date())] = true; // opening a puzzle is not studying
      P.save();
    },
    finishLesson(id) {
      data.lessons[id] = true;
      data.days[dayKey(new Date())] = true;
      P.save();
    },
    // one counted answer in the Biblioteca
    study(id, ex, ok, ms) {
      const s = (data.library[id] = data.library[id] || { ok: 0, n: 0, ms: 0, last: 0 });
      s.n++;
      if (ok) s.ok++;
      s.ms += ms;
      s.last = Date.now();
      data.libLog = [{ at: s.last, ex, ok }, ...data.libLog].slice(0, 200);
      data.days[dayKey(new Date())] = true;
      P.save();
    },
    // One answer for the competency scores. Only the first of the day counts for each exercise.
    evidence(e) {
      const at = Date.now(), today = dayKey(new Date(at));
      if (data.evid.some((x) => x.id === e.id && dayKey(new Date(x.at)) === today)) return;
      // shortcut: 2000 answers (about 200 KB); a competency left alone while 2000 others come in loses its oldest ones
      data.evid = [...data.evid, { at, ...e }].slice(-2000);
      data.days[today] = true;
      P.save();
    },
    // analysing the same game again replaces its summary
    game(g) { data.games = [g, ...data.games.filter((x) => x.at !== g.at)].slice(0, 50); P.save(); },
    // one first-try result against an item of known rating
    rate(themes, rating, success) {
      const e = data.elo;
      const k = e.n < 10 ? 60 : e.n < 30 ? 32 : 20; // settle fast, then move slowly
      const expected = 1 / (1 + Math.pow(10, (rating - e.r) / 400));
      e.r = Math.max(100, Math.round(e.r + k * ((success ? 1 : 0) - expected)));
      e.n++;
      const known = new Set(Object.keys(MC.THEMES));
      themes.filter((t) => known.has(t)).forEach((t) => {
        const st = (data.themes[t] = data.themes[t] || { ok: 0, n: 0 });
        st.n++;
        if (success) st.ok++;
      });
      P.save();
    },
    // consecutive study days; today may still be pending
    streak(now) {
      const d = new Date(now || Date.now());
      d.setHours(12); // away from daylight-saving edges
      let n = 0;
      if (!data.days[dayKey(d)]) d.setDate(d.getDate() - 1);
      while (data.days[dayKey(d)]) { n++; d.setDate(d.getDate() - 1); }
      return n;
    },
    // derived, so it can never disagree with the stats
    xp() {
      const s = data.stats;
      return Object.keys(data.lessons).length * 20 + s.puzzlesSolved * 10 + s.calcSolved * 15 +
        s.visSolved * 5 + s.gamesPlayed * 10 + s.gamesReviewed * 30 + Object.values(data.library).reduce((t, c) => t + c.ok * 5, 0);
    },
    level: (xp) => Math.floor(Math.sqrt(xp / 50)) + 1, // level L starts at 50·(L-1)² XP
    // the diary is the user's writing, not progress: it survives
    reset() { data = Object.assign(structuredClone(DEFAULT), { diary: data.diary }); P.save(); applyTheme(); },
  };

  function applyTheme() {
    document.documentElement.setAttribute("data-theme", data.settings.theme === "light" ? "light" : "dark");
  }
  P.applyTheme = applyTheme;
  P.toggleTheme = function () {
    data.settings.theme = data.settings.theme === "light" ? "dark" : "light";
    P.save();
    applyTheme();
    return data.settings.theme;
  };

  // puzzle rating -> level 1 to 5; positions from the user's own games have no rating
  MC.ratingLevel = (r) => (!r ? 3 : r < 800 ? 1 : r < 1000 ? 2 : r < 1300 ? 3 : r < 1700 ? 4 : 5);
  MC.profile = P;
})(window.MC);
