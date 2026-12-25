"use strict";
(function (MC) {
  const $ = MC.$;
  let games = []; // normalized {label, pgn, whiteName, blackName, user}

  async function fetchLichess(u) {
    const r = await fetch(
      `https://lichess.org/api/games/user/${encodeURIComponent(u)}?max=12&pgnInJson=true&sort=dateDesc`,
      { headers: { Accept: "application/x-ndjson" } }
    );
    if (!r.ok) throw new Error("lichess HTTP " + r.status);
    const text = await r.text();
    return text.trim().split("\n").filter(Boolean).map((l) => {
      const j = JSON.parse(l);
      const w = (j.players.white.user && j.players.white.user.name) || "?";
      const b = (j.players.black.user && j.players.black.user.name) || "?";
      return { label: `${w} vs ${b} (${j.speed || ""})`, pgn: j.pgn, whiteName: w, blackName: b };
    });
  }
  async function fetchChessCom(u) {
    const a = await (await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(u)}/games/archives`)).json();
    if (!a.archives || !a.archives.length) throw new Error("sem partidas públicas");
    const last = await (await fetch(a.archives[a.archives.length - 1])).json();
    return (last.games || []).slice(-12).reverse().map((g) => ({
      label: `${g.white.username} vs ${g.black.username} (${g.time_class || ""})`,
      pgn: g.pgn,
      whiteName: g.white.username,
      blackName: g.black.username,
    }));
  }

  async function search() {
    const u = $("r-user").value.trim();
    if (!u) { $("r-status").textContent = "Digite o nome de usuário."; $("r-user").focus(); return; }
    const site = $("r-site").value;
    MC.motion.skeleton($("r-list"), 6);
    $("r-report").innerHTML = "";
    $("r-status").textContent = "Buscando partidas…";
    try {
      games = site === "lichess" ? await fetchLichess(u) : await fetchChessCom(u);
      $("r-list").innerHTML = "";
      if (!games.length) { $("r-status").textContent = "Nenhuma partida encontrada."; return; }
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
      $("r-status").textContent = `${games.length} partidas. Escolha uma para revisar.`;
    } catch (e) {
      $("r-list").innerHTML = "";
      $("r-status").textContent = (navigator.onLine ? "Não foi possível buscar as partidas. Confira o usuário e o site escolhido, ou tente daqui a pouco." : "Sem internet. A Revisão precisa de rede para buscar as partidas.") + ` (${e.message})`;
    }
  }

  async function reviewGame(idx, btn) {
    const g = games[idx];
    const chess = new Chess();
    if (!chess.load_pgn(g.pgn)) { $("r-status").textContent = "PGN inválido."; return; }
    const verbose = chess.history({ verbose: true });
    const userColor =
      g.whiteName.toLowerCase() === g.user ? "w" :
      g.blackName.toLowerCase() === g.user ? "b" : null;
    if (!userColor) { $("r-status").textContent = "Usuário não é um dos jogadores desta partida."; return; }

    const rep = new Chess();
    const fens = [rep.fen()];
    for (const m of verbose) { rep.move(m); fens.push(rep.fen()); }

    const mt = Math.max(80, Math.min(1000, +$("r-movetime").value || 180));
    const evalsWhite = new Array(fens.length);
    const bestUci = new Array(fens.length);
    $("r-report").innerHTML = "";
    const bar = MC.motion.progress(btn);
    $("r-list").inert = true; // two reviews at once would mix engine answers
    for (let i = 0; i < fens.length; i++) {
      bar.set(i / fens.length);
      $("r-status").textContent = `Analisando ${i + 1}/${fens.length}…`;
      const turn = fens[i].split(" ")[1];
      const res = await MC.engine.analyze(fens[i], { movetime: mt, multipv: 1 });
      evalsWhite[i] = MC.toWhiteCp(res.top, turn);
      bestUci[i] = res.bestmove;
    }
    bar.end(true);
    $("r-list").inert = false;

    const sum = MC.coach.game({ fens, ev: evalsWhite, best: bestUci, verbose, human: userColor });
    sum.moves.filter((m) => m.bad && m.best).forEach((m) => MC.srs.addGameMistake(m.fen, m.best, m.i));
    const head = chess.header(), res = { "1-0": userColor === "w" ? 1 : 0, "0-1": userColor === "b" ? 1 : 0, "1/2-1/2": .5 }[head.Result] ?? null;
    const at = Date.parse(`${(head.UTCDate || head.Date || "").replace(/\./g, "-")}T${head.UTCTime || "00:00:00"}Z`);
    if (sum.moves.length >= 5 && at) MC.profile.game({ at, flag: false, ...MC.coach.record(sum, res) }); // the same game again replaces itself
    renderReport(g, userColor, sum);
    MC.motion.reveal($("r-report"));
    MC.profile.bump("gamesReviewed");
    renderHabits();
    $("r-status").textContent = "Revisão concluída.";
  }

  function renderReport(g, userColor, sum) {
    const count = { great: 0, good: 0, best: 0, inacc: 0, mistake: 0, blunder: 0 }, um = sum.moves;
    um.forEach((m) => (count[m.cl.k]++));
    const phases = MC.gameReport(um).phases;
    const worstPhase = Object.keys(phases).filter((k) => phases[k].bad).sort((a, b) => phases[b].bad - phases[a].bad)[0];
    const worst = um.filter((m) => m.drop > .05).sort((a, b) => b.drop - a.drop).slice(0, 3);

    const tips = [];
    if (worstPhase === "abertura") tips.push("Seus piores lances são na abertura: siga princípios (centro, desenvolver, roque).");
    if (worstPhase === "final") tips.push("Você perde pontos no final: treine os finais com objetivo (tela Partida).");
    if (sum.tags.indefesa >= 2) tips.push(`Você deixou peça solta em ${sum.tags.indefesa} lances: treine "Lance seguro" em Reflexos.`);
    if (count.blunder + count.mistake >= 5) tips.push("Muitos erros grandes: baixe o ritmo e cheque capturas e ameaças a cada lance.");
    if (!tips.length) tips.push("Base sólida. Foque em táticas (Puzzles) para subir.");

    const sevRow = (k, lbl) => `<div class="sev"><b>${count[k]}</b>${lbl}</div>`;
    $("r-report").innerHTML = `
      <div class="panel report block">
        <h2>${MC.esc(g.label)}</h2>
        <p>Você jogou de ${userColor === "w" ? "brancas" : "pretas"}. Precisão: <b>${sum.acc}%</b>.${worstPhase ? ` Fase mais fraca: <b>${worstPhase}</b>.` : ""}</p>
        <div class="sevs">
          ${sevRow("best", "Melhor")} ${sevRow("great", "Ótimo")} ${sevRow("good", "Bom")}
          ${sevRow("inacc", "Imprecisão")} ${sevRow("mistake", "Erro")} ${sevRow("blunder", "Capivarada")}
        </div>
        <h3>Onde focar</h3>
        <ul>${tips.map((t) => `<li>${t}</li>`).join("")}</ul>
        ${worst.length ? "<h3>Piores lances</h3>" : ""}
        <ul class="worst">${worst.map((m) =>
          `<li><span><b>${m.fen.split(" ")[5]}. ${m.san}</b> ${m.cl.label}.${m.best ? ` Melhor era ${MC.sanOf(m.fen, m.best)}.` : ""}${m.why ? " " + m.why.text : ""}</span>
           <button data-fen="${m.fen}" class="mini-open" aria-label="Abrir o lance ${m.san} na Análise">Abrir</button></li>`).join("")}</ul>
      </div>`;
    $("r-report").querySelectorAll(".mini-open").forEach((b) =>
      (b.onclick = () => MC.openFenInAnalysis(b.dataset.fen)));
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
