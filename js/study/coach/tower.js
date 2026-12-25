"use strict";
// The two Torres: eight opponents each, one per floor. Score, cards and tokens. No screen code here.
// Points = (piece + bonus) x multiplier, an idea that comes from CHECKMUNCH. The multiplier grows with sound moves, so good chess scores more.
(function (MC) {
  const POINTS = { p: 10, n: 30, b: 30, r: 50, q: 90, k: 0 }, NAME = { p: "Peão", n: "Cavalo", b: "Bispo", r: "Torre", q: "Dama", k: "Rei" };
  const RULES = { // floors that change the game
    3: { name: "Sem damas", text: "O tabuleiro começa sem as damas. Cada troca pesa mais.", fen: "rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNB1KBNR w KQkq - 0 1" },
    7: { name: "Chefe final", text: "Muralha joga de brancas, e as cartas de ajuda não funcionam aqui.", human: "b", noHelp: true },
  };
  // Torre da Tática: the same strengths, but each opponent looks for one idea, and the game starts where that idea is in the air.
  // likes = bonus in centipawns for a move with the idea (MC.coach.motifs, plus captura, xeque, rei, oferta)
  const strength = (i) => { const { r, casual, temp, depth } = MC.coach.BOTS[i]; return { r, casual, temp, depth }; };
  const TACTIC = [
    { id: "zuca", name: "Zuca", bio: "Come tudo o que vê, sem contar o troco.", likes: { captura: 120 },
      rule: { name: "Trocas", text: "O centro já abriu. Antes de tomar, conte quem defende.", concept: "peca-indefesa", fen: "r1bqkbnr/pppp1ppp/2n5/8/3pP3/5N2/PPP2PPP/RNBQKB1R w KQkq - 0 4" } },
    { id: "tridente", name: "Tridente", bio: "Quer atacar duas peças com uma só.", likes: { garfo: 200, xeque: 30 },
      rule: { name: "Garfos", text: "O cavalo e o bispo dele miram f7. Veja quais casas atacam duas peças suas.", concept: "garfo", fen: "r1bqkb1r/pppp1ppp/2n2n2/4p1N1/2B1P3/8/PPPP1PPP/RNBQK2R b KQkq - 5 4" } },
    { id: "agulha", name: "Agulha", bio: "Prende as peças e depois empurra.", likes: { cravada: 180 },
      rule: { name: "Cravadas", text: "Seu cavalo de c3 está cravado. Solte-o ou ataque quem crava.", concept: "cravada-absoluta", fen: "rnbqk1nr/ppp2ppp/4p3/3p4/1b1PP3/2N5/PPP2PPP/R1BQKBNR w KQkq - 2 4" } },
    { id: "brasa", name: "Brasa", bio: "Procura duas peças na mesma linha.", likes: { espeto: 170, cravada: 60 },
      rule: { name: "Espetos", text: "Linhas abertas e damas cedo no jogo. Não deixe duas peças em fila.", concept: "espeto", fen: "r1bqkb1r/pppp1ppp/2n2n2/8/4P3/4Q3/PPP2PPP/RNB1KBNR w KQkq - 3 5" } },
    { id: "cortina", name: "Cortina", bio: "Move uma peça para a outra atacar.", likes: { descoberto: 150 },
      rule: { name: "Ataque descoberto", text: "A coluna e está aberta e os reis estão nela. Quem descobre primeiro ganha material.", concept: "ataque-descoberto", fen: "rnbqkb1r/pppp1ppp/8/4N3/4n3/8/PPPP1PPP/RNBQKB1R w KQkq - 0 4" } },
    { id: "tunel", name: "Túnel", bio: "Entra pela coluna aberta e vai até a última fila.", likes: { corredor: 140, xeque: 30 },
      rule: { name: "Corredor", text: "Reis rocados e coluna e aberta. Dê uma saída ao seu rei.", concept: "corredor", human: "w", fen: "rnbq1rk1/ppp2ppp/3b1n2/3p4/3P4/3B1N2/PPP2PPP/RNBQ1RK1 w - - 6 7" } },
    { id: "oferta", name: "Oferta", bio: "Dá material para chegar ao seu rei.", likes: { oferta: 90, rei: 30, xeque: 30 },
      rule: { name: "Sacrifícios", text: "Gambito do Rei: você já tem um peão a mais. Antes de aceitar o resto, calcule os xeques.", concept: "sacrificio", human: "b", fen: "rnbqkbnr/pppp1ppp/8/8/4Pp2/8/PPPP2PP/RNBQKBNR w KQkq - 0 3" } },
    { id: "tormenta", name: "Tormenta", bio: "Usa todos os golpes, sempre contra o rei.", likes: { rei: 25, xeque: 25, garfo: 30, descoberto: 30, oferta: 40 },
      rule: { name: "Chefe final", text: "Ataque ao rei no Dragão. Tormenta joga de brancas, e as cartas de ajuda não funcionam aqui.", concept: "ataque-rei", human: "b", noHelp: true, fen: "r1bq1rk1/pp2ppbp/2np1np1/8/3NP3/2N1BP2/PPPQ2PP/R3KB1R w KQ - 3 9" } },
  ].map((b, i) => ({ ...b, ...strength(i) }));
  const TOWERS = {
    classica: { name: "Torre Clássica", text: "Partidas completas, do Pingo à Muralha.", bots: MC.coach.BOTS, rules: RULES },
    tatica: { name: "Torre da Tática", text: "Cada andar treina um golpe. A partida já começa no meio da ação, e golpes valem pontos.", bots: TACTIC, rules: TACTIC.map((b) => b.rule), ideas: true },
  };
  const IDEAS = { garfo: ["garfo", 25], cravada: ["cravada", 20], espeto: ["espeto", 25], descoberto: ["ataque descoberto", 25], corredor: ["corredor", 20] };
  const CARDS = [
    { id: "volta", name: "Voltar no tempo", text: "Desfaz um lance, uma vez na subida.", once: true },
    { id: "olho", name: "Olho do Magno", text: "Uma dica em duas partes, uma vez na subida.", once: true },
    { id: "ficha", name: "Ficha extra", text: "Mais uma chance de repetir um andar.", now: true },
    { id: "cavalaria", name: "Cavalaria", text: "Captura com cavalo vale 20 pontos a mais." },
    { id: "marcha", name: "Marcha dos peões", text: "Captura com peão vale 20 pontos a mais." },
    { id: "folego", name: "Fôlego", text: "O multiplicador vai até ×7, em vez de ×5." },
    { id: "embalo", name: "Embalo", text: "Cada andar começa com o multiplicador em ×2." },
    { id: "xeque", name: "Pressão", text: "Xeque vale 15 pontos a mais." },
  ];
  const STEP = 3; // sound moves in a row for each step of the multiplier

  const W = {
    CARDS, TOWERS, FICHAS: 3,
    // run.t = which Torre; runs saved before there were two do not have it
    of: (run) => TOWERS[(run && run.t) || "classica"],
    bot: (run) => W.of(run).bots[run.floor],
    rule: (run) => W.of(run).rules[run.floor],
    card: (id) => CARDS.find((c) => c.id === id),
    size: (t = "classica") => TOWERS[t].bots.length,
    newRun: (t = "classica") => ({ t, floor: 0, fichas: W.FICHAS, score: 0, cards: [], offer: null }),
    human: (run) => (W.rule(run) && W.rule(run).human) || (run.floor % 2 ? "b" : "w"),
    // the counters of one fight
    fight: (run) => ({ points: 0, streak: run.cards.includes("embalo") ? STEP : 0, top: 1 }),
    mult: (run, f) => Math.min(run.cards.includes("folego") ? 7 : 5, 1 + Math.floor(f.streak / STEP)),

    // one move of the player: {f: new counters, gain, text, up: the multiplier grew, broke}
    move(run, f, before, mv) {
      const g = new Chess(before), color = mv.color;
      g.move(mv);
      const has = (id) => run.cards.includes(id), was = W.mult(run, f), bonus = [];
      const loose = !g.in_checkmate() && MC.hangingSquares(g.fen()).some((h) => h.color === color && MC.VALUE[g.get(h.square).type] >= 3); // a loose pawn is not a disaster
      if (g.in_check()) bonus.push(["xeque", 5 + (has("xeque") ? 15 : 0)]);
      if (mv.promotion) bonus.push(["promoção", 50]);
      if (/^O-O/.test(mv.san)) bonus.push(["roque", 15]);
      if (mv.captured && mv.piece === "n" && has("cavalaria")) bonus.push(["Cavalaria", 20]);
      if (mv.captured && mv.piece === "p" && has("marcha")) bonus.push(["Marcha dos peões", 20]);
      if (W.of(run).ideas && !loose) MC.coach.motifs(before, mv).forEach((k) => bonus.push(IDEAS[k]));
      const base = mv.captured ? POINTS[mv.captured] : 0, extra = bonus.reduce((t, b) => t + b[1], 0), gain = (base + extra) * was;
      const next = { streak: loose ? 0 : f.streak + 1, points: f.points + gain }, now = W.mult(run, next);
      next.top = Math.max(f.top, now);
      const what = [mv.captured && `${NAME[mv.captured]} ${base}`, ...bonus.map(([n, v]) => `${n} ${v}`)].filter(Boolean).join(" + ");
      return { f: next, gain, up: now > was, broke: loose && was > 1, text: gain ? `${what}${was > 1 ? `, vezes ${was}` : ""} = ${gain}` : "" };
    },

    // end of a fight -> {run: what goes on, or null when it is over, prize, top: reached the top}
    end(run, f, res, moves, rnd = Math.random) {
      if (res === 1) {
        const speed = Math.max(0, 40 - moves) * 10, prize = f.points + W.bot(run).r + speed, next = { ...run, floor: run.floor + 1, score: run.score + prize };
        if (next.floor >= W.of(run).bots.length) return { run: null, score: next.score, prize, speed, top: true };
        return { run: { ...next, offer: W.offer(run, rnd) }, score: next.score, prize, speed };
      }
      if (res === .5) return { run, score: run.score, prize: 0 }; // a draw costs nothing: same floor again
      const fichas = run.fichas - 1;
      return { run: fichas ? { ...run, fichas } : null, score: run.score, prize: 0 };
    },
    // three different cards that the player does not hold
    offer(run, rnd = Math.random) {
      const left = CARDS.filter((c) => c.now || !run.cards.includes(c.id)).map((c) => c.id), out = [];
      while (out.length < 3 && left.length) out.push(left.splice(Math.floor(rnd() * left.length), 1)[0]);
      return out;
    },
    take: (run, id) => (id === "ficha" ? { ...run, fichas: run.fichas + 1, offer: null } : { ...run, cards: [...run.cards, id], offer: null }),
    spend: (run, id) => ({ ...run, cards: run.cards.filter((c) => c !== id) }),
    canHelp: (run, id) => !!run && run.cards.includes(id) && !(W.rule(run) || {}).noHelp,
    // pieces still standing, 0 to 1: the life bar anyone can count on the board
    life(fen, start, color) {
      const sum = (x) => Object.values(MC.pieceMap(x)).filter((p) => p.color === color).reduce((t, p) => t + POINTS[p.type], 0);
      return Math.min(1, sum(fen) / (sum(start) || 1));
    },
  };
  MC.tower = W;
})(window.MC);
