"use strict";
(function (MC) {
  const $ = MC.$;
  let games = []; // normalized {label, pgn, whiteName, blackName, user}

  const say = (t, bad) => { $("r-status").textContent = t; $("r-status").className = bad ? "err" : ""; };

  // e.why = what the player reads. Chess.com hides its 404 from the browser (no CORS), so that one ends in the general message
  const fail = (why) => Object.assign(new Error(why), { why });
  async function get(url, opts) {
    const r = await fetch(url, { ...opts, signal: AbortSignal.timeout(20000) });
    if (r.status === 404) throw Object.assign(fail("Usuário não encontrado. Confira o nome e o site escolhido."), { user: true });
    if (r.status === 429) throw fail("O site pediu uma pausa por excesso de consultas. Tente daqui a um minuto.");
    if (!r.ok) throw fail(`O site respondeu com um erro (${r.status}). Tente daqui a pouco.`);
    return r;
  }

  async function fetchLichess(u) {
    const r = await get(
      `https://lichess.org/api/games/user/${encodeURIComponent(u)}?max=12&pgnInJson=true&sort=dateDesc`,
      { headers: { Accept: "application/x-ndjson" } }
    );
    const text = await r.text();
    return text.trim().split("\n").filter(Boolean).map((l) => {
      const j = JSON.parse(l);
      const w = (j.players.white.user && j.players.white.user.name) || "?";
      const b = (j.players.black.user && j.players.black.user.name) || "?";
      return { label: `${w} vs ${b} (${j.speed || ""})`, pgn: j.pgn, whiteName: w, blackName: b };
    });
  }
  async function fetchChessCom(u) {
    const a = await (await get(`https://api.chess.com/pub/player/${encodeURIComponent(u)}/games/archives`)).json();
    if (!a.archives || !a.archives.length) throw Object.assign(fail("Este usuário não tem partidas públicas."), { user: true });
    const last = await (await get(a.archives[a.archives.length - 1])).json();
    return (last.games || []).slice(-12).reverse().map((g) => ({
      label: `${g.white.username} vs ${g.black.username} (${g.time_class || ""})`,
      pgn: g.pgn,
      whiteName: g.white.username,
      blackName: g.black.username,
    }));
  }

  async function search() {
    const u = $("r-user").value.trim();
    if (!u) { MC.fieldError($("r-user"), "Digite o nome de usuário."); return; }
    MC.fieldError($("r-user"));
    const site = $("r-site").value;
    MC.motion.skeleton($("r-list"), 6);
    say("Buscando partidas…");
    try {
      games = site === "lichess" ? await fetchLichess(u) : await fetchChessCom(u);
      $("r-list").innerHTML = "";
      if (!games.length) { say("Nenhuma partida encontrada."); return; }
      const ul = $("r-list");
      games.forEach((g, i) => {
        g.user = u.toLowerCase();
        const li = document.createElement("li");
        const btn = document.createElement("button");
        btn.textContent = g.label;
        btn.onclick = () => reviewGame(i, btn);
        li.appendChild(btn);
        ul.appendChild(li);
      });
      MC.motion.reveal(ul);
      say(`${games.length} ${games.length === 1 ? "partida" : "partidas"}. Escolha uma para revisar.`);
    } catch (e) {
      $("r-list").innerHTML = "";
      games = [];
      if (e.user) { MC.fieldError($("r-user"), e.why); say(""); return; }
      say(!navigator.onLine ? "Sem internet. A Revisão precisa de rede para buscar as partidas."
        : e.why || (e.name === "TimeoutError" ? "O site demorou demais para responder. Tente de novo." : "Não foi possível buscar as partidas. Confira o nome de usuário e a internet, ou tente daqui a pouco."), true);
    }
  }

  async function reviewGame(idx, btn) {
    const g = games[idx];
    const chess = new Chess();
    if (!chess.load_pgn(g.pgn)) { say("Esta partida não pôde ser lida: pode ser uma variante do xadrez. Escolha outra.", true); return; }
    const verbose = chess.history({ verbose: true });
    const userColor =
      g.whiteName.toLowerCase() === g.user ? "w" :
      g.blackName.toLowerCase() === g.user ? "b" : null;
    if (!userColor) { say("Usuário não é um dos jogadores desta partida.", true); return; }

    const bar = MC.motion.progress(btn), start = new Chess().fen();
    $("r-list").inert = true; // two reviews at once would mix engine answers
    const seen = await MC.examine(start, verbose, Math.max(80, Math.min(1000, +$("r-movetime").value || 180)), (n, of) => { bar.set(n / of); say(`Analisando ${n + 1}/${of}…`); });
    bar.end(true);
    $("r-list").inert = false;
    const head = chess.header(), res = { "1-0": userColor === "w" ? 1 : 0, "0-1": userColor === "b" ? 1 : 0, "1/2-1/2": .5 }[head.Result] ?? null;
    const at = Date.parse(`${(head.UTCDate || head.Date || "").replace(/\./g, "-")}T${head.UTCTime || "00:00:00"}Z`) || 0;
    MC.profile.bump("gamesReviewed");
    say("Revisão concluída.");
    MC.openReport({ ...seen, start, verbose, human: userColor, names: { w: g.whiteName, b: g.blackName }, at, res, from: "revisao" });
  }

  // what repeats over the analysed games, from Partida and from here
  function renderHabits() {
    const r = MC.coach.report(MC.profile.get().games), box = $("r-habits"), li = (t) => Object.assign(document.createElement("li"), { textContent: t });
    const of = (x) => `${x.ok} de ${x.n}`, list = document.createElement("ul"), p = document.createElement("p");
    p.className = "note";
    box.replaceChildren(p);
    if (r.n < 3) { p.textContent = `Analise ${3 - r.n === 1 ? "mais uma partida" : `mais ${3 - r.n} partidas`} para ver o que se repete.`; return; }
    p.textContent = `Últimas ${r.n} partidas analisadas. Precisão média: ${r.acc}%.`;
    list.className = "tips";
    if (r.weak) list.append(li(`Fase com mais erros: ${r.weak}.`));
    if (r.tags[0]) list.append(li(`Erro mais comum: ${MC.coach.TAGS[r.tags[0][0]].toLowerCase()}, ${r.tags[0][1]} ${r.tags[0][1] === 1 ? "vez" : "vezes"}.`));
    if (r.convert.n) list.append(li(`Esteve ganhando e venceu: ${of(r.convert)}.`));
    if (r.resist.n) list.append(li(`Esteve perdendo e não perdeu: ${of(r.resist)}.`));
    if (r.punish.n) list.append(li(`O adversário errou e você aproveitou: ${of(r.punish)}.`));
    box.append(list);
  }

  MC.initReview = function () {
    renderHabits();
    if (MC._reviewInit) return;
    MC._reviewInit = true;
    $("r-search").onclick = search;
    $("r-user").addEventListener("keydown", (e) => { if (e.key === "Enter") search(); });
  };
})(window.MC);
