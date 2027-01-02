"use strict";
// The openings of the player's own public games, as a tree: which moves were played in each position and how the games ended. No screen code here.
(function (MC) {
  const PLIES = 24, GAMES = 200, WEAK = 4, LOW = .4; // half-moves kept of each game; games kept; times a line needs before it says anything; share of the points that is low

  // the first moves of a PGN, without reading the whole game: only what the rules accept. "" when it starts from another position
  function opening(pgn) {
    if (/\[(SetUp "1"|FEN )/.test(pgn)) return "";
    const text = pgn.replace(/^\s*\[.*\]\s*$/gm, "").replace(/\{[^}]*\}/g, " "), g = new Chess();
    for (const word of text.split(/\s+/)) {
      const san = word.replace(/^\d+\.+/, "").replace(/[!?]+$/, "");
      if (!san || /^\$\d+$/.test(san)) continue;
      if (g.history().length >= PLIES || !g.move(san)) break;
    }
    return g.history().join(" ");
  }
  const RES = { "1-0": 1, "0-1": 0, "1/2-1/2": .5 };
  const starts = (line, path) => !path || line === path || line.startsWith(path + " ");
  const sum = (list) => { const t = { n: list.length, w: 0, d: 0, l: 0 }; list.forEach((g) => t[g.r === 1 ? "w" : g.r === .5 ? "d" : "l"]++); return { ...t, pts: t.n ? (t.w + t.d / 2) / t.n : 0 }; };

  const B = {
    PLIES, GAMES, WEAK, LOW, opening,
    // {c: colour, r: result for the player, m: moves} of a game as the search brings it; null when it does not count
    read(g, user) {
      const c = g.whiteName.toLowerCase() === user ? "w" : g.blackName.toLowerCase() === user ? "b" : null, res = RES[(/\[Result "([^"]*)"\]/.exec(g.pgn) || [])[1]];
      if (!c || res === undefined) return null;
      const m = opening(g.pgn);
      return m ? { c, r: c === "w" ? res : 1 - res, m } : null;
    },
    // what was kept in the browser is an outside value too
    clean(k) {
      if (!k || typeof k.user !== "string" || !Array.isArray(k.games)) return null;
      const games = k.games.filter((g) => g && ["w", "b"].includes(g.c) && [0, .5, 1].includes(g.r) && typeof g.m === "string" && g.m).slice(0, GAMES);
      return games.length ? { user: k.user.slice(0, 40), site: k.site === "chesscom" ? "chesscom" : "lichess", at: +k.at || 0, games } : null;
    },
    of: (games, c) => games.filter((g) => g.c === c),
    total: (games, path) => sum(games.filter((g) => starts(g.m, path))),
    // [{san, n, w, d, l, pts}] of a position, the most played first
    next(games, path) {
      const by = new Map(), at = path ? path.split(" ").length : 0;
      for (const g of games) {
        if (!starts(g.m, path)) continue;
        const san = g.m.split(" ")[at];
        if (san) by.set(san, [...(by.get(san) || []), g]);
      }
      return [...by].map(([san, list]) => ({ san, ...sum(list) })).sort((a, b) => b.n - a.n || b.pts - a.pts);
    },
    isLow: (x) => x.n >= WEAK && x.pts < LOW,
    // the line that costs most points against what the player usually makes: {path, n, pts} or null. Ends after a move of the player, from the third half-move on
    leak(games, color) {
      const mine = B.of(games, color), usual = sum(mine).pts, by = new Map();
      for (const g of mine) {
        const m = g.m.split(" ");
        for (let i = 3; i <= Math.min(m.length, 12); i++) if ((i % 2 === 1) === (color === "w")) { const k = m.slice(0, i).join(" "); by.set(k, [...(by.get(k) || []), g]); }
      }
      let best = null;
      for (const [path, list] of by) {
        const s = sum(list), cost = (usual - s.pts) * s.n;
        if (s.n < WEAK || s.pts >= Math.min(LOW + .1, usual - .05)) continue;
        if (!best || cost > best.cost + 1e-9 || (Math.abs(cost - best.cost) < 1e-9 && path.length > best.path.length)) best = { path, ...s, cost }; // the same games: the longer line says more
      }
      return best;
    },
  };
  MC.ownBook = B;
})(window.MC);
