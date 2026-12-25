"use strict";
// Torre: eight opponents, one floor each. Score, cards and tokens. No screen code here.
// Points = (piece + bonus) x multiplier, an idea that comes from CHECKMUNCH. The multiplier grows with sound moves, so good chess scores more.
(function (MC) {
  const POINTS = { p: 10, n: 30, b: 30, r: 50, q: 90, k: 0 }, NAME = { p: "Peão", n: "Cavalo", b: "Bispo", r: "Torre", q: "Dama", k: "Rei" };
  const RULES = { // floors that change the game
    3: { name: "Sem damas", text: "O tabuleiro começa sem as damas. Cada troca pesa mais.", fen: "rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNB1KBNR w KQkq - 0 1" },
    7: { name: "Chefe final", text: "Muralha joga de brancas, e as cartas de ajuda não funcionam aqui.", human: "b", noHelp: true },
  };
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
    CARDS, RULES, FICHAS: 3,
    card: (id) => CARDS.find((c) => c.id === id),
    size: () => MC.coach.BOTS.length,
    newRun: () => ({ floor: 0, fichas: W.FICHAS, score: 0, cards: [], offer: null }),
    human: (floor) => (RULES[floor] && RULES[floor].human) || (floor % 2 ? "b" : "w"),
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
      const base = mv.captured ? POINTS[mv.captured] : 0, extra = bonus.reduce((t, b) => t + b[1], 0), gain = (base + extra) * was;
      const next = { streak: loose ? 0 : f.streak + 1, points: f.points + gain }, now = W.mult(run, next);
      next.top = Math.max(f.top, now);
      const what = [mv.captured && `${NAME[mv.captured]} ${base}`, ...bonus.map(([n, v]) => `${n} ${v}`)].filter(Boolean).join(" + ");
      return { f: next, gain, up: now > was, broke: loose && was > 1, text: gain ? `${what}${was > 1 ? `, vezes ${was}` : ""} = ${gain}` : "" };
    },

    // end of a fight -> {run: what goes on, or null when it is over, prize, top: reached the top}
    end(run, f, res, moves, rnd = Math.random) {
      if (res === 1) {
        const speed = Math.max(0, 40 - moves) * 10, prize = f.points + MC.coach.BOTS[run.floor].r + speed, next = { ...run, floor: run.floor + 1, score: run.score + prize };
        if (next.floor >= W.size()) return { run: null, score: next.score, prize, speed, top: true };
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
    canHelp: (run, id) => !!run && run.cards.includes(id) && !(RULES[run.floor] || {}).noHelp,
    // pieces still standing, 0 to 1: the life bar anyone can count on the board
    life(fen, start, color) {
      const sum = (x) => Object.values(MC.pieceMap(x)).filter((p) => p.color === color).reduce((t, p) => t + POINTS[p.type], 0);
      return Math.min(1, sum(fen) / (sum(start) || 1));
    },
  };
  MC.tower = W;
})(window.MC);
