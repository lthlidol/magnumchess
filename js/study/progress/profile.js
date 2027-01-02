"use strict";
// Local profile + settings + progress in localStorage. No accounts, no network.
(function (MC) {
  const KEY = "mc_profile_v1";
  const DEFAULT = {
    name: "",
    // motion: true/false = chosen, null = follow the system. threats: the same, null = on for beginners. Sound stays off until the player accepts it
    settings: { theme: "dark", motion: null, voice: false, speech: false, music: false, volume: 60, mentor: true, pieces: "classico", board: "azul", backdrop: "redemoinho", palette: "original", letter: "pixel", tv: false, threats: null },
    intro: null, // {at, exp}: first visit finished
    items: 15, // things wanted per day: 5, 15 or 30 (MC.events)
    day: null, // {d: day, ...counters when it began}: what was done today is the difference
    hits: {}, // day -> true when the daily goal was reached
    test: null, // level test: {r, games: [{b: bot, s: score}], end}
    tower: { run: null, best: 0, score: 0, tops: 0, grade: 1, medals: {} }, // Torre Clássica: the climb going on (MC.tower.newRun), highest floor beaten, best score, times at the top, highest degree open, degree -> medal
    towers: { tatica: { run: null, best: 0, score: 0, tops: 0, grade: 1, medals: {} } }, // the same for the others, once climbed; "semana" also has {week, last}. After a climb, climb = {began, end, n: fights, size, top, floor, score} until its report is closed
    freed: null, // looks whose opening was already announced: "board:feltro"
    cup: null, // campeonato going on or just finished (MC.cup.start)
    pace: Object.fromEntries(["normal", "blitz", "bullet"].map((m) => [m, { n: 0, w: 0, d: 0, l: 0, flag: 0, cups: 0, best: 0 }])), // games by time control: lost on time, campeonatos won, best place
    towerAt: "classica", // the one on the screen
    best: {}, // records by mode: Reflexos, and waves and wins of the Arena
    stats: { puzzlesSolved: 0, puzzlesTried: 0, gamesReviewed: 0, gamesPlayed: 0, visSolved: 0, calcSolved: 0, drills: 0, think: 0, goals: 0, missions: 0, stars: 0, arena: 0 }, // stars: extra goals of the Torre; arena: positions saved, waves and mini boards won; drills: Reflexos; think: Pensar and Faculdade
    lessons: {}, // lesson id -> true when finished
    library: {}, // concept id -> {ok, n, ms, last}: answers that counted
    libLog: [], // {at, ex, ok}, newest first, up to 200
    evid: [], // answers behind the competency scores, oldest first: {at, id, ok, by, d: level, t: themes}; Biblioteca answers need only the id
    seen: {}, // concept id -> true when its example was followed
    wants: [], // {at, r: reason given to Magno, did: the move did it}, newest first, up to 200
    retired: {}, // kind of mistake -> when five games in a row were free of it
    week: null, // {d: Monday, tags: three kinds of mistake to train}
    task: null, // homework: {tag, at}
    machine: null, // {r: level of the machine that follows the player, n: free games that shaped it}
    foes: {}, // opponent -> {w, d, l, last: results for the player, newest first}
    album: [], // best moves in own games: {at, fen, uci, label, foe}, up to 60
    spots: [], // positions of own games to play again: {at, fen, color, kind: revanche | ganha | dificil, foe}, up to 40
    sure: {}, // "certeza" | "acho" | "chute" -> {ok, n}: what was said before the answer
    rep: { w: [], b: [] }, // own repertoire: lines in SAN
    studies: [], // positions kept with notes: {at, fen, text}
    thesis: [], // {at, items: [{fen, text, best}]}
    texts: {}, // text of the Faculdade -> {ok, n, at}
    games: [], // last 200 analysed games, newest first: {at, flag, n, ms, bad, fast, again, phases} and the rest of MC.coach.record
    exams: {}, // course id -> {ok, n, pass, at}: last exam, or the one that passed
    goals: [], // {c: competency, i: goal number, at, done}
    elo: { r: 800, n: 0 }, // training rating and how many results shaped it
    themes: {}, // puzzle theme -> {ok, n}
    minis: {}, // minipartida of the Curso -> true when won
    mended: {}, // days without study that three lessons gave back to the run
    lessonDay: null, // {d: day, n: lessons finished in it}
    puz: { d: "", n: 0 }, // days in a row with a puzzle solved: {d: the last one, n}
    days: {}, // local "YYYY-MM-DD" -> true when something was studied
    backup: null, // {at, xp}: last backup downloaded
    diary: [], // {at: epochMs, text}, newest first
    diag: null, // {at, end, answers}: answers in the format of `evid`, end = 0 while unfinished. {at, areas} is the old 12-question test
    cards: {}, // cards of the Torre already in the hand -> special versions seen: ["brilho"]
    moves: {}, // blow landed in a real game (MC.golpes) -> {n, at, fen: after the first one, san}
    fav: { type: "", xp: {} }, // favourite piece on the board, and what each kind has lived: {n: 40}
    shows: {}, // show of Magno that plays once a day -> last day
    marks: [], // games of the Revisão kept to see again: {label, pgn, whiteName, blackName, user, mode, src}, up to 30
    seenReview: null, // {prev, cur}: pictures of the analysed games at the last two looks at the patterns
    studied: {}, // kind of mistake -> when its lesson was opened from the Revisão
    meta: null, // goal of the Raio-X: {tag, at, done: when reached}
    lines: [], // openings of rivals kept to study: {rival, name, color of the player, moves}, up to 20
    habits: {}, // competency -> answers of the self-report, 0 to 2 or null
  };

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      const p = Object.assign(structuredClone(DEFAULT), saved);
      // the goal used to be XP: light, normal and intense stay what they were
      if (saved && !saved.items) p.items = { 20: 5, 60: 30 }[saved.goal] || 15;
      delete p.goal;
      // profile from before the competencies: its Biblioteca answers are evidence too
      if (saved && !saved.evid) p.evid = p.libLog.map((e) => ({ at: e.at, id: e.ex, ok: e.ok, by: "lib" })).reverse();
      p.settings = Object.assign({}, DEFAULT.settings, p.settings);
      p.stats = Object.assign({}, DEFAULT.stats, p.stats);
      // records of the Torres from when they had eight floors and no degrees
      for (const t of [p.tower, ...Object.values(p.towers)]) if (!t.grade) Object.assign(t, { grade: t.tops ? 2 : 1, medals: {}, best: t.tops ? 6 : Math.min(5, t.best) });
      if (p.cup && p.cup.players.some((x) => x.id !== "voce" && !/^m[1-7]$/.test(x.id))) p.cup = null; // campeonato against the opponents of the Torre, from before the machines
      return p;
    } catch (e) {
      return structuredClone(DEFAULT);
    }
  }

  let data = load();
  const dayKey = (d) => d.toLocaleDateString("en-CA"); // local date as YYYY-MM-DD

  // done after anything that can earn XP
  const gained = () => { P.save(); if (P.onGain) P.onGain(); };
  const counters = () => ({ xp: P.xp(), puzzles: data.stats.puzzlesSolved, study: Object.values(data.library).reduce((t, c) => t + c.ok, 0), games: data.stats.gamesPlayed, drills: data.stats.drills });

  let wiped = false; // nothing may be written back between deleting and reloading
  const P = {
    get: () => data,
    day: () => dayKey(new Date()),
    // what was done since the day began; also called before anything that earns XP, so the day starts on time
    today() {
      const d = dayKey(new Date()), now = counters();
      if (!data.day || data.day.d !== d) { data.day = { d, ...now, missions: data.stats.missions }; P.save(); }
      return Object.fromEntries(Object.keys(now).map((k) => [k, Math.max(0, now[k] - data.day[k])]));
    },
    save() { if (wiped) return false; try { localStorage.setItem(KEY, JSON.stringify(data)); return true; } catch (e) { return false; } },
    set(path, value) {
      const parts = path.split(".");
      let o = data;
      for (let i = 0; i < parts.length - 1; i++) o = o[parts[i]];
      o[parts[parts.length - 1]] = value;
      return P.save();
    },
    bump(statKey, by) {
      P.today();
      data.stats[statKey] = (data.stats[statKey] || 0) + (by || 1);
      if (statKey === "puzzlesSolved") { const d = dayKey(new Date()); if (data.puz.d !== d) data.puz = { d, n: P.puzzleRun() + 1 }; }
      if (statKey === "gamesPlayed") MC.events.add("partida");
      if (["visSolved", "think", "arena"].includes(statKey)) MC.events.add("pensar", { ok: true });
      if (statKey !== "puzzlesTried") data.days[dayKey(new Date())] = true; // opening a puzzle is not studying
      gained();
    },
    finishLesson(id) {
      P.today();
      data.lessons[id] = true;
      data.days[dayKey(new Date())] = true;
      gained();
    },
    // one counted answer in the Biblioteca
    study(id, ex, ok, ms) {
      P.today();
      const s = (data.library[id] = data.library[id] || { ok: 0, n: 0, ms: 0, last: 0 });
      s.n++;
      if (ok) s.ok++;
      s.ms += ms;
      s.last = Date.now();
      data.libLog = [{ at: s.last, ex, ok }, ...data.libLog].slice(0, 200);
      data.days[dayKey(new Date())] = true;
      gained();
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
    // newest first by the day it was played: a game brought from another site may be old
    game(g) { data.games = [g, ...data.games.filter((x) => x.at !== g.at)].sort((a, b) => b.at - a.at).slice(0, 200); P.save(); },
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
    // The run of study days, read from the calendar each time. Every 5th day of it earns a day off (two kept at most), which is
    // spent by itself on a day without study; today may still be pending. {n: study days, off: days off kept, rested: yesterday was one, offs: every day off spent}
    chain(now) {
      const end = new Date(now || Date.now()), today = dayKey(end), first = Object.keys(data.days).sort()[0], out = { n: 0, off: 0, rested: false, offs: [] };
      if (!first) return out;
      for (const d = new Date(first + "T12:00"); dayKey(d) <= today; d.setDate(d.getDate() + 1)) { // noon: away from daylight-saving edges
        const day = dayKey(d);
        if (data.days[day]) { out.n++; if (out.n % 5 === 0) out.off = Math.min(2, out.off + 1); if (day !== today) out.rested = false; }
        else if (data.mended[day]) out.rested = true; // given back: it neither breaks the run nor costs a day off
        else if (day !== today) { out.rested = out.off > 0; if (out.off) { out.off--; out.offs.push(day); } else out.n = 0; }
      }
      return out;
    },
    // days in a row with a puzzle solved, up to today; yesterday still counts, because today has not ended
    puzzleRun(now = Date.now()) {
      const back = new Date(dayKey(new Date(now)) + "T12:00");
      back.setDate(back.getDate() - 1);
      return [dayKey(new Date(now)), dayKey(back)].includes(data.puz.d) ? data.puz.n : 0;
    },
    streak: (now) => P.chain(now).n,
    // the run ends tonight: two days or more, nothing studied today and no day off kept. Returns its length, or 0
    atRisk(now = Date.now()) { const c = P.chain(now); return c.n >= 2 && !c.off && !data.days[dayKey(new Date(now))] ? c.n : 0; },
    // The run that has just ended, if it can still be brought back: three days of study or more, up to three days missed, and
    // nothing brought back in the last 30 days. {n: its length, gap: the days missed} or null
    lost(now = Date.now()) {
      const d = new Date(dayKey(new Date(now)) + "T12:00"), gap = [];
      d.setDate(d.getDate() - 1);
      while (gap.length < 4 && !data.days[dayKey(d)] && !data.mended[dayKey(d)]) { gap.push(dayKey(d)); d.setDate(d.getDate() - 1); }
      if (!gap.length || gap.length > 3 || Object.keys(data.mended).some((k) => now - new Date(k + "T12:00") < 30.5 * 86400000)) return null; // the last day given back is the one before the lessons, at noon
      const n = P.chain(d.getTime()).n;
      return n >= 3 && P.chain(now).n < n ? { n, gap } : null;
    },
    // a lesson of the Curso was finished; the third of the day brings back a run that has just ended. Returns its length then, or 0
    lessonDone(now = Date.now()) {
      const d = dayKey(new Date(now)), n = (data.lessonDay && data.lessonDay.d === d ? data.lessonDay.n : 0) + 1, lost = n === 3 && P.lost(now);
      data.lessonDay = { d, n };
      MC.events.add("licao");
      if (lost) lost.gap.forEach((k) => (data.mended[k] = true));
      gained();
      return lost ? P.streak(now) : 0;
    },
    lessonsToday: (now = Date.now()) => (data.lessonDay && data.lessonDay.d === dayKey(new Date(now)) ? data.lessonDay.n : 0),
    streakText() {
      const { n, off, rested } = P.chain(), days = (k) => `${k} dia${k > 1 ? "s" : ""}`;
      if (!n) return "Estude hoje para começar uma sequência";
      return `Sequência de ${days(n)} de estudo` + (rested ? ". Ontem foi folga" : "") + (off ? `. ${off} folga${off > 1 ? "s" : ""} guardada${off > 1 ? "s" : ""}` : "");
    },
    // derived, so it can never disagree with the stats
    xp() {
      const s = data.stats;
      return Object.keys(data.lessons).length * 20 + s.puzzlesSolved * 10 + s.calcSolved * 15 +
        s.visSolved * 5 + s.gamesPlayed * 10 + s.gamesReviewed * 30 + (s.drills + s.think) * 3 + s.goals * 25 + s.missions * 15 + (s.stars + s.arena) * 5 + Object.values(data.library).reduce((t, c) => t + c.ok * 5, 0);
    },
    level: (xp) => Math.floor(Math.sqrt(xp / 50)) + 1, // level L starts at 50·(L-1)² XP
    // another tab saved: its numbers are the good ones, and what this one kept in memory is old
    reload() { if (wiped) return; data = load(); applyTheme(); },
    wipe() { wiped = true; },
    wiped: () => wiped,
    // worth a backup: 200 XP not saved anywhere else, and two weeks since the last one
    unsaved(now = Date.now()) { const b = data.backup; return P.xp() - (b ? b.xp : 0) >= 200 && (!b || now - b.at >= 14 * 86400000); },
    // the diary, the name and the preferences are not progress: they survive
    reset() { data = Object.assign(structuredClone(DEFAULT), { diary: data.diary, studies: data.studies, thesis: data.thesis, rep: data.rep, intro: data.intro, name: data.name, settings: data.settings, items: data.items }); P.save(); applyTheme(); },
  };

  function applyTheme() {
    document.documentElement.setAttribute("data-theme", data.settings.theme === "light" && data.settings.palette === "original" ? "light" : "dark"); // the other palettes are dark
  }
  P.applyTheme = applyTheme;
  P.toggleTheme = function () {
    data.settings.theme = document.documentElement.getAttribute("data-theme") === "light" ? "dark" : "light";
    data.settings.palette = "original";
    P.save();
    applyTheme();
    return data.settings.theme;
  };

  // puzzle rating -> level 1 to 5; positions from the user's own games have no rating
  MC.pickOne = (list) => list[(Math.random() * list.length) | 0];
  // puzzles close to the training rating; the net widens until there is a choice
  MC.nearMe = function (list) {
    for (let w = 150; ; w += 150) { const near = list.filter((p) => Math.abs(p.rating - data.elo.r) <= w); if (near.length >= 12 || w > 3000) return near; }
  };
  MC.ratingLevel = (r) => (!r ? 3 : r < 800 ? 1 : r < 1000 ? 2 : r < 1300 ? 3 : r < 1700 ? 4 : 5);
  MC.profile = P;
})(window.MC);
