"use strict";
// What makes one climb different from another: starting decks, special cards, blessings, contract, extra goals, prizes, and the story of each opponent.
// Only data, and the two sums the goals need. The rules that read it are in tower.js.
(function (MC) {
  // the deck the climb begins with. Each one gives and takes
  const DECKS = {
    livre: { name: "Livre", text: "Sem vantagem e sem custo." },
    cavalaria: { name: "Cavalaria", text: "Começa com a carta Cavalaria. As metas sobem 10%.", cards: ["cavalaria"], goal: 1.1 },
    finais: { name: "Finais", text: "Começa com a carta Último ato. Cada vitória rende 1 moeda a menos.", cards: ["ultimo"], pay: -1 },
    mercador: { name: "Mercador", text: "Começa com 8 moedas e uma ficha a menos.", coins: 8, fichas: -1 },
    estudioso: { name: "Estudioso", text: "Começa com Garfo e Cravada no nível 1. Um espaço de estilo a menos.", studies: { garfo: 1, cravada: 1 }, slots: -1 },
  };
  // a style card may come in a special version
  const FOILS = {
    brilho: { name: "brilhante", text: "Especial: mais 10 pontos em cada lance que pontua." },
    prisma: { name: "prismática", text: "Especial: mais 1 no multiplicador em cada lance que pontua." },
    leve: { name: "leve", text: "Especial: não ocupa espaço." },
  };
  // one champion helps for the rest of the climb
  const SAINTS = [
    { id: "tal", kind: "bencao", name: "Bênção de Tal", text: "Captura ou xeque que entrega a própria peça vale 40 pontos a mais e não zera o multiplicador." },
    { id: "petrosian", kind: "bencao", name: "Bênção de Petrosian", text: "A cada 5 lances seguidos sem deixar peça solta, 20 pontos." },
    { id: "capablanca", kind: "bencao", name: "Bênção de Capablanca", text: "No final da partida, lance que pontua soma 2 ao multiplicador." },
    { id: "morphy", kind: "bencao", name: "Bênção de Morphy", text: "Até o lance 15, lance que pontua vale 20 pontos a mais." },
    { id: "nimzowitsch", kind: "bencao", name: "Bênção de Nimzowitsch", text: "Cada cravada vale 40 pontos a mais." },
  ];
  // what the player accepts to make worse, and how much each one weighs
  const CLAUSES = [
    { id: "metas", name: "Metas altas", text: "Metas 20% maiores.", w: 1 },
    { id: "relogio", name: "Relógio curto", text: "10 minutos, ou metade do tempo que o andar já tem.", w: 1 },
    { id: "ajudas", name: "Sem ajudas", text: "Nenhuma carta de ajuda, e nenhum lance de volta.", w: 1 },
    { id: "forca", name: "Mais força", text: "Adversários 100 pontos mais fortes.", w: 2 },
    { id: "ficha", name: "Menos fichas", text: "Uma ficha a menos.", w: 2 },
  ];

  // ---------- one more goal in each fight, worth a star ----------
  const lost = (type) => (moves, me) => !moves.some((m) => m.color !== me && m.captured === type);
  const mine = (moves, me) => moves.filter((m) => m.color === me);
  const has = (type) => (fen, me) => fen.split(" ")[0].includes(me === "w" ? type.toUpperCase() : type);
  // fits: can it be asked here? holds: is it still possible? done: at the end, was it reached?
  const AIMS = [
    { id: "bispo", text: "Vença sem perder nenhum bispo.", fits: has("b"), holds: lost("b") },
    { id: "cavalo", text: "Vença sem perder nenhum cavalo.", fits: has("n"), holds: lost("n") },
    { id: "torre", text: "Vença sem perder nenhuma torre.", fits: has("r"), holds: lost("r") },
    { id: "dama", text: "Vença sem perder a dama.", fits: has("q"), holds: lost("q") },
    { id: "rapido", text: "Vença em até 30 lances.", fits: () => true, holds: (moves, me) => mine(moves, me).length <= 30 },
    { id: "roque", text: "Vença uma luta em que você rocou.", fits: (fen, me) => (me === "w" ? /[KQ]/ : /[kq]/).test(fen.split(" ")[2]), done: (moves, me) => mine(moves, me).some((m) => /^O/.test(m.san)) },
    { id: "promove", text: "Vença promovendo um peão.", fits: has("p"), done: (moves, me) => mine(moves, me).some((m) => m.promotion) },
  ];

  // what one gets for not entering the shop
  const SKIPS = {
    moedas: { name: "6 moedas", text: "para a próxima loja" },
    estudo: { name: "um Estudo", text: "sorteado, sobe um nível" },
    ritmo: { name: "a próxima luta em ×2", text: "já no primeiro lance" },
    bau: { name: "uma carta a mais no próximo baú", text: "para escolher" },
    ficha: { name: "uma ficha", text: "de volta" },
  };

  // ---------- who they are: one line after two fights, the other after five ----------
  const STORIES = {
    pingo: ["Aprendeu as regras ontem. Já ensinou errado para três pessoas.", "Guarda o primeiro peão que capturou. Era dele."],
    trote: ["A ferradura estava no bolso o tempo todo.", "Treina saltos no corredor quando o prédio dorme."],
    bento: ["Os trinta anos foram contra o mesmo vizinho. Perdeu quase todas.", "O vizinho se mudou. Bento ainda deixa o tabuleiro montado."],
    regua: ["Já parou uma partida para endireitar o tapete.", "Uma vez jogou torto de propósito. Dormiu mal, mas sorriu."],
    sombra: ["Mora no prédio desde o início. O aluguel nunca chegou.", "Diz que prefere ser esquecida. Gostou de você ter voltado."],
    muralha: ["Foi porta antes de ser chefe. Não gostava de abrir.", "Tem uma janela pequena nos fundos. Só os amigos sabem."],
    zuca: ["Come o biscoito e pergunta depois de quem era.", "Divide o último pedaço com quem perde bem."],
    tridente: ["Tem dois empregos, duas casas e um garfo só.", "O garfo foi presente da avó. Ela também atacava duas peças."],
    agulha: ["Costurou a própria manga na mesa durante uma final.", "Bordou o nome dos rivais que respeita. O seu está começado."],
    brasa: ["Queimou o próprio manual de aberturas. Foi sem querer.", "Acende a lareira do salão antes de todos chegarem."],
    cortina: ["Atrás dela tem outra cortina.", "Atrás da segunda há um palco. Queria ser atriz."],
    tormenta: ["Chora com facilidade. Os outros é que se molham.", "Depois da partida, sempre abre um sol tímido."],
    estaca: ["Foi plantada ali por engano e nunca reclamou.", "Tem raízes de verdade. Mostra só para quem senta perto."],
    mirante: ["Usa binóculo para ler o cardápio.", "Viu você ensaiando a abertura. Torceu em silêncio."],
    cabrito: ["Já ficou preso no telhado. Duas vezes.", "Sobe para ver a cidade onde nasceu."],
    toco: ["Um passarinho mora nele. Eles discutem finais.", "Já foi a árvore mais alta da rua. Não conta para ninguém."],
    bussola: ["Perde-se em rotatórias.", "Aponta para o norte e pensa em casa, que fica ao sul."],
    colina: ["Vende a vista por hora. Hoje, para você, é de graça.", "Lá de cima dá para ver todas as torres. Ela conhece cada chefe."],
    faisca: ["Dormiu quatro horas. Este mês.", "Tem medo de escuro. Por isso não apaga."],
    martelo: ["Consertou a porta que ele mesmo quebrou.", "Constrói casinhas de passarinho. Ficam ótimas."],
    vespa: ["Só pica quem fica parado.", "Decorou o lance que você jogou da última vez. Achou bonito."],
    tunel: ["Saiu no lugar errado e fingiu que era ali.", "Está cavando até o mar. Faltam onze quilômetros."],
    oferta: ["Dá tudo o que tem e nunca fica sem nada.", "Um dia alguém devolveu o presente. Ela ainda guarda."],
    carrilhao: ["Está sempre dois minutos adiantado.", "Parou uma vez, para um amigo dormir."],
    iris: ["Pisca uma vez por partida. Você perdeu.", "Usa óculos para longe e lembra de todos os rostos."],
    lanterna: ["As pilhas são emprestadas.", "Deixa a escada acesa para quem sobe tarde."],
    morcego: ["Lê o tabuleiro de ponta-cabeça. Para ele, é você que está torto.", "Canta afinado. Só os cães ouvem."],
    arapuca: ["Já caiu na própria armadilha. Elogiou o trabalho.", "O queijo era para dividir. Ninguém nunca perguntou."],
    assombro: ["Assusta-se com a campainha.", "Ficou no prédio porque aqui conversam com ele."],
    neblina: ["Perdeu as chaves em si mesma.", "Some quando gosta de alguém. Hoje demorou para sumir."],
    broto: ["Cresceu dois centímetros desde a última luta.", "Pediu para você avisar quando virar árvore."],
    tijolo: ["Veio com doze irmãos. Todos se chamam Tijolo.", "Sonha em ser parte de uma ponte."],
    lagarta: ["Come devagar porque presta atenção.", "Sabe que vai virar borboleta. Finge surpresa."],
    cupim: ["Pediu desculpas à mesa. Depois repetiu.", "Escreveu um livro sobre madeira. Comeu o rascunho."],
    casulo: ["Tem uma placa: volto logo.", "De dentro, ouve todas as partidas. Tem suas favoritas."],
    rainha: ["Sabe o nome das dezesseis filhas. Erra a ordem.", "Já foi a menor do formigueiro. Ninguém acredita."],
    vela: ["Apagou no meio de uma vitória.", "Acendeu outras vinte antes de diminuir."],
    jabuti: ["Está respondendo a uma carta de 1987.", "Anda devagar para ninguém ficar para trás."],
    farol: ["Já guiou um navio até a cozinha.", "Conta os barcos que voltam. Hoje voltaram todos."],
    ancora: ["Enjoa em barco.", "Segurou um amigo numa noite de vento. Não soltou mais."],
    abaco: ["Conta as escadas toda vez. Dá sempre diferente.", "Sabe quantas partidas vocês jogaram. Não disse por quê."],
    ampulheta: ["Atrasou-se uma vez. Culpou a areia.", "Vira-se de novo quando a conversa está boa."],
    mascara: ["O quarto nome era o verdadeiro.", "Tirou a máscara uma vez. Você não estava olhando."],
    vitrola: ["Só tem um disco. Gosta dele de verdade.", "A faixa era a preferida de quem lhe deu o disco."],
    espelho: ["Imita você até no bocejo.", "Quando está só, não sabe que cara fazer."],
    candelabro: ["Tem medo de vento encanado.", "Já iluminou um casamento. Chorou cera."],
    luva: ["A outra foi embora. Mandou um bilhete.", "O bilhete dizia: jogue por nós duas."],
    leque: ["Lembrou o seu nome. Errou a sílaba forte.", "Dançou com todos os chefes. Só Dom Glutão pisou no pé."],
    migalha: ["Segue uma trilha. Foi ele mesmo que deixou.", "Alimenta os pombos com metade do que ganha."],
    pimenta: ["Pôs açúcar no café por engano. Gostou, mas negou.", "É doce com quem perde a primeira."],
    queijo: ["Cada buraco tem uma história. Ele esqueceu as histórias.", "Arapuca é prima dele. Não se falam desde o episódio."],
    panela: ["Apita quando concorda.", "Faz sopa para o prédio inteiro às quintas."],
    cutelo: ["Fala pouco. Corta as pal.", "Aprendeu a cozinhar com Panela. Ainda leva bronca."],
    glutao: ["Pediu a conta e comeu a conta.", "Põe sempre um prato a mais na mesa. Caso alguém chegue."],
    arauto: ["Anunciou o próprio aniversário. Era no mês seguinte.", "Fica rouco quando a notícia é triste."],
    estandarte: ["Foi toalha de mesa por um verão.", "Num dia sem vento, os amigos correram com ele."],
    escudeiro: ["Anotou tudo. Emprestou o caderno ao Magno.", "Na última página há um lance seu, com um ponto de exclamação."],
    alquimista: ["Transformou ouro em chumbo. Queria mesmo chumbo.", "Procura a receita do pão que comia na infância."],
    carcereiro: ["A cela fica aberta. Ninguém quis sair.", "Dorme do lado de dentro. Diz que é mais quieto."],
    monarca: ["A cadeira era da Muralha. Ela ainda não percebeu.", "Começou como peão. Atravessou o tabuleiro sozinho."],
  };

  MC.towerExtra = { DECKS, FOILS, SAINTS, CLAUSES, AIMS, SKIPS, STORIES, MET: [2, 5] };
})(window.MC);
