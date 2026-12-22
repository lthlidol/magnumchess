"use strict";
// Local profile + settings + stats in localStorage. No accounts, no network.
(function (MC) {
  const KEY = "mc_profile_v1";
  const DEFAULT = {
    name: "",
    settings: { theme: "dark" },
    stats: { puzzlesSolved: 0, puzzlesTried: 0, gamesReviewed: 0, gamesPlayed: 0 },
    lessons: {}, // lesson id -> true when finished
  };

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return structuredClone(DEFAULT);
      const p = JSON.parse(raw);
      p.settings = Object.assign({}, DEFAULT.settings, p.settings);
      p.lessons = p.lessons || {};
      p.stats = Object.assign({}, DEFAULT.stats, p.stats);
      return p;
    } catch (e) {
      return structuredClone(DEFAULT);
    }
  }

  let data = load();

  const P = {
    get: () => data,
    save() { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {} },
    set(path, value) {
      const parts = path.split(".");
      let o = data;
      for (let i = 0; i < parts.length - 1; i++) o = o[parts[i]];
      o[parts[parts.length - 1]] = value;
      P.save();
    },
    bump(statKey, by) {
      data.stats[statKey] = (data.stats[statKey] || 0) + (by || 1);
      P.save();
    },
    reset() { data = structuredClone(DEFAULT); P.save(); applyTheme(); },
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
