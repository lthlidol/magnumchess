"use strict";
// The ten Torres: five opponents in a drawn order and a boss with a rule of its own. Score, cards, coins, shop and degrees. No screen code here.
// Points = (piece + bonus) x multiplier, an idea that comes from CHECKMUNCH; cards that combine come from Balatro. A card only counts when the move leaves nothing loose.
(function (MC) {
  const OLD = MC.towerOld, C = MC.coach, X = MC.towerExtra, B = MC.towerBook;
  const POINTS = { p: 10, n: 30, b: 30, r: 50, q: 90, k: 0 }, NAME = { p: "Peão", n: "Cavalo", b: "Bispo", r: "Torre", q: "Dama", k: "Rei" };
  const FLOORS = 6, STEP = 3, SLOTS = 5, ITEMS = 2; // STEP: sound moves in a row for each step of the multiplier
  const CENTRE = ["d4", "e4", "d5", "e5"], START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

  // ---------- opponents ----------
  // `how` is shown only after a defeat: before the fight there is just a joke, so nobody plans the win in advance. Weights: see taste in coach.js
  const who = (id, name, bio, how, likes, rule = null) => ({ id, name, bio, how, likes, rule });
  const TOWERS = {
    classica: { name: "Torre Clássica", theme: "Princípios", concept: "principios", text: "Os princípios do jogo, do começo ao fim.", bots: [
      who("pingo", "Pingo", "Achou o tabuleiro bonito e sentou.", "joga sem plano e captura o que aparece", { captura: 120 }),
      who("trote", "Trote", "Perdeu a ferradura e o horário. A pose, nunca.", "move os cavalos demais e atrasa as outras peças", { n: 90 }),
      who("bento", "Bento", "Diz que joga há trinta anos. Não diz como.", "troca peças quando fica em dúvida", { troca: 120, centro: 30 }),
      who("regua", "Régua", "Alinha as peças antes de começar. E durante. E depois.", "desenvolve tudo, roca cedo e evita riscos", { roque: 180, n: 25, b: 25, oferta: -120, q: -40 }),
      who("sombra", "Sombra", "Ninguém se lembra de ter convidado.", "espera em silêncio e pune a primeira peça solta", { calmo: 50, solta: 80 }),
      who("muralha", "Muralha", "Tentaram puxar conversa. Ela ganhou a conversa.", "joga fechado e espera o erro", { calmo: 40, p: 25, oferta: -80 },
        { name: "Fundo embaralhado", text: "A primeira fileira começa em outra ordem, igual para os dois, e ninguém roca.", kind: "embaralhado" }),
    ] },
    tatica: { name: "Torre da Tática", theme: "Golpes", concept: "sinais-tatica", text: "Cada adversário esconde um golpe. A partida já começa no meio da ação.", bots: [
      who("zuca", "Zuca", "Pediu o cardápio e perguntou se as peças estavam incluídas.", "troca tudo o que puder", { captura: 120, troca: 60 },
        { concept: "peca-indefesa", human: "w", fen: "r1bqkbnr/pppp1ppp/2n5/8/3pP3/5N2/PPP2PPP/RNBQKB1R w KQkq - 0 4" }),
      who("tridente", "Tridente", "Nunca escolhe o almoço. Pede dois.", "procura garfos", { garfo: 200, xeque: 30 },
        { concept: "garfo", human: "b", fen: "r1bqkb1r/pppp1ppp/2n2n2/4p1N1/2B1P3/8/PPPP1PPP/RNBQK2R b KQkq - 5 4" }),
      who("agulha", "Agulha", "Costura para fora. Ninguém encomendou.", "procura cravadas", { cravada: 180 },
        { concept: "cravada-absoluta", human: "w", fen: "rnbqk1nr/ppp2ppp/4p3/3p4/1b1PP3/2N5/PPP2PPP/R1BQKBNR w KQkq - 2 4" }),
      who("brasa", "Brasa", "Sempre sabe onde é o churrasco.", "procura espetos", { espeto: 170, cravada: 60 },
        { concept: "espeto", human: "b", fen: "r1bqkb1r/pppp1ppp/2n2n2/8/4P3/4Q3/PPP2PPP/RNB1KBNR w KQkq - 3 5" }),
      who("cortina", "Cortina", "Jura que não tem nada ali atrás. Ninguém tinha perguntado.", "prepara ataques descobertos", { descoberto: 150 },
        { concept: "ataque-descoberto", human: "w", fen: "rnbqkb1r/pppp1ppp/8/4N3/4n3/8/PPPP1PPP/RNBQKB1R w KQkq - 0 4" }),
      who("tormenta", "Tormenta", "O guarda-chuva não vai ajudar.", "abre linhas contra o rei e aceita sacrificar", { rei: 40, xeque: 40, oferta: 60, captura: 20 },
        { name: "Relâmpago", text: "Três minutos para cada lado, com dois segundos por lance.", kind: "relampago", concept: "ataque-rei", clock: [3, 2] }),
    ] },
    colina: { name: "Torre da Colina", theme: "Centro e rei ativo", concept: "centro", text: "Quem manda no meio do tabuleiro, inclusive com o rei.", bots: [
      who("estaca", "Estaca", "Chegou primeiro e não pretende sair.", "planta peões no centro e os defende até o fim", { p: 35, centro: 80 }),
      who("mirante", "Mirante", "Só aluga apartamento de frente.", "mira o centro de longe, com bispos e torres", { b: 60, r: 45, calmo: 20 }),
      who("cabrito", "Cabrito", "Nunca viu uma escada de que não gostasse.", "leva os cavalos para casas avançadas e protegidas", { n: 60, espaco: 60, oferta: -80 }),
      who("toco", "Toco", "Está ali desde antes do prédio.", "para uma peça na frente do seu peão e não sai mais", { n: 35, centro: 70, calmo: 40 }),
      who("bussola", "Bússola", "Todo caminho dela passa pelo meio.", "centraliza a dama e, sem damas, o rei", { q: 50, centro: 90, final: 60 }),
      who("colina", "Dona Colina", "Só quer um lugar com vista. O seu.", "troca cedo e marcha com o rei quando é seguro", { troca: 90, k: 50, centro: 60, final: 60 },
        { name: "Rei no centro", text: "Também vence quem levar o rei a d4, e4, d5 ou e5.", kind: "rei", concept: "rei-ativo" }),
    ] },
    sino: { name: "Torre do Sino", theme: "Ataque ao rei", concept: "ataque-rei", text: "Todos aqui olham para o mesmo lugar: o seu rei.", bots: [
      who("faisca", "Faísca", "Toma um café antes do café.", "ataca antes de terminar de se desenvolver", { rei: 70, espaco: 50, xeque: 50 }),
      who("martelo", "Martelo", "Para ele, tudo tem cara de prego.", "avança peões contra o seu roque", { p: 45, rei: 60, espaco: 30 }),
      who("vespa", "Vespa", "Entrou pela janela, e agora a reunião é dela.", "entra com a dama e dá xeques em sequência", { q: 70, xeque: 130 }),
      who("tunel", "Túnel", "Nunca usou a porta da frente.", "procura o mate na última fileira", { corredor: 180, r: 60, xeque: 30 }),
      who("oferta", "Oferta", "Trouxe presente. Guarde a nota fiscal.", "sacrifica peças para abrir o rei", { oferta: 110, rei: 40, xeque: 40 }),
      who("carrilhao", "Carrilhão", "Toca de hora em hora. E no meio também.", "prefere xeques seguros e esconde bem o próprio rei", { xeque: 160, roque: 120, oferta: -60 },
        { name: "Três xeques", text: "Também vence quem der o terceiro xeque da luta.", kind: "xeques", concept: "seguranca-rei" }),
    ] },
    nevoa: { name: "Torre da Névoa", theme: "Visão e peças soltas", concept: "peca-indefesa", text: "Aqui vence quem enxerga primeiro o que ficou sem defesa.", bots: [
      who("iris", "Íris", "Viu você chegar antes de você decidir vir.", "defende tudo e aproveita qualquer descuido", { solta: 90, oferta: -120 }),
      who("lanterna", "Lanterna", "Procura a chave onde tem luz.", "ataca sempre a peça com menos defesa", { solta: 150 }),
      who("morcego", "Morcego", "Dorme de cabeça para baixo e reclama do teto.", "ataca de longe, pelas diagonais compridas", { b: 90, solta: 40 }),
      who("arapuca", "Arapuca", "Deixou um queijo em cima da mesa. Só isso.", "oferece material que custa caro aceitar", { oferta: 80, solta: 40, calmo: 20 }),
      who("assombro", "Assombro", "Atravessa parede, mas prefere a porta.", "faz lances quietos que escondem uma ameaça", { calmo: 80, solta: 60 }),
      who("neblina", "Neblina", "Está logo ali. Ou não.", "ataca peças soltas", { solta: 110, captura: 30 },
        { name: "Névoa", text: "Você só vê as casas que as suas peças alcançam. O xeque é avisado.", kind: "nevoa", concept: "achar-ameaca", ease: 200 }),
    ] },
    formigueiro: { name: "Torre do Formigueiro", theme: "Peões", concept: "cadeia", text: "Peões, peões e mais peões. Eles não voltam, mas chegam.", bots: [
      who("broto", "Broto", "Está crescendo. Pergunte daqui a uma hora.", "cria um peão passado e empurra", { p: 60, espaco: 50, final: 40 }),
      who("tijolo", "Tijolo", "Sozinho não é nada. Nunca vem sozinho.", "monta cadeias de peões que se defendem", { p: 70, calmo: 25, oferta: -80 }),
      who("lagarta", "Lagarta", "Come uma folha por vez. Já foram três árvores.", "avança pela lateral e tira o seu espaço", { p: 60, espaco: 70, centro: -30 }),
      who("cupim", "Cupim", "Gostou muito da sua mesa.", "ataca a base da sua cadeia de peões", { p: 40, captura: 50, solta: 40 }),
      who("casulo", "Casulo", "Está ocupado virando outra coisa.", "fecha a posição e guarda tudo para promover", { calmo: 60, p: 40, troca: -60, final: 60 }),
      who("rainha", "Formiga-Rainha", "Trouxe a família. Toda.", "avança em bloco", { p: 60, espaco: 30 },
        { name: "Formigueiro", text: "Ela tem rei, dois cavalos e dezesseis peões. Você joga sem dama e sem torres.", kind: "formigueiro", concept: "ruptura", human: "b", fen: "1nb1kbn1/pppppppp/8/8/8/PPPPPPPP/PPPPPPPP/1N2K1N1 w - - 0 1" }),
    ] },
    poente: { name: "Torre do Poente", theme: "Finais", concept: "rei-ativo", text: "O tabuleiro esvazia, e cada passo do rei conta.", bots: [
      who("vela", "Vela", "Promete que só falta um pouquinho.", "troca as damas cedo e corre para o final", { troca: 120, final: 60 }),
      who("jabuti", "Jabuti", "Saiu antes de você. Vai chegar depois. Vai chegar.", "joga devagar e ativa o rei no final", { calmo: 60, final: 100 }),
      who("farol", "Farol", "Avisa do perigo e fica olhando.", "põe as torres em colunas abertas e na sétima fileira", { r: 80, espaco: 30 }),
      who("ancora", "Âncora", "Não vai a lugar nenhum, e você também não.", "bloqueia tudo e busca o empate", { calmo: 80, oferta: -120, espaco: -30 }),
      who("abaco", "Ábaco", "Sabe quanto falta. Não diz para quê.", "troca peças sempre que está na frente", { troca: 140, captura: 20 }),
      who("ampulheta", "Ampulheta", "Vira o tempo de cabeça para baixo. O seu.", "conta os passos e só corre quando chega antes", { p: 40, k: 20 },
        { name: "Corrida", text: "Só reis e peões. Também vence quem promover primeiro.", kind: "corrida", concept: "corrida-promocao", fen: "4k3/pppppppp/8/8/8/8/PPPPPPPP/4K3 w - - 0 1" }),
    ] },
    baile: { name: "Torre do Baile", theme: "A dama", concept: "dama-cedo", text: "A peça mais forte também é a que mais tem a perder.", bots: [
      who("mascara", "Máscara", "Já se apresentou com três nomes.", "sai cedo com a dama e muda de lado", { q: 90, espaco: 30 }),
      who("vitrola", "Vitrola", "Toca a mesma faixa até você sair.", "persegue a sua dama enquanto desenvolve", { cerca: 150, n: 25, b: 25 }),
      who("espelho", "Espelho", "Acha você muito bonito.", "mantém a posição quieta até você errar", { calmo: 60, troca: 40, solta: 40 }),
      who("candelabro", "Candelabro", "Ilumina a sala e pinga em todo mundo.", "alinha dama e bispo contra o roque", { q: 50, b: 50, rei: 60 }),
      who("luva", "Luva", "Não deixa digitais. Deixa bilhetes.", "oferece a troca de damas quando está melhor", { cerca: 80, troca: 100, q: 30 }),
      who("leque", "Madame Leque", "Já esqueceu o seu nome. A sua dama, não.", "protege a dama dela e cerca a sua", { cerca: 160, q: -20 },
        { name: "Caça à dama", text: "Também vence quem capturar primeiro a dama do outro.", kind: "dama", concept: "ataque-dama" }),
    ] },
    banquete: { name: "Torre do Banquete", theme: "Trocas e contagem", concept: "contagem", text: "Antes de cada captura, faça a conta: quem come por último?", bots: [
      who("migalha", "Migalha", "Fica com o que sobrar. Sempre sobra.", "recolhe peões e aceita ficar com as peças atrasadas", { captura: 90, solta: 40 }),
      who("pimenta", "Pimenta", "Disse que é fraquinha.", "entrega um peão para atacar primeiro", { oferta: 50, rei: 60, xeque: 50 }),
      who("queijo", "Queijo", "Tem mais buracos do que admite.", "joga ativo e deixa casas fracas para trás", { espaco: 80, p: 40 }),
      who("panela", "Panela", "Está fervendo há dois dias. É o ponto.", "mantém a tensão e não troca primeiro", { troca: -140, calmo: 50 }),
      who("cutelo", "Cutelo", "Corta a conversa pela metade.", "simplifica até sobrar quase nada", { troca: 160, captura: 40 }),
      who("glutao", "Dom Glutão", "Nunca deixou nada no prato. Nem no seu.", "oferece peças para abrir o seu rei", { oferta: 60, captura: 30 },
        { name: "Captura obrigatória", text: "Quem puder capturar tem de capturar; havendo mais de uma, escolhe qual. Depois de 40 lances, vence quem tiver mais peças.", kind: "captura", concept: "contagem", must: true, limit: 40 }),
    ] },
    coroa: { name: "Torre da Coroa", theme: "Tudo junto", concept: "escolher-plano", text: "Um pouco de cada torre, sem avisar qual.", bots: [
      who("arauto", "Arauto", "Anuncia a própria chegada duas vezes.", "ataca de frente e não esconde a intenção", { rei: 60, xeque: 60, captura: 30 }),
      who("estandarte", "Estandarte", "Só anda quando venta.", "ganha espaço e empurra você para trás", { espaco: 100, p: 30 }),
      who("escudeiro", "Escudeiro", "Carrega tudo e não reclama. Anota.", "defende bem e contra-ataca no seu primeiro excesso", { calmo: 40, solta: 90, roque: 100, oferta: -80 }),
      who("alquimista", "Alquimista", "Trocou a receita. Não contou para ninguém.", "busca trocas desiguais, como torre por bispo", { captura: 60, troca: -60, oferta: 40 }),
      who("carcereiro", "Carcereiro", "Perdeu a chave. A outra também.", "tira as casas das suas peças antes de atacar", { espaco: 60, calmo: 50, cerca: 40 }),
      who("monarca", "Monarca", "Sentou primeiro e perguntou depois de quem era a cadeira.", "muda de objetivo junto com a regra", { xeque: 60, k: 20, cerca: 60, centro: 30 },
        { name: "Rodízio", text: "A cada 10 lances muda a forma extra de vencer: rei no centro, três xeques, caça à dama.", kind: "rodizio", concept: "escolher-plano" }),
    ] },
  };
  const LIST = Object.keys(TOWERS);

  // ---------- extra ways of winning ----------
  const TURNS = ["rei", "xeques", "dama"], TURN = 20; // Rodízio: half-moves with each one
  const EXTRA = {
    rei: { name: "Rei no centro", end: "O rei chegou ao centro.", won: (m) => m.piece === "k" && CENTRE.includes(m.to) },
    xeques: { name: "Três xeques", end: "Terceiro xeque.", won: (m, checks) => /[+#]/.test(m.san) && checks >= 2 }, // checks given before this one
    dama: { name: "Caça à dama", end: "A dama caiu.", won: (m) => m.captured === "q" },
    corrida: { name: "Corrida", end: "O primeiro peão foi promovido.", won: (m) => !!m.promotion },
  };
  const kindAt = (rule, ply) => (rule.kind === "rodizio" ? TURNS[Math.floor(ply / TURN) % 3] : rule.kind);
  const checksOf = (rule, moves, color) => moves.slice(rule.kind === "rodizio" ? Math.floor(moves.length / TURN) * TURN : 0).filter((m) => m.color === color && /[+#]/.test(m.san)).length;
  const uci = (m) => m.from + m.to + (m.promotion || "");
  const worth = (fen, color) => Object.values(MC.pieceMap(fen)).reduce((t, p) => t + (p.color === color ? POINTS[p.type] : 0), 0);

  // ---------- cards ----------
  const IDEAS = { garfo: ["garfo", 25], cravada: ["cravada", 20], espeto: ["espeto", 25], descoberto: ["ataque descoberto", 25], corredor: ["corredor", 20], xeque: ["xeque", 5], roque: ["roque", 15], promocao: ["promoção", 50] };
  const card = (id, kind, price, name, text, more) => ({ id, kind, price, name, text, ...more });
  const study = (idea, title, concept) => card("est-" + idea, "estudo", 3, "Estudo: " + title, `Cada ${title} vale 15 pontos a mais por nível.`, { idea, concept });
  const CARDS = [
    card("cavalaria", "estilo", 5, "Cavalaria", "Captura com cavalo vale 30 pontos a mais."),
    card("estribo", "estilo", 7, "Estribo", "Lance de cavalo que pontua soma 2 ao multiplicador."),
    card("infantaria", "estilo", 5, "Infantaria", "Captura com peão vale 20 pontos a mais."),
    card("corrente", "estilo", 7, "Corrente", "Lance de peão que pontua soma 2 ao multiplicador."),
    card("sino", "estilo", 5, "Sino", "Xeque vale 20 pontos a mais."),
    card("balanca", "estilo", 5, "Balança", "Trocar peças de mesmo valor vale 20 pontos a mais."),
    card("ultimo", "estilo", 8, "Último ato", "No final da partida, o multiplicador dobra."),
    card("paciencia", "estilo", 7, "Paciência", "A cada 2 lances calmos guarda 1 de multiplicador, até 4. Solta na próxima captura ou xeque."),
    card("colecionador", "estilo", 6, "Colecionador", "Cada golpe da luta (garfo, cravada, espeto, descoberto) deixa 1 no multiplicador, até 5."),
    card("folego", "estilo", 6, "Fôlego", "A luta começa com o multiplicador em ×2."),
    card("maratona", "estilo", 8, "Maratona", "O multiplicador vai até ×8, em vez de ×5."),
    study("garfo", "garfo", "garfo"), study("cravada", "cravada", "cravada-absoluta"), study("espeto", "espeto", "espeto"),
    study("xeque", "xeque", "xeque"), study("roque", "roque", "roque"), study("promocao", "promoção", "promocao"),
    card("dourado", "reforco", 5, "Dourado", "As capturas da peça marcada valem o dobro."),
    card("escolta", "reforco", 5, "Escolta", "Se a peça marcada terminar viva uma luta vencida, 3 moedas a mais."),
    card("veterano", "reforco", 5, "Veterano", "Cada captura da peça marcada vale mais 5 pontos, para sempre."),
    card("exposto", "pacto", 0, "Rei exposto", "Você não pode rocar nas três próximas lutas, e elas começam em ×3.", { fights: 3 }),
    card("penhor", "pacto", 0, "Torre penhorada", "Você joga as três próximas lutas sem a torre da dama e recebe 10 moedas agora.", { fights: 3 }),
    card("promessa", "pacto", 0, "Promessa", "Vencer em até 35 lances dobra as moedas da luta. Passar disso gasta uma ficha, nunca a última. Vale até o fim da subida.", { fights: 1 }),
    card("volta", "ajuda", 4, "Voltar no tempo", "Desfaz um lance, uma vez."),
    card("olho", "ajuda", 4, "Olho do Magno", "Uma dica em duas partes, uma vez."),
    card("ficha", "ajuda", 4, "Ficha extra", "Na próxima derrota, ela é gasta no lugar de uma ficha."),
  ];
  const KINDS = { estilo: ["Estilo", 45], estudo: ["Estudo", 20], reforco: ["Reforço", 15], ajuda: ["Ajuda", 12], pacto: ["Pacto", 8], bencao: ["Bênção", 0] }; // name, how often it comes
  // pieces that a Reforço may mark: the first and the last of each kind along the rank
  const MARKS = { n0: "Cavalo da dama", n1: "Cavalo do rei", b0: "Bispo da dama", b1: "Bispo do rei", r0: "Torre da dama", r1: "Torre do rei", q0: "Dama" };

  // the same seed gives the same draw, on any computer: that is what the Subida da Semana needs, and reloading the page changes nothing
  function random(text) {
    let h = 2166136261;
    for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const shuffle = (list, rnd) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // ---------- numbers ----------
  const GOALS = [500, 650, 800, 1000, 1300, 1600], FORCE = [-200, -100, 0, 75, 150, 250]; // by floor: points to reach, strength next to the player's
  const GRADES = [
    { name: "I", text: "Regras básicas e 3 fichas." },
    { name: "II", text: "Adversários 100 pontos mais fortes e relógio de 10 minutos." },
    { name: "III", text: "Mais 100 pontos de força e só 2 fichas." },
    { name: "IV", text: "Mais 100 pontos de força e metas 25% maiores." },
    { name: "V", text: "Mais 100 pontos de força, 5 minutos e a regra do chefe já no andar 5." },
  ];
  const STRONG = 1400; // from this level a player may begin at the degree III, with every Torre open
  const MEDALS = [["Ouro", 1.5], ["Prata", 1], ["Bronze", .5]]; // share of the sum of the goals

  // chess with the pieces of the first rank in another order, the same for both sides; bishops on different colours, no castling
  function shuffled(rnd) {
    let a;
    do a = shuffle([..."rnbqkbnr"], rnd); while ((a.indexOf("b") + a.lastIndexOf("b")) % 2 === 0);
    const row = a.join("");
    return `${row}/pppppppp/8/8/8/8/PPPPPPPP/${row.toUpperCase()} w - - 0 1`;
  }
  // squares of the marked pieces at the start of a fight: {n0: "b1", ...}
  function homes(fen, color) {
    const map = MC.pieceMap(fen), out = {};
    for (const t of "nbrq") {
      const own = Object.keys(map).filter((s) => map[s].type === t && map[s].color === color).sort();
      if (own.length) { out[t + 0] = own[0]; if (own.length > 1 && t !== "q") out[t + 1] = own[own.length - 1]; }
    }
    return out;
  }

  const W = {
    ...X, CARDS, TOWERS, LIST, FICHAS: 3, FLOORS, SLOTS, ITEMS, GRADES, KINDS, MARKS, EXTRA, MEDALS, STRONG,
    card: (id, run) => (W.old(run) ? OLD.card(id) : [...CARDS, ...X.SAINTS].find((c) => c.id === id)),
    old: (run) => !!run && !run.v, // begun with the rules of tower-old.js
    of: (run) => (W.old(run) ? OLD.of(run) : run.tags ? { ...B, concept: B.lesson(run.tags[run.floor]), bots: B.bots(run.tags, W.known) } : TOWERS[run.at || run.t]), // at: the Torre behind the Subida da Semana. tags: the mistakes of the Torre do Caderno, one a floor
    known: (id) => LIST.flatMap((t) => TOWERS[t].bots).find((b) => b.id === id),
    size: (run) => (W.old(run) ? OLD.size(run.t) : run.tags ? run.tags.length : FLOORS),
    boss: (run) => run.floor === W.size(run) - 1,
    foe: (run) => W.of(run).bots[W.boss(run) ? W.size(run) - 1 : run.order[run.floor]],
    // place in GOALS and FORCE: floors won by retiring a mistake are at the bottom, as light as the first
    step: (run) => Math.max(0, run.floor - (W.size(run) - FLOORS)),

    // base = level of the player when the climb began, so that a free game in the middle of it changes nothing
    // deck: a key of DECKS. clauses: what the player accepted in the contract
    newRun(t, { base = C.level(MC.profile.get()), grade = 1, seed = String(Date.now()), at, deck = "livre", clauses = [] } = {}) {
      const d = X.DECKS[deck], fichas = W.tokens(grade, deck), less = clauses.includes("ficha") && fichas > 1;
      return { v: 2, t, ...(at ? { at } : {}), began: Date.now(), n: 0, grade, base, seed, order: shuffle([0, 1, 2, 3, 4], random(seed + "ordem")), floor: 0, fichas: fichas - (less ? 1 : 0), score: 0, coins: d.coins || 0,
        deck, clauses: clauses.filter((c) => c !== "ficha" || less), cards: [...(d.cards || [])], items: [], studies: { ...d.studies }, marks: {}, pacts: {}, vet: 0, foils: {}, boost: {}, bless: "", saints: null, box: null, offer: null, shop: null };
    },
    tokens: (grade, deck) => (grade >= 3 ? 2 : 3) + (W.kit({ deck }).fichas || 0), // before the contract
    // climbs begun before there were decks and contracts have neither
    kit: (run) => X.DECKS[run.deck] || X.DECKS.livre,
    signed: (run, id) => (run.clauses || []).includes(id),
    heat: (run) => X.CLAUSES.reduce((t, c) => t + (W.signed(run, c.id) ? c.w : 0), 0), // each point: 10% more score; each two, a coin in every win
    // Monday of the week: its climb is the same for everybody, except that the strength follows each player
    week(now = new Date()) { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)); return d.toLocaleDateString("en-CA"); },
    bookRun: (tags = B.tags(), opts) => ({ ...W.newRun("caderno", opts), tags, order: tags.slice(1).map((_, i) => i) }),
    weekRun(week = W.week()) { const rnd = random("semana" + week); return W.newRun("semana", { seed: "semana" + week, at: LIST[Math.floor(rnd() * LIST.length)] }); },

    bot(run) {
      if (W.old(run)) return OLD.bot(run);
      const boss = W.boss(run), b = W.foe(run);
      const m = C.machine(run.base + FORCE[W.step(run)] + 100 * (run.grade - 1) + (W.signed(run, "forca") ? 100 : 0) - (boss && b.rule.ease || 0)), k = Math.min(1, .2 + m.temp / 150); // the stronger, the less it pays for its taste
      return { ...m, id: b.id, name: b.name, bio: b.bio, how: b.how, boss, likes: Object.fromEntries(Object.entries(b.likes).map(([x, v]) => [x, v * k])) };
    },
    // what changes on this floor: {name, text, kind, concept, fen, clock: [minutes, seconds a move], must, limit}
    rule(run) {
      if (W.old(run)) return OLD.rule(run);
      const t = W.of(run), boss = W.boss(run) || (run.grade >= 5 && run.floor === W.size(run) - 2);
      const r = { concept: t.concept, ...(run.tags ? B.rule(run.tags[run.floor], boss) : boss ? t.bots[5].rule : W.foe(run).rule) };
      if (r.kind === "embaralhado") r.fen = shuffled(random(run.seed + "fundo" + run.floor));
      if (!r.clock && run.grade > 1) r.clock = [run.grade > 4 ? 5 : 10, 0];
      if (W.signed(run, "relogio")) r.clock = r.clock ? [Math.ceil(r.clock[0] / 2), r.clock[1]] : [10, 0];
      const me = W.human(run, r), f = (r.fen || START).split(" ");
      if (run.pacts.exposto) f[2] = f[2].replace(me === "w" ? /[KQ]/g : /[kq]/g, "") || "-";
      if (run.pacts.penhor) {
        const g = new Chess(f.join(" ")), sq = homes(f.join(" "), me).r0;
        if (sq) { g.remove(sq); f[0] = g.fen().split(" ")[0]; f[2] = f[2].replace(me === "w" ? "Q" : "q", "") || "-"; }
      }
      return { ...r, fen: f.join(" ") };
    },
    human: (run, r) => (W.old(run) ? OLD.human(run) : (r || {}).human || (W.foe(run).rule || {}).human || (run.floor % 2 ? "b" : "w")),
    goal: (run) => (W.old(run) ? 0 : Math.round(GOALS[W.step(run)] * (run.grade > 3 ? 1.25 : 1) * (W.kit(run).goal || 1) * (W.signed(run, "metas") ? 1.2 : 1))),
    // one more goal of this fight, or null with a boss, whose rule is enough
    aim(run) {
      if (!run || W.old(run) || W.boss(run)) return null;
      if (run.tags) return B.AIM;
      const r = W.rule(run), me = W.human(run, r), list = r.kind ? [] : X.AIMS.filter((a) => a.fits(r.fen || START, me));
      return list.length ? list[Math.floor(random(run.seed + "alvo" + run.floor)() * list.length)] : null;
    },
    // "" still possible, "feito" reached whatever comes next, "perdido"
    // f: the counters of the fight
    aimState: (aim, moves, me, f) => (aim.done ? (aim.done(moves, me) ? "feito" : "") : aim.holds(moves, me, f) ? "" : "perdido"),
    aimMet: (aim, moves, me, f) => !!aim && (aim.done || aim.holds)(moves, me, f),
    medal(score, grade, size = FLOORS) { const all = (GOALS.reduce((a, b) => a + b) + (size - FLOORS) * GOALS[0]) * (grade > 3 ? 1.25 : 1), m = MEDALS.find((x) => score >= all * x[1]); return m ? m[0] : ""; },

    // ---------- the extra rule of a floor ----------
    kindAt, checksOf,
    // moves the side to move may choose from, as uci, or null when nothing changes. It takes a win that is there, and does not hand one over
    allowed(rule, game) {
      const past = game.history({ verbose: true }), kind = kindAt(rule, past.length), fen = game.fen(), all = new Chess(fen).moves({ verbose: true });
      const list = rule.must && all.some((m) => m.captured) ? all.filter((m) => m.captured) : all, x = EXTRA[kind], me = game.turn(), foe = me === "w" ? "b" : "w";
      if (x) {
        const win = list.find((m) => x.won(m, checksOf(rule, past, me)));
        if (win) return [uci(win)];
        const next = EXTRA[kindAt(rule, past.length + 1)], checks = kindAt(rule, past.length + 1) === kind ? checksOf(rule, past, foe) : 0;
        const safe = next === EXTRA.xeques && checks < 2 ? list : list.filter((m) => { const g = new Chess(fen); g.move(m); return !g.moves({ verbose: true }).some((y) => next.won(y, checks)); });
        if (safe.length) return safe.length < all.length ? safe.map(uci) : null;
      }
      return list.length < all.length ? list.map(uci) : null;
    },
    // did the last move end the fight by the extra rule? {color: who won, "" for a draw, text}. f, me: the counters of the fight and the colour of the player
    ended(rule, game, f = {}, me = "w") {
      const past = game.history({ verbose: true }), m = past.pop();
      if (!m) return null;
      if (rule.max && f.slips >= rule.max) return { color: me === "w" ? "b" : "w", text: `Limite de deslizes: ${rule.name.toLowerCase()}.` };
      const x = EXTRA[kindAt(rule, past.length)];
      if (x && x.won(m, checksOf(rule, past, m.color))) return { color: m.color, text: x.end };
      if (rule.limit && past.length + 1 >= rule.limit * 2) {
        const d = worth(game.fen(), "w") - worth(game.fen(), "b");
        return { color: d > 0 ? "w" : d < 0 ? "b" : "", text: d ? "A conta chegou: vence quem tem mais peças." : "A conta chegou, e deu igual." };
      }
      return null;
    },
    // what the panel says about the extra rule now, or ""
    state(rule, game, me, f = {}) {
      if (rule.tag) return `Deslizes: ${f.slips || 0}${rule.max ? ` de ${rule.max}` : ""}.`;
      const past = game.history({ verbose: true }), kind = kindAt(rule, past.length), out = [], left = (n) => (n === 1 ? "Falta 1 lance" : `Faltam ${n} lances`);
      if (rule.kind === "rodizio") out.push(`Agora: ${EXTRA[kind].name.toLowerCase()}. ${left(Math.ceil((TURN - (past.length % TURN)) / 2))} para: ${EXTRA[kindAt(rule, past.length + TURN)].name.toLowerCase()}.`);
      if (kind === "xeques") out.push(`Xeques: você ${checksOf(rule, past, me)}, adversário ${checksOf(rule, past, me === "w" ? "b" : "w")}.`);
      if (rule.limit) out.push(`${left(Math.max(0, rule.limit - Math.floor(past.length / 2)))} para a conta.`);
      return out.join(" ");
    },
    // Névoa: squares that `me` occupies, attacks or can step on
    seen(fen, me) {
      const map = MC.pieceMap(fen), out = new Set(), up = me === "w" ? 1 : -1;
      for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) {
        const sq = MC.FILES[f] + (r + 1), p = map[sq];
        if (!p || p.color !== me) { if (MC.attackers(map, f, r, me).length) out.add(sq); continue; }
        out.add(sq);
        if (p.type !== "p") continue;
        const one = MC.FILES[f] + (r + 1 + up);
        out.add(one);
        if (!map[one] && r === (me === "w" ? 1 : 6)) out.add(MC.FILES[f] + (r + 1 + 2 * up));
      }
      return out;
    },

    // ---------- one fight ----------
    fight(run) {
      if (W.old(run)) return OLD.fight(run);
      const streak = run.pacts.exposto ? 2 * STEP : run.cards.includes("folego") || (run.boost || {}).ritmo ? STEP : 0;
      return { points: 0, streak, top: 1, ideas: 0, calm: 0, vet: run.vet, back: W.signed(run, "ajudas") ? 0 : 1 }; // back: moves that may be taken back
    },
    // the multiplier before the cards that act on one move
    mult: (run, f) => (W.old(run) ? OLD.mult(run, f) : Math.min(run.cards.includes("maratona") ? 8 : 5, 1 + Math.floor(f.streak / STEP))),
    // where each marked piece of `me` stands now: {n0: "f3", r0: ""}, "" = captured
    track(start, moves, me) {
      const at = homes(start, me);
      for (const m of moves) {
        const gone = m.captured && (m.flags.includes("e") ? m.to[0] + m.from[1] : m.to);
        for (const k in at) if (at[k] && at[k] === gone && m.color !== me) at[k] = "";
        if (m.color !== me) continue;
        for (const k in at) if (at[k] === m.from) at[k] = m.to;
        if (/^O/.test(m.san)) { const rank = m.to[1], long = m.san.startsWith("O-O-O"); for (const k in at) if (at[k] === (long ? "a" : "h") + rank) at[k] = (long ? "d" : "f") + rank; }
      }
      return at;
    },
    // one move of the player: {f: new counters, gain, text, by: cards that acted, up: the multiplier grew, broke}. at: from track, before the move
    move(run, f, before, mv, at = {}) {
      if (W.old(run)) return { by: [], ...OLD.move(run, f, before, mv) };
      const g = new Chess(before), color = mv.color, was = W.mult(run, f), has = (id) => run.cards.includes(id), by = [], bonus = [], steps = []; // steps: the same sum, in the order the screen counts it
      g.move(mv);
      // a loose pawn is not a disaster, and neither is the piece that has just taken one of the same value
      const even = mv.captured && MC.VALUE[mv.captured] >= MC.VALUE[mv.piece];
      const loose = !g.in_checkmate() && MC.hangingSquares(g.fen()).some((h) => h.color === color && MC.VALUE[g.get(h.square).type] >= 3 && !(even && h.square === mv.to));
      // Tal: the piece that moved is the only one given, in a capture or a check
      const brave = loose && run.bless === "tal" && (mv.captured || g.in_check()) && !MC.hangingSquares(g.fen()).some((h) => h.color === color && h.square !== mv.to && MC.VALUE[g.get(h.square).type] >= 3);
      const seen = loose ? [] : C.motifs(before, mv), check = g.in_check(), hits = [...seen, check && "xeque", /^O/.test(mv.san) && "roque", mv.promotion && "promocao"].filter(Boolean);
      const foils = run.foils || {}, act = (id, name, v) => { by.push(id); bonus.push([name, v]); steps.push({ t: name, add: v, id }); };
      let base = mv.captured ? POINTS[mv.captured] : 0, vet = f.vet;
      const what = mv.captured ? [`${NAME[mv.captured]} ${base}`] : [];
      if (base) steps.push({ t: NAME[mv.captured], add: base });
      if (!loose) {
        for (const k of hits) {
          bonus.push(IDEAS[k]);
          steps.push({ t: IDEAS[k][0], add: IDEAS[k][1] });
          if (run.studies[k]) act("est-" + k, "Estudo", 15 * run.studies[k]);
        }
        if (mv.captured && mv.piece === "n" && has("cavalaria")) act("cavalaria", "Cavalaria", 30);
        if (mv.captured && mv.piece === "p" && has("infantaria")) act("infantaria", "Infantaria", 20);
        if (check && has("sino")) act("sino", "Sino", 20);
        if (mv.captured && MC.VALUE[mv.captured] === MC.VALUE[mv.piece] && has("balanca")) act("balanca", "Balança", 20);
        const mark = Object.keys(run.marks).find((k) => at[k] === mv.from);
        if (mv.captured && mark && run.marks[mark] === "dourado") { by.push("dourado"); what.push(`Dourado ${base}`); steps.push({ t: "Dourado", add: base, id: "dourado" }); base *= 2; }
        if (mv.captured && mark && run.marks[mark] === "veterano") { vet += 5; act("veterano", "Veterano", vet); }
        if (run.bless === "nimzowitsch" && seen.includes("cravada")) act("nimzowitsch", "Nimzowitsch", 40);
        if (run.bless === "petrosian" && (f.streak + 1) % 5 === 0) act("petrosian", "Petrosian", 20);
        if (steps.length) {
          if (run.bless === "morphy" && +before.split(" ")[5] <= 15) act("morphy", "Morphy", 20);
          for (const id of run.cards) if (foils[id] === "brilho") act(id, W.card(id).name + " brilhante", 10);
        }
      } else if (brave) act("tal", "Tal", 40);
      const sum = base + bonus.reduce((t, b) => t + b[1], 0), noisy = !!mv.captured || check;
      let mult = was, ideas = f.ideas, calm = f.calm;
      const times = (id, t) => { by.push(id); steps.push({ t, mult, id }); };
      if (was > 1) steps.push({ t: "Multiplicador", mult });
      if (!loose) {
        ideas = Math.min(5, ideas + (has("colecionador") ? seen.filter((k) => k !== "corredor").length : 0));
        if (sum) {
          if (mv.piece === "n" && has("estribo")) { mult += 2; times("estribo", "Estribo"); }
          if (mv.piece === "p" && has("corrente")) { mult += 2; times("corrente", "Corrente"); }
          if (ideas) { mult += ideas; times("colecionador", "Colecionador"); }
          if (run.bless === "capablanca" && W.late(before)) { mult += 2; times("capablanca", "Capablanca"); }
          for (const id of run.cards) if (foils[id] === "prisma") { mult += 1; times(id, W.card(id).name); }
        }
        if (has("paciencia")) {
          if (!noisy) calm = Math.min(8, calm + 1);
          else if (calm > 1) { mult += Math.floor(calm / 2); calm = 0; times("paciencia", "Paciência"); }
        }
        if (sum && has("ultimo") && W.late(before)) { mult *= 2; times("ultimo", "Último ato"); }
      }
      const gain = sum * mult, next = { ...f, streak: brave ? f.streak : loose ? 0 : f.streak + 1, points: f.points + gain, ideas, calm, vet }, now = W.mult(run, next);
      next.top = Math.max(f.top, now);
      return { f: next, gain, by, steps: gain ? steps : [], up: now > was, broke: loose && !brave && was > 1, text: gain ? `${[...what, ...bonus.map(([n, v]) => `${n} ${v}`)].join(" + ")}${mult > 1 ? `, vezes ${mult}` : ""} = ${gain}` : "" };
    },
    late: (fen) => MC.phaseOf(fen, 40) === "final",

    // ---------- between fights ----------
    // end of a fight -> {run: what goes on, or null when it is over, score, coins: list of [why, how many], met, top, saved: Ficha extra used, paid: the Promessa cost a token}
    // alive: marked pieces still on the board
    // star: the extra goal of the fight was reached
    end(run, f, res, moves, alive = [], star = false) {
      if (W.old(run)) return OLD.end(run, f, res, moves);
      if (res === .5) return { run, score: run.score, coins: [] }; // a draw costs nothing: same floor again
      const pacts = Object.fromEntries(Object.entries(run.pacts).map(([k, n]) => [k, k === "promessa" ? n : n - 1]).filter(([, n]) => n > 0)), base = { ...run, vet: f.vet, pacts };
      if (res !== 1) {
        const saved = run.items.includes("ficha"), fichas = run.fichas - (saved ? 0 : 1);
        return { run: fichas ? { ...(saved ? W.spend(base, "ficha") : base), fichas } : null, score: run.score, coins: [], saved };
      }
      const goal = W.goal(run), met = f.points >= goal, top = W.boss(run), heat = W.heat(run), score = run.score + Math.round(f.points * (1 + heat / 10)), coins = [["vitória", 4 + (W.kit(run).pay || 0)]];
      if (met) coins.push(["meta", 3]);
      const over = met ? Math.min(3, Math.floor((f.points - goal) / (goal * .25))) : 0, saved = Math.min(3, Math.floor(run.coins / 5));
      if (over) coins.push(["acima da meta", over]);
      if (star) coins.push(["objetivo", 2]);
      if (heat > 1) coins.push(["contrato", Math.floor(heat / 2)]);
      if (top) coins.push(["chefe", 3]);
      if (Object.keys(run.marks).some((k) => run.marks[k] === "escolta" && alive.includes(k))) coins.push(["escolta", 3]);
      const late = !!run.pacts.promessa && moves > 35;
      if (run.pacts.promessa && !late) coins.push(["promessa", coins.reduce((t, c) => t + c[1], 0)]);
      if (saved) coins.push(["guardadas", saved]);
      if (top) return { run: null, score, coins, met, top };
      const next = { ...base, floor: run.floor + 1, score, coins: run.coins + coins.reduce((t, c) => t + c[1], 0), fichas: late ? Math.max(1, run.fichas - 1) : run.fichas, shop: null, boost: {} };
      return { run: { ...next, offer: W.draw(next, "bau", (met ? 3 : 2) + ((run.boost || {}).bau ? 1 : 0)), box: W.box(next) }, score, coins, met, paid: late && run.fichas > 1 };
    },
    // what comes in the chest besides the card: nothing, two or four presents. {coins} or {idea: a level of this Estudo}
    box(run) {
      const rnd = random(`${run.seed}presente${run.floor}`), x = rnd(), ideas = CARDS.filter((c) => c.idea).map((c) => c.idea);
      return Array.from({ length: x < .07 ? 4 : x < .32 ? 2 : 0 }, () => (rnd() < .6 ? { coins: 2 } : { idea: ideas[Math.floor(rnd() * ideas.length)] }));
    },
    presents: (run, list) => list.reduce((r, x) => (x.idea ? { ...r, studies: { ...r.studies, [x.idea]: (r.studies[x.idea] || 0) + 1 } } : { ...r, coins: r.coins + x.coins }), run),
    // special version of a style card on this floor, or "": the same every time one looks
    foil(run, id) {
      if (W.old(run) || W.card(id).kind !== "estilo") return "";
      const x = random(`${run.seed}especial${run.floor}${id}`)();
      return x < .06 ? "brilho" : x < .11 ? "prisma" : x < .17 ? "leve" : "";
    },
    price: (run, id) => W.card(id).price + (W.foil(run, id) ? 2 : 0),
    // different cards that the player can use now
    draw(run, what, n) {
      const rnd = random(`${run.seed}${what}${run.floor}`), out = [];
      const open = CARDS.filter((c) => !run.cards.includes(c.id) && (c.kind !== "pacto" || (what === "bau" && !run.pact)) && (c.kind !== "reforco" || W.free(run).length) && (c.kind !== "ajuda" || !W.signed(run, "ajudas")));
      while (out.length < n && open.length > out.length) {
        const left = open.filter((c) => !out.includes(c.id)), kinds = Object.entries(KINDS).filter(([k]) => left.some((c) => c.kind === k));
        let x = rnd() * kinds.reduce((t, [, k]) => t + k[1], 0);
        const [kind] = kinds.find(([, k]) => (x -= k[1]) < 0) || kinds[0], list = left.filter((c) => c.kind === kind);
        out.push(list[Math.floor(rnd() * list.length)].id);
      }
      return out;
    },
    free: (run) => Object.keys(MARKS).filter((k) => !run.marks[k]), // pieces without a Reforço
    // why a card cannot be taken now, or ""
    slots: (run) => SLOTS + (W.kit(run).slots || 0) + run.cards.filter((id) => (run.foils || {})[id] === "leve").length,
    full: (run, id) => ({ estilo: run.cards.length >= W.slots(run) && W.foil(run, id) !== "leve" && `Seus ${W.slots(run)} espaços de estilo estão cheios. Venda uma carta antes.`, ajuda: run.items.length >= ITEMS && `Seus ${ITEMS} espaços de ajuda estão cheios.` }[W.card(id).kind] || ""),
    give(run, id, mark) {
      const c = W.card(id);
      if (c.kind === "estudo") return { ...run, studies: { ...run.studies, [c.idea]: (run.studies[c.idea] || 0) + 1 } };
      if (c.kind === "reforco") return { ...run, marks: { ...run.marks, [mark]: id } };
      if (c.kind === "pacto") return { ...run, pact: true, pacts: { ...run.pacts, [id]: c.fights }, coins: run.coins + (id === "penhor" ? 10 : 0) };
      return c.kind === "ajuda" ? { ...run, items: [...run.items, id] } : { ...run, cards: [...run.cards, id], foils: { ...run.foils, ...(W.foil(run, id) ? { [id]: W.foil(run, id) } : {}) } };
    },
    // the chest: one card, or none (id null); then the shop opens
    take(run, id, mark) {
      if (W.old(run)) return OLD.take(run, id);
      const next = W.presents(id ? W.give(run, id, mark) : run, run.box || []), saints = next.floor === 2 && !next.bless ? shuffle(X.SAINTS.map((x) => x.id), random(run.seed + "campeao")).slice(0, 3) : null;
      return { ...next, offer: null, box: null, saints, shop: { list: W.draw(next, "loja0", 3), rolls: 0 } };
    },
    bless: (run, id) => ({ ...run, bless: id, saints: null }),
    // the prize for passing by the shop, while nothing was bought or changed there
    skip(run) {
      if (W.old(run) || !run.shop || run.shop.rolls || run.shop.list.length < 3) return null;
      const list = Object.keys(X.SKIPS).filter((k) => (!W.boss(run) || !["moedas", "bau"].includes(k)) && (k !== "ficha" || run.fichas < W.tokens(run.grade, run.deck))), id = list[Math.floor(random(run.seed + "pular" + run.floor)() * list.length)];
      return { id, ...X.SKIPS[id] };
    },
    pass(run) {
      const { id } = W.skip(run), ideas = CARDS.filter((c) => c.idea).map((c) => c.idea), out = { ...run, shop: null };
      if (id === "moedas") return { ...out, coins: run.coins + 6 };
      if (id === "ficha") return { ...out, fichas: run.fichas + 1 };
      if (id === "estudo") return W.presents(out, [{ idea: ideas[Math.floor(random(run.seed + "pulado" + run.floor)() * ideas.length)] }]);
      return { ...out, boost: { ...run.boost, [id]: true } };
    },
    buy: (run, id, mark) => ({ ...W.give(run, id, mark), coins: run.coins - W.price(run, id), shop: { ...run.shop, list: run.shop.list.filter((x) => x !== id) } }),
    rollPrice: (run) => 2 + run.shop.rolls,
    roll(run) { const rolls = run.shop.rolls + 1; return { ...run, coins: run.coins - W.rollPrice(run), shop: { list: W.draw(run, "loja" + rolls, 3), rolls } }; },
    leave: (run) => ({ ...run, shop: null }),
    sellPrice: (id) => Math.floor(W.card(id).price / 2),
    sell: (run, id) => ({ ...W.spend(run, id), coins: run.coins + W.sellPrice(id) }),
    spend(run, id) {
      if (W.old(run)) return OLD.spend(run, id);
      const i = run.items.indexOf(id);
      return { ...run, cards: run.cards.filter((c) => c !== id), foils: Object.fromEntries(Object.entries(run.foils || {}).filter(([k]) => k !== id)), items: run.items.filter((_, k) => k !== i) };
    },
    // f: the counters of the fight. The first move taken back in it is free
    canHelp: (run, id, f) => (!run ? false : W.old(run) ? OLD.canHelp(run, id) : (id === "volta" && !!f && f.back > 0) || run.items.includes(id)),
    // everything the player holds: {id, n: level or fights left, mark}
    deck(run) {
      if (W.old(run)) return run.cards.map((id) => ({ id }));
      return [...(run.bless ? [{ id: run.bless }] : []), ...run.cards.map((id) => ({ id, foil: (run.foils || {})[id] })), ...Object.entries(run.studies).map(([k, n]) => ({ id: "est-" + k, n })), ...Object.entries(run.marks).map(([mark, id]) => ({ id, mark })), ...Object.entries(run.pacts).map(([id, n]) => ({ id, n })), ...run.items.map((id) => ({ id }))];
    },

    // ---------- what opens ----------
    // all = MC.profile towers by id. Three Torres to begin with, one more for each time at a top; who plays well has all
    open(all, level) { return level >= STRONG || Object.values(all).some((t) => t.grade > 2) ? LIST.length : Math.min(LIST.length, 3 + Object.values(all).reduce((n, t) => n + (t.tops || 0), 0)); },
    grades: (saved, level) => Math.max(saved.grade || 1, level >= STRONG ? 3 : 1),
    // how well one knows an opponent: lines of the story already told
    story: (id, foes) => { const f = foes[id], n = f ? f.w + f.d + f.l : 0; return (X.STORIES[id] || []).filter((_, i) => n >= X.MET[i]); },
    // pieces still standing, 0 to 1: the life bar anyone can count on the board
    life: OLD.life,
  };
  MC.tower = W;
})(window.MC);
