"use strict";
// Spaced repetition by half-life + mistake-puzzle store, in localStorage.
(function (MC) {
  const SRS_KEY = "mc_srs_v1";       // ids "riv:<position>" are the lines against rivals.
  // id -> {h: half-life in days, at: last answer, due: when it enters the review, seen, first: right at the first try, miss: when it was last missed (gone once recovered), won: a miss was recovered}
  const MIS_KEY = "mc_mistakes_v1";  // array of generated puzzles
  const DAY = 86400000, MIN = .5, NEW = 1.5; // the first right answer makes it 3 days, and it comes back the next day
  const KEEP = .8, WAIT = Math.log2(1 / KEEP); // below this chance of remembering it is reviewed: after this part of a half-life
  const MAX = 90 / WAIT; // never more than 90 days away
  const OLD = [0, 1, 3, 7, 16, 35, 90]; // days of the boxes used until v1.8.0-beta.3

  function read(k, def) { try { return JSON.parse(localStorage.getItem(k)) || def; } catch (e) { return def; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  const day = (at) => new Date(at).toLocaleDateString("en-CA");
  // a record with a box becomes one with a half-life. Its date stays; what is not written is known only as far as the box tells
  function upgrade(st) {
    if (!st.box) return st;
    const { box, ...rest } = st, days = OLD[Math.min(OLD.length, box) - 1], first = st.first ?? (box === st.seen + 1 ? true : box === 1 && st.seen === 1 ? false : undefined), miss = st.miss || (box === 1 ? 1 : 0);
    if (first !== undefined) rest.first = first;
    if (miss) rest.miss = miss;
    return { ...rest, h: Math.max(MIN, days / WAIT), at: box === 1 ? miss : Math.max(0, st.due - days * DAY) };
  }
  const all = () => Object.fromEntries(Object.entries(read(SRS_KEY, {})).map(([id, st]) => [id, upgrade(st)]));
  // chance of remembering now: half after one half-life
  const chance = (st, now = Date.now()) => 2 ** (-Math.max(0, now - st.at) / DAY / st.h);
  // in the review of the day. `due` is kinder to a miss: it can be tried again at once in the lists of mistakes, but in the review it waits some hours
  const ready = (st, now = Date.now()) => now - st.at >= st.h * WAIT * DAY - 1000;
  const kindOf = (id) => (id.startsWith("lib:") ? "lib" : id.startsWith("mis_") ? "game" : id.startsWith("rep:") ? "rep" : id.startsWith("riv:") ? "rival" : "puzzle");

  const S = {
    MIN, MAX, EXTRA: 24, // half-life where extra practice starts
    upgrade, chance, ready, all,
    firm: (st) => !!st && st.h >= 4 * NEW, // right twice in a row
    // drop every record whose id starts with the prefix
    forget(prefix) { write(SRS_KEY, Object.fromEntries(Object.entries(all()).filter(([id]) => !id.startsWith(prefix)))); },
    state(id) { return all()[id] || null; },

    // success = solved with no hint or miss: the half-life doubles. A miss halves it, and the item can be tried again at once among the mistakes
    // from = half-life where a new id starts: extra practice that goes well comes back only much later
    record(id, success, from = NEW) {
      const list = all(), old = list[id], now = Date.now(), h = Math.min(MAX, Math.max(MIN, (old ? old.h : from) * (success ? 2 : .5)));
      // right on the day of the mistake may be memory: it is recovered on another day
      const was = (old && old.miss) || 0, miss = !success ? now : was && day(was) === day(now) ? was : 0;
      const st = (list[id] = { h, at: now, due: success ? now + h * WAIT * DAY : now, seen: ((old && old.seen) || 0) + 1 }), first = old ? old.first : success;
      if (first !== undefined) st.first = first;
      if (miss) st.miss = miss === now && success ? now - 1 : miss; // missed and right in the same instant: the last answer is the right one
      if (old && old.past) st.past = true;
      if ((old && old.won) || (was && !miss)) st.won = true;
      write(SRS_KEY, list);
      MC.events.add(kindOf(id), { id, ok: success, ...(old ? { r: true } : {}) });
      return st;
    },

    // from a pool [{id,...}], return those due now, then the never seen. onlySeen = the review of the day, without them
    dueQueue(pool, onlySeen) {
      const list = all(), now = Date.now();
      const neu = [], due = [];
      pool.forEach((p) => {
        const st = list[p.id];
        if (!st) neu.push(p);
        else if (onlySeen ? ready(st, now) : st.due <= now) due.push(p);
      });
      due.sort((a, b) => chance(list[a.id], now) - chance(list[b.id], now) || list[a.id].due - list[b.id].due); // the closest to forgotten first
      return onlySeen ? due : due.concat(neu);
    },

    // what was done of one kind ("lib", "game" or "puzzle"). known = still has its content here, so it can be reviewed
    tally(kind, known = () => true) {
      const t = { n: 0, tried: 0, ok: 0, errors: 0, due: 0, won: 0 }, now = Date.now(); // tried = first try known
      Object.entries(all()).filter(([id]) => kindOf(id) === kind).forEach(([id, st]) => {
        t.n++;
        if (st.first !== undefined) t.tried++;
        if (st.first) t.ok++;
        if (st.miss && known(id)) { t.errors++; if (st.due <= now) t.due++; }
        else if (st.won) t.won++;
      });
      return t;
    },
    // of a pool, the missed ones whose review is due, oldest first
    errors(pool, key = (p) => p.id) {
      const list = all(), now = Date.now(), st = (p) => list[key(p)];
      return pool.filter((p) => st(p) && st(p).miss && st(p).due <= now).sort((a, b) => st(a).due - st(b).due);
    },

    // a position of long ago that was solved now: it is not offered again
    past(id) { const list = all(); list[id].past = true; write(SRS_KEY, list); },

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
