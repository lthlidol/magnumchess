"use strict";
// Magno explains: what was going on, why each move works, why the player's move did not, and what to take to the next game.
// Everything about the board is computed from the position, so the text always matches it. No screen code here.
// A block is {h: title, p: [paragraphs]} or {h: title, ol: [one line for each move]}.
(function (MC) {
  const T = MC.coach, D = MC.drills, V = { ...MC.VALUE, k: 0 }, NAME = T.NAME;
  const list = (a) => new Intl.ListFormat("pt-BR").format(a);
  const cap = (t) => (/^[a-h][1-8x]/.test(t) ? t : t[0].toUpperCase() + t.slice(1)); // a move or a square stays as it is written
  const low = (t) => (/^[KQRBN][a-h1-8x]|^O-O|^[A-Z]{2}/.test(t) ? t : t[0].toLowerCase() + t.slice(1));
  const dot = (t) => (/[.!?]$/.test(t) ? t : t + ".");
  const at = (s) => [MC.FILES.indexOf(s[0]), +s[1] - 1];
  const foe = (c) => (c === "w" ? "b" : "w");
  const side = (c) => (c === "w" ? "as brancas" : "as pretas");
  const of = (c) => (c === "w" ? "das brancas" : "das pretas");
  const points = (n) => `${n} ${n === 1 ? "ponto" : "pontos"}`;
  const piece = (map, s) => `${NAME[map[s].type]} em ${s}`;
  const uci = (m) => m.from + m.to + (m.promotion || "");
  const isSan = (t) => /^([KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](=[QRBN])?|O-O(-O)?)[+#]?$/.test(t);
  const kingOf = (map, c) => Object.keys(map).find((s) => map[s].type === "k" && map[s].color === c);
  const hits = (map, s, c) => MC.attackers(map, ...at(s), c).map((a) => MC.FILES[a.f] + (a.r + 1));
  const material = (map, c) => Object.values(map).reduce((n, p) => n + (p.color === c ? V[p.type] : -V[p.type]), 0);

  // the squares around a king: taken by its own pieces, watched by the other side, or free
  function around(map, king) {
    const me = map[king].color, [f, r] = at(king), open = { ...map }, out = { own: [], hit: [], free: [] };
    delete open[king]; // a line goes on through the square the king leaves
    for (let df = -1; df < 2; df++) for (let dr = -1; dr < 2; dr++) {
      const x = f + df, y = r + dr, s = MC.FILES[x] + (y + 1);
      if ((!df && !dr) || x < 0 || x > 7 || y < 0 || y > 7) continue;
      if (map[s] && map[s].color === me) out.own.push(s);
      else if (hits(open, s, foe(me)).length) out.hit.push(s);
      else out.free.push(s);
    }
    return { ...out, open };
  }

  // why a mate is a mate: who gives it, what closes each way out, and why nobody helps
  function mate(g) {
    const map = MC.pieceMap(g.fen()), lost = g.turn(), king = kingOf(map, lost), by = hits(map, king, foe(lost)), a = around(map, king), out = [];
    out.push(by.length > 1 ? `Por que é mate: ${list(by.map((s) => piece(map, s)))} dão xeque ao mesmo tempo. Contra dois xeques, só o rei poderia sair.` : `Por que é mate: ${piece(map, by[0])} dá o xeque.`);
    const ways = [], left = new Set(a.hit);
    if (a.own.length) ways.push(a.own.length === 1 ? `${a.own[0]} está ocupada por uma peça dele mesmo` : `${list(a.own)} estão ocupadas por peças dele mesmo`);
    while (left.size) { // the piece that closes the most squares first
      const watch = {};
      left.forEach((s) => hits(a.open, s, foe(lost)).forEach((p) => (watch[p] = [...(watch[p] || []), s])));
      const [p, s] = Object.entries(watch).sort((x, y) => y[1].length - x[1].length)[0];
      ways.push(`${piece(map, p)} vigia ${list(s)}`);
      s.forEach((x) => left.delete(x));
    }
    out.push(`O rei em ${king} não tem casa: ${ways.join("; ")}.`);
    if (by.length === 1) {
      const [f, r] = at(king), [x, y] = at(by[0]), near = Math.max(Math.abs(f - x), Math.abs(r - y)) === 1, back = hits(a.open, by[0], foe(lost)), n = NAME[map[by[0]].type];
      out.push(near && back.length ? `Ele também não pode tomar ${n}, porque ${piece(map, back[0])} ${n[0] === "a" ? "a" : "o"} defende.` : `Nenhuma peça ${of(lost)} consegue capturar ${n}${near || map[by[0]].type === "n" ? "" : " nem entrar na frente"}.`);
    }
    return out;
  }

  // the best capture of the side to move, counting the whole exchange on that square
  function loot(g) {
    return g.moves({ verbose: true }).filter((m) => m.captured).map((m) => ({ m, n: V[m.captured] - (() => { g.move(m); const back = D.exchange(g, m.to); g.undo(); return back; })() })).sort((a, b) => b.n - a.n)[0];
  }
  const matesIn1 = (g) => g.moves().find((s) => s.endsWith("#"));
  // the same position with the other side to move, or null when that is not legal
  function pass(g) {
    if (g.in_check()) return null;
    const f = g.fen().split(" "), x = new Chess();
    f[1] = foe(f[1]); f[3] = "-";
    return x.load(f.join(" ")) ? x : null;
  }

  // what anyone can see before the first move. after = the answer is known, so the squares may be named
  function scene(fen, after) {
    const g = new Chess(fen), map = MC.pieceMap(fen), me = g.turn(), n = material(map, me), out = [], a = around(map, kingOf(map, foe(me)));
    const mine = MC.hangingSquares(fen).filter((h) => h.color === me && map[h.square].type !== "k").map((h) => h.square);
    out.push(`Você joga com ${side(me)}. ${n ? `Está com ${points(Math.abs(n))} a ${n > 0 ? "mais" : "menos"} no material.` : "O material está igual."}`);
    if (g.in_check()) out.push("O seu rei está em xeque. Só há três saídas: fugir, tapar o caminho ou capturar quem ataca.");
    else if (mine.length) out.push(after ? `Atenção ao que estava em perigo: ${list(mine.map((s) => piece(map, s)))}.` : `Cuidado: ${mine.length === 1 ? "há uma peça ou peão seu que pode ser capturado" : `há ${mine.length} peças ou peões seus que podem ser capturados`} com lucro. Ache antes de decidir.`);
    if (a.free.length < 2) out.push(`O rei ${of(foe(me))} ${a.free.length ? `só tem uma casa livre${after ? `, ${a.free[0]}` : ""}` : "não tem casa livre"}: um xeque ali pode ser forte.`);
    if (after) {
      const theirs = MC.hangingSquares(fen).filter((h) => h.color !== me && map[h.square].type !== "k").map((h) => h.square);
      if (theirs.length && theirs.length < 4) out.push(`Do outro lado, faltava defesa para ${list(theirs.map((s) => piece(map, s)))}.`);
      return out;
    }
    const all = g.moves({ verbose: true }), checks = all.filter((m) => /[+#]/.test(m.san)).length, takes = all.filter((m) => m.captured).length;
    if (!g.in_check()) out.push(checks || takes ? `Você tem ${[checks && `${checks} ${checks === 1 ? "xeque" : "xeques"}`, takes && `${takes} ${takes === 1 ? "captura" : "capturas"}`].filter(Boolean).join(" e ")} à disposição. Olhe cada um antes dos lances calmos, e imagine a resposta.` : "Não há xeque nem captura. O lance certo melhora uma peça, avança um peão ou impede um plano: compare onde cada peça ajuda mais.");
    else out.push(`Você tem ${all.length} ${all.length === 1 ? "lance legal" : "lances legais"}. Compare um por um.`);
    return out;
  }

  // reasons that MC.tellMove did not give; a king only "helps" when it goes forward
  const fresh = (t, m) => !/^(dá xeque|ataca (o|a) |promove|põe|disputa|abre um xeque)/.test(t) && !(m.piece === "k" && /ajudar$/.test(t) && (m.color === "w" ? m.to[1] <= m.from[1] : m.to[1] >= m.from[1]));
  // one move of the line, in words. who: "eu" (the player), "ele" (the reply) or "os dois" (a sequence by heart). more = the line goes on
  function step(g, san, who, more) {
    const before = new Chess(g.fen()), legal = before.moves(), m = g.move(san), out = [];
    if (!m) return "";
    if (who !== "eu") {
      if (legal.length === 1) out.push(`É o único lance d${side(m.color)}.`);
      else if (before.in_check()) out.push(`Havia ${legal.length} respostas ao xeque.`);
    }
    out.push(MC.tellMove(before, san));
    if (who !== "ele" && before.in_check() && !g.in_checkmate()) out.push(m.piece === "k" ? "O rei sai do xeque." : m.captured ? "Acaba com o xeque capturando quem atacava." : "Tapa o caminho do xeque.");
    if (m.captured && !g.in_checkmate()) {
      const back = g.moves({ verbose: true }).some((x) => x.to === m.to), gave = V[m.piece], got = V[m.captured];
      if (who !== "ele") out.push(!back ? "Ninguém consegue recapturar." : got > gave ? `Mesmo com a recaptura, vale: entram ${got}, saem ${gave}.` : got === gave ? "É uma troca de valores iguais." : more ? `Na conta fria sai caro, ${gave} por ${got}. O que paga vem nos próximos lances.` : "");
    } else if (who !== "ele" && !g.game_over()) {
      const again = pass(g), win = again && matesIn1(again), why = T.motives(before.fen(), uci(m)).filter((t) => fresh(t, m)).slice(0, 2).join(" e ");
      if (win) out.push(`Ameaça ${win}, mate.`);
      else if (why && !before.in_check()) out.push(who === "eu" ? `Com isso, você ${why}.` : `É um lance que ${why}.`);
    }
    return `${m.san}: ${out.filter(Boolean).join(" ")}`;
  }
  // every move of a line; the player has the first, the third...
  function moves(fen, sans, both) {
    const g = new Chess(fen);
    return { ol: sans.map((s, i) => step(g, s, both ? "os dois" : i % 2 ? "ele" : "eu", i < sans.length - 1)).filter(Boolean), g };
  }
  // what the player wins next, whatever the reply: the worst case over every legal reply
  function promise(g) {
    let least = 99, mates = true;
    const idle = pass(g), sure = idle && loot(idle);
    if (idle && !(sure && sure.n > 1) && !matesIn1(idle)) return []; // no threat even against a move that does nothing: spares the slow part
    for (const r of g.moves({ verbose: true })) {
      g.move(r);
      if (!matesIn1(g)) { const p = loot(g); mates = false; least = Math.min(least, (p ? p.n : 0) - (r.captured ? V[r.captured] : 0) - (r.promotion ? 8 : 0)); }
      g.undo();
      if (least < 2) return [];
    }
    return [mates ? "Qualquer que seja a resposta, você dá mate no lance seguinte." : `Qualquer que seja a resposta, no lance seguinte há uma captura que rende pelo menos ${points(least)}.`];
  }
  // where the line ends: the mate, the draw or the balance of the captures
  function end(fen, sans, g) {
    if (g.in_checkmate()) return mate(g);
    if (g.in_stalemate()) return [`${cap(side(g.turn()))} não estão em xeque e não têm lance legal. É afogamento: empate.`];
    if (g.insufficient_material()) return ["Não sobra material para dar mate. É empate."];
    const x = new Chess(fen), me = x.turn(), got = [], lost = [];
    let n = 0;
    sans.forEach((s) => { const m = x.move(s); if (m.captured) { (m.color === me ? got : lost).push(NAME[m.captured]); n += m.color === me ? V[m.captured] : -V[m.captured]; } if (m.promotion) n += (m.color === me ? 1 : -1) * (V[m.promotion] - 1); });
    const last = g.turn() !== me && loot(g), risk = last && last.m.to === x.history({ verbose: true }).pop().to ? Math.max(0, last.n) : 0;
    const next = g.turn() !== me ? promise(g) : [];
    if (!got.length && !n) return next;
    if (risk) { // taking back may cost more than the piece
      g.move(last.m);
      const win = matesIn1(g);
      g.undo();
      if (win) return [`E se ${last.m.san}, tomando de volta? Você joga ${win}, mate. A recaptura não existe de verdade.`];
    }
    const count = `${got.length ? `Você capturou ${list(got)}` : "Você não capturou nada"}${lost.length ? ` e entregou ${list(lost)}` : ""}.`;
    n -= risk;
    const map = MC.pieceMap(g.fen()), to = x.history({ verbose: true }).pop(), prize = T.targets(map, to.to, me).filter((s) => map[s].type !== "k" && V[map[s].type] > V[map[to.to].type]).map((s) => piece(map, s))[0];
    return [...next, `Conta final: ${count.replace("Você", "você")} ${n > 0 ? `Saldo de ${points(n)} a seu favor${risk ? ", já contando a recaptura" : ""}.` : n < 0 ? `Você investiu ${points(-n)}. É um sacrifício: vale pelo que o último lance prepara${prize ? `, porque ele ataca ${prize}` : ""}.` : "O material fica igual."}`];
  }

  // Why a move does not work, by what the board shows: {why, ask}. ask leads to the right move without telling it
  function wrong(fen, san, want) {
    const g = new Chess(fen), m = g.move(san), h = new Chess(fen), w = want && h.move(want), ask = w ? T.question(fen, uci(w)) : "";
    if (!m) return { why: "", ask };
    if (g.in_stalemate()) return { why: `${m.san} deixa o adversário sem lance e sem xeque. É afogamento: a partida empata.`, ask };
    const bad = matesIn1(g), prey = loot(g), got = m.captured ? V[m.captured] : 0, map = MC.pieceMap(g.fen()), out = g.moves({ verbose: true });
    let why;
    if (bad) why = `Depois de ${m.san}, o adversário joga ${bad} e dá mate.`;
    else if (prey && prey.n - got >= 1) why = `Depois de ${m.san}, o adversário joga ${prey.m.san} e captura ${prey.m.to === m.to ? `justamente ${NAME[map[m.to].type]} que você moveu` : NAME[prey.m.captured]}. Você perde ${points(prey.n - got)}.`;
    else if (w && h.in_checkmate()) {
      const run = out.find((x) => x.piece === "k"), eat = out.find((x) => x.captured);
      why = !g.in_check() ? `${m.san} não dá xeque, e aqui existe mate. O adversário ganha um lance de folga.` : run ? `${m.san} dá xeque, mas o rei ainda foge com ${run.san}.` : eat ? `${m.san} dá xeque, mas o adversário resolve com ${eat.san}.` : `${m.san} dá xeque, mas o adversário tapa o caminho com ${out[0].san}.`;
    } else if (g.in_check()) why = `${m.san} dá xeque, mas o adversário responde ${out[0].san} e o melhor momento passa. Xeque só vale quando a resposta ajuda você.`;
    else if (got && prey && prey.m.to === m.to && got === V[m.piece]) why = `${m.san} só troca peças de mesmo valor. A posição permite mais.`;
    else if (got) why = `${m.san} ganha ${NAME[m.captured]}, mas deixa passar algo melhor.`;
    else if (w && (h.in_check() || w.captured)) why = `${m.san} não obriga nada: o adversário escolhe entre ${out.length} respostas. Aqui existe um lance que não dá essa liberdade.`;
    else { const good = T.idea(fen, uci(m)); why = good ? `${m.san} tem uma ideia, porque ${good}. Só que não é o que a posição mais pede.` : `${m.san} não cria ameaça nem resolve o que a posição pede. Compare onde cada peça fica depois de cada lance.`; }
    return { why, ask };
  }

  // ---------- advice for the next game, when the exercise has no concept of its own ----------
  const TIPS = {
    mateIn1: "Antes de qualquer lance, teste todos os seus xeques. Para cada um, pergunte: ele foge, captura ou tapa? Se as três respostas forem não, acabou.",
    mateIn2: "Procure primeiro o xeque que deixa uma única resposta. Com a resposta forçada, o segundo lance fica fácil de ver.",
    mateIn3: "Escreva a linha na cabeça: xeque, única resposta, xeque. Se em algum ponto ele tiver duas saídas, confira as duas.",
    hangingPiece: "A cada lance do adversário, pergunte: o que essa peça deixou de defender? É assim que se acham peças de graça.",
    fork: "Procure duas peças dele a um salto de cavalo ou na mira de uma só peça sua. Se uma delas for o rei, a outra cai.",
    pin: "Viu duas peças dele na mesma linha, com a mais valiosa atrás? Ponha torre, bispo ou dama nessa linha. Depois ataque de novo a peça presa.",
    skewer: "Rei ou dama na frente de outra peça, na mesma linha: dê o xeque ou ataque. A da frente sai e você toma a de trás.",
    discoveredAttack: "Quando uma peça sua está na frente de uma torre, bispo ou dama sua, ela é uma mola. Escolha para ela o salto que faz mais estrago.",
    discoveredCheck: "No xeque descoberto, a peça que sai joga de graça: ele precisa cuidar do rei. Mande-a capturar o que houver de mais valioso.",
    deflection: "Ache a peça que segura tudo e ofereça a ela algo que não dá para recusar. Quando ela sair, o que ela guardava cai.",
    attraction: "Pense ao contrário: em que casa o rei ou a dama dele cairia num golpe? Entregue algo para levá-los até lá.",
    sacrifice: "Antes de entregar material, veja a linha até o fim: cada resposta dele precisa ser forçada, e o último lance precisa pagar a conta.",
    trappedPiece: "Conte as casas de fuga da peça dele. Se forem zero ou uma, não tenha pressa de capturar: tire a última casa e ataque.",
    backRankMate: "Olhe a última fileira: rei preso atrás dos próprios peões e pouca defesa pedem torre ou dama lá. E abra uma janela para o seu rei.",
    promotion: "Com um peão perto do fim, conte os lances dele contra os do rei adversário. Se faltar um, dê um xeque que ganhe tempo.",
    defensiveMove: "Primeiro diga qual é a ameaça. Depois compare: capturar quem ameaça, tapar, fugir ou responder com ameaça maior.",
    quietMove: "Quando nenhum xeque funciona, procure o lance calmo que tira a última saída dele. Ele joga e o golpe continua lá.",
    zugzwang: "Em finais, pergunte: se fosse a vez dele, o que ele estragaria? Às vezes basta passar a vez para ele.",
    pawnEndgame: "Em final de peões, o rei vai na frente. Conte casa por casa e confira quem fica com a oposição.",
    rookEndgame: "Torre atrás do peão passado, seu ou dele. E prefira a torre ativa a um peão a mais com a torre presa.",
    // steps of a complete position
    visao: "Em cada posição nova, faça a ronda: quais peças não têm defesa, das duas cores? Dez segundos bastam.",
    padroes: "Dê nome ao que vê: garfo, cravada, espeto, descoberto. Com o nome vem o lance.",
    decisao: "Escolha sempre entre dois ou três candidatos, e descarte pela pior resposta de cada um.",
    calculo: "Calcule até a posição se acalmar: sem xeque, sem captura e sem ameaça no ar. Só ali se avalia.",
    avaliacao: "No fim da linha, conte o que saiu de cada lado. Se a conta não fecha, volte e escolha outro candidato.",
  };
  const tip = (themes) => { const all = (themes || []).filter((t) => TIPS[t]), k = all.find((t) => /^mateIn/.test(t)) || all[0]; return k && TIPS[k]; }; // a mate comes before the way it was reached
  // The advice of a concept changes from one exercise to the next, so that nine exercises do not end with the same sentence
  function advice(x) {
    if (x.tip) return x.tip;
    const c = x.concept;
    if (!c || !c.how) return tip(x.puzzle ? x.puzzle.themes : x.comps) || "Repita a pergunta de sempre: o que o último lance dele mudou, e o que está sem defesa agora?";
    const all = [c.how, `O erro comum é este: ${low(c.mistakes)}`, ...(c.steps && c.steps.length ? [order(c)] : [])], i = c.path ? c.path.indexOf(x) : 0;
    return `${c.name}. ${dot(all[(i < 0 ? 0 : i) % all.length])}`;
  }

  const order = (c) => `Siga a ordem: ${c.steps.map((t) => low(t).replace(/\.$/, "")).join("; ")}.`;
  // the same sentence before every question stops being read
  const turn = (x, all) => all[(x.concept && x.concept.path ? Math.max(0, x.concept.path.indexOf(x)) : x.id ? x.id.length : 0) % all.length];

  // does a hint carry the answer? half of its longer words is too much
  function leaks(text, answer) {
    const words = MC.plain(answer).match(/[a-z0-9]{4,}/g) || [], t = MC.plain(text);
    return MC.plain(answer).length < 4 ? t.includes(MC.plain(answer)) : words.filter((w) => t.includes(w.slice(0, 6))).length * 2 >= Math.max(1, words.length);
  }
  const GENERIC = /Solução: |^Linha: /; // written by tools/treino.js from the same moves told here
  // questions whose options are moves: the best one, the one to avoid, or the threat of the other side. In the others the move is only a name
  const BEST = /candidatos|^(Brancas|Pretas) jogam\. Capturar com qual/, AVOID = /vitória fora|perde a partida/, THREAT = /Se elas não fizerem nada/;
  const start = (x) => MC.library.game(x.start).fen();

  // the situation as one question. Only the count of checks and captures would be read once and never again
  function ask(p) {
    const n = p.join().length, line = p.length > 1 ? p[1 + (n % (p.length - 1))] : p[0], has = /^Você tem (.+) à disposição/.exec(line);
    if (!has) return line;
    const one = !/ e |s$/.test(has[1]), what = `Você tem ${has[1]}.`;
    return one ? `${what} O que ele responde se você jogar isso agora?` : [`${what} Qual deles ele não pode ignorar?`, `${what} Qual cria duas ameaças de uma vez?`, `${what} Imagine a resposta dele a cada um, antes de mover.`, `Qual peça dele está com menos defesa? ${what}`][n % 4];
  }

  const E = {
    TIPS, wrong, mate, leaks, advice,
    // the one thing Magno says now, from a whole explanation, and the name of the rest. null = every part matters the same
    lead(list) {
      const first = list[0], last = list[list.length - 1], one = (p) => p && p.length;
      if (list.length > 1) return last.h === "Na sua partida" && one(last.p) ? { text: last.p[0], more: "Por que funciona, lance a lance" } : null;
      if (!one(first.p)) return null;
      if (first.h === "A situação") return { text: ask(first.p), more: first.p.length > 1 ? "Olhar a posição comigo" : "" };
      if (first.h === "Por onde começar") return { text: first.p[0], more: first.p.length > 1 ? "Mais uma ajuda, sem a resposta" : "" };
      return { text: first.p.join(" "), more: "" };
    },
    // before the answer: the situation and where to begin. known = the player already knows the topic
    before(x, known) {
      if (x.kind === "stars") return [{ h: "Por onde começar", p: ["Aqui só a sua peça anda, e não há adversário. Siga cada linha com os olhos e veja onde ela para.", dot(x.concept.def)] }];
      const c = known && x.concept, p = [];
      if (x.kind === "move" && !x.idea) return [{ h: "A situação", p: scene(start(x)) }];
      const answer = MC.library.answer(x), help = c ? [c.why, c.steps && c.steps.length ? order(c) : "", c.def].find((t) => t && !leaks(t, answer)) : "";
      if (x.kind === "square") p.push(turn(x, ["Antes de clicar, passe por todas as peças do lado que a pergunta cita. A primeira que parece certa nem sempre é.", "Leia a pergunta de novo e diga em voz baixa o que está procurando. Só depois olhe o tabuleiro.", "Vá coluna por coluna, da esquerda para a direita. Quem procura em ordem não pula casa."]));
      else if (x.line) p.push(turn(x, ["Não decore só a ordem: para cada lance, diga o que ele faz. Quem sabe o motivo lembra do lance.", "Antes de cada lance, pergunte o que o lance anterior ameaçou ou deixou. O próximo responde a isso."]));
      else if (x.options.every(isSan) && !x.idea) p.push("Imagine cada lance já feito no tabuleiro. Depois pergunte: qual é a pior resposta que ele permite?");
      else if (x.start.includes("/") && !x.idea) p.push(turn(x, ["Olhe primeiro o tabuleiro e responda com as suas palavras. Só então procure a opção que combina.", "Conte no tabuleiro, peça por peça, dos dois lados. Contar evita a resposta de memória."]));
      else p.push(turn(x, ["Responda com as suas palavras antes de ler as opções. Assim a opção bem escrita não engana você.", "Corte primeiro a opção que com certeza está errada. Entre duas, a escolha é outra.", "Lembre de uma posição em que isso aconteceu. A resposta costuma estar nela."]));
      if (help) p.push(dot(help));
      return [{ h: "Por onde começar", p }];
    },
    // after a miss, with the exercise still open: nothing here tells the answer
    miss(x, fen, given, want) {
      if (x.kind === "square") return [{ h: `Por que não ${given}`, p: [square(fen, given), "Releia a pergunta e compare com as outras casas."] }];
      if (isSan(given) && (x.kind === "move" || BEST.test(x.ask))) {
        const w = wrong(fen, given, want);
        if (w.why) return [{ h: `Por que não ${given}`, p: [w.why, w.ask].filter(Boolean) }];
      }
      if (x.line) { const g = new Chess(fen), m = g.move(want), why = T.idea(fen, uci(m)); return [{ h: "O que procurar", p: [`O lance que falta é d${NAME[m.piece]}.${why ? ` Ele ${why}.` : ""}`] }]; }
      const c = x.concept, answer = MC.library.answer(x), help = c ? [c.def, c.why, c.how].find((t) => t && !leaks(t, answer)) : "";
      return [{ h: "Pense de novo", p: [help ? `Teste cada opção contra esta ideia. ${dot(help)}` : "Essa opção não bate com o tabuleiro. Confira de novo, contando peça por peça."] }];
    },
    // the whole explanation. o = {played: moves made on the board, missed: a wrong move, fen: where it was tried, want: the right move there}
    after(x, o = {}) {
      if (x.kind === "stars") {
        const way = MC.library.route(x.start, x.stars);
        return [{ h: "Por que funciona", p: [dot(x.why)] }, { h: "O caminho mais curto", p: [`${way.length === 1 ? "Um lance" : way.length + " lances"}: ${way.map((m) => m.to).join(", ")}.`] }, { h: "Na sua partida", p: [dot(x.use)] }];
      }
      const fen = start(x), out = [], said = (x.why || "").replace(/^Sequência: [^.]*\. ?/, ""), why = said && !GENERIC.test(said) ? [dot(said)] : [];
      if (x.kind === "move") {
        const sans = o.played && o.played.length ? o.played : [x.accept[0], ...(x.then || [])], { ol, g } = moves(fen, sans);
        out.push({ h: "O que estava acontecendo", p: scene(fen, true) }, { h: "Por que funciona", p: why, ol }, { h: "Onde isso termina", p: end(fen, sans, g) });
      } else if (x.line) out.push({ h: "A ideia da sequência", p: why, ol: moves(fen, x.line, true).ol });
      else {
        const p = [...new Set([dot(cap(MC.library.answer(x))), ...why])], term = MC.GLOSSARY[{ "Peça sem defesa": "Peça pendurada" }[MC.library.answer(x)] || MC.library.answer(x)], right = x.kind === "choice" && x.options[x.right], g = new Chess(fen);
        if (x.kind === "square") p.push(...x.squares.slice(0, 2).map((s) => square(fen, s)));
        if (term && !x.concept) p.push(term);
        if (x.step && x.kind === "choice") out.push({ h: "O que estava no tabuleiro", p: scene(fen, true) });
        out.push({ h: "A resposta", p });
        if (right && AVOID.test(x.ask) && isSan(right)) out.push({ h: "O que ele estraga", p: [wrong(fen, right).why] });
        const from = right && isSan(right) && (BEST.test(x.ask) ? g : THREAT.test(x.ask) && pass(g));
        if (from) { const f = from.fen(), l = moves(f, [right]); out.push({ h: from === g ? "Por que funciona" : "Por que essa ameaça é forte", ol: l.ol, p: end(f, [right], l.g) }); }
        if (x.concept && x.concept.def) out.push({ h: "A ideia", p: [dot(x.concept.def), dot(x.concept.why)] });
      }
      if (o.missed && isSan(o.missed) && (x.kind === "move" || BEST.test(x.ask))) { const w = wrong(o.fen || fen, o.missed, o.want || (x.kind === "move" ? x.accept[0] : x.options[x.right])); if (w.why) out.push({ h: `Por que não ${o.missed}`, p: [w.why] }); }
      out.push({ h: "Na sua partida", p: [advice(x)] });
      return out.filter((b) => (b.p && b.p.length) || (b.ol && b.ol.length));
    },
    // a puzzle {fen, solution, themes}, in any screen
    puzzle: (p, o) => E.after(E.asExercise(p), o),
    asExercise(p) {
      const g = new Chess(p.fen), sans = p.solution.map((u) => g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" }).san);
      return { kind: "move", start: p.fen, accept: [sans[0]], then: sans.slice(1), puzzle: p };
    },
    // a step of a lesson: reading steps carry their own note
    lesson: (l, s) => (s.ok ? E.before({ kind: "move", start: s.fen }) : [{ h: "O que ver no tabuleiro", p: [s.see] }]),
    lessonDone: (l, s, o) => E.after({ kind: "move", start: s.fen, accept: s.ok, why: s.win, tip: l.use }, o),
  };
  // "is the piece safe there?" {fen, uci, safe, net}: the exchange, capture by capture
  E.safety = (q) => {
    const san = MC.sanOf(q.fen, q.uci), to = q.uci.slice(2, 4), g = new Chess(q.fen), first = g.move(san), line = [], back = V[first.captured] || 0;
    for (;;) {
      const m = g.moves({ verbose: true }).filter((x) => x.to === to && x.captured).sort((a, b) => V[a.piece] - V[b.piece])[0];
      if (!m) break;
      const before = new Chess(g.fen());
      if (V[m.captured] < (g.move(m), D.exchange(g, to))) { g.undo(); break; } // this side stops here
      line.push(`${m.san}: ${MC.tellMove(before, m.san)}`);
    }
    return [{ h: `${san}: ${q.safe ? "era seguro" : "perdia material"}`, p: [`${back ? `O lance captura ${NAME[first.captured]} (${points(back)}). ` : ""}${line.length ? `Depois, em ${to}, as trocas seguem assim:` : `Ninguém ganha nada capturando em ${to}.`}`], ol: line },
      { h: "A conta", p: [q.net > 0 ? `Você ganha ${points(q.net)}.` : q.net < 0 ? `Você perde ${points(-q.net)}.` : "Sai o mesmo dos dois lados. A peça fica segura."] }];
  };
  // what stands on a square and who looks at it
  function square(fen, s) {
    const map = MC.pieceMap(fen), p = map[s], w = hits(map, s, "w").length, b = hits(map, s, "b").length, n = (k) => (!k ? "nenhuma vez" : k === 1 ? "1 vez" : `${k} vezes`);
    if (!p) return w + b ? `${s} está vazia. As brancas a controlam ${n(w)}, as pretas ${n(b)}.` : `${s} está vazia, e nenhuma peça a controla.`;
    if (p.type === "k") return `Em ${s} está o rei ${of(p.color)}.`;
    const [att, def] = p.color === "w" ? [b, w] : [w, b], o = NAME[p.type][0];
    return `Em ${s} está ${NAME[p.type]} ${of(p.color)}: atacad${o} ${n(att)} e defendid${o} ${n(def)}.`;
  }
  MC.explain = E;
})(window.MC);
