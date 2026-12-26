"use strict";
// Position Laboratory: place/remove pieces freely, build a FEN, send to Analysis.
// Uses its own grid (positions may be illegal, so no chess.js until export).
(function (MC) {
  const $ = MC.$;
  const START = { // file->rank glyphs via placement
    placement: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR",
  };
  const L = { grid: {}, side: "w", sel: null }; // grid: "e4" -> "P" (FEN char) ; sel: FEN char or "x"

  function placementToGrid(placement) {
    const g = {};
    const rows = placement.split("/");
    for (let r = 0; r < 8; r++) {
      let f = 0;
      for (const ch of rows[r]) {
        if (/\d/.test(ch)) f += +ch;
        else { g[MC.FILES[f] + (8 - r)] = ch; f++; }
      }
    }
    return g;
  }
  function gridToPlacement() {
    const rows = [];
    for (let r = 8; r >= 1; r--) {
      let row = "", empty = 0;
      for (let f = 0; f < 8; f++) {
        const c = L.grid[MC.FILES[f] + r];
        if (c) { if (empty) { row += empty; empty = 0; } row += c; }
        else empty++;
      }
      if (empty) row += empty;
      rows.push(row);
    }
    return rows.join("/");
  }
  function fen() {
    const placement = gridToPlacement();
    return `${placement} ${L.side} ${MC.placementCastling(placement)} - 0 1`;
  }

  function render() {
    const el = $("lab-board");
    const hadFocus = el.contains(document.activeElement);
    el.innerHTML = "";
    for (let r = 0; r < 8; r++)
      for (let c = 0; c < 8; c++) {
        const sq = MC.FILES[c] + (8 - r);
        const d = document.createElement("div");
        d.className = "sq " + ((r + c) % 2 === 0 ? "l" : "d");
        d.dataset.sq = sq;
        const ch = L.grid[sq];
        d.setAttribute("aria-label", MC.squareLabel(sq, ch && { type: ch.toLowerCase(), color: ch === ch.toUpperCase() ? "w" : "b" }));
        if (ch) d.appendChild(MC.piece(ch.toLowerCase(), ch === ch.toUpperCase() ? "w" : "b"));
        if (ch) d.classList.add("mine");
        if (L.board.grab && L.board.grab.sq === sq && L.board.grab.ghost) d.classList.add("lifted");
        d.onclick = () => {
          if (L.board.skip) return; // it was the end of a drag
          if (L.sel === "x" || !L.sel) delete L.grid[sq];
          else L.grid[sq] = L.sel;
          render();
        };
        el.appendChild(d);
      }
    MC.gridRestore(el, hadFocus);
    $("lab-fen").value = fen();
  }

  function buildPalette() {
    const pal = $("lab-palette");
    pal.innerHTML = "";
    const chars = ["K", "Q", "R", "B", "N", "P", "k", "q", "r", "b", "n", "p", "x"];
    chars.forEach((ch) => {
      const b = document.createElement("button");
      b.className = "pal";
      b.setAttribute("aria-pressed", "false");
      if (ch !== "x") b.setAttribute("aria-label", MC.squareLabel("", { type: ch.toLowerCase(), color: ch === ch.toUpperCase() ? "w" : "b" }).slice(2));
      if (ch === "x") { b.classList.add("erase"); b.append(MC.icon("erase"), "Apagar peça"); }
      else b.append(MC.piece(ch.toLowerCase(), ch === ch.toUpperCase() ? "w" : "b"));
      b.onclick = () => {
        L.sel = ch;
        [...pal.children].forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); });
      };
      pal.appendChild(b);
    });
  }

  MC.initLab = function () {
    if (MC._labInit) return;
    MC._labInit = true;
    L.grid = placementToGrid(START.placement);
    buildPalette();
    // only the dragging of the board is used here: any piece goes to any square
    L.board = new MC.Board($("lab-board"), null, { getGame: () => ({ get: (sq) => ({ type: L.grid[sq].toLowerCase(), color: L.grid[sq] < "a" ? "w" : "b" }) }) });
    Object.assign(L.board, {
      render, movable: (sq) => !!L.grid[sq],
      onClick(sq) {
        if (this.sel) { L.grid[sq] = L.grid[this.sel]; delete L.grid[this.sel]; this.sel = null; } else this.sel = sq;
        render();
      },
    });
    $("lab-side").onclick = () => {
      L.side = L.side === "w" ? "b" : "w";
      $("lab-side").textContent = "Jogam: " + (L.side === "w" ? "brancas" : "pretas");
      $("lab-fen").value = fen();
    };
    $("lab-clear").onclick = () => { L.grid = {}; render(); };
    $("lab-start").onclick = () => { L.grid = placementToGrid(START.placement); L.side = "w"; $("lab-side").textContent = "Jogam: brancas"; render(); };
    $("lab-open").onclick = () => {
      const f = fen();
      try {
        const t = new Chess();
        if (!t.load(f)) throw new Error("ilegal");
        MC.openFenInAnalysis(f);
      } catch (e) {
        $("lab-status").textContent = "Posição impossível. Confira: um rei de cada cor e nenhum peão na primeira ou na última fileira.";
      }
    };
    $("lab-keep").onclick = () => { const f = fen(); if (new Chess().load(f)) MC.keepPosition(f); else $("lab-status").textContent = "Só dá para guardar uma posição possível."; };

    // experiment: the marked position, one change, a guess, and the engine's word on both
    const about = $("lab-about"), out = $("lab-result");
    $("lab-mark").onclick = () => {
      const bad = MC.compose.legal(fen());
      out.textContent = bad;
      if (bad) return;
      L.from = fen();
      $("lab-guess").hidden = false;
      about.textContent = "Ponto de partida marcado. Mude um detalhe no tabuleiro e escolha o que você acha que acontece.";
    };
    $("lab-guess").querySelectorAll("button").forEach((b) => (b.onclick = async () => {
      const now = fen(), bad = now === L.from ? "Mude alguma coisa no tabuleiro primeiro." : MC.compose.legal(now);
      if (bad) { out.textContent = bad; return; }
      out.textContent = "Medindo as duas posições…";
      const from = L.from, val = async (f) => { const r = await MC.engine.analyze(f, { movetime: 700 }); return r.superseded || !r.top ? null : MC.toWhiteCp(r.top, f.split(" ")[1]); };
      const a = await val(from), z = a === null ? null : await val(now);
      if (z === null) { out.textContent = "O motor foi usado por outra tela. Tente de novo."; return; }
      const d = MC.winProb(z) - MC.winProb(a), real = Math.abs(d) < .08 ? 0 : Math.sign(d), pct = (x) => Math.round(100 * MC.winProb(x));
      out.textContent = `${real === +b.dataset.g ? "Você previu." : "Surpresa."} A chance das brancas foi de ${pct(a)}% para ${pct(z)}%. ${real ? `A mudança ajudou as ${real > 0 ? "brancas" : "pretas"}.` : "A mudança pesou pouco."}`;
    }));
    $("lab-test").onclick = () => {
      const f = fen(), v = $("lab-verdict"), bad = f.split(" ")[1] === "b" ? "Em um problema, as brancas jogam primeiro." : MC.compose.legal(f);
      v.textContent = bad || "Procurando soluções…";
      if (!bad) setTimeout(() => { const r = MC.compose.solve(f); v.textContent = MC.compose.verdict(r); if (r.keys.length === 1) v.append(" ", Object.assign(document.createElement("button"), { className: "chip", textContent: "Guardar no caderno", onclick: () => MC.keepPosition(f) })); }, 60); // lets the message appear before the search
    };
    render();
  };
})(window.MC);
