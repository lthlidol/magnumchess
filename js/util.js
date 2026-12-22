"use strict";
// Shared helpers for MagnumChess. Exposed on window.MC.
window.MC = window.MC || {};
(function (MC) {
  MC.$ = (id) => document.getElementById(id);
  MC.FILES = "abcdefgh";
  MC.GLYPH = { k: "\u265A", q: "\u265B", r: "\u265C", b: "\u265D", n: "\u265E", p: "\u265F" };
  MC.VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

  // ---- openings (lazy) ----
  let openings = null;
  MC.loadOpenings = async function () {
    if (openings) return openings;
    try {
      openings = await (await fetch("openings.json")).json();
    } catch (e) {
      openings = {};
    }
    return openings;
  };
  MC.openingFor = function (fen) {
    if (!openings) return null;
    return openings[fen.split(" ").slice(0, 4).join(" ")] || null;
  };

  // ---- SAN from UCI for a position ----
  MC.sanOf = function (fen, uci) {
    try {
      const g = new Chess(fen);
      const mv = g.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length > 4 ? uci[4] : undefined,
      });
      return mv ? mv.san : uci;
    } catch (e) {
      return uci;
    }
  };

  // ---- one user move in a puzzle line, plus the scripted reply ----
  // Any checkmate is accepted, even if the solution lists another one.
  // null = illegal; else {ok, done, idx, sans, last}. A wrong move is undone.
  MC.stepLine = function (game, solution, idx, from, to) {
    const uci = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" });
    const right = solution[idx].slice(0, 4) === from + to;
    const mv = game.move(right ? uci(solution[idx]) : { from, to, promotion: "q" });
    if (!mv) return null;
    if (!right && !game.in_checkmate()) { game.undo(); return { ok: false, sans: [mv.san] }; }
    if (game.in_checkmate() || idx + 1 >= solution.length) return { ok: true, done: true, idx: solution.length, sans: [mv.san], last: mv };
    const reply = game.move(uci(solution[idx + 1]));
    return { ok: true, done: idx + 2 >= solution.length, idx: idx + 2, sans: [mv.san, reply.san], last: reply };
  };

  // ---- win probability from centipawns (white POV) ----
  MC.winProb = (cpWhite) => 1 / (1 + Math.pow(10, -cpWhite / 400));

  // ---- attack/hanging analysis (independent of chess.js internals) ----
  // Returns map "e4" -> {type,color} for occupied squares.
  function pieceMap(fen) {
    const b = new Chess(fen).board(); // row 0 = rank 8
    const map = {};
    for (let r = 0; r < 8; r++)
      for (let c = 0; c < 8; c++) {
        const cell = b[r][c];
        if (cell) map[MC.FILES[c] + (8 - r)] = { type: cell.type, color: cell.color };
      }
    return map;
  }
  MC.pieceMap = pieceMap;

  const KN = [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]];
  const KG = [[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];
  const DIAG = [[1,1],[1,-1],[-1,1],[-1,-1]];
  const ORTH = [[1,0],[-1,0],[0,1],[0,-1]];
  const sq = (f, r) => MC.FILES[f] + (r + 1); // f,r 0-based -> "e4"

  // All squares attacking (tf,tr) held by pieces of `color`.
  function attackers(map, tf, tr, color) {
    const out = [];
    const occ = (f, r) => (f < 0 || f > 7 || r < 0 || r > 7 ? undefined : map[sq(f, r)]);
    // pawns
    const dir = color === "w" ? -1 : 1; // a white pawn sits one rank below target (rank index), attacks upward
    for (const df of [-1, 1]) {
      const p = occ(tf + df, tr + dir);
      if (p && p.color === color && p.type === "p") out.push({ f: tf + df, r: tr + dir, type: "p" });
    }
    // knights
    for (const [df, dr] of KN) {
      const p = occ(tf + df, tr + dr);
      if (p && p.color === color && p.type === "n") out.push({ f: tf + df, r: tr + dr, type: "n" });
    }
    // king
    for (const [df, dr] of KG) {
      const p = occ(tf + df, tr + dr);
      if (p && p.color === color && p.type === "k") out.push({ f: tf + df, r: tr + dr, type: "k" });
    }
    // sliding
    const slide = (dirs, types) => {
      for (const [df, dr] of dirs) {
        let f = tf + df, r = tr + dr;
        while (f >= 0 && f <= 7 && r >= 0 && r <= 7) {
          const p = map[sq(f, r)];
          if (p) {
            if (p.color === color && types.includes(p.type)) out.push({ f, r, type: p.type });
            break;
          }
          f += df; r += dr;
        }
      }
    };
    slide(DIAG, ["b", "q"]);
    slide(ORTH, ["r", "q"]);
    return out;
  }
  MC.attackers = attackers;

  // Pieces that are "en prise": attacked by the enemy and either under-defended
  // or attacked by something cheaper. Heuristic (not full SEE). Returns
  // [{square,color}] for both sides.
  MC.hangingSquares = function (fen) {
    const map = pieceMap(fen);
    const res = [];
    for (const s in map) {
      const p = map[s];
      if (p.type === "k") continue;
      const tf = MC.FILES.indexOf(s[0]);
      const tr = +s[1] - 1;
      const enemy = p.color === "w" ? "b" : "w";
      const atk = attackers(map, tf, tr, enemy);
      if (!atk.length) continue;
      const def = attackers(map, tf, tr, p.color);
      const minAtkVal = Math.min(...atk.map((a) => MC.VALUE[a.type]));
      if (def.length < atk.length || minAtkVal < MC.VALUE[p.type]) {
        res.push({ square: s, color: p.color });
      }
    }
    return res;
  };

  // ---- move classification by centipawn loss (mover POV) ----
  MC.classify = function (lossCp, isBest) {
    if (isBest) return { k: "best", label: "Melhor", cls: "ok" };
    if (lossCp <= 15) return { k: "great", label: "Ótimo", cls: "ok" };
    if (lossCp <= 40) return { k: "good", label: "Bom", cls: "ok" };
    if (lossCp <= 90) return { k: "inacc", label: "Imprecisão", cls: "warn" };
    if (lossCp <= 200) return { k: "mistake", label: "Erro", cls: "err" };
    return { k: "blunder", label: "Capivarada (blunder)", cls: "err" };
  };

  // ---- opening principle checks from verbose history, for one color ----
  MC.openingTips = function (verboseMoves, color) {
    const tips = [];
    const mine = verboseMoves.filter((m) => m.color === color);
    const ply = verboseMoves.length;
    if (ply > 24) return tips; // only early game
    const developed = new Set();
    let castled = false, queenEarly = false, centerPawn = false;
    const pieceMoveCount = {};
    mine.forEach((m, i) => {
      if (m.flags && (m.flags.includes("k") || m.flags.includes("q"))) castled = true;
      if ((m.piece === "n" || m.piece === "b") && "12345678".includes(m.from[1]))
        developed.add(m.piece + m.from);
      if (m.piece === "q" && i < 4) queenEarly = true;
      if (m.piece === "p" && (m.to === "e4" || m.to === "d4" || m.to === "e5" || m.to === "d5"))
        centerPawn = true;
      pieceMoveCount[m.piece + m.to] = (pieceMoveCount[m.piece + m.to] || 0) + 1;
    });
    if (ply >= 6 && !centerPawn) tips.push("Dispute o centro com um peão (e4/d4).");
    if (ply >= 8 && developed.size < 2) tips.push("Desenvolva cavalos e bispos antes de atacar.");
    if (ply >= 10 && !castled) tips.push("Role o rei para segurança (roque).");
    if (queenEarly) tips.push("Evite sair com a dama cedo; ela vira alvo.");
    return tips;
  };

  // castling rights inferred from standard squares of a placement string
  MC.placementCastling = function (placement) {
    try {
      const g = placement.split("/").map((row) => {
        const o = [];
        for (const ch of row) {
          if (/\d/.test(ch)) for (let i = 0; i < +ch; i++) o.push(null);
          else o.push(ch);
        }
        while (o.length < 8) o.push(null);
        return o;
      });
      if (g.length !== 8) return "-";
      let c = "";
      if (g[7][4] === "K" && g[7][7] === "R") c += "K";
      if (g[7][4] === "K" && g[7][0] === "R") c += "Q";
      if (g[0][4] === "k" && g[0][7] === "r") c += "k";
      if (g[0][4] === "k" && g[0][0] === "r") c += "q";
      return c || "-";
    } catch (e) {
      return "-";
    }
  };

  MC.phaseOf = function (fen, ply) {
    const map = pieceMap(fen);
    const pieces = Object.values(map).filter((p) => p.type !== "k" && p.type !== "p").length;
    if (ply < 20) return "abertura";
    if (pieces <= 6) return "final";
    return "meio-jogo";
  };
})(window.MC);
