"use strict";
// Spaced repetition (Leitner) + mistake-puzzle store, in localStorage.
(function (MC) {
  const SRS_KEY = "mc_srs_v1";       // ids "riv:<position>" are the lines against rivals.
  // id -> {box:1..7, due: epochMs, seen, first: right at the first try, miss: when it was last missed (gone once recovered), won: a miss was recovered}
  const MIS_KEY = "mc_mistakes_v1";  // array of generated puzzles
  const INTERVAL_DAYS = [0, 1, 3, 7, 16, 35, 90]; // box 1..7 -> days until due
  const DAY = 86400000, TOP = INTERVAL_DAYS.length;

  function read(k, def) { try { return JSON.parse(localStorage.getItem(k)) || def; } catch (e) { return def; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  const day = (at) => new Date(at).toLocaleDateString("en-CA");
  // records older than first/miss: what can still be known from the box
  function facts(st) {
    if (!st) return {};
    const first = st.first ?? (st.box === st.seen + 1 ? true : st.box === 1 && st.seen === 1 ? false : undefined);
    return { first, miss: st.miss || (st.box === 1 ? 1 : 0), won: st.won };
  }
  const kindOf = (id) => (id.startsWith("lib:") ? "lib" : id.startsWith("mis_") ? "game" : id.startsWith("rep:") ? "rep" : id.startsWith("riv:") ? "rival" : "puzzle");

  const S = {
    TOP,
    intervalDays: (box) => INTERVAL_DAYS[Math.max(1, Math.min(TOP, box)) - 1],
    nextBox: (box, success) => (success ? Math.min(TOP, (box || 1) + 1) : 1),

    all: () => read(SRS_KEY, {}),
    // drop every record whose id starts with the prefix
    forget(prefix) { write(SRS_KEY, Object.fromEntries(Object.entries(read(SRS_KEY, {})).filter(([id]) => !id.startsWith(prefix)))); },
    state(id) { return read(SRS_KEY, {})[id] || null; },

    // success = solved with no hint/fail; updates box + due
    // from = box where a new id starts: extra practice that goes well comes back only much later
    record(id, success, from = 1) {
      const all = read(SRS_KEY, {});
      const cur = all[id] || { box: from, due: 0, seen: 0 };
      const box = S.nextBox(cur.box, success), now = Date.now(), old = facts(all[id]);
      // right on the day of the mistake may be memory: it is recovered on another day
      const miss = !success ? now : old.miss && day(old.miss) === day(now) ? old.miss : 0;
      all[id] = { box, due: now + S.intervalDays(box) * DAY, seen: (cur.seen || 0) + 1, first: all[id] ? old.first : success };
      if (miss) all[id].miss = miss;
      if (cur.past) all[id].past = true;
      if (old.won || (old.miss && !miss)) all[id].won = true;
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

    // what was done of one kind ("lib", "game" or "puzzle"). known = still has its content here, so it can be reviewed
    tally(kind, known = () => true) {
      const t = { n: 0, tried: 0, ok: 0, errors: 0, due: 0, won: 0 }, now = Date.now(); // tried = first try known
      Object.entries(read(SRS_KEY, {})).filter(([id]) => kindOf(id) === kind).forEach(([id, st]) => {
        const f = facts(st);
        t.n++;
        if (f.first !== undefined) t.tried++;
        if (f.first) t.ok++;
        if (f.miss && known(id)) { t.errors++; if (st.due <= now) t.due++; }
        else if (f.won) t.won++;
      });
      return t;
    },
    // of a pool, the missed ones whose review is due, oldest first
    errors(pool, key = (p) => p.id) {
      const all = read(SRS_KEY, {}), now = Date.now(), st = (p) => all[key(p)];
      return pool.filter((p) => facts(st(p)).miss && st(p).due <= now).sort((a, b) => st(a).due - st(b).due);
    },

    // a position of long ago that was solved now: it is not offered again
    past(id) { const all = read(SRS_KEY, {}); all[id].past = true; write(SRS_KEY, all); },

    // mistakes
    mistakes() { return read(MIS_KEY, []); },
    addMistake(p) {
      const arr = read(MIS_KEY, []);
      if (arr.some((x) => x.fen === p.fen)) return;
      arr.unshift(p);
      write(MIS_KEY, arr.slice(0, 200));
    },
    // a mistake or blunder becomes a "find the best move" puzzle
    // more = {at, tag, played, reply, concept}: when it happened, what was played and why it was bad
    addGameMistake(fen, best, more) {
      const p = { id: "mis_" + fen, fen, solution: [best], themes: ["meusErros"], theme: "meusErros", rating: null, ...more };
      S.addMistake(p);
      return p;
    },
    clearMistakes() { write(MIS_KEY, []); },
  };
  // Until v1.5.0 the id had only the start of the position, and two mistakes could share one record: each takes a copy of it
  const kept = S.mistakes(), old = kept.filter((m) => m.id !== "mis_" + m.fen);
  if (old.length) {
    const all = S.all();
    old.forEach((m) => { if (all[m.id]) all["mis_" + m.fen] = all[m.id]; });
    old.forEach((m) => { delete all[m.id]; m.id = "mis_" + m.fen; });
    write(SRS_KEY, all);
    write(MIS_KEY, kept);
  }
  MC.srs = S;
})(window.MC);
