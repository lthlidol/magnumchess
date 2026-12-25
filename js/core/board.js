"use strict";
// Reusable click-to-move board. Renders from a chess.js game supplied by the
// owner via callbacks. Promotes to queen, or asks when opts.choosePromo is set.
(function (MC) {
  const NAMES = { p: "peão", n: "cavalo", b: "bispo", r: "torre", q: "dama", k: "rei" };
  // "e4, peão branco"
  MC.squareLabel = function (sq, piece) {
    if (!piece) return sq + ", vazia";
    const end = "rq".includes(piece.type) ? "a" : "o";
    return `${sq}, ${NAMES[piece.type]} ${piece.color === "w" ? "branc" : "pret"}${end}`;
  };

  // Keyboard use of an 8x8 grid: one tab stop, arrows move, Enter/Space clicks.
  MC.gridNav = function (el) {
    el.setAttribute("role", "group");
    el.setAttribute("aria-label", "Tabuleiro. Setas para andar, Enter para escolher a casa.");
    el.addEventListener("focusin", (e) => {
      [...el.children].forEach((d) => (d.tabIndex = d === e.target ? 0 : -1));
      el.dataset.cursor = e.target.dataset.sq;
    });
    el.addEventListener("keydown", (e) => {
      const squares = [...el.children], i = squares.indexOf(document.activeElement);
      if (i < 0) return;
      const row = i >> 3, col = i & 7;
      const to = { ArrowLeft: [row, col - 1], ArrowRight: [row, col + 1], ArrowUp: [row - 1, col], ArrowDown: [row + 1, col] }[e.key];
      if (to) { if (to.every((x) => x >= 0 && x < 8)) squares[to[0] * 8 + to[1]].focus(); }
      else if (e.key === "Enter" || e.key === " ") squares[i].click();
      else return;
      e.preventDefault();
    });
  };
  // after a re-render: restore the tab stop, and the focus if it was on the board
  MC.gridRestore = function (el, hadFocus) {
    const squares = [...el.children];
    const cur = squares.find((d) => d.dataset.sq === (el.dataset.cursor || "e2"));
    squares.forEach((d) => { d.tabIndex = d === cur ? 0 : -1; d.setAttribute("role", "button"); });
    if (hadFocus) cur.focus({ preventScroll: true });
  };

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
      this.marks = []; // squares to point out, with no other meaning
      this.queue = []; // moves made since the last drawing, for world/effects.js
      MC.gridNav(boardEl);
    }
    setLastMove(m) { this.lastMove = m; if (m) this.queue.push(m); else this.queue = []; }
    setHint(sq) { this.hint = sq || null; this.render(); }
    setHanging(list) {
      const old = this.hanging;
      this.hanging = list || [];
      this.fresh = this.hanging.filter((h) => !old.some((o) => o.square === h.square && o.color === h.color));
      this.render();
    }
    setArrow(uci) { this.arrow = uci || null; this.drawArrow(); }
    toggleFlip() { this.flip = !this.flip; this.render(); this.drawArrow(); }

    render() {
      const game = this.opts.getGame();
      const b = game.board();
      const el = this.el;
      const hadFocus = el.contains(document.activeElement);
      el.innerHTML = "";
      if (this.ask) { this.ask.remove(); this.ask = null; }
      const targets = new Set();
      if (this.sel && this.opts.interactive !== false) {
        game.moves({ square: this.sel, verbose: true }).forEach((m) => targets.add(m.to));
      }
      const hang = new Set(this.hanging.map((h) => h.square));
      const inCheck = this.lastMove && /[+#]$/.test(this.lastMove.san) ? game.turn() : ""; // only after a move: an exercise may ask who is in check
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const dr = this.flip ? 7 - r : r;
          const dc = this.flip ? 7 - c : c;
          const cell = b[dr][dc];
          const sq = MC.FILES[dc] + (8 - dr);
          const d = document.createElement("div");
          d.className = "sq " + ((dr + dc) % 2 === 0 ? "l" : "d");
          d.dataset.sq = sq;
          const checked = !!cell && cell.type === "k" && cell.color === inCheck;
          if (checked) d.classList.add("incheck");
          d.setAttribute("aria-label", MC.squareLabel(sq, cell) + (checked ? ", em xeque" : "") + (this.marks.includes(sq) ? ", marcada" : "") + (targets.has(sq) ? ", lance possível" : ""));
          d.setAttribute("aria-pressed", this.sel === sq);
          if (this.sel === sq) d.classList.add("sel");
          if (this.lastMove && (this.lastMove.from === sq || this.lastMove.to === sq)) d.classList.add("lastmove");
          if (hang.has(sq)) d.classList.add("hang");
          if (this.hint === sq) d.classList.add("hintsq");
          if (this.marks.includes(sq)) d.classList.add("marked");
          if (c === 0) d.insertAdjacentHTML("beforeend", `<span class="coord rank">${sq[1]}</span>`);
          if (r === 7) d.insertAdjacentHTML("beforeend", `<span class="coord file">${sq[0]}</span>`);
          if (cell) d.appendChild(MC.piece(cell.type, cell.color));
          if (targets.has(sq)) {
            const dot = document.createElement("span");
            dot.className = "dot-move" + (cell ? " cap" : "");
            d.appendChild(dot);
          }
          d.addEventListener("click", () => this.onClick(sq));
          el.appendChild(d);
        }
      }
      MC.gridRestore(el, hadFocus);
      MC.effects.watch(this);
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
        if (promo && this.opts.choosePromo && game.moves({ square: from, verbose: true }).some((m) => m.to === to)) { this.render(); this.askPromo(from, to, mv.color); return; }
        const ok = this.opts.onMove(from, to, promo);
        if (!ok && piece && piece.color === game.turn()) this.sel = sq;
        this.render();
        return;
      }
      this.sel = piece && piece.color === game.turn() ? sq : null;
      if (this.sel) MC.sound.fx("pick");
      this.render();
    }

    // four buttons over the board; Escape or a click on the board gives up
    askPromo(from, to, color) {
      const box = (this.ask = document.createElement("div"));
      box.className = "promo";
      box.setAttribute("role", "group");
      box.setAttribute("aria-label", "Promover a");
      ["q", "r", "b", "n"].forEach((t) => {
        const b = document.createElement("button");
        b.setAttribute("aria-label", NAMES[t]);
        b.appendChild(MC.piece(t, color));
        b.onclick = () => { this.opts.onMove(from, to, t); this.render(); };
        box.appendChild(b);
      });
      box.onkeydown = (e) => { if (e.key === "Escape") { this.render(); this.el.querySelector('[tabindex="0"]').focus(); } };
      this.el.parentNode.appendChild(box);
      box.firstChild.focus();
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
        '<path d="M0,0 L4,2 L0,4 z" fill="currentColor"/></marker></defs>' +
        `<line x1="${a.x}" y1="${a.y}" x2="${bx}" y2="${by}" stroke="currentColor" stroke-width="${size * 0.16}" ` +
        'stroke-linecap="butt" opacity="0.85" marker-end="url(#ah)"/>';
    }
  }
  MC.Board = Board;

  // The game as a tournament scoresheet: number, White, Black.
  // opts: { start: FEN of the first position, ply: moves already on the board,
  //         marks: { moveIndex: "??" }, onPick(ply): makes each move a button }
  const MARKS = { "!!": "brilhante", "!": "ótimo",  "??": "erro grave", "?": "erro", "?!": "imprecisão" };
  MC.sheet = function (box, sans, opts) {
    const o = opts || {}, f = (o.start || "").split(" ");
    const offset = f[1] === "b" ? 1 : 0, first = +f[5] || 1;
    if (!sans.length) {
      const p = document.createElement("p");
      p.className = "note";
      p.textContent = "Os lances aparecem aqui.";
      box.replaceChildren(p);
      return;
    }
    const table = document.createElement("table"), body = document.createElement("tbody");
    table.className = "sheet";
    table.innerHTML = '<thead><tr><th scope="col">Nº</th><th scope="col">Brancas</th><th scope="col">Pretas</th></tr></thead>';
    let cur = null;
    for (let row = 0; row * 2 < sans.length + offset; row++) {
      const tr = document.createElement("tr"), th = document.createElement("th");
      th.scope = "row";
      th.textContent = first + row;
      tr.appendChild(th);
      for (const i of [row * 2 - offset, row * 2 + 1 - offset]) {
        const td = document.createElement("td");
        if (i >= 0 && i < sans.length) {
          const c = document.createElement(o.onPick ? "button" : "span"), mark = (o.marks || {})[i];
          c.textContent = sans[i] + (mark || "");
          if (mark) { c.classList.toggle("bad", ["?", "??"].includes(mark)); c.setAttribute("aria-label", `${sans[i]}, ${MARKS[mark]}`); if (!o.onPick) c.setAttribute("role", "img"); }
          if (o.onPick) c.onclick = () => { o.onPick(i + 1); box.querySelector(".cur").focus({ preventScroll: true }); };
          if (i === o.ply - 1) { cur = c; c.classList.add("cur"); c.setAttribute("aria-current", "true"); }
          td.appendChild(c);
        }
        tr.appendChild(td);
      }
      body.appendChild(tr);
    }
    table.appendChild(body);
    box.replaceChildren(table);
    // scroll inside the box only, never the page
    if (cur) box.scrollTop = cur.closest("tr").offsetTop - box.clientHeight / 2;
  };
})(window.MC);
