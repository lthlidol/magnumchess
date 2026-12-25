"use strict";
// Spaced repetition (Leitner) + mistake-puzzle store, in localStorage.
(function (MC) {
  const SRS_KEY = "mc_srs_v1";       // id -> {box:1..5, due: epochMs, seen}
  const MIS_KEY = "mc_mistakes_v1";  // array of generated puzzles
  const INTERVAL_DAYS = [0, 1, 3, 7, 16]; // box 1..5 -> days until due
  const DAY = 86400000;

  function read(k, def) { try { return JSON.parse(localStorage.getItem(k)) || def; } catch (e) { return def; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  const S = {
    intervalDays: (box) => INTERVAL_DAYS[Math.max(1, Math.min(5, box)) - 1],
    nextBox: (box, success) => (success ? Math.min(5, (box || 1) + 1) : 1),

    all: () => read(SRS_KEY, {}),
    // drop every record whose id starts with the prefix
    forget(prefix) { write(SRS_KEY, Object.fromEntries(Object.entries(read(SRS_KEY, {})).filter(([id]) => !id.startsWith(prefix)))); },
    state(id) { return read(SRS_KEY, {})[id] || null; },

    // success = solved with no hint/fail; updates box + due
    record(id, success) {
      const all = read(SRS_KEY, {});
      const cur = all[id] || { box: 1, due: 0, seen: 0 };
      const box = S.nextBox(cur.box, success);
      all[id] = { box, due: Date.now() + S.intervalDays(box) * DAY, seen: (cur.seen || 0) + 1 };
      write(SRS_KEY, all);
      return all[id];
    },

    // from a pool [{id,...}], return those due now, then (unless onlySeen) the never seen
    dueQueue(pool, onlySeen) {
      const all = read(SRS_KEY, {});
      const now = Date.now();
      const neu = [], due = [];
      pool.forEach((p) => {
        const st = all[p.id];
        if (!st) neu.push(p);
        else if (st.due <= now) due.push(p);
      });
      due.sort((a, b) => all[a.id].due - all[b.id].due);
      return onlySeen ? due : due.concat(neu);
    },

    // mistakes
    mistakes() { return read(MIS_KEY, []); },
    addMistake(p) {
      const arr = read(MIS_KEY, []);
      if (arr.some((x) => x.fen === p.fen)) return;
      arr.unshift(p);
      write(MIS_KEY, arr.slice(0, 200));
    },
    // a mistake or blunder becomes a "find the best move" puzzle
    addGameMistake(fen, best, ply) {
      const p = { id: "mis_" + fen.split(" ")[0].replace(/\//g, "").slice(0, 16) + "_" + ply, fen, solution: [best], themes: ["meusErros"], theme: "meusErros", rating: null };
      S.addMistake(p);
      return p;
    },
    clearMistakes() { write(MIS_KEY, []); },
  };
  MC.srs = S;
})(window.MC);
