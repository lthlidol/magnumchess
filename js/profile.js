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
    elo: { r: 800, n: 0 }, // training rating and how many results shaped it
    themes: {}, // puzzle theme -> {ok, n}
    days: {}, // local "YYYY-MM-DD" -> true when something was studied
    diary: [], // {at: epochMs, text}, newest first
    diag: null, // {at, areas: [{title, ok, n}]}
  };

  function load() {
    try {
      const p = Object.assign(structuredClone(DEFAULT), JSON.parse(localStorage.getItem(KEY)));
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
    // one first-try result against an item of known rating
    rate(themes, rating, success) {
      const e = data.elo;
      const k = e.n < 10 ? 60 : e.n < 30 ? 32 : 20; // settle fast, then move slowly
      const expected = 1 / (1 + Math.pow(10, (rating - e.r) / 400));
      e.r = Math.max(100, Math.round(e.r + k * ((success ? 1 : 0) - expected)));
      e.n++;
      const known = new Set(MC.SKILLS.map((s) => s.theme));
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

  MC.profile = P;
})(window.MC);
