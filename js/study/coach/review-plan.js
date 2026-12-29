"use strict";
// Revisão: what changed since the last look, each pattern over the games, the goal with its three steps, marked games and the lines against rivals. No screen code here.
(function (MC) {
  const WINDOW = 10, RECENT = 5, NEED = 8, ALLOW = 1, MARKS = 30, LINES = 20;
  const P = () => MC.profile.get(), usable = (games) => games.filter((g) => Number.isFinite(g.acc));
  const tagged = (games, tag) => games.filter((g) => g.tags[tag]).length;

  // what to ask before each move: the routine that takes the mistake away
  const HOW = {
    mate: ["Que xeques o adversário tem agora?", "Depois do meu lance, aparece algum xeque novo?", "O meu rei tem uma casa de fuga?"],
    promocao: ["Há um peão passado dele?", "Em quantos lances ele vira dama?", "O meu rei ou a minha torre chegam a tempo?"],
    indefesa: ["A casa para onde vou é atacada? Por quem?", "Quem defende a peça depois do lance?", "A peça que saiu deixou outra sozinha?"],
    descoberto: ["Que peça dele está atrás de outra?", "Se a da frente sair, o que fica na mira?", "O meu rei ou a minha dama estão nessa linha?"],
    garfo: ["De que casa o cavalo dele ataca duas peças minhas?", "Algum peão dele avança e ataca duas?", "As minhas peças valiosas ficaram no alcance de um mesmo salto?"],
    chance: ["O último lance dele deixou algo solto?", "Tenho xeque, captura ou ameaça?", "Antes de seguir o meu plano, vi o que ele largou?"],
    plano: ["Qual é a minha pior peça?", "Para que casa ela quer ir?", "O que ele quer fazer, e como impeço?"],
  };

  // moves of a line, as exercises: each position where it is the player's turn
  function items(line) {
    const g = new Chess(), out = [];
    for (const san of line.moves.split(" ")) {
      const fen = g.fen(), mine = g.turn() === line.color, m = g.move(san);
      if (!m) break;
      if (mine) out.push({ id: "riv:" + fen, fen, solution: [m.from + m.to + (m.promotion || "")], themes: ["rival"], theme: "rival", rating: null, meta: `Linha contra ${line.rival}: ${line.name}. Ache o lance da linha.` });
    }
    return out;
  }
  const lineId = (l) => `${l.rival.toLowerCase()}|${l.color}|${l.moves}`;
  const header = (pgn, k) => (new RegExp(`\\[${k} "([^"]*)"\\]`).exec(pgn) || [])[1] || "";

  const R = {
    HOW, WINDOW, RECENT, NEED, ALLOW, items, lineId,

    // ---------- since the last look ----------
    snapshot(games, now) {
      const w = usable(games).slice(0, WINDOW), per = (f) => (w.length ? w.reduce((t, g) => t + f(g), 0) / w.length : 0);
      return { at: now, ids: w.map((g) => g.at), acc: Math.round(per((g) => g.acc)), bad: per((g) => g.bad), tags: Object.fromEntries(Object.keys(MC.notes.KIND).map((t) => [t, tagged(w, t)]).filter((x) => x[1])) };
    },
    // {prev, cur}: it only moves when the analysed games changed, so the comparison stays until there is something new
    look(now = Date.now()) {
      const cur = R.snapshot(P().games, now), old = P().seenReview;
      if (!cur.ids.length) return null;
      if (old && old.cur.ids.join() === cur.ids.join()) return old;
      const next = { prev: old ? old.cur : null, cur };
      MC.profile.set("seenReview", next);
      return next;
    },
    // [{text, good}] from one look to the other
    changes({ prev, cur }) {
      if (!prev) return [];
      const out = [], fresh = cur.ids.filter((id) => !prev.ids.includes(id)).length, one = (x) => x.toFixed(1).replace(".", ",");
      if (fresh) out.push({ text: MC.notes.times(fresh, "partida nova analisada", "partidas novas analisadas"), good: true });
      if (cur.acc !== prev.acc) out.push({ text: `Precisão: de ${prev.acc}% para ${cur.acc}%`, good: cur.acc > prev.acc });
      if (one(cur.bad) !== one(prev.bad)) out.push({ text: `Erros por partida: de ${one(prev.bad)} para ${one(cur.bad)}`, good: cur.bad < prev.bad });
      for (const t in MC.notes.KIND) {
        const a = prev.tags[t] || 0, b = cur.tags[t] || 0;
        if (a >= MC.notes.REPEAT && b < MC.notes.REPEAT) out.push({ text: `${MC.notes.KIND[t].name}: deixou de se repetir`, good: true });
        if (a < MC.notes.REPEAT && b >= MC.notes.REPEAT) out.push({ text: `${MC.notes.KIND[t].name}: passou a se repetir`, good: false });
      }
      return out;
    },

    // ---------- each pattern over the games ----------
    studiedAt(tag) { const p = P(); return Math.max(p.studied[tag] || 0, (p.library[MC.notes.KIND[tag].concept] || {}).last || 0); },
    // state: gone (absent from the last five, present before), down, up, same, new (nothing older to compare)
    trends(games = P().games) {
      const all = usable(games), recent = all.slice(0, RECENT), old = all.slice(RECENT, RECENT + WINDOW), window = all.slice(0, WINDOW), out = [];
      for (const tag in MC.notes.KIND) {
        const n = tagged(window, tag), r = tagged(recent, tag), o = tagged(old, tag);
        if (!n && !o) continue;
        const now = recent.length ? r / recent.length : 0, before = old.length ? o / old.length : null;
        const state = !r && o && recent.length === RECENT ? "gone" : before === null ? "new" : now < before - .05 ? "down" : now > before + .05 ? "up" : "same";
        out.push({ tag, n, of: window.length, state, dots: window.map((g) => !!g.tags[tag]).reverse(), studied: R.studiedAt(tag) });
      }
      return out.sort((a, b) => (a.state === "gone") - (b.state === "gone") || b.n - a.n);
    },

    // ---------- the goal: learn, practise, apply ----------
    meta() { const m = P().meta; return m && MC.notes.KIND[m.tag] ? m : null; },
    setMeta(tag, now = Date.now()) { MC.profile.set("meta", { tag, at: now, done: 0 }); },
    dropMeta() { MC.profile.set("meta", null); },
    study(tag) { MC.profile.set("studied", { ...P().studied, [tag]: Date.now() }); },
    mistakesOf(tag) { return MC.srs.mistakes().filter((m) => m.tag === tag); },
    steps(meta = R.meta()) {
      const k = MC.notes.KIND[meta.tag], p = P(), theme = k.theme || "pensar", mine = new Set(R.mistakesOf(meta.tag).map((m) => m.id));
      const lesson = ((p.library[k.concept] || {}).last || 0) >= meta.at;
      const hits = new Set(p.evid.filter((e) => e.at >= meta.at && e.ok && (mine.has(e.id) || (e.t && e.t.includes(theme)))).map((e) => e.id)).size;
      const games = usable(p.games).filter((g) => g.at > meta.at).slice(0, RECENT), bad = tagged(games, meta.tag), ok = games.length === RECENT && bad <= ALLOW;
      const practice = Math.min(NEED, hits);
      return { lesson, practice, apply: { n: games.length, bad, ok, marks: games.map((g) => !g.tags[meta.tag]).reverse() }, reached: lesson && practice >= NEED && ok };
    },
    // true only the time the goal is reached
    check(now = Date.now()) {
      const m = R.meta();
      if (!m || m.done || !R.steps(m).reached) return false;
      MC.profile.set("meta", { ...m, done: now });
      return true;
    },

    // ---------- marked games, kept with the game itself so they open without searching ----------
    gameKey: (g) => [g.src, g.whiteName, g.blackName, header(g.pgn, "UTCDate") || header(g.pgn, "Date"), header(g.pgn, "UTCTime") || header(g.pgn, "EndTime") || g.pgn.slice(-60)].join("|"),
    marked(g) { const k = R.gameKey(g); return P().marks.some((x) => R.gameKey(x) === k); },
    // returns whether it is marked now
    mark(g) {
      const k = R.gameKey(g), rest = P().marks.filter((x) => R.gameKey(x) !== k), on = rest.length === P().marks.length;
      const { label, pgn, whiteName, blackName, user, mode, src } = g;
      MC.profile.set("marks", on ? [{ label, pgn, whiteName, blackName, user, mode, src }, ...rest].slice(0, MARKS) : rest);
      return on;
    },

    // ---------- lines against a rival ----------
    hasLine(l) { return P().lines.some((x) => lineId(x) === lineId(l)); },
    saveLine(l) {
      if (!items(l).length) return false;
      MC.profile.set("lines", [{ rival: l.rival, name: l.name, color: l.color, moves: l.moves }, ...P().lines.filter((x) => lineId(x) !== lineId(l))].slice(0, LINES));
      return true;
    },
    dropLine(l) { MC.profile.set("lines", P().lines.filter((x) => lineId(x) !== lineId(l))); },
    lineItems() { return [...new Map(P().lines.flatMap(items).map((x) => [x.id, x])).values()]; },
  };
  MC.reviewPlan = R;
})(window.MC);
