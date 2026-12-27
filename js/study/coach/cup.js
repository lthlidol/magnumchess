"use strict";
// Time controls of real tournaments and the campeonato: 8 players, 5 rounds, the same clock for everyone. No screen code here.
(function (MC) {
  
  // steps: [what to do, screen, done?]. m = record of the player in this mode
  const MODES = {
    normal: {
      name: "Normal", icon: "clock", mins: [10, 5],
      about: "De 5 a 10 minutos por jogador. Dá para pensar em quase todo lance. É o melhor ritmo para aprender.",
      tips: ["Gaste pouco na abertura: guarde tempo para o meio-jogo.", "Pare nos momentos críticos: trocas, xeques e lances que não voltam atrás.", "Chegue ao final com pelo menos um quinto do tempo.", "Confira xeques, capturas e ameaças em todo lance, mesmo com pressa."],
      steps: [["Complete 5 linhas em Cálculo", "calculo", (p) => p.stats.calcSolved >= 5], ["Faça a aula Princípios da abertura", "aulas", (p) => !!p.lessons.abertura], ["Revise 1 partida", "revisao", (p) => p.stats.gamesReviewed >= 1], ["Jogue 3 partidas neste ritmo", "", (p, m) => m.n >= 3]],
    },
    blitz: {
      name: "Blitz", icon: "bolt", mins: [3],
      about: "3 minutos por jogador, cerca de 4 segundos por lance. Vence quem reconhece padrões e não se enrola.",
      tips: ["Jogue aberturas que você já conhece.", "Lance bom em 3 segundos vale mais que o melhor em 20.", "Se há só uma recaptura, planeje-a na vez do adversário.", "Com vantagem, troque peças: posição simples gasta menos relógio."],
      steps: [["Resolva 30 puzzles", "puzzles", (p) => p.stats.puzzlesSolved >= 30], ["Acerte 10 desafios contra o relógio", "desafios", (p) => p.evid.filter((e) => e.ok && (e.t || []).includes("relogio")).length >= 10], ["Acerte 30 perguntas em Reflexos", "reflexos", (p) => p.stats.drills >= 30], ["Jogue 5 partidas neste ritmo", "", (p, m) => m.n >= 5]],
    },
    bullet: {
      name: "Bullet", icon: "flame", mins: [1],
      about: "1 minuto por jogador. Treina o relógio e a mão, não o pensamento: jogue pouco e volte para os ritmos longos.",
      tips: ["Planeje o próximo lance enquanto o adversário pensa.", "Xeques e ameaças simples fazem o adversário gastar tempo.", "Não procure o melhor lance: procure um lance seguro.", "Saiba dar mate de dama e de torre sem pensar. É onde o tempo acaba."],
      steps: [["Acerte 60 perguntas em Reflexos", "reflexos", (p) => p.stats.drills >= 60], ["Cumpra 2 finais com objetivo", "treino", (p) => p.stats.goals >= 2], ["Jogue 5 partidas de Blitz", "", (p) => p.pace.blitz.n >= 5], ["Termine 3 partidas de Bullet sem perder no tempo", "", (p, m) => m.n - m.flag >= 3]],
    },
  };
  const ROUNDS = 5, FIELD = 8, YOU = "voce";
  const key = (a, b) => [a, b].sort().join("-");
  const MOVES = 40; // a typical game, to share the clock out

  // nobody plays the same rival twice: the best placed get the closest one still free
  function pair(list, met) {
    if (!list.length) return [];
    const [a, ...rest] = list;
    for (const b of rest) {
      if (met.includes(key(a.id, b.id))) continue;
      const more = pair(rest.filter((x) => x !== b), met);
      if (more) return [[a.id, b.id], ...more];
    }
    return null;
  }

  const C = {
    MODES, ROUNDS, YOU,
    // {mode, mins, round, live, first, met, players: [{id, r, pts}]}. live: a game of the current round has begun
    start(mode, mins, r, rnd = Math.random) {
      const from = Math.max(50, Math.min(2000 - 100 * (FIELD - 2), Math.round(r) - 300)), field = Array.from({ length: FIELD - 1 }, (_, i) => ({ id: "m" + (i + 1), r: from + 100 * i })); // seven machines around the player
      return { mode, mins, round: 0, live: false, first: rnd() < .5 ? "w" : "b", met: [], players: [{ id: YOU, r: Math.round(r), pts: 0 }, ...field.map((b) => ({ id: b.id, r: b.r, pts: 0 }))] };
    },
    over: (c) => c.round >= ROUNDS,
    color: (c) => ((c.first === "w") === (c.round % 2 === 0) ? "w" : "b"),
    pairs(c) { const list = [...c.players].sort((a, b) => b.pts - a.pts || b.r - a.r); return pair(list, c.met) || pair(list, []); },
    bot: (c, id) => ({ ...MC.coach.machine(c.players.find((p) => p.id === id).r, id), name: "Máquina " + id.slice(1) }),
    rival(c) { const [a, b] = C.pairs(c).find((p) => p.includes(YOU)); return a === YOU ? b : a; },
    // your result (1, .5, 0) closes the round: the other games are drawn by lot, following the ratings
    close(c, res, rnd = Math.random) {
      const pts = Object.fromEntries(c.players.map((p) => [p.id, p.pts])), R = Object.fromEntries(c.players.map((p) => [p.id, p.r])), pairs = C.pairs(c);
      for (const [a, b] of pairs) {
        let s = res;
        if (b === YOU) s = 1 - res;
        else if (a !== YOU) { const e = 1 / (1 + Math.pow(10, (R[b] - R[a]) / 400)), x = rnd(); s = x < e - .05 ? 1 : x < e + .05 ? .5 : 0; }
        pts[a] += s;
        pts[b] += 1 - s;
      }
      return { ...c, live: false, round: c.round + 1, met: [...c.met, ...pairs.map((p) => key(...p))], players: c.players.map((p) => ({ ...p, pts: pts[p.id] })) };
    },
    // best first. Equal points: who met stronger rivals (the sum of their points) stays ahead
    table(c) {
      const pts = Object.fromEntries(c.players.map((p) => [p.id, p.pts]));
      const buch = (id) => c.met.map((m) => m.split("-")).filter((m) => m.includes(id)).reduce((t, [a, b]) => t + pts[a === id ? b : a], 0);
      return c.players.map((p) => ({ ...p, tie: buch(p.id) })).sort((a, b) => b.pts - a.pts || b.tie - a.tie || b.r - a.r);
    },
    place: (c) => C.table(c).findIndex((p) => p.id === YOU) + 1,

    // how long an opponent thinks, in ms: its share of the clock, now more, now less
    think: (left, rnd = Math.random) => Math.max(120, Math.min(left * .25, (left / MOVES) * (.3 + 1.4 * rnd() * rnd()) + 100)),
    // the clock ran out, but the side with time left has a bare king, or king and one minor piece: a draw
    noMate(fen, winner) {
      const own = Object.values(MC.pieceMap(fen)).filter((p) => p.color === winner && p.type !== "k");
      return !own.length || (own.length === 1 && "nb".includes(own[0].type));
    },
    // what the clock says about a game. ms: time of each of the player's moves; left: time at the end
    clockTalk({ ms, mins, left, flagged, res }) {
      const n = ms.length;
      if (!n) return "";
      const secs = (x) => (x < 10000 ? (x / 1000).toFixed(1).replace(".", ",") : Math.round(x / 1000)) + " s", total = mins * 60000, goal = total / MOVES;
      const top = Math.max(...ms), avg = ms.reduce((a, b) => a + b, 0) / n;
      const facts = `Média de ${secs(avg)} por lance; o mais longo foi o ${ms.indexOf(top) + 1}º, com ${secs(top)}.`;
      if (flagged) return `O tempo acabou no lance ${n + 1}. ${facts} Neste ritmo, mire perto de ${secs(goal)}.`;
      if (res === 0 && left > total * .6) return `Sobrou mais da metade do relógio. ${facts} Você tinha tempo para conferir as respostas do adversário.`;
      if (left < total * .1) return `Terminou no aperto. ${facts} Jogue a abertura mais rápido e guarde o tempo para o fim.`;
      return `${facts} Bom uso do relógio.`;
    },
  };
  MC.cup = C;
})(window.MC);
