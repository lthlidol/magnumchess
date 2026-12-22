"use strict";
// Reusable click-to-move board. Renders from a chess.js game supplied by the
// owner via callbacks. Auto-queens promotions (beginner default).
(function (MC) {
  class Board {
    // opts: { getGame():Chess, onMove(from,to,promo)->bool, interactive:bool }
    constructor(boardEl, arrowEl, opts) {
      this.el = boardEl;
      this.svg = arrowEl;
      this.opts = opts || {};
      this.flip = false;
      this.sel = null;
      this.hanging = [];
      this.arrow = null;
      this.lastMove = null;
      this.hint = null;
    }
    setLastMove(m) { this.lastMove = m; }
    setHint(sq) { this.hint = sq || null; this.render(); }
    setHanging(list) { this.hanging = list || []; this.render(); }
    setArrow(uci) { this.arrow = uci || null; this.drawArrow(); }
    toggleFlip() { this.flip = !this.flip; this.render(); this.drawArrow(); }

    render() {
      const game = this.opts.getGame();
      const b = game.board();
      const el = this.el;
      el.innerHTML = "";
      const targets = new Set();
      if (this.sel && this.opts.interactive !== false) {
        game.moves({ square: this.sel, verbose: true }).forEach((m) => targets.add(m.to));
      }
      const hang = new Set(this.hanging.map((h) => h.square));
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const dr = this.flip ? 7 - r : r;
          const dc = this.flip ? 7 - c : c;
          const cell = b[dr][dc];
          const sq = MC.FILES[dc] + (8 - dr);
          const d = document.createElement("div");
          d.className = "sq " + ((dr + dc) % 2 === 0 ? "l" : "d");
          d.dataset.sq = sq;
          if (this.sel === sq) d.classList.add("sel");
          if (this.lastMove && (this.lastMove.from === sq || this.lastMove.to === sq)) d.classList.add("lastmove");
          if (hang.has(sq)) d.classList.add("hang");
          if (this.hint === sq) d.classList.add("hintsq");
          if (c === 0) d.insertAdjacentHTML("beforeend", `<span class="coord rank">${sq[1]}</span>`);
          if (r === 7) d.insertAdjacentHTML("beforeend", `<span class="coord file">${sq[0]}</span>`);
          if (cell) {
            const p = document.createElement("span");
            p.className = "pc " + cell.color;
            p.textContent = MC.GLYPH[cell.type];
            d.appendChild(p);
          }
          if (targets.has(sq)) {
            const dot = document.createElement("span");
            dot.className = "dot-move" + (cell ? " cap" : "");
            d.appendChild(dot);
          }
          d.addEventListener("click", () => this.onClick(sq));
          el.appendChild(d);
        }
      }
    }

    onClick(sq) {
      if (this.opts.onSquare) return this.opts.onSquare(sq);
      if (this.opts.interactive === false) return;
      const game = this.opts.getGame();
      const piece = game.get(sq);
      if (this.sel && this.sel !== sq) {
        const from = this.sel, to = sq;
        this.sel = null;
        let promo = undefined;
        const mv = game.get(from);
        if (mv && mv.type === "p" && (to[1] === "8" || to[1] === "1")) promo = "q";
        const ok = this.opts.onMove(from, to, promo);
        if (!ok && piece && piece.color === game.turn()) this.sel = sq;
        this.render();
        return;
      }
      this.sel = piece && piece.color === game.turn() ? sq : null;
      this.render();
    }

    squareCenter(s, size) {
      const file = s.charCodeAt(0) - 97, rank = +s[1];
      const col = this.flip ? 7 - file : file;
      const row = this.flip ? rank - 1 : 8 - rank;
      return { x: (col + 0.5) * size, y: (row + 0.5) * size };
    }
    drawArrow() {
      const svg = this.svg;
      if (!svg) return;
      svg.innerHTML = "";
      if (!this.arrow) return;
      const size = this.el.clientWidth / 8;
      svg.setAttribute("width", size * 8);
      svg.setAttribute("height", size * 8);
      const a = this.squareCenter(this.arrow.slice(0, 2), size);
      const b = this.squareCenter(this.arrow.slice(2, 4), size);
      const head = size * 0.33, dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
      const bx = b.x - (dx / len) * head, by = b.y - (dy / len) * head;
      svg.innerHTML =
        '<defs><marker id="ah" orient="auto" markerWidth="4" markerHeight="4" refX="2" refY="2">' +
        '<path d="M0,0 L4,2 L0,4 z" fill="#ff9f1c"/></marker></defs>' +
        `<line x1="${a.x}" y1="${a.y}" x2="${bx}" y2="${by}" stroke="#ff9f1c" stroke-width="${size * 0.16}" ` +
        'stroke-linecap="round" opacity="0.85" marker-end="url(#ah)"/>';
    }
  }
  MC.Board = Board;
})(window.MC);
