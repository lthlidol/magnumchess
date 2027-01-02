"use strict";
// Export and import of all progress as one JSON file.
(function (MC) {
  const $ = MC.$;
  const KEYS = { profile: "mc_profile_v1", srs: "mc_srs_v1", mistakes: "mc_mistakes_v1", events: "mc_events_v1" };

  // A backup is an outside file: copy only known fields, with the expected types.
  const num = (v, def) => (Number.isFinite(v) && v >= 0 ? v : def || 0);
  const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
  const arr = (v) => (Array.isArray(v) ? v : []);
  const mapObj = (o, keep, conv) => Object.fromEntries(Object.entries(obj(o)).filter(([k, v]) => keep(k, v)).map(([k, v]) => [k, conv(v)]));
  const score = (v) => ({ ok: num(obj(v).ok), n: num(obj(v).n) });

  const cleanAnswers = (list) => list.filter((e) => e && typeof e.id === "string" && Number.isFinite(e.at) && ["lib", "puz", "vis", "calc", "diag", "pen"].includes(e.by))
    .map((e) => ({ at: e.at, id: e.id, ok: e.ok === true, by: e.by, ...(e.by === "lib" ? {} : { d: Math.min(5, Math.max(1, Math.round(num(e.d, 1)))), t: arr(e.t).filter((t) => typeof t === "string") }) }));

  // the summary for the report of several games; older games do not have it
  const cleanGame = (g) => (!Number.isFinite(g.acc) ? {} : { res: [0, .5, 1].includes(g.res) ? g.res : null, acc: Math.min(100, num(g.acc)), had: g.had === true, low: g.low === true, punish: score(g.punish), tags: mapObj(g.tags, (k, v) => k in MC.coach.TAGS && num(v) > 0, (v) => num(v)) });

  const isUci = (u) => /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(u), isFen = (f) => typeof f === "string" && new Chess().load(f), str = (v, n = 60) => (typeof v === "string" ? v.slice(0, n) : "");
  const lines = (l) => arr(l).filter((x) => { const g = new Chess(); return typeof x === "string" && x && x.split(" ").every((m) => g.move(m)); }).slice(0, 5);
  // where an analysed game came from; games from before the notebook do not say
  const cleanWhere = (g) => (!["site", "lichess", "chesscom"].includes(g.src) ? {} : { color: g.color === "b" ? "b" : "w", foe: str(g.foe), src: g.src, mode: str(g.mode, 20), open: str(g.open, 120), out: Number.isInteger(g.out) ? g.out : null });

  function cleanRun(r, t) {
    if (r && r.v === 2) return cleanClimb(r, t);
    if (!r || !["classica", "tatica"].includes(t) || !Number.isInteger(r.floor) || r.floor < 0 || r.floor >= MC.towerOld.size(t)) return null;
    const cards = (list) => [...new Set(arr(list))].filter((id) => MC.towerOld.card(id)), offer = cards(r.offer);
    return { t, floor: r.floor, fichas: Math.min(20, Math.max(1, Math.round(num(r.fichas, 1)))), score: num(r.score), cards: cards(r.cards), offer: offer.length ? offer.slice(0, 3) : null };
  }

  function cleanClimb(r, t) {
    const T = MC.tower, int = (v, min, max) => Math.min(max, Math.max(min, Math.round(num(v, min)))), at = t === "semana" ? r.at : undefined, order = arr(r.order), tags = t === "caderno" ? arr(r.tags).filter((x) => Object.hasOwn(MC.notes.KIND, x)) : null, size = tags ? tags.length : T.FLOORS;
    if (tags && (size < T.FLOORS || size > T.FLOORS + Object.keys(MC.notes.KIND).length)) return null;
    if (!Number.isInteger(r.floor) || r.floor < 0 || r.floor >= size || order.length !== size - 1 || !Array.from({ length: size - 1 }, (_, i) => i).every((i) => order.includes(i)) || (t === "semana" && !T.LIST.includes(at))) return null;
    const ids = (list, ...kinds) => arr(list).filter((id) => T.CARDS.some((c) => c.id === id && (!kinds.length || kinds.includes(c.kind)))), once = (list) => [...new Set(list)], offer = once(ids(r.offer)).slice(0, 4);
    const fresh = Object.hasOwn(T.DECKS, r.deck), deck = fresh ? r.deck : "livre", clauses = T.CLAUSES.map((c) => c.id).filter((c) => arr(r.clauses).includes(c)), saint = (id) => T.SAINTS.some((x) => x.id === id), idea = (k) => !!k && T.CARDS.some((c) => c.idea === k);
    const styles = once(ids(r.cards, "estilo")), foils = mapObj(r.foils, (k, v) => styles.includes(k) && Object.hasOwn(T.FOILS, v), (v) => v), saints = once(arr(r.saints).filter(saint)).slice(0, 3);
    return { v: 2, t, ...(at ? { at } : {}), ...(tags ? { tags } : {}), began: num(r.began), n: Math.round(num(r.n)), grade: int(r.grade, 1, T.GRADES.length), base: int(r.base, 50, 2000), seed: str(r.seed), order, floor: r.floor, fichas: int(r.fichas, 1, 3), score: num(r.score), coins: int(r.coins, 0, 999),
      deck, clauses, foils, bless: saint(r.bless) ? r.bless : "", saints: saints.length && !offer.length ? saints : null, boost: mapObj(r.boost, (k, v) => ["ritmo", "bau"].includes(k) && v === true, () => true),
      box: offer.length && Array.isArray(r.box) ? r.box.filter((x) => x && (x.coins === 2 || idea(x.idea))).slice(0, 4).map((x) => (x.idea ? { idea: x.idea } : { coins: 2 })) : null,
      cards: styles.slice(0, T.slots({ deck, cards: styles, foils })), items: ids(r.items, "ajuda").slice(0, T.ITEMS),
      studies: mapObj(r.studies, (k, v) => T.CARDS.some((c) => c.idea === k) && num(v) > 0, (v) => int(v, 1, 99)), marks: mapObj(r.marks, (k, v) => Object.hasOwn(T.MARKS, k) && ids([v], "reforco").length > 0, (v) => v),
      pacts: mapObj(r.pacts, (k, v) => ids([k], "pacto").length > 0 && num(v) > 0, (v) => int(v, 1, 3)), ...(r.pact === true ? { pact: true } : {}), vet: num(r.vet),
      offer: offer.length ? offer : null, shop: !offer.length && r.shop ? { list: once(ids(obj(r.shop).list)).slice(0, 3), rolls: int(obj(r.shop).rolls, 0, 99) } : null };
  }
  function cleanTower(v, t) {
    const o = obj(v), T = MC.tower, tops = num(o.tops), grade = Math.min(T.GRADES.length, Math.max(1, Math.round(num(o.grade, tops ? 2 : 1)))), last = obj(o.last), c = obj(o.climb), high = t === "caderno" ? T.FLOORS + Object.keys(MC.notes.KIND).length : T.FLOORS, day = (d) => /^\d{4}-\d\d-\d\d$/.test(d);
    return { run: cleanRun(o.run, t), best: Math.min(tops ? high : high - 1, Math.round(num(o.best))), score: num(o.score), tops, grade, medals: mapObj(o.medals, (k, m) => /^[1-5]$/.test(k) && T.MEDALS.some((x) => x[0] === m), (m) => m),
      ...(num(c.end) ? { climb: { began: num(c.began), end: num(c.end), n: Math.round(num(c.n)), size: Math.min(high, Math.max(T.FLOORS, Math.round(num(c.size)))), top: c.top === true, floor: Math.min(high, Math.round(num(c.floor))), score: num(c.score) } } : {}),
      ...(t === "semana" && day(o.week) ? { week: o.week } : {}), ...(t === "semana" && day(last.week) && T.LIST.includes(last.at) ? { last: { week: last.week, at: last.at, score: num(last.score), floor: Math.min(T.FLOORS, num(last.floor)), top: last.top === true, level: num(last.level) } } : {}) };
  }

  function cleanCup(c) {
    const C = MC.cup, mode = c && Object.hasOwn(C.MODES, c.mode) && C.MODES[c.mode], ids = arr(obj(c).players).map((x) => obj(x).id);
    if (!mode || !mode.mins.includes(c.mins) || !Number.isInteger(c.round) || c.round < 0 || c.round > C.ROUNDS || ids.length !== 8 || new Set(ids).size !== 8 || !ids.includes(C.YOU) || !ids.every((id) => id === C.YOU || /^m[1-7]$/.test(id))) return null;
    return { mode: c.mode, mins: c.mins, round: c.round, live: c.live === true, first: c.first === "b" ? "b" : "w", met: arr(c.met).filter((m) => typeof m === "string" && m.split("-").length === 2 && m.split("-").every((id) => ids.includes(id))).slice(0, 40),
      players: c.players.map((x) => ({ id: x.id, r: num(x.r), pts: Math.min(C.ROUNDS, num(x.pts)) })) };
  }

  function cleanProfile(p) {
    const stats = obj(p.stats), elo = obj(p.elo), themes = new Set(Object.keys(MC.THEMES));
    return {
      name: typeof p.name === "string" ? p.name : "",
      settings: { theme: obj(p.settings).theme === "light" ? "light" : "dark", motion: typeof obj(p.settings).motion === "boolean" ? p.settings.motion : null,
        ...Object.fromEntries(["voice", "speech", "music"].map((k) => [k, obj(p.settings)[k] === true])), volume: Math.min(100, num(obj(p.settings).volume, 60)), mentor: obj(p.settings).mentor !== false, letter: obj(p.settings).letter === "leitura" ? "leitura" : "pixel", tv: obj(p.settings).tv === true, threats: typeof obj(p.settings).threats === "boolean" ? p.settings.threats : null,
        ...Object.fromEntries(Object.entries(MC.LOOKS).map(([k, list]) => [k, (list.find((x) => x.id === obj(p.settings)[k]) || list[0]).id])) },
      intro: p.intro && Number.isFinite(p.intro.at) ? { at: p.intro.at, exp: Object.keys(MC.coach.START).includes(p.intro.exp) ? p.intro.exp : "basico" } : null,
      items: MC.events.GOALS.includes(p.items) ? p.items : { 20: 5, 60: 30 }[p.goal] || 15, // backups from before counted XP
      day: p.day && /^\d{4}-\d\d-\d\d$/.test(p.day.d) ? { d: p.day.d, ...Object.fromEntries(["xp", "puzzles", "study", "games", "drills", "missions"].map((k) => [k, num(p.day[k])])) } : null,
      hits: mapObj(p.hits, (k, v) => v === true && /^\d{4}-\d\d-\d\d$/.test(k), () => true),
      test: p.test && Number.isFinite(p.test.r) ? { r: Math.min(1700, Math.max(50, p.test.r)), end: num(p.test.end),
        games: arr(p.test.games).filter((g) => g && (g.b === "maquina" || MC.coach.bot(g.b)) && [0, .5, 1].includes(g.s)).slice(0, MC.coach.GAMES).map((g) => ({ b: g.b, s: g.s })) } : null,
      tower: cleanTower(p.tower, "classica"),
      towers: { tatica: cleanTower(obj(p.towers).tatica, "tatica"), ...Object.fromEntries([...MC.tower.LIST.slice(2), "caderno", "semana"].filter((t) => obj(p.towers)[t]).map((t) => [t, cleanTower(p.towers[t], t)])) },
      freed: Array.isArray(p.freed) ? p.freed.filter((x) => typeof x === "string" && /^[a-z]+:[a-z]+$/.test(x)).slice(0, 50) : null,
      cup: cleanCup(p.cup),
      pace: Object.fromEntries(["normal", "blitz", "bullet"].map((m) => [m, Object.fromEntries(["n", "w", "d", "l", "flag", "cups", "best"].map((k) => [k, Math.round(num(obj(obj(p.pace)[m])[k]))]))])),
      towerAt: [...MC.tower.LIST, "caderno", "semana"].includes(p.towerAt) ? p.towerAt : "classica",
      puz: /^\d{4}-\d\d-\d\d$/.test(obj(p.puz).d) && Number.isInteger(p.puz.n) && p.puz.n > 0 ? { d: p.puz.d, n: p.puz.n } : { d: "", n: 0 },
      best: mapObj(p.best, (k, v) => /^[a-z]+$/.test(k) && num(v) > 0, (v) => num(v)),
      stats: Object.fromEntries(["puzzlesSolved", "puzzlesTried", "gamesReviewed", "gamesPlayed", "visSolved", "calcSolved", "drills", "think", "goals", "missions", "stars", "arena"].map((k) => [k, num(stats[k])])),
      lessons: mapObj(p.lessons, (k, v) => v === true && MC.LESSONS.some((l) => l.id === k), () => true),
      library: mapObj(p.library, (k, v) => /^[a-z0-9-]+$/.test(k) && num(obj(v).n) > 0, (v) => ({ ...score(v), ms: num(v.ms), last: num(v.last) })),
      libLog: arr(p.libLog).filter((e) => e && typeof e.ex === "string" && Number.isFinite(e.at)).slice(0, 200).map((e) => ({ at: e.at, ex: e.ex, ok: e.ok === true })),
      // absent in backups older than the competencies: then the profile rebuilds it from libLog
      ...(Array.isArray(p.evid) ? { evid: cleanAnswers(p.evid).slice(-2000) } : {}),
      cards: mapObj(p.cards, (k) => [...MC.tower.CARDS, ...MC.tower.SAINTS].some((c) => c.id === k), (v) => [...new Set(arr(v))].filter((f) => Object.hasOwn(MC.tower.FOILS, f))),
      moves: mapObj(p.moves, (k, v) => MC.golpes.LIST.some((g) => g.id === k) && num(obj(v).n) > 0 && isFen(obj(v).fen), (v) => ({ n: Math.round(num(v.n)), at: num(v.at), fen: v.fen, san: str(v.san, 10) })),
      fav: { type: /^[pnbrqk]$/.test(obj(p.fav).type) ? p.fav.type : "", xp: mapObj(obj(p.fav).xp, (k, v) => /^[pnbrqk]$/.test(k) && num(v) > 0, (v) => Math.round(num(v))) },
      shows: mapObj(p.shows, (k, v) => /^[a-z]+$/.test(k) && /^\d{4}-\d\d-\d\d$/.test(v), (v) => v),
      seen: mapObj(p.seen, (k, v) => v === true && /^[a-z0-9-]+$/.test(k), () => true),
      games: arr(p.games).filter((g) => g && Number.isFinite(g.at) && num(g.n) > 0).slice(0, 200).map((g) => ({ ...cleanWhere(g), at: g.at, flag: g.flag === true, ...cleanGame(g), ...Object.fromEntries(["n", "ms", "bad", "fast", "again"].map((k) => [k, num(g[k])])),
        phases: mapObj(g.phases, (k) => ["abertura", "meio-jogo", "final"].includes(k), (v) => ({ n: num(obj(v).n), bad: num(obj(v).bad) })) })),
      wants: arr(p.wants).filter((w) => w && Number.isFinite(w.at) && MC.coach.REASONS.some((r) => r.id === w.r)).slice(0, 200).map((w) => ({ at: w.at, r: w.r, did: w.did === true })),
      retired: mapObj(p.retired, (k, v) => Object.hasOwn(MC.notes.KIND, k) && num(v) > 0, (v) => v),
      week: p.week && /^\d{4}-\d\d-\d\d$/.test(p.week.d) ? { d: p.week.d, tags: arr(p.week.tags).filter((t) => Object.hasOwn(MC.notes.KIND, t)).slice(0, 3) } : null,
      task: p.task && Object.hasOwn(MC.notes.KIND, p.task.tag) && Number.isFinite(p.task.at) ? { tag: p.task.tag, at: p.task.at } : null,
      machine: p.machine && Number.isFinite(p.machine.r) ? { r: Math.min(2000, Math.max(50, Math.round(p.machine.r))), n: Math.round(num(p.machine.n)) } : null,
      foes: mapObj(p.foes, (k) => /^[a-z]+$/.test(k), (v) => ({ w: num(obj(v).w), d: num(obj(v).d), l: num(obj(v).l), last: arr(obj(v).last).filter((r) => [0, .5, 1].includes(r)).slice(0, 5) })),
      album: arr(p.album).filter((a) => a && Number.isFinite(a.at) && isFen(a.fen) && isUci(a.uci) && Object.hasOwn(MC.coach.LABELS, a.label)).slice(0, 60).map((a) => ({ at: a.at, fen: a.fen, uci: a.uci, label: a.label, foe: str(a.foe) })),
      spots: arr(p.spots).filter((a) => a && Number.isFinite(a.at) && isFen(a.fen) && ["revanche", "ganha", "dificil"].includes(a.kind)).slice(0, 40).map((a) => ({ at: a.at, fen: a.fen, color: a.color === "b" ? "b" : "w", kind: a.kind, foe: str(a.foe) })),
      sure: mapObj(p.sure, (k, v) => ["certeza", "acho", "chute"].includes(k) && num(obj(v).n) > 0, score),
      rep: { w: lines(obj(p.rep).w), b: lines(obj(p.rep).b) },
      studies: arr(p.studies).filter((a) => a && Number.isFinite(a.at) && isFen(a.fen)).slice(0, 200).map((a) => ({ at: a.at, fen: a.fen, text: str(a.text, 2000) })),
      thesis: arr(p.thesis).filter((a) => a && Number.isFinite(a.at)).slice(0, 20).map((a) => ({ at: a.at, items: arr(a.items).filter((x) => x && isFen(x.fen)).slice(0, 3).map((x) => ({ fen: x.fen, text: str(x.text, 2000), best: isUci(x.best) ? x.best : "" })) })),
      texts: mapObj(p.texts, (k, v) => /^[a-z0-9-]+$/.test(k) && num(obj(v).at) > 0, (v) => ({ ...score(v), at: v.at })),
      exams: mapObj(p.exams, (k, v) => /^[a-z0-9-]+$/.test(k) && num(obj(v).n) > 0, (v) => ({ ...score(v), pass: v.pass === true, at: num(v.at) })),
      goals: arr(p.goals).filter((g) => g && typeof g.c === "string" && Number.isInteger(g.i) && Number.isFinite(g.at)).map((g) => ({ c: g.c, i: g.i, at: g.at, done: num(g.done) })),
      elo: { r: num(elo.r, 800), n: num(elo.n) },
      themes: mapObj(p.themes, (k, v) => themes.has(k) && num(obj(v).n) > 0, score),
      minis: mapObj(p.minis, (k, v) => v === true && MC.coach.MINIS.some((m) => m.id === k), () => true),
      mended: mapObj(p.mended, (k, v) => v === true && /^\d{4}-\d\d-\d\d$/.test(k), () => true),
      lessonDay: p.lessonDay && /^\d{4}-\d\d-\d\d$/.test(p.lessonDay.d) ? { d: p.lessonDay.d, n: Math.round(num(p.lessonDay.n)) } : null,
      days: mapObj(p.days, (k, v) => v === true && /^\d{4}-\d\d-\d\d$/.test(k), () => true),
      backup: p.backup && Number.isFinite(p.backup.at) ? { at: p.backup.at, xp: num(p.backup.xp) } : null,
      diary: arr(p.diary).filter((e) => e && typeof e.text === "string" && Number.isFinite(e.at)).map((e) => ({ at: e.at, text: e.text })),
      diag: !p.diag || !Number.isFinite(p.diag.at) ? null
        : Array.isArray(p.diag.answers) ? { at: p.diag.at, end: num(p.diag.end), answers: cleanAnswers(p.diag.answers).slice(0, 100) }
        : arr(p.diag.areas).length ? { at: p.diag.at, areas: p.diag.areas.map((a) => Object.assign({ title: String(obj(a).title) }, score(a))) } : null,
      marks: arr(p.marks).filter(okMark).slice(0, 30).map(cleanMark),
      seenReview: cleanLook(obj(p.seenReview).cur) ? { prev: cleanLook(p.seenReview.prev), cur: cleanLook(p.seenReview.cur) } : null,
      studied: mapObj(p.studied, (k, v) => Object.hasOwn(MC.notes.KIND, k) && num(v) > 0, (v) => v),
      meta: p.meta && Object.hasOwn(MC.notes.KIND, p.meta.tag) && Number.isFinite(p.meta.at) ? { tag: p.meta.tag, at: p.meta.at, done: num(p.meta.done) } : null,
      lines: arr(p.lines).filter(okLine).slice(0, 20).map((l) => ({ rival: str(l.rival), name: str(l.name, 120), color: l.color, moves: l.moves })),
      habits: mapObj(p.habits, (k, v) => /^[a-z-]+$/.test(k) && Array.isArray(v), (v) => v.slice(0, 10).map((x) => ([0, 1, 2].includes(x) ? x : null))),
    };
  }
  const cleanSrs = (s) => mapObj(s, (k, v) => v && Number.isFinite(v.due), (x) => cleanItem(MC.srs.upgrade({ ...x, ...(x.box === undefined ? {} : { box: Math.max(1, Math.round(num(x.box, 1))) }) })));
  const cleanItem = (v) => ({ h: Math.min(MC.srs.MAX, Math.max(MC.srs.MIN, num(v.h, 1))), at: num(v.at), due: v.due, seen: num(v.seen),
    ...(typeof v.first === "boolean" ? { first: v.first } : {}), ...(num(v.miss) > 0 ? { miss: v.miss } : {}), ...(v.won === true ? { won: true } : {}), ...(v.past === true ? { past: true } : {}) });
  const cleanEvents = (l) => arr(l).filter((e) => e && Number.isFinite(e.at) && MC.events.KINDS.includes(e.k)).slice(-3000)
    .map((e) => ({ at: e.at, k: e.k, ...(typeof e.id === "string" ? { id: str(e.id, 120) } : {}), ...(typeof e.ok === "boolean" ? { ok: e.ok } : {}), ...(e.r === true ? { r: true } : {}) }));
  const cleanMistakes = (list) => arr(list)
    .filter((m) => m && typeof m.id === "string" && typeof m.fen === "string" && new Chess().load(m.fen) &&
      arr(m.solution).length && m.solution.every((u) => /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(u)))
    .slice(0, 200)
    .map((m) => ({ id: m.id, fen: m.fen, solution: m.solution, themes: ["meusErros"], theme: "meusErros", rating: null,
      ...(Number.isFinite(m.at) && isUci(m.played) ? { at: m.at, tag: Object.hasOwn(MC.notes.KIND, m.tag) ? m.tag : "plano", played: m.played, reply: isUci(m.reply) ? m.reply : "", concept: str(m.concept) } : {}) }));

  const cleanMark = (g) => ({ label: str(g.label, 120), pgn: g.pgn, whiteName: str(g.whiteName), blackName: str(g.blackName), user: str(g.user), mode: str(g.mode, 20), src: g.src });
  const okMark = (g) => g && ["lichess", "chesscom"].includes(g.src) && typeof g.pgn === "string" && g.pgn.length <= 30000 && new Chess().load_pgn(g.pgn) && typeof g.whiteName === "string" && typeof g.blackName === "string";
  const cleanLook = (l) => (!l || !Number.isFinite(l.at) ? null : { at: l.at, ids: arr(l.ids).filter(Number.isFinite).slice(0, MC.reviewPlan.WINDOW), acc: Math.min(100, num(l.acc)), bad: num(l.bad), tags: mapObj(l.tags, (k, v) => Object.hasOwn(MC.notes.KIND, k) && num(v) > 0, (v) => v) });
  const okLine = (l) => l && typeof l.rival === "string" && typeof l.name === "string" && ["w", "b"].includes(l.color) && typeof l.moves === "string" && l.moves.length <= 300 && ((g) => l.moves.split(" ").every((m) => g.move(m)))(new Chess());

  // text -> {profile, srs, mistakes, events}; throws if it is not a MagnumChess backup
  MC.parseBackup = function (text) {
    const b = JSON.parse(text.replace(/^\uFEFF/, ""));
    if (!b || b.app !== "magnumchess" || !b.profile) throw new Error("not a backup");
    return { profile: cleanProfile(obj(b.profile)), srs: cleanSrs(b.srs), mistakes: cleanMistakes(b.mistakes), events: cleanEvents(b.events) };
  };

  MC.makeBackup = function () {
    const out = { app: "magnumchess", savedAt: new Date().toISOString() };
    for (const k in KEYS) out[k] = JSON.parse(localStorage.getItem(KEYS[k]));
    out.profile = MC.profile.get(); // exists even before the first save
    return JSON.stringify(out, null, 1);
  };

  // all or nothing: a full storage must not leave half a backup behind
  MC.restoreBackup = function (data) {
    const before = Object.values(KEYS).map((k) => [k, localStorage.getItem(k)]);
    try {
      for (const k in KEYS) localStorage.setItem(KEYS[k], JSON.stringify(data[k]));
      return true;
    } catch (e) {
      before.forEach(([k, v]) => (v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v)));
      return false;
    }
  };

  // Kept only to go back: the unfinished game (play), the unfinished exam (exam), the session of the day (session), the lesson left halfway (unit), the openings of the own public games (games) and the copy made before replacing the progress (undo)
  const LATER = { play: "mc_play_v1", exam: "mc_exam_v1", session: "mc_session_v1", unit: "mc_unit_v1", games: "mc_games_v1", undo: "mc_undo_v1" }, UNDO_DAYS = 7;
  MC.keep = {
    get(k) {
      try {
        const v = JSON.parse(localStorage.getItem(LATER[k]));
        if (k !== "undo" || !v || Date.now() - v.at < UNDO_DAYS * 86400000) return v;
      } catch (e) {} // damaged: the same as nothing kept
      MC.keep.drop(k);
      return null;
    },
    set(k, v) { if (MC.profile.wiped()) return false; try { localStorage.setItem(LATER[k], JSON.stringify(v)); return true; } catch (e) { return false; } },
    drop(k) { try { localStorage.removeItem(LATER[k]); } catch (e) {} },
  };
  MC.keepCopy = () => MC.keep.set("undo", { at: Date.now(), data: JSON.parse(MC.makeBackup()) });
  MC.undoCopy = function () {
    const copy = MC.keep.get("undo");
    if (!copy || !MC.restoreBackup(copy.data)) return false;
    MC.profile.wipe(); // the copy in memory is the old one: it must not be written back
    MC.keep.drop("undo");
    return true;
  };

  // every key of the site, and only them: other projects may live at the same address
  MC.wipe = function () {
    try { [...Object.values(KEYS), ...Object.values(LATER)].forEach((k) => localStorage.removeItem(k)); } catch (e) { return false; }
    MC.profile.wipe();
    return true;
  };
  // deleted, restored or changed in another tab: this one must not write its old copy back
  if (window.addEventListener) {
    addEventListener("storage", (e) => {
      if (e.key === null || (e.key === KEYS.profile && e.newValue === null)) { MC.profile.wipe(); location.reload(); }
      else if (e.key === KEYS.profile) MC.profile.reload();
    });
    addEventListener("pageshow", (e) => { if (e.persisted) MC.profile.reload(); }); // back button: the page slept and heard nothing
  }

  MC.saveBackup = async function () {
    const old = MC.profile.get().backup;
    MC.profile.set("backup", { at: Date.now(), xp: MC.profile.xp() });
    const ok = await MC.saveFile(new Blob([MC.makeBackup()], { type: "application/json" }), `magnumchess-${new Date().toLocaleDateString("en-CA")}.json`);
    if (!ok) MC.profile.set("backup", old); // given up in the app: the reminder must come back
    return ok;
  };

  let pending = null;
  const say = (t) => { $("bk-status").textContent = t; };

  MC.initBackup = function () {
    pending = null;
    $("bk-apply").hidden = true;
    $("bk-export").onclick = async () => {
      say(await MC.saveBackup() ? "Backup baixado. Guarde o arquivo: ele contém o seu diário." : "O backup não foi salvo.");
    };
    $("bk-import").onclick = () => $("bk-file").click();
    $("bk-file").onchange = async () => {
      const file = $("bk-file").files[0];
      $("bk-file").value = ""; // choosing the same file again must fire
      if (!file) return;
      try {
        pending = MC.parseBackup(await file.text());
      } catch (e) {
        pending = null;
        $("bk-apply").hidden = true;
        say("Este arquivo não é um backup do MagnumChess. Escolha um .json baixado por esta tela.");
        return;
      }
      const p = pending.profile;
      say(`No backup há aulas: ${Object.keys(p.lessons).length}, puzzles resolvidos: ${p.stats.puzzlesSolved}, anotações: ${p.diary.length}. ` +
        "Restaurar substitui todo o progresso e o diário atuais. Dá para desfazer por 7 dias.");
      $("bk-apply").hidden = false;
    };
    MC.motion.hold($("bk-apply"), "Substituir meu progresso", () => {
      if (!pending) return;
      if (MC.keepCopy() && MC.restoreBackup(pending)) location.reload();
      else say("Não foi possível restaurar: o navegador recusou o armazenamento. Nada mudou.");
    });
  };
})(window.MC);
