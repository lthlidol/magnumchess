"use strict";
// Pensar: trainings of the way of thinking, not of the answer. #pensar/<mode>
(function (MC) {
  const $ = MC.$, N = MC.notes, T = MC.coach;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const button = (cls, text, onclick) => Object.assign(el("button", cls, text), { onclick });
  const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
  const mv = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" });
  const uciOf = (m) => m.from + m.to + (m.promotion || "");
  const side = (fen) => (fen.split(" ")[1] === "w" ? "brancas" : "pretas");
  const date = (at) => new Date(at).toLocaleDateString("pt-BR");
  const M = { board: null, game: new Chess(), mode: "", q: null, data: null, onMove: null, turn: 0, right: 0, n: 0 };
  const MODES = {
    voz: { name: "Pense em voz alta", text: "Ameaça, dois candidatos e a resposta esperada, nessa ordem. É o roteiro de quem joga bem." },
    golpe: { name: "Tem golpe ou não?", text: "Nem toda posição tem golpe. Saber quando procurar vale tanto quanto achar." },
    plano: { name: "Qual é o plano?", text: "Posições sem golpe. Escolha o lance pela ideia." },
    ensina: { name: "Agora você ensina", text: "O Magno errou. Mostre o que ele não viu e explique." },
    aula: { name: "Aula particular", text: "Dez minutos a partir de um erro seu." },
    antes: { name: "Você de antes", text: "Posições que você errou há um mês ou mais." },
    fantasma: { name: "Seu fantasma", text: "Ele joga com as posições em que você mais errou. Ache o lance que faltou." },
    converter: { name: "Converter e resistir", text: "Posições ganhas e difíceis das suas partidas, para jogar de novo." },
    mestre: { name: "Lance do mestre", text: "Partidas clássicas. Adivinhe cada lance antes de ver." },
    repertorio: { name: "Meu repertório", text: "Poucas aberturas, bem lembradas." },
  };

  const ask = (t) => ($("pe-ask").textContent = t);
  const say = (t, cls) => { $("pe-status").textContent = t; $("pe-dot").className = "dot " + (cls || ""); };
  const text = (...parts) => $("pe-text").replaceChildren(...parts.map((p) => (typeof p === "string" ? el("p", "", p) : p)));
  const told = (...list) => text(...MC.magno.blocks(list.flat()));
  const solved = (p, slip) => MC.explain.puzzle(p, { ...slip });
  // a calm position: the good move against the one that was chosen
  const compare = (fen, best, other) => { const san = MC.sanOf(fen, best), w = other && other !== best && MC.explain.wrong(fen, MC.sanOf(fen, other), san); return [{ h: "O melhor lance", p: [T.suggest(fen, best)], ol: [`${san}: ${MC.tellMove(new Chess(fen), san)}`] }, ...(w && w.why ? [{ h: `Por que não ${MC.sanOf(fen, other)}`, p: [w.why] }] : [])]; };
  const opts = (...list) => $("pe-opts").replaceChildren(...list);
  function show(fen, flip = fen.split(" ")[1] === "b") {
    const b = M.board;
    M.game.load(fen);
    b.flip = flip;
    b.sel = null; b.marks = [];
    b.setHint(null); b.setLastMove(null);
    b.render();
    b.setArrow(null);
  }
  // f(move) gets each legal move made on the board; true keeps it there
  function play(f) { M.onMove = f; M.board.opts.interactive = !!f; M.board.render(); }
  function next(label, f) { const b = $("pe-next"); b.hidden = !label; if (label) { b.textContent = label; b.onclick = f; } }
  // one answer: the score of the visit, the sound and the evidence for the competencies
  function mark(ok, id, theme, level = 3) {
    M.n++;
    if (ok) M.right++;
    MC.effects.answer(M.board, ok);
    MC.profile.evidence({ id, ok, by: "pen", d: level, t: ["pensar", theme] });
    if (ok) MC.profile.bump("think");
    $("pe-score").textContent = `${M.right} de ${M.n} nesta visita.`;
  }
  // options with one right answer; done(ok) runs once
  function choose(list, done) {
    const all = shuffle(list).map(({ t, ok, u }) => { const b = button("item", t, () => { all.forEach((x) => (x.b.disabled = true)); all.forEach((x) => x.ok && (x.b.classList.add("on"), x.b.append(MC.icon("check")))); if (!ok) b.append(MC.icon("close")); done(!!ok, u); }); return { b, ok }; });
    opts(...all.map((x) => x.b));
  }
  // the engine, asked again when another screen took it; null when the player left this question
  async function engine(fen, o) {
    const turn = M.turn;
    for (;;) {
      const r = await MC.engine.analyze(fen, o);
      if (turn !== M.turn) return null;
      if (!r.superseded) return r;
      await new Promise((ok) => setTimeout(ok, 400));
    }
  }
  const pickPuzzle = async (f) => { const all = (await MC.puzzlesReady).filter(f), near = MC.nearMe(all); return MC.pickOne(near.length ? near : all); };
  const unseen = (list) => { const seen = new Set(MC.profile.get().evid.slice(-300).map((e) => e.id)), fresh = list.filter((x) => !seen.has("pen:" + M.mode + ":" + x.id)); return MC.pickOne(fresh.length ? fresh : list); };
  const nobody = (t, label, go) => { ask(MODES[M.mode].name); say(""); text(t); opts(); next(label, go); play(null); };

  // why a move was bad, among things that are not true of the position
  function reasons(after, color, why) {
    const map = MC.pieceMap(after), hung = new Set(MC.hangingSquares(after).map((h) => h.square)), foe = color === "w" ? "b" : "w";
    const well = Object.keys(map).filter((s) => map[s].color === color && "nbr".includes(map[s].type) && !hung.has(s) && !MC.attackers(map, MC.FILES.indexOf(s[0]), +s[1] - 1, foe).length);
    const wrong = [];
    if (well.length) { const s = MC.pickOne(well), n = T.NAME[map[s].type]; wrong.push(`${n[0].toUpperCase() + n.slice(1)} em ${s} ficou para ser capturad${n[0] === "a" ? "a" : "o"}.`); }
    if (why.tag !== "mate") wrong.push("O rei ficou sem casas e leva mate no próximo lance.");
    if (why.tag !== "promocao") wrong.push("Um peão do adversário vira dama no próximo lance.");
    if (why.tag === "mate" || why.tag === "promocao") wrong.push("Foi só um lance lento, sem castigo imediato.");
    return [{ t: why.text, ok: true }, ...wrong.slice(0, 3).map((t) => ({ t }))];
  }

  const PLAY = {
    // ---- threat, two candidates, expected answer, verdict
    async voz() {
      const calm = Math.random() < .5, x = calm ? unseen(M.data.calmas) : await pickPuzzle((p) => !p.themes.includes("mateIn1")), fen = x.fen, turn = M.turn;
      show(fen);
      play(null); next(""); text(); opts();
      ask("O que o adversário ameaça?");
      say("O Magno prepara a posição…", "busy");
      const f = fen.split(" "); f[1] = f[1] === "w" ? "b" : "w"; f[3] = "-";
      const swap = f.join(" "), free = new Chess(), can = !M.game.in_check() && free.load(swap), here = await engine(fen, { movetime: 500, multipv: 3 });
      const th = can ? await engine(swap, { movetime: 350 }) : null;
      if (turn !== M.turn || !here || !here.top) return;
      const cp = (l) => (l.mate !== undefined ? (l.mate > 0 ? 9999 : -9999) : l.cp), won = th && th.bestmove && T.gain(swap, th.bestmove), real = won && cp(th.top) + cp(here.top) >= 150 && th.bestmove;
      const lines = [];
      const second = () => {
        const cand = [];
        ask("Mostre no tabuleiro dois lances que você consideraria.");
        say("Faça o primeiro. Ele não vale ainda.", "busy");
        next("");
        opts();
        play((m) => {
          if (cand.some((c) => c.san === m.san)) { say("Esse já está na lista. Mostre outro.", "busy"); return false; }
          cand.push(m);
          if (cand.length === 1) { say(`${m.san} anotado. Agora o segundo.`, "busy"); return false; }
          play(null);
          ask("Qual deles você joga?");
          say("Antes de escolher, veja a resposta do adversário a cada um.", "busy");
          opts(...cand.map((c) => button("item", `${c.san}. ${MC.tellMove(new Chess(fen), c.san)}`, () => third(c, cand.find((o) => o !== c)))));
          return false;
        });
      };
      const third = (mine, other) => {
        opts();
        M.board.setLastMove(M.game.move(mv(uciOf(mine))));
        M.board.render();
        const after = M.game.fen();
        if (M.game.game_over()) return last(mine, other, null, after);
        ask("O que você espera que ele responda?");
        say(`Faça o lance das ${side(after)}.`, "busy");
        play((m) => { play(null); last(mine, other, m, after); return true; });
      };
      const last = async (mine, other, reply, after) => {
        ask("O que o Magno achou");
        say("Conferindo…", "busy");
        MC.magno.think(true);
        const b = new Chess(fen); b.move(mv(uciOf(mine)));
        const good = await MC.asGood(fen, b).catch(() => false), exp = reply ? await engine(after, { movetime: 400, multipv: 3 }) : null;
        MC.magno.think(false);
        if (turn !== M.turn) return;
        const o = new Chess(fen); o.move(mv(uciOf(other)));
        const best = here.bestmove, top = exp && exp.lines ? exp.lines.map((l) => l.move) : [];
        lines.push(good ? `Seu lance, ${mine.san}, está entre os melhores.` : `${T.suggest(fen, best)} Com ${mine.san} você fica pior.`);
        if (!good && uciOf(other) === best) lines.push(`O outro candidato, ${other.san}, era o melhor. Você achou, faltou comparar.`);
        if (reply) lines.push(top.includes(uciOf(reply)) ? `Resposta esperada: ${reply.san} é mesmo uma das melhores.` : top[0] ? `Você esperava ${reply.san}. O melhor para ele era ${MC.sanOf(after, top[0])}.` : "");
        text(...lines.filter(Boolean));
        mark(good, `pen:voz:${x.id}`, "calculo", 3);
        say(good ? "Bom raciocínio." : "Compare e tente a próxima.", good ? "ok" : "err");
        next("Outra posição", begin);
      };
      if (!can) { lines.push("Você estava em xeque: a ameaça já é o próprio xeque."); return second(); }
      const others = shuffle(free.moves({ verbose: true }).filter((m) => uciOf(m) !== th.bestmove && !T.gain(swap, uciOf(m)))).sort((a, b) => !!b.captured - !!a.captured).slice(0, real ? 2 : 3);
      say("Imagine que ele joga de novo. O que faria?", "busy");
      choose([{ t: "Nada sério por enquanto", ok: !real }, ...others.map((m) => ({ t: `${m.san}. ${MC.tellMove(free, m.san)}` })), ...(real ? [{ t: `${MC.sanOf(swap, real)}. ${MC.tellMove(free, MC.sanOf(swap, real))}`, ok: true }] : [])], (ok) => {
        lines.push(ok ? "A ameaça você viu." : real ? `A ameaça era: ${won.text}.` : "Não havia ameaça séria: dava para cuidar do seu plano.");
        if (real) M.board.setArrow(real);
        say(lines[0], ok ? "ok" : "err");
        next("Continuar", second);
      });
    },

    async golpe() {
      const has = Math.random() < .5, x = has ? await pickPuzzle((p) => !p.themes.includes("mateIn1") && p.solution.length > 1) : unseen(M.data.calmas), id = `pen:golpe:${x.id}`;
      show(x.fen);
      text(); next(""); play(null);
      ask(`As ${side(x.fen)} jogam. Tem golpe aqui?`);
      say("Olhe xeques, capturas e ameaças antes de decidir.", "busy");
      choose([{ t: "Tem golpe", ok: has }, { t: "Posição calma", ok: !has }], (ok) => {
        if (!has) {
          mark(ok, id, "visao", 3);
          M.board.setArrow(x.best);
          told({ h: "Por que é calma", p: ["Nenhum xeque e nenhuma captura ganha algo aqui. Quando os dois testes falham, pare de procurar golpe e melhore a sua peça que menos trabalha."] }, compare(x.fen, x.best), { h: "Na sua partida", p: ["Gaste no máximo um minuto atrás do golpe: xeques, capturas, ameaças. Se nada aparecer, escolha uma peça e pergunte onde ela faria mais."] });
          say(ok ? "Certo: aqui se melhora a posição." : "Não havia golpe. Procurar à toa também gasta relógio.", ok ? "ok" : "err");
          return next("Outra posição", begin);
        }
        if (!ok) { mark(false, id, "visao", MC.ratingLevel(x.rating)); M.board.setArrow(x.solution[0]); told(solved(x)); say("Havia golpe.", "err"); return next("Outra posição", begin); }
        say("Tem mesmo. Jogue o golpe.", "busy");
        solve(x, (won, slip) => { told(solved(x, slip)); mark(won, id, "visao", MC.ratingLevel(x.rating)); say(won ? "Viu e executou." : "Você sentiu o golpe, mas o lance era outro.", won ? "ok" : "err"); next("Outra posição", begin); });
      });
    },

    plano() {
      const x = unseen(M.data.calmas.filter((c) => c.plan)), [right] = x.plan, san = (u) => MC.sanOf(x.fen, u);
      show(x.fen);
      text(); next(""); play(null);
      ask(`Sem golpe. Qual é o melhor plano para as ${side(x.fen)}?`);
      say("Pergunte qual peça trabalha menos.", "busy");
      choose(x.plan.map(([u, t], i) => ({ t: `${san(u)}: ${t}`, ok: !i, u })), (ok, u) => {
        mark(ok, `pen:plano:${x.id}`, "planejamento", 3);
        M.board.setArrow(right[0]);
        told(compare(x.fen, right[0], u), { h: "Na sua partida", p: ["Um plano bom responde a três perguntas: que peça minha está pior, para onde ela vai, e o que ele faz enquanto isso."] });
        say(ok ? "Boa leitura da posição." : `O plano era ${san(right[0])}.`, ok ? "ok" : "err");
        next("Outra posição", begin);
      });
    },

    ensina() {
      const x = unseen(M.data.ensina), before = x.fen, color = before.split(" ")[1], bad = MC.sanOf(before, x.bad);
      show(before, color === "b");
      M.board.setLastMove(M.game.move(mv(x.bad)));
      M.board.render();
      const after = M.game.fen(), why = T.why(before, x.best, after, x.reply);
      text(); next(""); opts();
      ask(`Eu joguei ${bad} e me arrependi. Que resposta eu não vi?`);
      say(`Faça o lance das ${side(after)}.`, "busy");
      let first = true, busy = false;
      const explain = () => {
        play(null);
        show(after, color === "b");
        M.board.setArrow(x.reply);
        ask("Agora explique: o que havia de errado?");
        say("Escolha a explicação.", "busy");
        choose(reasons(after, color, why), (ok) => {
          mark(ok && first, `pen:ensina:${x.id}`, "avaliacao", 2);
          told({ h: "O que havia de errado", p: [why.text] }, compare(before, x.best, x.bad), { h: "Na sua partida", p: ["Antes de soltar a peça, faça o papel do adversário por cinco segundos: qual é o lance que mais me incomoda?"] });
          say(ok ? "Obrigado, professor. Quem explica aprende duas vezes." : "Quase. Olhe a seta de novo.", ok ? "ok" : "err");
          next("Outra posição", begin);
        });
      };
      play((m) => {
        if (busy) return false;
        const g = new Chess(after); g.move(mv(uciOf(m)));
        if (uciOf(m) === x.reply || g.in_checkmate()) { say(`${m.san}! Foi isso.`, "ok"); explain(); return false; }
        busy = true;
        const turn = M.turn;
        say(`Conferindo ${m.san}…`, "busy");
        MC.asGood(after, g).catch(() => false).then((good) => {
          if (turn !== M.turn) return;
          busy = false;
          if (good) { say(`${m.san} também me castiga.`, "ok"); return explain(); }
          if (!first) { say(`Era ${MC.sanOf(after, x.reply)}.`, "err"); return explain(); }
          first = false;
          say(`Com ${m.san} eu escapo. Procure mais uma vez.`, "err");
        });
        return false;
      });
    },

    // ---- a private lesson: the mistake, why, three exercises of the same kind, and the position again
    async aula() {
      const all = MC.srs.mistakes().filter((m) => m.tag && m.played), top = N.defects()[0], due = MC.srs.dueQueue(all), m = due.find((x) => top && x.tag === top.tag) || due[0];
      if (!m) return nobody("A aula sai de um erro seu. Jogue uma partida: quando ela acabar, eu escolho a posição.", "Jogar agora", MC.quickPlay);
      await MC.library.load().catch(() => {});
      const color = m.fen.split(" ")[1], before = m.fen, bad = MC.sanOf(before, m.played), k = N.KIND[m.tag], c = MC.library.byId[m.concept];
      show(before);
      M.board.setLastMove(M.game.move(mv(m.played)));
      M.board.render();
      const after = M.game.fen(), why = T.why(before, m.solution[0], after, m.reply || null);
      play(null); next("");
      ask(`1 de 4. Em ${date(m.at)} você jogou ${bad}. O que deu errado?`);
      say("Escolha a explicação.", "busy");
      text();
      const learn = (ok) => {
        if (m.reply) M.board.setArrow(m.reply);
        say(ok ? "Isso." : "Olhe a posição de novo.", ok ? "ok" : "err");
        text(why.text, k.focus);
        next("Continuar", () => {
          show(before);
          ask(`2 de 4. A ideia: ${c ? c.name : k.name}`);
          opts(); say("Leia com calma.", "");
          text(...(c ? [c.how, "Cuidado: " + c.mistakes] : [k.focus]));
          next("Praticar", () => drill(0));
        });
      };
      const drill = async (i) => {
        const p = await pickPuzzle((x) => (k.theme ? x.themes.includes(k.theme) : x.themes.includes("quietMove") || x.themes.includes("defensiveMove")));
        show(p.fen);
        text(); next("");
        ask(`3 de 4. Exercício ${i + 1} de 3: as ${side(p.fen)} jogam.`);
        say("Ache o melhor lance.", "busy");
        solve(p, (won, slip) => { told(solved(p, slip)); mark(won, p.id, k.theme || "planejamento", MC.ratingLevel(p.rating)); say(won ? "Certo." : "A seta mostra a solução.", won ? "ok" : "err"); next(i < 2 ? "Próximo" : "Voltar à sua posição", () => (i < 2 ? drill(i + 1) : again())); });
      };
      const again = () => {
        show(before);
        text(); next("");
        ask("4 de 4. A mesma posição. E agora?");
        say(`Da outra vez foi ${bad}.`, "busy");
        solve(m, (won) => {
          MC.srs.record(m.id, won);
          mark(won, "pen:aula:" + m.id, "pensar", 3);
          say(won ? "Aula encerrada, e com a posição resolvida." : `Era ${MC.sanOf(before, m.solution[0])}. Ela volta na revisão.`, won ? "ok" : "err");
          told(compare(before, m.solution[0], m.played), { h: "Na sua partida", p: [k.focus] });
          next("Jogar com isso em mente", () => { N.give(m.tag); MC.quickPlay(); });
        }, true);
      };
      if (["plano", "chance"].includes(m.tag)) { opts(); learn(true); } else choose(reasons(after, color, why), learn);
    },

    antes() {
      const { list, next: day } = N.past(), m = list[0];
      if (!m) return nobody(day ? `A primeira posição fica pronta em ${date(day)}. Até lá, ela descansa.` : "Aqui voltam as posições que você errou há um mês. Elas aparecem depois das primeiras partidas analisadas.", "Jogar uma partida", MC.quickPlay);
      const bad = MC.sanOf(m.fen, m.played);
      show(m.fen);
      text(); opts(); next("");
      ask(`${date(m.at)}: esta posição venceu você. E hoje?`);
      say(`As ${side(m.fen)} jogam.`, "busy");
      solve(m, (won) => {
        MC.srs.record(m.id, won);
        if (won) MC.srs.past(m.id);
        mark(won, "pen:antes:" + m.id, "meusErros", 3);
        told({ h: "Antes e agora", p: [won ? `Naquele dia você jogou ${bad}. Hoje achou o melhor. Isso é aprender.` : `Naquele dia foi ${bad}. O melhor é ${MC.sanOf(m.fen, m.solution[0])}. Ela volta outro dia, sem pressa.`] }, compare(m.fen, m.solution[0], m.played));
        say(won ? "Você de hoje venceu o de antes." : "Ainda não.", won ? "ok" : "err");
        if (won) MC.effects.scene("done", "Você de antes", "superado nesta posição");
        next(list.length > 1 ? "Outra posição" : "", begin);
      }, true);
    },

    // ---- the player of other days as an opponent: each position found again takes a life from him
    fantasma() {
      const B = MC.towerBook, list = B.ghost(), need = B.need(list.length), at = { i: 0, you: 0, it: 0, log: [] }, left = B.LEAST - list.length;
      if (left > 0) return nobody(`O fantasma nasce dos seus erros. ${left === 1 ? "Falta 1 posição" : `Faltam ${left} posições`}: ${left === 1 ? "ela aparece" : "elas aparecem"} quando uma partida sua é analisada.`, "Jogar uma partida", MC.quickPlay);
      const lives = (name, n) => { const s = el("span", "coins"); s.setAttribute("role", "img"); s.setAttribute("aria-label", `${name}: ${n} de ${need} vidas`); s.append(...Array.from({ length: need }, (_, i) => { const x = MC.icon("flame"); if (i >= n) x.classList.add("out"); return x; })); return s; };
      const duel = () => { const v = el("div", "versus ghost"), you = el("div"), it = el("div"); you.append(el("b", "", MC.profile.get().name || "Você"), lives("Você", need - at.it)); it.append(MC.botFace("fantasma"), el("b", "", "Fantasma"), lives("Fantasma", need - at.you)); v.append(you, el("span", "vs", "VS"), it); return v; };
      const round = () => {
        const m = list[at.i];
        M.turn++;
        $("pe-ask").scrollIntoView({ block: "nearest" });
        show(m.fen); opts(); next(""); text(duel());
        ask(`Posição ${at.i + 1}: ache o lance que faltou`);
        say(`As ${side(m.fen)} jogam.`, "busy");
        solve(m, (won, slip) => {
          at.i++; won ? at.you++ : at.it++;
          at.log.push({ m, won });
          MC.srs.record(m.id, won);
          mark(won, "pen:fantasma:" + m.id, "meusErros", 3);
          const same = !won && slip.missed === MC.sanOf(m.fen, m.played);
          M.board.setArrow(null); // what was missing is told at the end
          if (same && m.reply) { const g = new Chess(m.fen); g.move(mv(m.played)); const back = g.move(mv(m.reply)); if (back) { M.game.load(g.fen()); M.board.setLastMove(back); M.board.render(); } }
          text(duel());
          say(won ? "Você achou. Ele perdeu uma vida." : same ? "O mesmo lance daquele dia. Veja a resposta no tabuleiro." : `${slip.missed} também não resolve. Ele leva o ponto.`, won ? "ok" : "err");
          const over = at.you >= need || at.it >= need;
          next(over ? "Ver o resultado" : "Próxima posição", over ? end : round);
          $("pe-next").scrollIntoView({ block: "nearest" });
        }, true);
      };
      const end = () => {
        const won = at.you >= need, lost = {};
        at.log.filter((x) => !x.won).forEach(({ m }) => (lost[m.tag] = (lost[m.tag] || 0) + 1));
        const tag = Object.keys(lost).sort((a, b) => lost[b] - lost[a])[0];
        N.met("fantasma", won ? 1 : 0);
        ask(won ? "Você venceu o seu fantasma" : "O fantasma venceu desta vez");
        say(`${at.you} a ${at.it}.`, won ? "ok" : "err");
        text(duel(), ...MC.magno.blocks([{ h: "Antes e agora", ol: at.log.map(({ m, won: ok }) => { const was = MC.sanOf(m.fen, m.played), good = MC.sanOf(m.fen, m.solution[0]); return ok ? `Antes, ${was}. Hoje você achou. O melhor é ${good}.` : `Antes, ${was}. Hoje ainda não. O lance era ${good}.`; }) }, { h: "Depois", p: [won ? "Ele volta com outras posições. As que você achou descansam primeiro." : "As posições perdidas voltam na próxima luta. Agora você sabe onde olhar."] }]));
        opts(...(tag ? [button("item", `Estudar: ${N.KIND[tag].name.toLowerCase()}`, () => { MC.reviewPlan.study(tag); MC.openTopic(B.lesson(tag)); })] : []));
        MC.effects.scene(won ? "win" : "lose", won ? "Vitória" : "Derrota", won ? "sobre quem você era" : "por enquanto");
        next("Outra luta", begin);
      };
      show(new Chess().fen()); play(null); opts();
      ask("Seu fantasma chegou");
      say(`${list.length} posições. Quem perder ${need === 1 ? "1 vida" : `${need} vidas`} primeiro cai.`);
      text(duel(), "Cada posição é de uma partida sua. Ele joga o lance que você jogou naquele dia. Ache um melhor e ele perde uma vida. Se não achar, quem perde é você.");
      next("Enfrentar", round);
      setTimeout(() => $("pe-next").scrollIntoView({ block: "nearest" }));
    },

    converter() {
      const KINDS = { ganha: ["Ganha", "Você estava melhor e a vitória escapou. Converta."], dificil: ["Difícil", "Você estava pior. Resista o quanto der."], revanche: ["Revanche", "A posição de antes do erro que decidiu."] };
      const own = MC.profile.get().spots, preset = T.GOALS;
      show(new Chess().fen());
      play(null); next(""); text("O adversário é o Stockfish, na força escolhida em Partida.");
      ask("Escolha uma posição para jogar");
      say(own.length ? "As mais recentes primeiro." : "Suas posições aparecem depois das primeiras partidas analisadas. Enquanto isso, treine a técnica.", "");
      const row = (title, note, fen, go) => { const b = button("item", "", go), t = el("span", "", title); t.append(el("small", "", note)); b.append(t); b.onmouseenter = b.onfocus = () => show(fen); return b; };
      opts(...own.slice(0, 12).map((s) => row(`${KINDS[s.kind][0]}: contra ${s.foe}, ${date(s.at)}`, KINDS[s.kind][1], s.fen, () => MC.playFen(s.fen, s.color))),
        ...(own.length ? [] : preset.map((g) => row(g.name, T.goalText(g), g.fen, () => MC.playFen(g.fen, g.fen.split(" ")[1])))));
    },

    // ---- a classic game from the winner's side: guess each move
    async mestre() {
      await MC.college.load().catch(() => {});
      const games = Object.entries({ ...(MC.library.index ? MC.library.index.games : {}), ...MC.college.games() }), best = MC.profile.get().best;
      show(new Chess().fen());
      play(null); next(""); text("Três pontos quando o lance é o do mestre, um quando é tão bom quanto. A abertura já vem jogada.");
      ask("Escolha a partida");
      say(games.length ? "" : "Não foi possível carregar as partidas.", "");
      opts(...games.map(([id, g]) => { const b = button("item", "", () => guess(id, g)), t = el("span", "", g.title), k = "mestre" + id; t.append(el("small", "", g.players)); b.append(t); if (best[k]) b.append(el("span", "count", `${best[k]}%`)); return b; }));
      function guess(id, g) {
        const line = g.moves.split(" "), all = new Chess(); line.forEach((s) => all.move(s));
        const hero = line.length % 2 ? "w" : "b"; // the last move is the winner's
        let i = 8 + (hero === "b"), pts = 0, max = 0, busy = false;
        const at = (n) => { const x = new Chess(); line.slice(0, n).forEach((s) => x.move(s)); return x; };
        opts();
        const turn = () => {
          const x = at(i), last = x.history({ verbose: true }).pop();
          show(x.fen(), hero === "b");
          M.board.setLastMove(last); M.board.render();
          busy = false;
          ask(`Lance ${Math.floor(i / 2) + 1}. O que você joga?`);
          $("pe-score").textContent = max ? `${pts} de ${max} pontos.` : "";
          play((m) => {
            if (busy) return false;
            busy = true;
            const real = line[i], fen = M.game.fen(), h = new Chess(fen), no = M.turn;
            h.move(mv(uciOf(m)));
            const go = (n, t) => {
              if (no !== M.turn) return;
              pts += n; max += 3;
              MC.effects.answer(M.board, n > 0);
              const y = at(i), said = MC.tellMove(y, real);
              M.board.setLastMove(M.game.move(real)); M.board.render();
              play(null);
              const w = n ? null : MC.explain.wrong(fen, m.san, real), good = T.idea(fen, uciOf(new Chess(fen).move(real)));
              text(`${t} ${said}${good ? ` A ideia: ${good}.` : ""}`, ...(w && w.why ? [w.why] : []), ...(line[i + 1] ? [`A resposta foi ${line[i + 1]}. ${MC.tellMove(at(i + 1), line[i + 1])}`] : []));
              say(n === 3 ? "O mesmo lance do mestre." : n ? `Bom lance. O mestre preferiu ${real}.` : `O mestre jogou ${real}.`, n ? "ok" : "err");
              i += 2;
              next(i < line.length ? "Próximo lance" : "Ver o resultado", i < line.length ? turn : end);
            };
            if (m.san.replace(/[+#]/, "") === real.replace(/[+#]/, "")) go(3, `${real}!`);
            else { say(`Conferindo ${m.san}…`, "busy"); MC.asGood(fen, h).catch(() => false).then((good) => go(good ? 1 : 0, `${real}.`)); }
            return false;
          });
          next("");
        };
        const end = () => {
          const share = Math.round((100 * pts) / max), k = "mestre" + id;
          if (share > (best[k] || 0)) MC.profile.set("best." + k, share);
          mark(share >= 40, "pen:mestre:" + id, "planejamento", 4);
          ask(`${g.title}: ${pts} de ${max} pontos`);
          say(`${share}% da partida.`, "ok");
          text(share >= 60 ? "Você acompanhou o mestre de perto." : "Repita daqui a uns dias. A mesma partida ensina outra coisa.");
          next("Escolher outra partida", begin);
        };
        text(`${g.players}. Você joga de ${hero === "w" ? "brancas" : "pretas"}.`);
        turn();
      }
    },

    // ---- own openings, few and well remembered
    repertorio() {
      const rep = MC.profile.get().rep, key = (c, l) => `rep:${c}:${l}`, all = ["w", "b"].flatMap((c) => rep[c].map((l) => ({ id: key(c, l), c, l }))), due = MC.srs.dueQueue(all);
      const nameOf = (l) => { const g = new Chess(); let name = ""; l.split(" ").forEach((s) => { g.move(s); const o = MC.openingFor(g.fen()); if (o) name = o.name; }); return name || l; };
      const setup = () => {
        M.turn++;
        show(new Chess().fen());
        play(null);
        ask("Monte o seu repertório");
        say("Até 5 linhas de cada cor. Comece com uma de brancas e duas de pretas.", "");
        const add = (c, l) => { const now = MC.profile.get().rep; if (now[c].length >= 5 || now[c].includes(l)) return say(now[c].includes(l) ? "Essa linha já está no repertório." : "Já são 5 linhas. Tire uma antes.", "err"); MC.profile.set("rep", { ...now, [c]: [...now[c], l] }); setup(); };
        const own = ["w", "b"].flatMap((c) => MC.profile.get().rep[c].map((l) => { const d = el("div", "goal"), t = el("div", "", nameOf(l)); t.append(el("small", "note", ` ${c === "w" ? "Brancas" : "Pretas"}: ${l}`)); d.append(t, button("", "Tirar", () => { const now = MC.profile.get().rep; MC.profile.set("rep", { ...now, [c]: now[c].filter((x) => x !== l) }); setup(); })); return d; }));
        const list = el("details"), body = el("div"), field = el("div", "field"), lab = el("label", "", "Outra linha, em notação (e4 e5 Nf3)"), inp = el("input");
        inp.id = "pe-line"; lab.htmlFor = "pe-line"; inp.autocomplete = "off"; inp.spellcheck = false;
        const typed = (c) => { const m = inp.value.trim().split(/\s+/).filter((s) => !/^\d+\.+$/.test(s)).map((s) => s.replace(/^\d+\.+/, "")), g = new Chess(); if (m.length < 2 || !m.every((s) => g.move(s))) return MC.fieldError(inp, "Confira os lances: algum não é possível."); MC.fieldError(inp); add(c, g.history().join(" ")); };
        field.append(lab, inp);
        const two = (f) => { const r = el("div", "ctrl"); r.append(button("", "Jogar de brancas", () => f("w")), button("", "Jogar de pretas", () => f("b"))); return r; };
        body.append(...MC.OPENING_IDEAS.map((o) => { const d = el("div", "entry"); d.append(el("b", "", o.name), el("p", "note", o.idea), two((c) => add(c, o.line))); return d; }), field, two(typed));
        list.append(el("summary", "", "Acrescentar uma abertura"), body);
        list.open = !own.length;
        text();
        opts(...own, list);
        next(own.length ? "Treinar" : "", begin);
      };
      if (!all.length || M.setup) { M.setup = false; return setup(); }
      const x = due[0] || MC.pickOne(all), line = x.l.split(" "), id = M.turn;
      let i = 0, ok = true;
      show(new Chess().fen(), x.c === "b");
      ask(`${nameOf(x.l)}, de ${x.c === "w" ? "brancas" : "pretas"}`);
      text(due.length ? `${N.times(due.length, "linha para rever", "linhas para rever")}.` : "Tudo em dia. Esta é só para manter.");
      opts(button("chip", "Mudar o repertório", () => { M.setup = true; begin(); }));
      next("");
      const foe = () => {
        if (i < line.length && (i % 2 === 0) !== (x.c === "w")) setTimeout(() => { if (id !== M.turn) return; M.board.setLastMove(M.game.move(line[i++])); M.board.render(); step(); }, 350); else step();
      };
      const step = () => {
        if (i >= line.length) {
          play(null);
          MC.srs.record(x.id, ok);
          mark(ok, "pen:" + x.id, "aberturas", 2);
          say(ok ? "Linha completa, de memória." : "Linha completa, com ajuda. Ela volta amanhã.", ok ? "ok" : "");
          return next("Próxima linha", begin);
        }
        say(`Lance ${Math.floor(i / 2) + 1}. O que você joga?`, "busy");
        play((m) => {
          if (m.san !== line[i]) { ok = false; const u = uciOf(new Chess(M.game.fen()).move(line[i])), good = T.idea(M.game.fen(), u); M.board.setArrow(u); text(`${line[i]} é o lance da linha${good ? `, porque ${good}` : ""}. Diga o motivo antes de jogar: é ele que faz lembrar.`); say(`Na sua linha é ${line[i]}. ${MC.tellMove(M.game, line[i])}`, "err"); return false; }
          M.board.setArrow(null);
          i++;
          setTimeout(() => id === M.turn && foe(), 0);
          return true;
        });
      };
      foe();
    },
  };

  // a puzzle on this board; end(ok) once. own = from a game: another move as good is right too
  function solve(p, end, own) {
    let idx = 0, busy = false;
    const turn = M.turn, stop = (ok, san) => { play(null); if (!ok) M.board.setArrow(p.solution[idx]); end(ok, ok ? null : { missed: san, fen: M.game.fen(), want: MC.sanOf(M.game.fen(), p.solution[idx]) }); };
    play((m) => {
      if (busy) return false;
      const fen = M.game.fen(), g = new Chess(fen), r = MC.stepLine(g, p.solution, idx, m.from, m.to);
      if (r && r.ok) {
        idx = r.idx;
        r.moves.forEach((x) => M.board.setLastMove(M.game.move(x.san)));
        M.board.render();
        if (r.done) stop(true); else say("Certo. Continue.", "busy");
        return false;
      }
      if (!own) { stop(false, m.san); return false; }
      busy = true;
      const h = new Chess(fen); h.move(mv(uciOf(m)));
      say(`Conferindo ${m.san}…`, "busy");
      MC.asGood(fen, h).catch(() => false).then((good) => { if (turn !== M.turn) return; busy = false; stop(good, m.san); });
      return false;
    });
  }

  function begin() { M.turn++; $("tab-pensar").classList.toggle("duel", M.mode === "fantasma"); PLAY[M.mode](); $("pe-ask").scrollIntoView({ block: "nearest" }); }
  function open(mode) {
    if (M.mode !== mode) { M.right = M.n = 0; $("pe-score").textContent = ""; }
    M.mode = mode;
    $("pe-modes").querySelectorAll("button").forEach((b) => { b.classList.toggle("on", b.dataset.m === mode); b.setAttribute("aria-pressed", b.dataset.m === mode); });
    $("pe-about").textContent = MODES[mode].text;
    document.title = `${MODES[mode].name} | MagnumChess`;
    begin();
  }

  MC.initMind = async function () {
    if (!M.board) {
      M.board = new MC.Board($("pe-board"), $("pe-arrowLayer"), { getGame: () => M.game, interactive: false, choosePromo: true, onMove: (from, to, promotion) => {
        if (!M.onMove) return false;
        const g = new Chess(M.game.fen()), m = g.move({ from, to, promotion: promotion || "q" });
        if (!m || !M.onMove(m)) return false;
        M.board.setLastMove(M.game.move({ from, to, promotion: promotion || "q" }));
        return true;
      } });
      M.board.render();
      $("pe-modes").append(...Object.entries(MODES).map(([id, m]) => { const b = button("chip", m.name, () => MC.goTo("pensar/" + id)); b.dataset.m = id; return b; }));
    }
    const want = location.hash.split("/")[1], mode = Object.hasOwn(MODES, want || "") ? want : "voz";
    if (M.mode === mode && M.data && !$("pe-next").hidden) return; // came back to a finished question
    if (!M.data) {
      say("Carregando posições…", "busy");
      try { const r = await fetch("data/library/posicoes.json"); if (!r.ok) throw new Error("HTTP " + r.status); M.data = await r.json(); }
      catch (e) { ask("Pensar"); say("Não foi possível carregar as posições. Verifique a internet e abra a tela de novo.", "err"); return; }
    }
    open(mode);
  };
})(window.MC);
