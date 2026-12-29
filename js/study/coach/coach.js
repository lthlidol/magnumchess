"use strict";
// The rules behind the teacher: opponents, why a move was bad, summary of a game, level test, endgame goals. No screen code here.
(function (MC) {
  const NAME = { p: "o peão", n: "o cavalo", b: "o bispo", r: "a torre", q: "a dama", k: "o rei" };
  const at = (sq) => [MC.FILES.indexOf(sq[0]), +sq[1] - 1];
  const parts = (uci) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || "q" });
  const pick = (a, rnd) => a[Math.floor(rnd() * a.length)];

  // `casual` = chance of a move played without thinking; `temp` = how much worse a thought move may be, in centipawns.
  // `r` is the rating inside this site: it orders the opponents and estimates the player. It is not measured against real players.
  const BOTS = [
    { id: "pingo", name: "Pingo", r: 100, casual: .6, temp: 300, depth: 1, bio: "Achou o tabuleiro bonito e sentou." },
    { id: "trote", name: "Trote", r: 250, casual: .4, temp: 220, depth: 2, bio: "Perdeu a ferradura e o horário. A pose, nunca." },
    { id: "faisca", name: "Faísca", r: 400, casual: .27, temp: 160, depth: 2, bio: "Toma um café antes do café." },
    { id: "bento", name: "Bento", r: 600, casual: .17, temp: 120, depth: 3, bio: "Diz que joga há trinta anos. Não diz como." },
    { id: "iris", name: "Íris", r: 800, casual: .1, temp: 90, depth: 4, bio: "Viu você chegar antes de você decidir vir." },
    { id: "regua", name: "Régua", r: 1000, casual: .05, temp: 60, depth: 5, bio: "Alinha as peças antes de começar. E durante. E depois." },
    { id: "sombra", name: "Sombra", r: 1250, casual: .02, temp: 40, depth: 7, bio: "Ninguém se lembra de ter convidado." },
    { id: "muralha", name: "Muralha", r: 1500, casual: 0, temp: 25, depth: 9, bio: "Tentaram puxar conversa. Ela ganhou a conversa." },
  ];

  // The machine that follows the player: any level from 50 to 2000, between the strengths of the list above and a little beyond.
  // It has no name or face of its own: those opponents live in the Torre only.
  const LADDER = [...BOTS.map(({ r, casual, temp, depth }) => ({ r, casual, temp, depth })), { r: 2000, casual: 0, temp: 5, depth: 14 }];
  function machine(level, id = "maquina") {
    const r = Math.round(Math.min(2000, Math.max(50, level))), hi = LADDER.find((x) => x.r >= r), lo = [...LADDER].reverse().find((x) => x.r <= r) || hi;
    const k = hi === lo ? 0 : (r - lo.r) / (hi.r - lo.r), mix = (key) => lo[key] + k * (hi[key] - lo[key]);
    return { id, name: "Máquina", r, casual: mix("casual"), temp: mix("temp"), depth: Math.round(mix("depth")) };
  }

  // ---------- why a move was bad ----------
  // Squares holding enemy pieces that the piece on `sq` attacks.
  function targets(map, sq, color) {
    const [f, r] = at(sq);
    return Object.keys(map).filter((s) => map[s].color !== color && MC.attackers(map, ...at(s), color).some((a) => a.f === f && a.r === r));
  }
  // a target counts when it is worth more than the attacker, or has no defender
  const worth = (map, hit, piece) => hit.filter((s) => MC.VALUE[map[s].type] > MC.VALUE[piece] || !MC.attackers(map, ...at(s), map[s].color).length);
  // nothing can take the piece on `sq`, except a king that would be in check there
  const safe = (map, sq, color) => !MC.attackers(map, ...at(sq), color === "w" ? "b" : "w").some((a) => a.type !== "k" || !MC.attackers(map, ...at(sq), color).length);

  const LINES = { b: [[1, 1], [1, -1], [-1, 1], [-1, -1]], r: [[1, 0], [-1, 0], [0, 1], [0, -1]] };
  LINES.q = [...LINES.b, ...LINES.r];
  // pairs of enemy pieces, one behind the other, on the lines of the piece on `sq`
  function pairs(map, sq, type, color) {
    return (LINES[type] || []).map(([df, dr]) => {
      const seen = [];
      for (let [f, r] = at(sq), i = 1; i < 8 && seen.length < 2; i++) {
        const x = f + df * i, y = r + dr * i;
        if (x < 0 || x > 7 || y < 0 || y > 7) break;
        const s = MC.FILES[x] + (y + 1);
        if (map[s]) seen.push(s);
      }
      return seen;
    }).filter((p) => p.length === 2 && p.every((s) => map[s].color !== color));
  }
  // tactical ideas that a move creates: garfo, cravada, espeto, descoberto, corredor. mv = move of chess.js
  function motifs(fen, mv) {
    const g = new Chess(fen), old = MC.pieceMap(fen), out = [], me = mv.color;
    g.move(mv);
    const map = MC.pieceMap(g.fen()), type = map[mv.to].type, V = (s) => MC.VALUE[map[s].type], king = Object.keys(map).find((s) => map[s].type === "k" && map[s].color !== me);
    if (safe(map, mv.to, me)) {
      if (worth(map, targets(map, mv.to, me), type).filter((s) => V(s) > 1).length > 1) out.push("garfo");
      const before = pairs(old, mv.from, type, me).map((p) => p.join()); // moving along the same line creates nothing new
      for (const [a, b] of pairs(map, mv.to, type, me)) {
        if (before.includes(a + "," + b) || V(a) < 3) continue;
        if (V(b) > V(a) && V(b) > MC.VALUE[type]) out.push("cravada");
        else if (V(a) > V(b) && V(b) >= 3 && V(a) > MC.VALUE[type]) out.push("espeto");
      }
    }
    if (!/^O/.test(mv.san) && Object.keys(map).some((s) => {
      if (s === mv.to || map[s].color !== me || !LINES[map[s].type]) return false;
      const was = targets(old, s, me);
      return worth(map, targets(map, s, me).filter((t) => t !== mv.to && !was.includes(t)), map[s].type).some((t) => V(t) >= 3);
    })) out.push("descoberto");
    if (g.in_check() && "rq".includes(type) && king[1] === (me === "w" ? "8" : "1") && mv.to[1] === king[1]) out.push("corredor");
    return [...new Set(out)];
  }
  // How much an opponent of the Torre likes a move, in centipawns. likes = weights by idea (motifs), by piece moved (p n b r q k), or:
  // captura, troca (equal values), xeque, rei (lands near the king), oferta (may be taken at a loss), centro, espaco (beyond the middle), calmo (no capture, no check),
  // roque, final (queens off: king and pawns), solta (attacks something it can win), cerca (attacks the queen)
  function taste(fen, uci, likes) {
    const g = new Chess(fen), mv = g.move(parts(uci));
    if (!mv) return 0;
    const map = MC.pieceMap(g.fen()), king = at(Object.keys(map).find((s) => map[s].type === "k" && map[s].color !== mv.color)), [f, r] = at(mv.to);
    const found = motifs(fen, mv);
    if (mv.captured) found.push("captura");
    if (g.in_check()) found.push("xeque");
    if (mv.piece !== "k" && Math.max(Math.abs(king[0] - f), Math.abs(king[1] - r)) <= 2) found.push("rei");
    if (MC.VALUE[mv.piece] - (mv.captured ? MC.VALUE[mv.captured] : 0) >= 2 && MC.attackers(map, f, r, g.turn()).length) found.push("oferta");
    found.push(mv.piece);
    if (CENTRE.includes(mv.to)) found.push("centro");
    if (!mv.captured && (mv.color === "w" ? r > 3 : r < 4)) found.push("espaco");
    if (mv.captured && MC.VALUE[mv.captured] === MC.VALUE[mv.piece]) found.push("troca");
    if (!mv.captured && !g.in_check()) found.push("calmo");
    if (/^O/.test(mv.san)) found.push("roque");
    if ("kp".includes(mv.piece) && !Object.values(map).some((p) => p.type === "q")) found.push("final");
    if (likes.solta || likes.cerca) {
      const hit = targets(map, mv.to, mv.color);
      if (hit.some((s) => map[s].type === "q")) found.push("cerca");
      if (worth(map, hit, mv.piece).some((s) => map[s].type !== "k")) found.push("solta");
    }
    return found.reduce((t, k) => t + (likes[k] || 0), 0);
  }

  // What the side to move wins with this move: {tag, text, concept}, or null when nothing concrete is seen.
  function gain(fen, uci) {
    const g = new Chess(fen), victim = g.get(uci.slice(2, 4)), mv = g.move(parts(uci));
    if (!mv) return null;
    const map = MC.pieceMap(g.fen());
    if (g.in_checkmate()) return { tag: "mate", text: `${mv.san} é xeque-mate`, concept: "seguranca-rei" };
    if (mv.promotion) return { tag: "promocao", text: `${mv.san} promove um peão`, concept: "promocao" };
    if (victim) {
      const back = MC.attackers(map, ...at(mv.to), g.turn()).length > 0;
      if (!back || MC.VALUE[victim.type] > MC.VALUE[mv.piece]) return { tag: "indefesa", text: `${mv.san} ganha ${NAME[victim.type]} em ${mv.to}`, concept: "peca-indefesa" };
    }
    const hit = targets(map, mv.to, mv.color), king = Object.keys(map).find((s) => map[s].type === "k" && map[s].color !== mv.color);
    if (g.in_check() && !hit.includes(king)) return { tag: "descoberto", text: `${mv.san} abre um xeque descoberto`, concept: "ataque-descoberto" };
    const real = worth(map, hit, mv.piece);
    if (safe(map, mv.to, mv.color) && real.length > 1) return { tag: "garfo", text: `${mv.san} ataca ${real.map((s) => NAME[map[s].type]).join(" e ")} ao mesmo tempo`, concept: "garfo" };
    return null;
  }

  const CENTRE = ["d4", "e4", "d5", "e5"];
  // What a move is good for, in words that follow "porque": the reasons seen on the board, the strongest first
  function motives(fen, uci) {
    const g = new Chess(fen), hung = MC.hangingSquares(fen), mv = g.move(parts(uci));
    if (!mv) return [];
    const me = mv.color, now = g.fen(), map = MC.pieceMap(now), still = MC.hangingSquares(now), ply = (+fen.split(" ")[5] - 1) * 2, out = [];
    const won = gain(fen, uci), loose = (list, sq) => list.some((h) => h.square === sq && h.color === me), real = safe(map, mv.to, me);
    if (won) out.push(won.text.replace(mv.san + " ", ""));
    if (loose(hung, mv.from) && !loose(still, mv.to)) out.push(`tira ${NAME[mv.piece]} do perigo`);
    const saved = hung.find((h) => h.color === me && h.square !== mv.from && map[h.square] && map[h.square].color === me && !loose(still, h.square));
    if (saved) out.push(`protege ${NAME[map[saved.square].type]} em ${saved.square}`);
    if (/^O/.test(mv.san)) out.push("põe o rei em segurança e traz a torre para o jogo");
    const seen = motifs(fen, mv);
    for (const [k, t] of [["cravada", "crava uma peça do adversário"], ["espeto", "ataca duas peças na mesma linha"], ["descoberto", "abre o ataque de outra peça"]]) if (seen.includes(k) && !won) out.push(t);
    if (!won && real) { const hit = worth(map, targets(map, mv.to, me), mv.piece).find((s) => map[s].type !== "k" && (map[s].type !== "p" || !out.length)); if (hit) out.push(`ataca ${NAME[map[hit].type]} em ${hit}`); }
    if (!won && mv.captured) out.push(`troca ${NAME[mv.piece]} pel${mv.captured === mv.piece ? NAME[mv.piece][0] + " do adversário" : NAME[mv.captured]}`);
    if (!won && g.in_check()) out.push("dá xeque e obriga uma resposta");
    const home = me === "w" ? "1" : "8";
    if ("nb".includes(mv.piece) && mv.from[1] === home && mv.to[1] !== home) out.push(`põe ${NAME[mv.piece]} em jogo`);
    if (mv.piece === "p" && CENTRE.includes(mv.to) && ply < 24) out.push("disputa o centro");
    if (mv.piece === "r" && mv.from[0] !== mv.to[0] && !Object.keys(map).some((s) => s[0] === mv.to[0] && map[s].type === "p" && map[s].color === me)) out.push("dá uma coluna aberta à torre");
    if (mv.piece === "p" && !Object.keys(map).some((s) => map[s].type === "p" && map[s].color !== me && Math.abs(at(s)[0] - at(mv.to)[0]) < 2 && (me === "w" ? s[1] > mv.to[1] : s[1] < mv.to[1]))) out.push("empurra um peão que ninguém mais barra com peões");
    if (mv.piece === "k" && !/^O/.test(mv.san) && MC.phaseOf(fen, ply) === "final") out.push("traz o rei para ajudar");
    return out;
  }
  const idea = (fen, uci) => motives(fen, uci).slice(0, 2).join(" e "); // "" when nothing on the board shows it
  // the move Magno would play, and why
  function suggest(fen, uci) {
    const san = MC.sanOf(fen, uci), why = idea(fen, uci);
    return why ? `Eu jogaria ${san}, porque ${why}.` : `Eu jogaria ${san}. Não ganha nada na hora: compare onde as suas peças ficam depois de cada lance.`;
  }
  // What the player says they wanted, and whether the move did it: x = {before, mv, after}
  const REASONS = [
    { id: "material", label: "Ganhar uma peça", did: (x) => !!x.mv.captured || x.hit.length > 0, yes: "A ideia existe mesmo na posição. O que faltou foi olhar a resposta.", no: "Só que esse lance não captura nem ameaça peça alguma sem defesa. A intenção não chegou ao tabuleiro." },
    { id: "ataque", label: "Atacar o rei", did: (x) => x.near, yes: "A direção está certa. Mas ataque só funciona se o resto da posição aguenta.", no: "Só que esse lance não chega perto do rei. Conte quantas peças suas miram nele antes de atacar." },
    { id: "defesa", label: "Me defender", did: (x) => MC.hangingSquares(x.before).some((h) => h.color === x.mv.color), yes: "Havia mesmo algo em perigo, bom olho. Faltou escolher a defesa certa.", no: "Não havia peça sua em perigo. Dava para usar esse lance em outra coisa." },
    { id: "plano", label: "Melhorar uma peça", did: () => true, yes: "É um bom plano para posição calma. Aqui havia algo mais urgente." },
    { id: "nada", label: "Não sei dizer", did: () => true, yes: "Tudo bem, e é bom saber disso. Antes de soltar a peça, olhe os xeques, as capturas e as ameaças do adversário." },
  ];

  // what the reasons look at
  function sight({ before, mv, after }) {
    const map = MC.pieceMap(after), king = at(Object.keys(map).find((s) => map[s].type === "k" && map[s].color !== mv.color)), [f, r] = at(mv.to);
    const near = new Chess(after).in_check() || (mv.piece !== "k" && Math.max(Math.abs(king[0] - f), Math.abs(king[1] - r)) <= 2);
    return { before, mv, after, near, hit: worth(map, targets(map, mv.to, mv.color), mv.piece) };
  }

  // ---------- positions with a goal ----------
  const GOALS = [
    { id: "g-dama", name: "Dar mate com a dama", fen: "4k3/8/8/8/8/8/8/3QK3 w - - 0 1", type: "mate", n: 15, concept: "mate-dama" },
    { id: "g-torre", name: "Dar mate com a torre", fen: "4k3/8/8/8/8/8/8/R3K3 w - - 0 1", type: "mate", n: 25, concept: "mate-torre" },
    { id: "g-duas-torres", name: "Dar mate em escada", fen: "4k3/8/8/8/8/8/8/RR2K3 w - - 0 1", type: "mate", n: 12, concept: "corredor" },
    { id: "g-promover", name: "Levar o peão até a dama", fen: "4k3/8/4K3/4P3/8/8/8/8 w - - 0 1", type: "promo", n: 12, concept: "rei-peoes" },
    { id: "g-lucena", name: "Vencer com torre e peão (Lucena)", fen: "1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1", type: "promo", n: 20, concept: "lucena" },
    { id: "g-oposicao", name: "Segurar o empate com a oposição", fen: "4k3/8/8/4K3/4P3/8/8/8 b - - 0 1", type: "draw", n: 15, concept: "oposicao" },
    { id: "g-philidor", name: "Segurar o empate com a torre (Philidor)", fen: "4k3/7R/r7/3KP3/8/8/8/8 b - - 0 1", type: "draw", n: 15, concept: "philidor" },
  ];

  // Minipartidas: one for each course, against the machine at full strength. win = points to be ahead of the start after n moves.
  // Stockfish against itself reached every one of these goals (tools/minipartidas.js)
  const MINIS = [
    { id: "m-regras", course: "regras", name: "Capture os peões", fen: "4k3/pp3p2/8/8/8/8/8/R2QK3 w - - 0 1", type: "material", n: 8, win: 3, concept: "valor" },
    { id: "m-rei-e-mate", course: "rei-e-mate", name: "Mate com dama e torre", fen: "4k3/8/8/8/8/8/8/Q5KR w - - 0 1", type: "mate", n: 10, concept: "corredor" },
    { id: "m-principios", course: "principios", name: "Saia bem e roque", fen: "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3", type: "castle", n: 8, concept: "roque" },
    { id: "m-tatica-um", course: "tatica-um", name: "Ache o golpe e guarde o ganho", fen: "r5r1/3k1b2/p1p4p/3p1N2/5P2/4R2P/PPP2bPK/1R6 w - - 1 34", type: "material", n: 6, win: 3, concept: "garfo" },
    { id: "m-mates", course: "mates", name: "Feche a rede de mate", fen: "r3r1k1/pp5p/1q1ppp1B/8/3pP3/1P1P4/P1P3PP/R2Q2K1 w - - 0 18", type: "mate", n: 4, concept: "xeque-mate" },
    { id: "m-tatica-dois", course: "tatica-dois", name: "Tire o defensor", fen: "4r1k1/3nq3/6p1/1p2PQ2/1PpBP3/2P4P/6P1/6K1 w - - 0 36", type: "material", n: 6, win: 3, concept: "desvio" },
    { id: "m-finais-um", course: "finais-um", name: "Leve o rei e promova", fen: "8/8/3k4/8/3K4/8/4P3/8 w - - 0 1", type: "promo", n: 25, concept: "oposicao" },
    { id: "m-aberturas-um", course: "aberturas-um", name: "Saia da abertura com o rei seguro", fen: "rnbqkb1r/ppp2ppp/4pn2/3p4/2PP4/2N5/PP2PPPP/R1BQKBNR w KQkq - 2 4", type: "castle", n: 12, concept: "desenvolvimento" },
    { id: "m-peoes", course: "peoes", name: "Corra com o peão passado", fen: "6k1/5ppp/8/P7/8/8/5PPP/6K1 w - - 0 1", type: "promo", n: 8, concept: "passado" },
    { id: "m-centro-pecas", course: "centro-pecas", name: "Prenda a peça sem saída", fen: "3r2r1/2kbq2p/Q4p1B/np2p3/8/2P2N2/PP3PPP/R3R2K b - - 0 22", type: "material", n: 6, win: 3, concept: "peca-presa" },
    { id: "m-aberturas-dois", course: "aberturas-dois", name: "Siciliana: desenvolva e roque", fen: "rnbqkb1r/1p2pppp/p2p1n2/8/3NP3/2N5/PPP2PPP/R1BQKB1R w KQkq - 0 6", type: "castle", n: 12, concept: "siciliana" },
    { id: "m-combinacoes", course: "combinacoes", name: "Sacrifique e dê mate", fen: "4r2k/pp3prp/5Q2/2pP1P2/8/1P3R2/P1P1q1PP/6RK b - - 6 24", type: "mate", n: 6, concept: "sacrificio" },
    { id: "m-planos", course: "planos", name: "Ganhe material e mantenha", fen: "4r2k/pp1q2pp/2p3p1/4B3/3P1n2/8/PP2QPPP/4R1K1 w - - 10 28", type: "material", n: 6, win: 3, concept: "simplificacao" },
    { id: "m-ataque-defesa", course: "ataque-defesa", name: "Conclua o ataque ao rei", fen: "r4r2/1pq2pk1/p2p1nb1/4p1Q1/4n2N/1BP5/P1P2PPP/R4RK1 w - - 11 23", type: "mate", n: 6, concept: "ataque-rei" },
    { id: "m-finais-dois", course: "finais-dois", name: "Decida o final de torres", fen: "8/p5p1/1p1r4/4k1KP/8/8/P7/6R1 w - - 2 45", type: "material", n: 8, win: 3, concept: "espeto" },
    { id: "m-competidor", course: "competidor", name: "Pense antes do lance óbvio", fen: "r4rk1/1b3p2/pq1p2p1/1p1Pp2Q/4R3/P7/1PP2PPP/R5K1 w - - 0 20", type: "material", n: 6, win: 3, concept: "comparar-candidatos" },
  ];
  const points = (fen, me) => Object.values(MC.pieceMap(fen)).reduce((t, p) => t + (p.color === me ? 1 : -1) * ({ p: 1, n: 3, b: 3, r: 5, q: 9 }[p.type] || 0), 0);

  const T = {
    BOTS, GOALS, MINIS, mini: (course) => MINIS.find((m) => m.course === course), goal: (id) => [...GOALS, ...MINIS].find((g) => g.id === id) || null, NAME, targets, motifs, gain, motives, idea, suggest, REASONS,
    // did the move do what the player said it was for?
    didIt(reason, x) { return REASONS.find((q) => q.id === reason).did(sight(x)); },
    // a question that leads to the move without telling it
    question(fen, uci) {
      const g = new Chess(fen), hung = MC.hangingSquares(fen), mv = g.move(parts(uci)), me = mv.color, won = gain(fen, uci), seen = motifs(fen, mv);
      if (won && won.tag === "mate") return "O rei dele tem para onde fugir? Procure o xeque que não deixa resposta.";
      if (won && won.tag === "promocao") return "Falta quanto para algum peão seu virar dama?";
      if (won && won.tag === "indefesa") return "Qual peça dele está com menos defesa do que ataque?";
      if (won && won.tag === "garfo") return "Existe uma casa de onde uma peça sua ataca duas ao mesmo tempo?";
      if (won || seen.includes("descoberto")) return "O que aparece na linha quando uma peça sua sai da frente?";
      if (seen.includes("cravada") || seen.includes("espeto")) return "Há duas peças dele na mesma linha, coluna ou diagonal?";
      if (hung.some((h) => h.color === me)) return "O que ele quer capturar no próximo lance?";
      if (g.in_check()) return "Que xeque obriga uma resposta que ajuda você?";
      if (/^O/.test(mv.san)) return "O seu rei está seguro onde está?";
      if (mv.captured) return "Alguma troca deixa você com as melhores peças?";
      return mv.piece === "p" ? "Que peão abre caminho para as suas peças?" : "Qual é a sua peça que trabalha menos? Onde ela faria mais?";
    },
    // Magno's lesson on a bad move, after hearing the reason: was it there, what goes wrong, what he would play and why
    lesson(reason, { before, mv, after, best, reply }) {
      const x = sight({ before, mv, after }), z = REASONS.find((q) => q.id === reason);
      const why = T.why(before, best, after, reply), then = reply && idea(after, reply);
      const wrong = why.tag === "chance" ? `${mv.san} deixa passar uma chance.` : why.tag === "plano" ? (then ? `Depois de ${mv.san}, o adversário tem ${MC.sanOf(after, reply)}, que ${then}.` : `Depois de ${mv.san}, a sua posição piora aos poucos.`) : `O problema: ${why.text[0].toLowerCase()}${why.text.slice(1)}`;
      return `${z.did(x) ? z.yes : z.no} ${wrong} ${suggest(before, best)}`;
    },
    bot: (id) => BOTS.find((b) => b.id === id),
    machine,
    // where the machine starts: the level test, or what the player said on arrival
    level: (p) => (p.machine ? p.machine.r : p.test ? p.test.r : T.START[(p.intro || {}).exp] || 250),
    // after a free game. Big steps in the first five, smaller later; a win with help does not make it stronger
    adapt(p, res, helped) {
      const r = T.level(p), n = p.machine ? p.machine.n : 0, step = n < 5 ? 100 : n < 15 ? 50 : 30;
      return { r: Math.min(2000, Math.max(50, r + (res === 1 ? (helped ? 0 : step) : res === 0 ? -step : 0))), n: n + 1 };
    },

    // the opponent's move from the engine lines (best first). Weak bots err like people: a loose move now and then, the rest close to good
    // only = moves it may choose from, when the rule of a floor asks for it (MC.tower.allowed)
    botMove(fen, lines, bot, rnd = Math.random, only = null) {
      const uci = (m) => m.from + m.to + (m.promotion || "");
      const g = new Chess(fen), legal = g.moves({ verbose: true }).filter((m) => !only || only.includes(uci(m)));
      if (!lines.length || rnd() < bot.casual) {
        const loose = legal.flatMap((m) => Array(m.captured ? 4 : m.san.includes("+") ? 2 : 1).fill(m)).filter((m) => !m.promotion || m.promotion === "q");
        return uci(pick(loose, rnd));
      }
      const cp = (l) => (l.mate !== undefined ? (l.mate > 0 ? 10000 - l.mate : -10000 - l.mate) : l.cp);
      const value = lines.map((l) => cp(l) + (bot.likes ? taste(fen, l.move, bot.likes) : 0)), best = Math.max(...value), w = value.map((v) => Math.exp((v - best) / bot.temp));
      let x = rnd() * w.reduce((a, b) => a + b, 0);
      return (lines.find((l, i) => (x -= w[i]) < 0) || lines[0]).move;
    },

    // after a bad move: what the reply wins, or what the better move would have won
    why(before, best, after, reply) {
      const lost = reply && gain(after, reply);
      if (lost) return { ...lost, text: "Agora " + lost.text + "." };
      const missed = best && gain(before, best);
      if (missed) return { ...missed, tag: "chance", text: "Havia algo melhor: " + missed.text + "." };
      return { tag: "plano", text: "A posição piora, sem uma perda imediata.", concept: "comparar-candidatos" };
    },
    TAGS: { mate: "Deixar levar mate", promocao: "Deixar um peão promover", indefesa: "Deixar peça solta", descoberto: "Xeque descoberto", garfo: "Cair em garfo", chance: "Perder uma chance", plano: "Piorar a posição sem perceber" },

    // badge of each move in the report. glyph = up to two signs, or the name of an icon; mark = sign in the scoresheet
    LABELS: {
      brilhante: { name: "Brilhante", glyph: "!!", mark: "!!" },
      otimo: { name: "Ótimo", glyph: "!", mark: "!" },
      melhor: { name: "Melhor", glyph: "star" },
      excelente: { name: "Excelente", glyph: "check" },
      bom: { name: "Bom", glyph: "+" },
      livro: { name: "Livro", glyph: "book" },
      imprecisao: { name: "Imprecisão", glyph: "?!", mark: "?!" },
      chance: { name: "Chance perdida", glyph: "x", mark: "?" },
      erro: { name: "Erro", glyph: "?", mark: "?" },
      capivarada: { name: "Capivarada", glyph: "??", mark: "??" },
    },
    // x: {fen, mv, k: from MC.classify, before, after, second: winning chances of the mover, gift: the opponent had just erred, book, prev: last move}
    label(x) {
      const legal = new Chess(x.fen).moves().length;
      if (x.book && x.k !== "mistake" && x.k !== "blunder") return "livro";
      if (x.gift && x.before - x.after >= .1) return "chance";
      if (x.k === "blunder") return "capivarada";
      if (x.k === "mistake") return "erro";
      if (x.k === "inacc") return "imprecisao";
      if (legal === 1) return "bom"; // no choice, no merit
      const top = x.k === "best" || x.k === "great";
      // gives up at least two points on the square and stands well, without being already won
      if (top && x.mv.piece !== "k" && !x.mv.promotion && x.after >= .5 && x.before < .95 && MC.drills.net(x.fen, { from: x.mv.from, to: x.mv.to }) <= -2) return "brilhante";
      const retake = x.prev && x.prev.captured && x.prev.to === x.mv.to;
      if (x.k === "best" && x.second !== null && x.before - x.second >= .15 && !retake) return "otimo";
      return { best: "melhor", great: "excelente", good: "bom" }[x.k];
    },

    // Everything the screens say about one player's moves. ev = White's centipawns for each position, best = engine move for each
    game({ fens, ev, best, alt = [], verbose, human, spent = [] }) {
      const mine = (w) => (human === "w" ? w : -w), prob = ev.map((e) => MC.winProb(mine(e)));
      const moves = [], tags = {}, punish = { ok: 0, n: 0 };
      verbose.forEach((m, i) => {
        if (m.color !== human) return;
        const uci = m.from + m.to + (m.promotion || "");
        const cl = MC.classify(mine(ev[i]), mine(ev[i + 1]), best[i] === uci), bad = cl.k === "mistake" || cl.k === "blunder";
        const why = bad ? T.why(fens[i], best[i], fens[i + 1], best[i + 1]) : null;
        if (why) tags[why.tag] = (tags[why.tag] || 0) + 1;
        if (i && prob[i] - prob[i - 1] >= .15) { punish.n++; if (!bad) punish.ok++; } // the opponent had just erred
        moves.push({ i, san: m.san, cl, bad, why, best: best[i], fen: fens[i], drop: Math.max(0, prob[i] - prob[i + 1]), phase: MC.phaseOf(fens[i], i), ms: spent[i] ?? null });
      });
      // both sides, with a badge for each move
      let book = true;
      const pr = (color, white) => MC.winProb(color === "w" ? white : -white);
      const all = verbose.map((m, i) => {
        const c = m.color, before = pr(c, ev[i]), after = pr(c, ev[i + 1]), uci = m.from + m.to + (m.promotion || ""), own = moves.find((x) => x.i === i), sign = c === "w" ? 1 : -1;
        book = book && i < 20 && !!MC.openingFor(fens[i + 1]);
        const k = MC.classify(sign * ev[i], sign * ev[i + 1], best[i] === uci).k;
        const label = T.label({ fen: fens[i], mv: m, k, before, after, second: alt[i] == null ? null : pr(c, alt[i]), gift: i > 0 && before - pr(c, ev[i - 1]) >= .15, book, prev: verbose[i - 1] });
        return { i, san: m.san, uci, color: c, label, best: best[i], fen: fens[i], after: fens[i + 1], drop: Math.max(0, before - after), why: own ? own.why : null };
      });
      const both = Object.fromEntries(["w", "b"].map((c) => {
        const list = all.filter((m) => m.color === c), count = {};
        list.forEach((m) => (count[m.label] = (count[m.label] || 0) + 1));
        return [c, { count, acc: list.length ? Math.round(list.reduce((t, m) => t + 100 * Math.exp(-5 * m.drop), 0) / list.length) : 0 }];
      }));
      const acc = moves.length ? Math.round(moves.reduce((t, m) => t + 100 * Math.exp(-5 * m.drop), 0) / moves.length) : 0;
      return { moves, all, both, tags, punish, acc, had: Math.max(...prob) >= .8, low: Math.min(...prob) <= .2 };
    },
    // the part of a game kept in the profile. res: 1 won, 0.5 drew, 0 lost, null = not finished
    record: (g, res) => ({ res, acc: g.acc, had: g.had, low: g.low, punish: g.punish, tags: g.tags, ...MC.gameReport(g.moves) }),

    // several games together; games saved before this existed have no `acc`
    report(all) {
      const games = all.filter((g) => Number.isFinite(g.acc)), over = games.filter((g) => g.res !== null);
      const share = (list, ok) => ({ ok: list.filter(ok).length, n: list.length });
      const add = (key) => games.reduce((o, g) => { for (const k in g[key]) o[k] = (o[k] || 0) + g[key][k]; return o; }, {});
      const phases = {};
      games.forEach((g) => Object.entries(g.phases).forEach(([k, v]) => { const p = (phases[k] = phases[k] || { n: 0, bad: 0 }); p.n += v.n; p.bad += v.bad; }));
      return {
        n: games.length,
        acc: games.length ? Math.round(games.reduce((t, g) => t + g.acc, 0) / games.length) : 0,
        convert: share(over.filter((g) => g.had), (g) => g.res === 1),
        resist: share(over.filter((g) => g.low), (g) => g.res > 0),
        punish: { ok: 0, n: 0, ...add("punish") },
        tags: Object.entries(add("tags")).sort((a, b) => b[1] - a[1]),
        weak: (Object.entries(phases).filter(([, v]) => v.n >= 10 && v.bad).sort(([, a], [, b]) => b.bad / b.n - a.bad / a.n)[0] || [null])[0],
      };
    },

    // ---------- level test ----------
    GAMES: 5, MOVES: 30, // after 30 moves of the player the engine decides the game, so the test stays short
    START: { nunca: 100, basico: 250, casual: 600, serio: 1000 },
    newTest: (exp) => ({ r: T.START[exp] || 250, games: [], end: 0 }),
    testBot: (t) => machine(t.r),
    // big steps first, smaller ones as the estimate settles
    scoreTest(t, bot, s) {
      const k = [440, 340, 250, 180, 130][t.games.length], e = 1 / (1 + Math.pow(10, (bot.r - t.r) / 400));
      const games = [...t.games, { b: bot.id, s }];
      return { r: Math.min(1700, Math.max(50, Math.round(t.r + k * (s - e)))), games, end: games.length === T.GAMES ? Date.now() : 0 };
    },
    verdict: (cp) => (cp >= 200 ? 1 : cp <= -200 ? 0 : .5),
    stageFor: (r) => (r < 500 ? 0 : r < 900 ? 1 : r < 1300 ? 2 : 3),

    // ---------- goal of an endgame: null = still playing, else true or false ----------
    goalResult(goal, game, human, moves) {
      const last = game.history({ verbose: true }).slice(-1)[0], mated = game.in_checkmate();
      if (mated) return game.turn() !== human;
      if (goal.type === "draw") return game.in_draw() || game.in_stalemate() ? true : last && last.color !== human && last.promotion ? false : moves >= goal.n ? true : null;
      if (game.game_over()) return false;
      if (goal.type === "promo" && last && last.color !== human) { // the new queen must survive the reply
        const own = Object.values(MC.pieceMap(game.fen())).filter((p) => p.color === human);
        if (own.some((p) => p.type === "q")) return true;
        if (!own.some((p) => p.type === "p")) return false;
      }
      const up = ["material", "castle"].includes(goal.type) && last && last.color !== human ? points(game.fen(), human) - points(goal.fen, human) : null; // counted only after the reply
      if (goal.type === "castle" && up !== null && up > -2 && game.history({ verbose: true }).some((m) => m.color === human && /[kq]/.test(m.flags))) return true;
      if (goal.type === "material" && moves >= goal.n) return up === null ? null : up >= goal.win;
      return moves >= goal.n ? false : null;
    },
    goalText: (g) => ({ mate: `Dê xeque-mate em até ${g.n} lances.`, promo: `Promova o peão em até ${g.n} lances, sem perder a dama.`, draw: `Não perca: segure o empate por ${g.n} lances.`,
      material: `Jogue ${g.n} lances e termine com pelo menos ${g.win} pontos a mais do que agora. Dar mate também vale.`, castle: `Roque em até ${g.n} lances, sem perder peças no caminho.` })[g.type],
  };
  MC.coach = T;
})(window.MC);
