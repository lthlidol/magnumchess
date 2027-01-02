"use strict";
// Reflexos: the questions of each quick training. No screen code here.
(function (MC) {
  const pick = (a, rnd) => a[Math.floor(rnd() * a.length)];
  const uciOf = (m) => m.from + m.to + (m.promotion || "");

  // What the side to move wins, in points, by capturing on a square with both sides free to stop.
  function exchange(game, sq) {
    const m = game.moves({ verbose: true }).filter((x) => x.to === sq && x.captured).sort((a, b) => MC.VALUE[a.piece] - MC.VALUE[b.piece])[0];
    if (!m) return 0;
    game.move(m);
    const v = MC.VALUE[m.captured] - exchange(game, sq);
    game.undo();
    return Math.max(0, v);
  }
  // points won or lost on the arrival square of a move
  function net(fen, move) {
    const g = new Chess(fen), m = g.move(move);
    return (m.captured ? MC.VALUE[m.captured] : 0) - exchange(g, m.to);
  }

  const D = {
    exchange, net,
    // secs = the round has a clock; count = number of questions; neither = ends at the first error
    MODES: {
      casas: { name: "Coordenadas", secs: 45, text: "Magno diz a casa, você clica nela. O tabuleiro vira de lado sem avisar." },
      ameaca: { name: "Qual é a ameaça?", count: 10, text: "Não é a sua vez de atacar: ache o que o adversário quer fazer. É o hábito que mais salva peças." },
      seguro: { name: "Lance seguro?", count: 10, text: "A seta mostra um lance. Diga se a peça fica segura na casa nova, contando as trocas." },
      xeques: { name: "Xeques e capturas", count: 6, text: "Mostre no tabuleiro cada xeque e cada captura de quem joga. Só depois escolha o melhor lance." },
      corrida: { name: "Corrida", secs: 180, text: "Puzzles contra o relógio. Acertos seguidos dão tempo, erro tira 10 segundos." },
      semerro: { name: "Sem errar", text: "Puzzles cada vez mais difíceis, sem relógio. Termina no primeiro erro." },
    },
    // seconds won when the run of right answers reaches 5, 12, 20, 30, then every 10
    bonus: (run) => ({ 5: 3, 12: 5, 20: 7, 30: 10 })[run] || (run > 30 && run % 10 === 0 ? 10 : 0),

    square(last, rnd = Math.random) { // never the same column or row twice in a row
      const free = (all, c) => [...all].filter((x) => !last || x !== c);
      return pick(free(MC.FILES, last && last[0]), rnd) + pick(free("12345678", last && last[1]), rnd);
    },
    // positions where one move of the attacker decides at once
    threats: (set) => set.filter((p) => p.themes.includes("mateIn1") || (p.themes.includes("hangingPiece") && new Chess(p.fen).get(p.solution[0].slice(2, 4)))),
    // did the player point at the arrival square of a threat? any mate counts
    isThreat(p, sq) {
      if (sq === p.solution[0].slice(2, 4)) return true;
      if (!p.themes.includes("mateIn1")) return false;
      return new Chess(p.fen).moves({ verbose: true }).some((m) => m.to === sq && m.san.endsWith("#"));
    },
    // every check and capture of the side to move, one for each pair of squares: what to look at before anything else
    forcing(fen) {
      const all = new Map();
      for (const m of new Chess(fen).moves({ verbose: true })) {
        const check = /[+#]$/.test(m.san);
        if (!check && !m.captured) continue;
        const k = m.from + m.to, had = all.get(k);
        if (!had || (check && !had.check)) all.set(k, { uci: k, san: m.san, check, capture: !!m.captured }); // of the promotions, the one that checks
      }
      return [...all.values()];
    },
    // positions with enough to find, and not too much
    busy: (set, rnd = Math.random) => { const out = []; for (const p of [...set].sort(() => rnd() - .5)) { const n = D.forcing(p.fen).length; if (n >= 2 && n <= 6) out.push(p); if (out.length === D.MODES.xeques.count) break; } return out; },
    // {fen, uci, safe, net}: half of them safe; only moves with something to think about
    safety(set, rnd = Math.random) {
      const want = rnd() < .5;
      for (let i = 0; i < 60; i++) {
        const fen = pick(set, rnd).fen, g = new Chess(fen);
        if (g.in_check()) continue;
        const moves = g.moves({ verbose: true }).filter((m) => m.piece !== "k" && !m.promotion && !m.san.includes("#")).map((m) => ({ m, net: net(fen, m) }));
        const fit = moves.filter(({ m, net: n }) => (n >= 0) === want && (!want || m.captured || attacked(fen, m)));
        if (fit.length) { const x = pick(fit, rnd); return { fen, uci: uciOf(x.m), safe: want, net: x.net }; }
      }
      return null;
    },
  };
  // is the arrival square under the opponent's eye?
  function attacked(fen, move) { const g = new Chess(fen); g.move(move); return g.moves({ verbose: true }).some((x) => x.to === move.to && x.captured); }
  MC.drills = D;
})(window.MC);
