"use strict";
// Arena: a small set of chess rules for boards of any size, with or without kings, and what is played with it:
// the mini boards and the horde. No screen code here. The 8x8 game of the rest of the site is chess.js.
(function (MC) {
  const V = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
  const LINES = { r: [[0, 1], [0, -1], [1, 0], [-1, 0]], b: [[1, 1], [1, -1], [-1, 1], [-1, -1]] };
  LINES.q = LINES.k = [...LINES.r, ...LINES.b];
  const JUMPS = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
  const other = (c) => (c === "w" ? "b" : "w");

  // a position: {n: side of the board, cells: n*n of null or "wq", turn}. Cell 0 is the corner a8 of a common board
  const parse = (rows) => { const n = rows.length; return { n, turn: "w", cells: rows.flatMap((r) => [...r].map((c) => (c === "." ? null : (c < "a" ? "w" : "b") + c.toLowerCase()))) }; };
  const name = (s, i) => MC.FILES[i % s.n] + (s.n - Math.floor(i / s.n));

  // every move of a colour, the king left aside: [from, to]
  function raw(s, color, onlyTakes) {
    const { n, cells } = s, out = [];
    for (let i = 0; i < cells.length; i++) {
      const p = cells[i];
      if (!p || p[0] !== color) continue;
      const r = Math.floor(i / n), c = i % n, add = (y, x) => { if (y < 0 || x < 0 || y >= n || x >= n) return false; const q = cells[y * n + x]; if (q && q[0] === color) return false; if (q || !onlyTakes) out.push([i, y * n + x]); return !q; };
      if (p[1] === "p") {
        const d = color === "w" ? -1 : 1, y = r + d;
        if (y < 0 || y >= n) continue;
        if (!cells[y * n + c] && !onlyTakes) out.push([i, y * n + c]);
        for (const x of [c - 1, c + 1]) if (x >= 0 && x < n && cells[y * n + x] && cells[y * n + x][0] !== color) out.push([i, y * n + x]);
      } else if (p[1] === "n") for (const [y, x] of JUMPS) add(r + y, c + x);
      else for (const [y, x] of LINES[p[1]]) for (let k = 1; add(r + y * k, c + x * k) && p[1] !== "k"; k++);
    }
    return out;
  }
  const king = (s, color) => s.cells.indexOf(color + "k");
  const check = (s, color) => { const k = king(s, color); return k >= 0 && raw(s, other(color), true).some((m) => m[1] === k); };
  function make(s, [from, to]) {
    const cells = s.cells.slice(), p = cells[from], last = Math.floor(to / s.n);
    cells[from] = null;
    cells[to] = p[1] === "p" && (last === 0 || last === s.n - 1) ? p[0] + "q" : p;
    return { n: s.n, cells, turn: other(s.turn) };
  }
  const moves = (s) => raw(s, s.turn).filter((m) => !check(make(s, m), s.turn));
  // null while it goes on; {color: who won, or "" for a draw, text}
  function result(s) {
    if (moves(s).length) return s.cells.every((p) => !p || p[1] === "k") ? { color: "", text: "Só sobraram os reis. É empate." } : null;
    return check(s, s.turn) ? { color: other(s.turn), text: "Xeque-mate." } : { color: "", text: "O rei não está em xeque, mas não há lance. É empate." };
  }

  // ---------- the machine: looks a few moves ahead, then finishes the captures ----------
  const EDGE = 1e6;
  // for the side to move, in hundredths of a pawn
  function worth(s) {
    let t = 0;
    const mid = (s.n - 1) / 2;
    s.cells.forEach((p, i) => {
      if (!p) return;
      const r = Math.floor(i / s.n), c = i % s.n, near = s.n - Math.abs(r - mid) - Math.abs(c - mid), go = p[1] === "p" ? 6 * (p[0] === "w" ? s.n - 1 - r : r) : p[1] === "k" ? 0 : 3 * near;
      t += (p[0] === s.turn ? 1 : -1) * (V[p[1]] * 100 + go);
    });
    return t;
  }
  const first = (s, list) => list.map((m) => [m, s.cells[m[1]] ? 10 * V[s.cells[m[1]][1]] - V[s.cells[m[0]][1]] : 0]).sort((a, b) => b[1] - a[1]).map((x) => x[0]);
  function search(s, depth, low, high) {
    const own = king(s, s.turn);
    if (own < 0 && s.cells.some((p) => p === other(s.turn) + "k") && !s.cells.some((p) => p && p[0] === s.turn)) return -EDGE; // a horde with nobody left
    if (depth <= 0) {
      const now = worth(s);
      if (now >= high || depth < -3) return now;
      low = Math.max(low, now);
      for (const m of first(s, raw(s, s.turn, true))) {
        if (s.cells[m[1]][1] === "k") return EDGE;
        const v = -search(make(s, m), depth - 1, -high, -low);
        if (v >= high) return v;
        low = Math.max(low, v);
      }
      return low;
    }
    let any = false;
    for (const m of first(s, raw(s, s.turn))) {
      if (s.cells[m[1]] && s.cells[m[1]][1] === "k") return EDGE + depth;
      const next = make(s, m);
      if (own >= 0 && check(next, s.turn)) continue;
      any = true;
      const v = -search(next, depth - 1, -high, -low);
      if (v >= high) return v;
      low = Math.max(low, v);
    }
    return any ? low : own >= 0 && check(s, s.turn) ? -EDGE - depth : 0;
  }
  // miss = how much worse, in hundredths, a move may be and still be chosen
  function think(s, depth, miss = 0, rnd = Math.random) {
    const list = first(s, moves(s)).map((m) => [m, -search(make(s, m), depth - 1, -2 * EDGE, 2 * EDGE) + rnd() * 8]).sort((a, b) => b[1] - a[1]), good = list.filter((x) => x[1] >= list[0][1] - miss);
    return list.length ? good[Math.floor(rnd() * good.length)][0] : null;
  }

  // ---------- mini boards ----------
  const MINIS = {
    cinco: { name: "5 × 5", text: "Todas as peças, uma de cada. O peão anda uma casa por vez, e não há roque.", rows: ["rnbqk", "ppppp", ".....", "PPPPP", "RNBQK"] },
    seis: { name: "6 × 6", text: "Sem bispos, com dois cavalos. O peão anda uma casa por vez, e não há roque.", rows: ["rnqknr", "pppppp", "......", "......", "PPPPPP", "RNQKNR"] },
  };
  // strength by the level of the player: depth, and how much it may miss
  const LEVELS = [{ id: "leve", name: "Leve", depth: 1, miss: 120 }, { id: "normal", name: "Normal", depth: 2, miss: 40 }, { id: "firme", name: "Firme", depth: 3, miss: 0 }];

  // ---------- the horde: waves of different pieces, no king; the player keeps what survives ----------
  const ARMY = ["........", "........", "........", "........", "........", "........", "..PPPP..", "..RNKB.."];
  // each kind of wave: name and the pieces it is made of
  const WAVES = [["Cavalaria", "nnp"], ["Bispos", "bbp"], ["Infantaria", "ppp"], ["Torres", "rpp"], ["Mistura", "nbp"], ["Artilharia", "rbn"], ["Realeza", "qpn"]];
  const HELP = { p: "dois peões", n: "um cavalo", b: "um bispo", r: "uma torre" };
  // the wave that comes: {name, pieces}. Its weight grows slowly, and the heavy kinds wait
  function wave(k, rnd = Math.random) {
    const open = WAVES.slice(0, Math.min(WAVES.length, 2 + k)), [name, kinds] = k === 1 ? WAVES[2] : open[Math.floor(rnd() * open.length)], budget = Math.min(30, 2 + 2 * k), pieces = [];
    let left = budget;
    for (let i = 0; left > 0 && pieces.length < 12; i++) { const t = kinds[i % kinds.length], fit = V[t] <= left ? t : left >= 3 ? "n" : "p"; pieces.push(fit); left -= V[fit]; }
    return { name, pieces };
  }
  // places it on the two rows farthest away, never giving check nor taking for free at once
  function land(s, pieces, rnd = Math.random) {
    const cells = s.cells.slice();
    for (const t of pieces) {
      const free = [...Array(16).keys()].filter((i) => !cells[i]), ok = free.filter((i) => { const c = cells.slice(); c[i] = "b" + t; return !raw({ ...s, cells: c }, "b", true).some((m) => m[0] === i && s.cells[m[1]] && s.cells[m[1]][1] !== "p"); });
      const list = ok.length ? ok : free.filter((i) => { const c = cells.slice(); c[i] = "b" + t; return !check({ ...s, cells: c }, "w"); });
      if (list.length) cells[list[Math.floor(rnd() * list.length)]] = "b" + t;
    }
    return { ...s, cells, turn: "w" };
  }
  // help between waves, on the free squares nearest to home
  function help(s, t) {
    const cells = s.cells.slice(), rows = t === "p" ? [6, 5] : [7, 6];
    for (let k = 0; k < (t === "p" ? 2 : 1); k++) { const at = rows.flatMap((r) => [3, 4, 2, 5, 1, 6, 0, 7].map((c) => r * 8 + c)).find((i) => !cells[i]); if (at !== undefined) cells[at] = "w" + t; }
    return { ...s, cells };
  }
  const A = {
    parse, name, moves, make, check, king, result, think, wave, land, help, MINIS, LEVELS, HELP,
    army: () => parse(ARMY),
    alive: (s) => s.cells.filter((p) => p && p[0] === "b").length,
    // two offers of help, never the same
    offers: (k, rnd = Math.random) => { const all = ["p", "n", "b", ...(k % 3 ? [] : ["r"])], a = all[Math.floor(rnd() * all.length)], rest = all.filter((x) => x !== a); return [a, rest[Math.floor(rnd() * rest.length)]]; },
    // the horde lost, or the player did, or null. Without a legal move the player is out too
    horde: (s) => (!A.alive(s) ? "onda" : s.turn === "w" && !moves(s).length ? "fim" : null),
  };
  // ---------- save the position: three moves without losing anything ----------
  A.balance = (fen, me) => Object.values(MC.pieceMap(fen)).reduce((t, p) => t + (p.type === "k" ? 0 : V[p.type]) * (p.color === me ? 1 : -1), 0);
  A.TURNS = 3;
  A.FLEE = 6; // moves the last piece of a wave survives alone before it runs away: nobody chases a rook all night
  MC.arena = A;
})(window.MC);
