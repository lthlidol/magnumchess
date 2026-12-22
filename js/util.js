"use strict";
// Shared helpers for MagnumChess. Exposed on window.MC.
window.MC = window.MC || {};
(function (MC) {
  MC.$ = (id) => document.getElementById(id);
  MC.FILES = "abcdefgh";
  // piece outlines in a 100x100 box (from DejaVu Sans), so every device draws the same pieces
  const PIECES = {
    k: "M46.2 39Q46.2 38.8 46.3 38.7Q44.4 36.3 41.6 34.8Q37.6 32.5 33.3 32.5Q29 32.5 25 34.7Q20.9 37 18.6 41.1Q16.3 45.1 16.3 49.5Q16.3 54 18.6 58Q20.8 62 24.9 64.2Q26.1 64.9 27.4 65.4L46.2 65.4ZM53.9 65.4L72.6 65.4Q74 64.9 75.2 64.2Q79.2 62 81.4 58Q83.7 54 83.7 49.5Q83.7 45.1 81.4 41.1Q79.1 37 75.1 34.7Q71 32.5 66.7 32.5Q62.5 32.5 58.4 34.8Q55.6 36.3 53.7 38.7Q53.8 38.8 53.9 39ZM29.3 71L29.3 87.6L70.8 87.6L70.8 71ZM24.8 92L24.8 71Q22.5 70.3 20.4 69.1Q16.6 66.1 13.7 60.8Q10.7 55.4 10.7 49.5Q10.7 43.6 13.7 38.2Q16.7 32.8 22.2 29.9Q27.6 27 33.3 27Q37.7 27 41.8 28.7L41.8 28.6Q41.8 26.6 42.8 24.9Q43.8 23.2 45.6 22.2Q46.3 21.8 47.1 21.6L47.1 18.6L41.2 18.6L41.2 14.8L47.1 14.8L47.1 10L52.9 10L52.9 14.8L58.8 14.8L58.8 18.6L52.9 18.6L52.9 21.6Q53.8 21.8 54.5 22.2Q56.2 23.2 57.2 24.9Q58.2 26.6 58.2 28.6L58.2 28.7Q62.4 27 66.7 27Q72.4 27 77.8 29.9Q83.3 32.8 86.3 38.2Q89.3 43.6 89.3 49.5Q89.3 55.4 86.3 60.8Q83.4 66.1 79.7 69.1Q77.5 70.3 75.3 71L75.3 92ZM44.9 29Q44.9 30.4 45.6 31.6Q46.3 32.7 47.5 33.4Q48.7 34.1 50 34.1Q51.3 34.1 52.5 33.4Q53.8 32.7 54.4 31.6Q55.1 30.4 55.1 29Q55.1 27.7 54.4 26.5Q53.8 25.2 52.5 24.6Q51.3 24 50 24Q48.7 24 47.5 24.6Q46.3 25.2 45.6 26.5Q44.9 27.7 44.9 29ZM67.9 73.9L67.9 84.8L32.1 84.8L32.1 73.9ZM43.4 62.6L28.1 62.6Q27.1 62.2 26.2 61.5Q22.8 59.7 21 56.4Q19.2 53.1 19.2 49.4Q19.2 45.8 21.1 42.4Q22.9 39.1 26.2 37.2Q29.4 35.4 33 35.4Q36.4 35.4 39.7 37.2Q41.9 38.4 43.5 40.4Q43.4 40.6 43.4 40.7ZM56.6 40.7Q56.6 40.6 56.5 40.4Q58.1 38.4 60.4 37.2Q63.7 35.4 67 35.4Q70.6 35.4 73.9 37.2Q77.1 39.1 79 42.4Q80.9 45.8 80.9 49.4Q80.9 53.1 79.1 56.4Q77.2 59.7 73.9 61.5Q72.9 62.2 71.9 62.6L56.6 62.6Z",
    q: "M17.9 36.1Q12.7 36 12.1 30.8Q12.1 29.3 12.9 27.9Q13.7 26.5 15.1 25.7Q16.6 25 18.2 25Q19.7 25 21.2 25.7Q22.7 26.5 23.5 27.9Q24.2 29.3 24.2 30.8Q24 34.3 20.9 35.5L34 63.3L31.1 24.8Q26.6 24.8 25.6 19.7Q25.6 18.2 26.4 16.8Q27.2 15.4 28.7 14.7Q30.1 13.9 31.8 13.9Q33.3 13.9 34.8 14.7Q36.2 15.4 37 16.8Q37.8 18.2 37.8 19.7Q37.7 22.2 35.2 24L45.6 65L47.9 20.1Q44.2 18.4 44.1 15.8Q44.1 14.3 45 12.9Q45.8 11.4 47.2 10.7Q48.7 10 50.2 10Q51.8 10 53.2 10.7Q54.7 11.4 55.5 12.9Q56.3 14.3 56.3 15.8Q56.1 18.8 52.5 20.1L54.5 65.1L64.7 24.6Q62.2 22 62.2 19.7Q62.2 18.2 63 16.8Q63.8 15.4 65.2 14.7Q66.7 13.9 68.2 13.9Q69.8 13.9 71.3 14.7Q72.8 15.4 73.6 16.8Q74.4 18.2 74.4 19.7Q73.8 24.4 69.1 25.2L64 63.3L78.1 35Q75.8 33.2 75.8 30.8Q75.8 29.3 76.6 27.9Q77.4 26.5 78.8 25.8Q80.3 25 81.8 25Q83.4 25 84.9 25.8Q86.3 26.5 87.1 27.9Q87.9 29.3 87.9 30.8Q87.2 36 81.8 36L73 61.4L73 92L25.8 92L25.8 61.4ZM69.9 72.5L69.9 68.2L30 68.2L30 72.5ZM69.9 88.8L69.9 84.5L30 84.5L30 88.8Z",
    r: "M67.6 28.5L67.6 23.4L32.5 23.4L32.5 28.5ZM71.6 82.1L71.6 76L28.4 76L28.4 82.1ZM42.2 10L57.4 10L57.4 18.5L66.8 18.5L66.8 10L81.6 10L81.6 18.9L75.3 18.9L75.3 26.8L70.3 35L70.3 67.1L75.3 75.2L75.3 83.1L81.6 83.1L81.6 92L18.4 92L18.4 83.1L24.7 83.1L24.7 75.2L29.8 66.9L29.9 66.9L29.9 35L29.8 35L24.7 26.8L24.7 18.9L18.4 18.9L18.4 10L32.9 10L32.9 18.5L42.2 18.5ZM78.6 88.9L78.6 85.9L21.5 85.9L21.5 88.9Z",
    b: "M37.2 63.8Q37.2 60.5 38.9 57.6Q39.4 56.7 40 55.9Q36.7 53.9 34.7 50.4Q32.5 46.5 32.4 42.1L32.4 41.8Q32.5 37.5 34.7 33.5Q37.1 29.3 41.3 27Q42.9 26.3 44.5 25.7Q43.1 24.7 42.2 23.2Q41 21 41 18.8Q41 16.4 42.2 14.4Q43.4 12.3 45.6 11.2Q47.7 10 50 10Q52.2 10 54.4 11.2Q56.5 12.3 57.8 14.4Q59 16.4 59 18.8Q59 21 57.8 23.2Q57 24.7 55.5 25.8Q57.1 26.3 58.7 27Q62.9 29.3 65.3 33.5Q67.6 37.5 67.6 41.8L67.6 42.1Q67.6 46.5 65.3 50.4Q63.3 53.8 60.1 55.9Q60.7 56.7 61.1 57.6Q62.8 60.5 62.8 63.8Q62.8 67 61.1 70L76.3 92L23.7 92L38.5 69.9Q37.2 67 37.2 63.8ZM53.2 51.5L53.2 44.8L62.7 44.8L62.7 38.8L53.2 38.8L53.2 32L46.8 32L46.8 38.8L37.3 38.8L37.3 44.8L46.8 44.8L46.8 51.5Z",
    n: "M43 23.3Q45 22 45 19.9Q45 18.5 44.2 16.9Q43.4 15.4 43.4 14.2Q43.4 11.6 46.5 10Q51.2 14.4 51.6 16.9Q52 19.3 52 20Q52 22.6 50.2 23.3L50.4 23.3Q50.4 23.3 50.3 23.3Q79.7 42 82.1 92L29 92Q28.2 88.9 28.2 85.8Q28.2 77 39.3 69.2Q50.4 61.5 50.4 55.3Q50.4 54.8 50.4 54.5Q46.8 63.6 40.4 63.6Q40.4 63.6 39.8 63.6Q34.9 71.6 29.2 71.6Q29 71.6 28.8 71.6L31.5 65.9L25.6 70.3Q19.4 68.8 17.9 64.2Q22.7 51.7 22.7 41.2Q22.7 39.8 22.6 38.3Q25.2 32.4 30.7 26.7Q30.8 26.1 30.8 25.6Q30.8 24.1 29.6 23.4Q28.3 22.7 28.3 20.7Q28.3 18.7 29.4 15.1Q35.1 16.6 38.2 23.3ZM28.9 37.2L28.9 38.1Q29.1 39.8 29.6 39.8L30.7 39.8Q34.5 39.8 34.5 37.1Q34.5 35.2 36.8 32.6L36.5 32.6Q31.3 32.6 29.2 36.1ZM22.9 61.9L22.9 63.2Q22.9 64.8 24.5 64.8L25 64.8Q29 64 29 61.1L28.6 59.2Q25.2 59.2 22.9 61.9ZM50.2 27.6L53.1 32.5Q73.6 47.3 74 89.1L78.2 89.1Q75.7 42.6 50.2 27.6Z",
    p: "M17 92Q16.4 88.9 16.4 85.7Q16.4 76.9 20.9 68.9Q25.4 60.9 33.4 56.6Q35.5 55.4 37.7 54.6Q36.1 53 34.9 50.9Q32.6 46.8 32.6 42.3Q32.6 37.8 34.9 33.7Q37.3 29.5 41.5 27.2Q43 26.4 44.5 25.9Q43.1 24.9 42.3 23.3Q41 21.1 41 18.8Q41 16.5 42.2 14.4Q43.4 12.3 45.6 11.2Q47.7 10 50 10Q52.2 10 54.3 11.2Q56.4 12.3 57.7 14.4Q58.9 16.5 58.9 18.8Q58.9 21.1 57.8 23.3Q56.8 24.9 55.5 26Q56.9 26.4 58.6 27.2Q62.7 29.5 65 33.7Q67.4 37.8 67.4 42.3Q67.4 46.8 65.2 50.9Q63.9 53 62.3 54.6Q64.4 55.5 66.5 56.6Q74.5 60.9 79.1 68.9Q83.6 76.9 83.6 85.7Q83.6 88.9 83 92Z",
  };
  const SVG = "http://www.w3.org/2000/svg";
  MC.piece = function (type, color) {
    const svg = document.createElementNS(SVG, "svg"), path = document.createElementNS(SVG, "path");
    svg.setAttribute("viewBox", "0 0 100 100");
    svg.setAttribute("class", "pc " + color);
    svg.setAttribute("aria-hidden", "true");
    path.setAttribute("d", PIECES[type]);
    svg.appendChild(path);
    return svg;
  };
  // icon from the <symbol> list in index.html
  MC.icon = function (name) {
    const svg = document.createElementNS(SVG, "svg"), use = document.createElementNS(SVG, "use");
    svg.setAttribute("class", "icon");
    svg.setAttribute("aria-hidden", "true");
    use.setAttribute("href", "#i-" + name);
    svg.appendChild(use);
    return svg;
  };
  MC.plain = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); // for searching
  MC.esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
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
    if (pieces <= 6) return "final"; // first: a practice game may start in the endgame
    if (ply < 20) return "abertura";
    return "meio-jogo";
  };

  // ---- summary of one player's moves: [{phase, ms, bad}] in order, ms = thinking time or null ----
  MC.FAST = 5000; // a mistake played in less than this was rushed
  MC.gameReport = function (moves) {
    const phases = {}, timed = moves.filter((m) => m.ms !== null);
    moves.forEach((m) => { const p = (phases[m.phase] = phases[m.phase] || { n: 0, bad: 0 }); p.n++; if (m.bad) p.bad++; });
    return {
      n: moves.length,
      ms: timed.length ? Math.round(timed.reduce((t, m) => t + m.ms, 0) / timed.length) : 0,
      bad: moves.filter((m) => m.bad).length,
      fast: timed.filter((m) => m.bad && m.ms < MC.FAST).length,
      again: moves.filter((m, i) => m.bad && moves.slice(i + 1, i + 4).some((x) => x.bad)).length, // another mistake within the next 3 moves
      phases,
    };
  };
})(window.MC);
