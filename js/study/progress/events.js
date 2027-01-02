"use strict";
// What was done, one line for each thing, oldest first. The goal of the day and the habit figures are read from here. No screen code.
(function (MC) {
  const KEY = "mc_events_v1", DAY = 86400000, MAX = 3000; // shortcut: 3000 lines (about 200 KB), some two months of heavy use; the calendar keeps every day in the profile
  const KINDS = ["lib", "puzzle", "game", "rep", "rival", "pensar", "partida", "licao"]; // the first five are the kinds of the spaced review
  const WEIGHT = { partida: 5, licao: 0 }; // a whole game is worth five items; a lesson is already counted by its exercises
  const REST = 30 * 60000; // half an hour without doing anything: another visit
  const read = () => { try { const l = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
  const key = (at) => new Date(at).toLocaleDateString("en-CA");
  const shift = (day, n) => { const d = new Date(day + "T12:00"); d.setDate(d.getDate() + n); return key(d); }; // noon: away from daylight-saving edges

  const E = {
    KEY, KINDS, GOALS: [5, 15, 30],
    all: read,
    // {at, k: kind, id, ok, r: it had been seen before, so it was a review}
    add(k, more = {}) {
      if (MC.profile.wiped()) return;
      const list = read(), last = list[list.length - 1], at = Date.now(), twin = last && at - last.at < 1000 && (k === "pensar") !== (last.k === "pensar");
      if (twin && k === "pensar") return; // the same answer, which the spaced review has just written
      if (twin && !["partida", "licao"].includes(k)) list.pop();
      list.push({ at, k, ...more });
      try { localStorage.setItem(KEY, JSON.stringify(list.slice(-MAX))); } catch (e) {} // full storage: the profile still counts
    },
    clear() { try { localStorage.removeItem(KEY); } catch (e) {} },

    // items done today
    today(now = Date.now()) { const d = key(now); return read().filter((e) => key(e.at) === d).reduce((t, e) => t + (WEIGHT[e.k] ?? 1), 0); },
    // answers of reviews since a moment: {ok, n}
    reviews(since) { const l = read().filter((e) => e.r && e.at >= since); return { ok: l.filter((e) => e.ok).length, n: l.length }; },

    // Does the player come back, and remember? All of it from this device.
    // back[1 | 7 | 30] = {ok, n}: of the study days old enough to tell, after how many there was study again within that many days
    habit(now = Date.now()) {
      const studied = MC.profile.get().days, today = key(now), days = Object.keys(studied).filter((d) => d <= today).sort(), list = read(), starts = [];
      const back = Object.fromEntries([1, 7, 30].map((n) => {
        const told = days.map((d, i) => ({ came: !!days[i + 1] && days[i + 1] <= shift(d, n), over: shift(d, n) < today })).filter((x) => x.came || x.over);
        return [n, { ok: told.filter((x) => x.came).length, n: told.length }];
      }));
      list.forEach((e, i) => { if (!i || e.at - list[i - 1].at > REST) starts.push(e.at); });
      const week = starts.filter((at) => now - at < 7 * DAY).length, before = starts.filter((at) => now - at >= 7 * DAY && now - at < 28 * DAY).length, old = list.length ? Math.min(3, Math.floor((now - list[0].at) / (7 * DAY))) : 0;
      return { back, reviews: E.reviews(now - 30 * DAY), week, usual: old ? before / old : null }; // usual: visits a week in up to three weeks before this one
    },
  };
  MC.events = E;
})(window.MC);
