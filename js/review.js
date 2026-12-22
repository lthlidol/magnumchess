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
    if (!u) return;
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
      $("r-status").textContent = "Erro: " + e.message + " (usuário existe? partidas públicas?)";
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

    // positions before each move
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

    // classify the user's moves
    const userMoves = [];
    for (let i = 0; i < verbose.length; i++) {
      const s = verbose[i].color;
      if (s !== userColor) continue;
      const toS = (w) => (s === "w" ? w : -w);
      const loss = Math.max(0, toS(evalsWhite[i]) - toS(evalsWhite[i + 1]));
      const playedUci = verbose[i].from + verbose[i].to + (verbose[i].promotion || "");
      const isBest = bestUci[i] === playedUci;
      const cl = MC.classify(loss, isBest);
      const fenBefore = fens[i];
      // hanging-piece blunder? did the user leave one of their pieces en prise?
      let hungPiece = false;
      if (loss > 150) {
        const hs = MC.hangingSquares(fens[i + 1]).filter((h) => h.color === userColor);
        hungPiece = hs.length > 0;
      }
      userMoves.push({
        n: Math.floor(i / 2) + 1, san: verbose[i].san, loss, cl, isBest,
        best: bestUci[i] ? MC.sanOf(fenBefore, bestUci[i]) : null,
        bestUci: bestUci[i], phase: MC.phaseOf(fenBefore, i), fenBefore, hungPiece,
      });
      // save mistakes/blunders as "find the best move" puzzles
      if (MC.srs && loss > 150 && bestUci[i]) {
        MC.srs.addMistake({
          id: "mis_" + fenBefore.split(" ")[0].replace(/\//g, "").slice(0, 16) + "_" + i,
          fen: fenBefore, solution: [bestUci[i]], themes: ["meusErros"], theme: "meusErros", rating: null,
        });
      }
    }
    renderReport(g, userColor, userMoves);
    MC.motion.reveal($("r-report"));
    if (MC.profile) MC.profile.bump("gamesReviewed");
    $("r-status").textContent = "Revisão concluída.";
  }

  function renderReport(g, userColor, um) {
    const count = { great: 0, good: 0, best: 0, inacc: 0, mistake: 0, blunder: 0 };
    um.forEach((m) => (count[m.cl.k]++));
    const acpl = um.length ? Math.round(um.reduce((s, m) => s + m.loss, 0) / um.length) : 0;
    const badByPhase = {};
    um.filter((m) => m.cl.k === "mistake" || m.cl.k === "blunder").forEach((m) => (badByPhase[m.phase] = (badByPhase[m.phase] || 0) + 1));
    const worstPhase = Object.keys(badByPhase).sort((a, b) => badByPhase[b] - badByPhase[a])[0];
    const hung = um.filter((m) => m.hungPiece).length;
    const worst = um.slice().sort((a, b) => b.loss - a.loss).slice(0, 3);

    const tips = [];
    if (worstPhase === "abertura") tips.push("Seus piores lances são na abertura: siga princípios (centro, desenvolver, roque).");
    if (worstPhase === "final") tips.push("Você perde pontos no final: treine finais básicos (seção Treino).");
    if (hung >= 2) tips.push(`Você deixou peça pendurada em ${hung} lance(s): confira peças sem defesa antes de mover (destaque na Análise).`);
    if (count.blunder + count.mistake >= 5) tips.push("Muitos erros grandes: baixe o ritmo e cheque capturas/ameaças a cada lance.");
    if (!tips.length) tips.push("Base sólida. Foque em táticas (Puzzles) para subir.");

    const sevRow = (k, lbl) => `<span class="sev ${k}">${lbl}: ${count[k]}</span>`;
    $("r-report").innerHTML = `
      <div class="card">
        <h3>${g.label} — você jogou de ${userColor === "w" ? "brancas" : "pretas"}</h3>
        <div class="sevs">
          ${sevRow("best", "Melhor")} ${sevRow("great", "Ótimo")} ${sevRow("good", "Bom")}
          ${sevRow("inacc", "Imprecisão")} ${sevRow("mistake", "Erro")} ${sevRow("blunder", "Blunder")}
        </div>
        <p>Perda média (ACPL): <b>${acpl}</b> centipawns${worstPhase ? ` · fase mais fraca: <b>${worstPhase}</b>` : ""}</p>
        <h4>Onde focar</h4>
        <ul>${tips.map((t) => `<li>${t}</li>`).join("")}</ul>
        <h4>Piores lances</h4>
        <ul class="worst">${worst.map((m) =>
          `<li><b>${m.n}. ${m.san}</b> (${m.cl.label}, -${(m.loss / 100).toFixed(1)})${m.best ? ` — melhor: ${m.best}` : ""}
           <button data-fen="${m.fenBefore}" class="mini-open">abrir</button></li>`).join("")}</ul>
      </div>`;
    $("r-report").querySelectorAll(".mini-open").forEach((b) =>
      (b.onclick = () => MC.openFenInAnalysis(b.dataset.fen)));
  }

  MC.initReview = function () {
    if (MC._reviewInit) return;
    MC._reviewInit = true;
    $("r-search").onclick = search;
    $("r-user").addEventListener("keydown", (e) => { if (e.key === "Enter") search(); });
  };
})(window.MC);
