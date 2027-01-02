"use strict";
// Shared helpers for MagnumChess. Exposed on window.MC.
window.MC = window.MC || {};
(function (MC) {
  MC.$ = (id) => document.getElementById(id);
  MC.FILES = "abcdefgh";
  const SVG = "http://www.w3.org/2000/svg";
  // draws the piece in the chosen style; MC.restyle does it again for the ones already on screen
  function paint(svg, type) {
    const set = MC.SPRITES[(MC.profile && MC.profile.get().settings.pieces) || "classico"] || MC.SPRITES.classico; // "neon", "ouro" and "holo" are the classic drawing in other colours
    svg.setAttribute("viewBox", `0 0 ${set.size} ${set.size}`);
    [...svg.children].forEach((path, i) => path.setAttribute("d", set[type][i]));
  }
  MC.piece = function (type, color) {
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("class", "pc " + color);
    svg.setAttribute("aria-hidden", "true");
    svg.dataset.type = type;
    ["pc-edge", "pc-body", "pc-lines"].forEach((part) => {
      const path = document.createElementNS(SVG, "path");
      path.setAttribute("class", part);
      svg.appendChild(path);
    });
    paint(svg, type);
    return svg;
  };
  MC.restyle = () => document.querySelectorAll("svg.pc").forEach((svg) => paint(svg, svg.dataset.type));
  // icon from the <symbol> list in index.html
  MC.icon = function (name) {
    const svg = document.createElementNS(SVG, "svg"), use = document.createElementNS(SVG, "use");
    svg.setAttribute("class", "icon");
    svg.setAttribute("aria-hidden", "true");
    use.setAttribute("href", "#i-" + name);
    svg.appendChild(use);
    return svg;
  };
  // the mistake is told right under its field and read together with it; no text clears it
  MC.fieldError = function (input, text) {
    const id = input.id + "-err", old = MC.$(id);
    if (old) old.remove();
    input.toggleAttribute("aria-invalid", !!text);
    if (!text) { input.removeAttribute("aria-describedby"); return; }
    const p = Object.assign(document.createElement("p"), { id, className: "field-err" });
    p.append(MC.icon("alert"), text);
    input.after(p);
    input.setAttribute("aria-invalid", "true");
    input.setAttribute("aria-describedby", id);
    input.addEventListener("input", () => MC.fieldError(input), { once: true });
    input.focus();
  };
  MC.plain = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); // for searching
  MC.esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  MC.VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

  // ---- openings (lazy) ----
  let openings = null;
  MC.loadOpenings = async function () {
    if (openings) return openings;
    try {
      openings = await (await fetch("data/openings/openings.json")).json();
    } catch (e) {
      openings = {};
    }
    return openings;
  };
  MC.openingFor = function (fen) {
    if (!openings) return null;
    return openings[fen.split(" ").slice(0, 4).join(" ")] || null;
  };

  // the same position with the colours changed: same idea, another board to look at
  MC.swapColors = function (p) {
    const swap = (s) => s.replace(/[a-z]/gi, (c) => (c < "a" ? c.toLowerCase() : c.toUpperCase()));
    const rank = (s) => s.replace(/[1-8]/g, (n) => 9 - n);
    const [rows, turn, castle, ep, half, full] = p.fen.split(" ");
    const fen = [swap(rows).split("/").reverse().join("/"), turn === "w" ? "b" : "w", [...swap(castle)].sort().join(""), rank(ep), half, full].join(" ");
    return { ...p, fen, solution: p.solution.map(rank) };
  };

  // ---- SAN from UCI for a position ----
  MC.fenAfter = (fen, uci) => { const g = new Chess(fen); g.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || "q" }); return g.fen(); };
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
  // null = illegal; else {ok, done, idx, sans, moves}. A wrong move is undone.
  // the games of a PGN file, each with its own headers. At most `max`: a database of thousands would not fit a list
  MC.splitPgn = (text, max = 300) => text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split(/\n(?=\[Event )/).map((t) => t.trim()).filter(Boolean).slice(0, max);

  MC.stepLine = function (game, solution, idx, from, to) {
    const uci = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" });
    const right = solution[idx].slice(0, 4) === from + to;
    const mv = game.move(right ? uci(solution[idx]) : { from, to, promotion: "q" });
    if (!mv) return null;
    if (!right && !game.in_checkmate()) { game.undo(); return { ok: false, sans: [mv.san] }; }
    if (game.in_checkmate() || idx + 1 >= solution.length) return { ok: true, done: true, idx: solution.length, sans: [mv.san], moves: [mv] };
    const reply = game.move(uci(solution[idx + 1]));
    return { ok: true, done: idx + 2 >= solution.length, idx: idx + 2, sans: [mv.san, reply.san], moves: [mv, reply] };
  };

  // ---- win probability from centipawns (white POV) ----
  MC.winProb = (cpWhite) => 1 / (1 + Math.exp(-0.00368208 * cpWhite)); // curve fitted by Lichess to real games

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
  // every square that `color` attacks
  MC.attacked = (fen, color) => { const map = pieceMap(fen), out = []; for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) if (attackers(map, f, r, color).length) out.push(sq(f, r)); return out; };

  // What `color` wins, in points, by capturing on a square, with both sides free to stop at any moment.
  // shortcut: pins do not count, a pinned defender still defends; use MC.drills.exchange when it is that side's turn
  function exchange(map, s, color) {
    const f = MC.FILES.indexOf(s[0]), r = +s[1] - 1, a = attackers(map, f, r, color).sort((x, y) => MC.VALUE[x.type] - MC.VALUE[y.type])[0];
    if (!a) return 0;
    const next = { ...map, [s]: { type: a.type, color } }, other = color === "w" ? "b" : "w";
    delete next[sq(a.f, a.r)];
    if (a.type === "k" && attackers(next, f, r, other).length) return 0; // the king cannot capture what is defended
    return Math.max(0, MC.VALUE[map[s].type] - exchange(next, s, other));
  }
  // Loose pieces of both sides, [{square,color}]: capturing them wins something after the whole exchange.
  MC.hangingSquares = function (fen) {
    const map = pieceMap(fen);
    return Object.keys(map).filter((s) => map[s].type !== "k" && exchange(map, s, map[s].color === "w" ? "b" : "w") > 0).map((s) => ({ square: s, color: map[s].color }));
  };

  // ---- move classification by lost winning chance ----
  // before and after are centipawns for who moved: falling from +9 to +7 costs nothing, from +1 to -1 costs a lot
  MC.classify = function (before, after, isBest) {
    if (isBest) return { k: "best", label: "Melhor", cls: "ok" };
    const drop = MC.winProb(before) - MC.winProb(after);
    if (drop <= .02) return { k: "great", label: "Excelente", cls: "ok" };
    if (drop <= .05) return { k: "good", label: "Bom", cls: "ok" };
    if (drop <= .1) return { k: "inacc", label: "Imprecisão", cls: "warn" };
    if (drop <= .15) return { k: "mistake", label: "Erro", cls: "err" };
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
      if ((m.piece === "n" || m.piece === "b") && m.from[1] === (color === "w" ? "1" : "8"))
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
