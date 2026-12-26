"use strict";
// Caderno do Magno: what repeats over the games, what was overcome, the plan of the week, homework, sessions and the monthly report. No screen code here.
(function (MC) {
  const DAY = 86400000, WINDOW = 10, REPEAT = 3, CLEAN = 5; // a defect is one that shows up in 3 of the last 10 games; 5 games without it retire it
  const P = () => MC.profile, dayOf = (at) => new Date(at).toLocaleDateString("en-CA");
  // each kind of mistake: how it is said to the player, what trains it (theme of the puzzles, concept, mode of Pensar)
  const KIND = {
    mate: { name: "Deixar o rei levar mate", now: "o seu rei levou mate", focus: "Antes de cada lance, olhe os xeques do adversário.", theme: "mateIn2", concept: "seguranca-rei" },
    promocao: { name: "Deixar um peão promover", now: "um peão virou dama", focus: "Conte os passos de cada peão passado.", theme: "promotion", concept: "promocao" },
    indefesa: { name: "Deixar peça solta", now: "uma peça ficou solta", focus: "Antes de soltar a peça, pergunte quem defende a casa.", theme: "hangingPiece", concept: "peca-indefesa" },
    descoberto: { name: "Xeque descoberto", now: "um xeque descoberto pegou você", focus: "Olhe a peça que está atrás da peça que vai sair.", theme: "discoveredAttack", concept: "ataque-descoberto" },
    garfo: { name: "Cair em garfo", now: "você caiu em um garfo", focus: "Veja as casas de onde o cavalo e os peões atacam duas peças.", theme: "fork", concept: "garfo" },
    chance: { name: "Deixar passar uma chance", now: "o adversário errou e a chance passou", focus: "A cada lance dele, pergunte o que ficou solto.", theme: "hangingPiece", concept: "comparar-candidatos" },
    plano: { name: "Piorar a posição sem perceber", now: "a posição piorou aos poucos", focus: "Sem golpe na posição, melhore a sua pior peça.", mode: "plano", concept: "comparar-candidatos" },
  };
  const usable = (games) => games.filter((g) => Number.isFinite(g.acc)); // summaries from before the report existed have no kinds of mistake
  const list = (a) => new Intl.ListFormat("pt-BR").format(a);
  const times = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const thisWeek = (now) => { const d = new Date(now); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return dayOf(d); }; // the Monday

  const N = {
    KIND, WINDOW, REPEAT, CLEAN, list, times,

    // [{tag, n: games with it, of, games}] most frequent first. games: newest first
    defects(games = P().get().games) {
      const last = usable(games).slice(0, WINDOW), out = [];
      for (const tag in KIND) {
        const hit = last.filter((g) => g.tags[tag]);
        if (hit.length >= REPEAT && last.slice(0, CLEAN).some((g) => g.tags[tag])) out.push({ tag, n: hit.length, of: last.length, games: hit });
      }
      return out.sort((a, b) => b.n - a.n);
    },
    // was a defect, and the last 5 games are free of it
    overcome(games = P().get().games) {
      const all = usable(games), fresh = all.slice(0, CLEAN), old = all.slice(CLEAN, CLEAN + WINDOW);
      return fresh.length < CLEAN ? [] : Object.keys(KIND).filter((t) => !fresh.some((g) => g.tags[t]) && old.filter((g) => g.tags[t]).length >= REPEAT);
    },
    // writes down what was retired since the last time, and gives it back to be celebrated. One that returns leaves the shelf, without a word
    retire() {
      const r = { ...P().get().retired }, back = N.defects().map((d) => d.tag).filter((t) => r[t]), fresh = N.overcome().filter((t) => !r[t]);
      if (!back.length && !fresh.length) return [];
      back.forEach((t) => delete r[t]);
      fresh.forEach((t) => (r[t] = Date.now()));
      P().set("retired", r);
      return fresh;
    },

    // ---------- one remark and one invitation at the end of a game ----------
    // sum = MC.coach.game; {text, tag} — tag null when there was no serious mistake
    observe(sum) {
      const [tag] = Object.entries(sum.tags).sort((a, b) => b[1] - a[1])[0] || [];
      if (!tag) return { tag: null, text: sum.moves.length < 5 ? "Partida curta demais para tirar uma lição." : `Nenhum erro grave, com ${sum.acc}% de precisão.` };
      const d = N.defects().find((x) => x.tag === tag), at = sum.moves.find((m) => m.why && m.why.tag === tag);
      return { tag, text: `Notei uma coisa: no lance ${Math.floor(at.i / 2) + 1}, com ${at.san}, ${KIND[tag].now}.${d ? ` Aconteceu em ${d.n} das últimas ${d.of} partidas.` : ""}` };
    },
    // the position before the worst mistake of a game, to play again from there; and the ones worth converting or holding
    spots(d, sum) {
      const worst = sum.moves.filter((m) => m.bad).sort((a, b) => b.drop - a.drop)[0], out = [], base = { at: d.at, color: d.human, foe: d.names[d.human === "w" ? "b" : "w"] };
      const mine = d.ev.map((e) => MC.winProb(d.human === "w" ? e : -e)), turn = (i) => d.fens[i] && d.fens[i].split(" ")[1] === d.human && new Chess(d.fens[i]).moves().length > 0;
      if (worst && d.res !== 1) out.push({ ...base, kind: "revanche", fen: worst.fen });
      const won = mine.findIndex((p, i) => p >= .8 && p < .985 && turn(i)), hard = mine.findIndex((p, i) => p <= .3 && p > .06 && turn(i));
      if (won > 0 && d.res !== 1) out.push({ ...base, kind: "ganha", fen: d.fens[won] });
      if (hard > 0 && d.res === 0) out.push({ ...base, kind: "dificil", fen: d.fens[hard] });
      return out;
    },
    // where the game left the known openings: {name, i: half-move that left it, known: other moves that stay in the book}
    leave(d) {
      let last = -1, name = "";
      for (let i = 1; i < Math.min(d.fens.length, 31); i++) { const o = MC.openingFor(d.fens[i]); if (o) { last = i; name = o.name; } }
      if (last < 0 || last >= d.verbose.length) return { name, i: null, known: [] };
      const g = new Chess(d.fens[last]), known = g.moves().filter((san) => { g.move(san); const o = MC.openingFor(g.fen()); g.undo(); return !!o; });
      return { name, i: last, known: known.slice(0, 4) };
    },
    // everything a finished and analysed game leaves behind. d as in MC.openReport. Returns the sum
    file(d) {
      const sum = (d.sum = MC.coach.game(d)), p = P().get();
      const bad = sum.moves.filter((m) => m.bad && m.best).sort((a, b) => b.drop - a.drop).slice(0, d.few || Infinity).sort((a, b) => a.i - b.i);
      d.redo = bad.map((m) => MC.srs.addGameMistake(m.fen, m.best, m.i, { at: d.at || Date.now(), tag: m.why.tag, played: sum.all[m.i].uci, reply: d.best[m.i + 1] || "", concept: m.why.concept }));
      d.left = N.leave(d);
      if (sum.moves.length < 5 || !d.at) return sum; // fewer moves say nothing
      P().game({ at: d.at, flag: !!d.flag, ...MC.coach.record(sum, d.res), color: d.human, foe: d.names[d.human === "w" ? "b" : "w"], src: d.src || "site", mode: d.mode || "", open: d.left.name, out: d.left.i });
      const keep = (key, fresh, n) => fresh.length && P().set(key, [...fresh, ...p[key].filter((x) => !fresh.some((y) => y.fen === x.fen))].slice(0, n));
      keep("spots", N.spots(d, sum), 40);
      keep("album", sum.all.filter((m) => m.color === d.human && ["brilhante", "otimo"].includes(m.label)).map((m) => ({ at: d.at, fen: m.fen, uci: m.uci, label: m.label, foe: d.names[d.human === "w" ? "b" : "w"] })), 60);
      return sum;
    },

    // ---------- what was wanted against what happened ----------
    want(r, did) { P().set("wants", [{ at: Date.now(), r, did }, ...P().get().wants].slice(0, 200)); },
    intents() { return MC.coach.REASONS.filter((r) => r.id !== "nada").map((r) => { const all = P().get().wants.filter((w) => w.r === r.id); return { r, n: all.length, did: all.filter((w) => w.did).length }; }).filter((x) => x.n); },

    // ---------- plan of the week: three trainings, chosen on the first visit of the week and kept until Sunday ----------
    week(now = Date.now()) {
      const d = thisWeek(now), old = P().get().week;
      if (!old || old.d !== d) {
        const from = [...N.defects().map((x) => x.tag), ...MC.coach.report(P().get().games.slice(0, WINDOW)).tags.map(([t]) => t), "indefesa", "garfo", "mate", "plano"];
        const tags = [];
        for (const t of from) if (KIND[t] && tags.length < 3 && !tags.some((x) => KIND[x].theme === KIND[t].theme)) tags.push(t);
        P().set("week", { d, tags });
      }
      const w = P().get().week, since = new Date(w.d + "T00:00").getTime(), seen = P().get().evid.filter((e) => e.at >= since && e.ok && e.t);
      return w.tags.map((tag) => { const key = KIND[tag].theme || "pensar"; return { tag, ...KIND[tag], of: 8, now: Math.min(8, seen.filter((e) => e.t.includes(key)).length), own: N.defects().some((x) => x.tag === tag) }; });
    },

    // ---------- homework: one focus for the next five games ----------
    give(tag) { P().set("task", { tag, at: Date.now() }); },
    homework() {
      const t = P().get().task;
      if (!t || !KIND[t.tag]) return null;
      const games = usable(P().get().games).filter((g) => g.at > t.at).reverse().slice(0, CLEAN); // oldest first
      return { ...t, games: games.map((g) => ({ at: g.at, ok: !g.tags[t.tag] })), done: games.length === CLEAN, clean: games.filter((g) => !g.tags[t.tag]).length };
    },

    // ---------- "você de antes": a position missed a month ago or more ----------
    past(now = Date.now(), days = 30) {
      const all = MC.srs.mistakes().filter((m) => m.at && m.played), srs = MC.srs.all(), old = all.filter((m) => now - m.at >= days * DAY && !(srs[m.id] || {}).past);
      return { list: old.sort((a, b) => a.at - b.at), next: all.length && !old.length ? Math.min(...all.filter((m) => now - m.at < days * DAY).map((m) => m.at)) + days * DAY : null };
    },

    // ---------- bulletin of the month ----------
    month(y, m) {
      const games = usable(P().get().games).filter((g) => { const d = new Date(g.at); return d.getFullYear() === y && d.getMonth() === m; });
      const per = (f) => (games.length ? games.reduce((t, g) => t + f(g), 0) / games.length : 0);
      return { n: games.length, acc: Math.round(per((g) => g.acc)), bad: per((g) => g.bad), tags: Object.fromEntries(Object.keys(KIND).map((t) => [t, per((g) => (g.tags[t] ? 1 : 0))])) };
    },
    // what went up and what went down against the month before; both need three games to say anything
    bulletin(now = new Date()) {
      const a = N.month(now.getFullYear(), now.getMonth()), prev = new Date(now.getFullYear(), now.getMonth() - 1, 1), b = N.month(prev.getFullYear(), prev.getMonth()), up = [], down = [];
      if (a.n < 3) return { now: a, before: b, up, down, short: 3 - a.n };
      if (b.n < 3) return { now: a, before: b, up, down, short: 0 };
      if (Math.abs(a.acc - b.acc) >= 2) (a.acc > b.acc ? up : down).push(`Precisão: de ${b.acc}% para ${a.acc}%`);
      for (const t in KIND) { const x = Math.round(100 * a.tags[t]), z = Math.round(100 * b.tags[t]); if (Math.abs(x - z) >= 15) (x < z ? up : down).push(`${KIND[t].name}: de ${z}% para ${x}% das partidas`); }
      return { now: a, before: b, up, down, short: 0 };
    },

    // ---------- opponents ----------
    // res for the player: 1, 0.5 or 0
    met(id, res) {
      const all = P().get().foes, f = all[id] || { w: 0, d: 0, l: 0, last: [] }, k = res === 1 ? "w" : res === 0 ? "l" : "d";
      P().set("foes", { ...all, [id]: { ...f, [k]: f[k] + 1, last: [res, ...f.last].slice(0, 5) } });
    },
    rivalry(bot) {
      const f = P().get().foes[bot.id];
      if (!f || !f.last.length) return "";
      const run = f.last.findIndex((r) => r !== f.last[0]), n = run < 0 ? f.last.length : run, all = `No total: ${times(f.w, "vitória sua", "vitórias suas")}, ${times(f.l, "derrota", "derrotas")}${f.d ? ` e ${times(f.d, "empate", "empates")}` : ""}.`;
      const what = f.last[0] === 0 ? (n > 1 ? `${bot.name} venceu as últimas ${n}.` : `${bot.name} venceu a última.`) : f.last[0] === 1 ? (n > 1 ? `Você venceu as últimas ${n} contra ${bot.name}.` : `Você venceu a última contra ${bot.name}.`) : `A última com ${bot.name} terminou empatada.`;
      return `${what} ${all}`;
    },

    // ---------- coming back ----------
    // days since the last study before today; 0 for who never studied
    away(now = Date.now()) {
      const today = dayOf(now), last = Object.keys(P().get().days).filter((d) => d < today).sort().pop();
      return P().get().days[today] || !last ? 0 : Math.round((new Date(today + "T12:00") - new Date(last + "T12:00")) / DAY);
    },
    // how many exercises and puzzles wait for tomorrow
    tomorrow(now = Date.now()) {
      const d = new Date(now), end = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 2).getTime();
      return Object.values(MC.srs.all()).filter((s) => s.due > now && s.due < end).length;
    },

    // ---------- a session of 5, 15 or 30 minutes, made of what is pending ----------
    // due = reviews waiting; steps are ids that the screen knows how to open
    session(min, due) {
      const review = due ? ["rever"] : ["puzzles"];
      return { 5: review, 15: [...review, "curso", "pensar"], 30: [...review, "curso", "pensar", "partida"] }[min];
    },

    // ---------- Raio-X: one picture out of several games ----------
    xray(games) {
      const all = usable(games), r = MC.coach.report(all), res = (l) => ({ n: l.length, w: l.filter((g) => g.res === 1).length, d: l.filter((g) => g.res === .5).length, l: l.filter((g) => g.res === 0).length });
      const group = (key) => Object.entries(all.reduce((o, g) => { if (g[key]) (o[g[key]] = o[g[key]] || []).push(g); return o; }, {})).map(([k, l]) => ({ k, ...res(l), acc: Math.round(l.reduce((t, g) => t + g.acc, 0) / l.length) })).sort((a, b) => b.n - a.n);
      const bad = all.reduce((t, g) => t + g.bad, 0), timed = all.filter((g) => g.ms), rushed = timed.reduce((t, g) => t + g.fast, 0), slips = timed.reduce((t, g) => t + g.bad, 0);
      const share = Object.fromEntries(r.tags.map(([t]) => [t, all.filter((g) => g.tags[t]).length]));
      return { ...r, ...res(all), n: all.length, colors: group("color"), opens: group("open"), modes: group("mode"), share, bad: all.length ? bad / all.length : 0, fast: slips >= 5 ? Math.round((100 * rushed) / slips) : null, flags: all.filter((g) => g.flag).length, stage: N.enrol(all) };
    },
    // where to begin the course, by the mistakes and not by the rating of another site: loose pieces and mates first, then tactics, then plans
    enrol(games) {
      const all = usable(games);
      if (all.length < 5) return null;
      const per = (tags) => all.filter((g) => tags.some((t) => g.tags[t])).length / all.length;
      return per(["mate", "indefesa"]) >= .5 ? 0 : per(["garfo", "descoberto", "chance", "promocao"]) >= .4 ? 1 : per(["plano"]) >= .3 ? 2 : 3;
    },
    // openings of one player in public games, by colour. games: [{white: is he white, res for him, name}]
    lines(games) {
      return ["w", "b"].map((c) => {
        const mine = games.filter((g) => g.color === c), by = {};
        mine.forEach((g) => { const k = g.name || "Fora das aberturas conhecidas", o = (by[k] = by[k] || { name: k, moves: g.moves, n: 0, pts: 0 }); o.n++; o.pts += g.res ?? .5; });
        return { color: c, n: mine.length, list: Object.values(by).sort((a, b) => b.n - a.n).slice(0, 5) };
      });
    },
  };
  MC.notes = N;
})(window.MC);
