"use strict";
// Reusable board: click, drag or keyboard. Renders from a chess.js game supplied by the
// owner via callbacks. Promotes to queen, or asks when opts.choosePromo is set.
(function (MC) {
  const NAMES = { p: "peão", n: "cavalo", b: "bispo", r: "torre", q: "dama", k: "rei" };
  // "e4, peão branco"
  MC.squareLabel = function (sq, piece) {
    if (!piece) return sq + ", vazia";
    const end = "rq".includes(piece.type) ? "a" : "o";
    return `${sq}, ${NAMES[piece.type]} ${piece.color === "w" ? "branc" : "pret"}${end}`;
  };

  // Keyboard use of a square grid: one tab stop, arrows move, Enter/Space clicks.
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
      const n = Math.sqrt(squares.length), row = Math.floor(i / n), col = i % n; // the small boards of the Arena use it too
      const to = { ArrowLeft: [row, col - 1], ArrowRight: [row, col + 1], ArrowUp: [row - 1, col], ArrowDown: [row + 1, col] }[e.key];
      if (to) { if (to.every((x) => x >= 0 && x < n)) squares[to[0] * n + to[1]].focus(); }
      else if (e.key === "Enter" || e.key === " ") squares[i].click();
      else return;
      e.preventDefault();
    });
  };
  // after a re-render: restore the tab stop, and the focus if it was on the board
  MC.gridRestore = function (el, hadFocus) {
    const squares = [...el.children];
    const cur = squares.find((d) => d.dataset.sq === (el.dataset.cursor || "e2")) || squares[0];
    squares.forEach((d) => { d.tabIndex = d === cur ? 0 : -1; d.setAttribute("role", "button"); });
    if (hadFocus) cur.focus({ preventScroll: true });
  };

  class Board {
    // opts: { getGame():Chess, onMove(from,to,promo)->bool, interactive:bool, premove(): colour that may plan a move now, or null }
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
      this.danger = null; // squares the opponent attacks, as a Set, when they are to be shown
      this.marks = []; // squares to point out, with no other meaning
      this.stars = []; // squares with a star to fetch
      this.queue = []; // moves made since the last drawing, for world/effects.js
      this.pre = null; // {from, to}: move planned while the opponent thinks
      this.plans = []; // arrows and circles drawn by the player: "e2e4", or "e4e4" for a circle
      this.notes = []; // arrows an exercise keeps: {uci, kind: "found" or "missed"}
      this.grab = null; // piece being dragged
      MC.gridNav(boardEl);
      boardEl.addEventListener("pointerdown", (e) => this.down(e));
      boardEl.addEventListener("contextmenu", (e) => e.preventDefault()); // the right button draws
      boardEl.addEventListener("keydown", (e) => { if (e.key === "Escape") { this.drop(null); this.pre = this.sel = null; this.plans = []; this.render(); this.drawArrow(); } });
      addEventListener("pointermove", (e) => this.drag(e));
      addEventListener("pointerup", (e) => this.up(e));
      addEventListener("pointercancel", () => this.drop(null));
    }
    // ---- dragging: the piece follows the pointer, and letting go is the second click
    movable(sq) {
      if (this.opts.onSquare || this.opts.interactive === false) return false;
      const game = this.opts.getGame(), p = game.get(sq);
      return !!p && p.color === (this.planning() || game.turn());
    }
    planning() { return this.opts.premove ? this.opts.premove() : null; }
    squareAt(e) { const d = document.elementFromPoint(e.clientX, e.clientY), s = d && d.closest("[data-sq]"); return s && this.el.contains(s) ? s.dataset.sq : null; }
    down(e) {
      const sq = this.squareAt(e);
      if (!sq) return;
      if (e.button === 2) { this.line = { sq, id: e.pointerId }; return; }
      if (e.button || !e.isPrimary) return;
      if (this.plans.length) { this.plans = []; this.drawArrow(); }
      if (this.movable(sq)) this.grab = { sq, x: e.clientX, y: e.clientY, id: e.pointerId, ghost: null };
    }
    drag(e) {
      const g = this.grab;
      if (!g || e.pointerId !== g.id) return;
      if (!g.ghost) {
        if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 5) return; // still a click
        const p = this.opts.getGame().get(g.sq), size = this.el.clientWidth / 8;
        if (!p || !this.movable(g.sq)) { this.grab = null; return; }
        this.el.setPointerCapture(g.id);
        g.ghost = document.createElement("div");
        g.ghost.className = "held";
        g.ghost.style.width = g.ghost.style.height = size + "px";
        g.ghost.append(MC.piece(p.type, p.color));
        document.body.append(g.ghost);
        if (this.sel === g.sq) this.render(); else { this.sel = null; this.onClick(g.sq); }
      }
      g.ghost.style.translate = `calc(${e.clientX}px - 50%) calc(${e.clientY}px - 50%)`;
      const over = this.squareAt(e);
      if (over !== g.over) { g.over = over; this.el.querySelectorAll(".over").forEach((d) => d.classList.remove("over")); const d = over && this.el.querySelector(`[data-sq="${over}"]`); if (d) d.classList.add("over"); }
    }
    up(e) {
      if (this.line && e.pointerId === this.line.id && e.button === 2) {
        const to = this.squareAt(e), plan = this.line.sq + to;
        this.line = null;
        if (to) { this.plans = this.plans.includes(plan) ? this.plans.filter((p) => p !== plan) : [...this.plans, plan]; this.drawArrow(); }
      } else if (this.grab && e.pointerId === this.grab.id) this.drop(this.squareAt(e));
    }
    drop(to) {
      const g = this.grab;
      this.grab = null;
      if (!g || !g.ghost) return;
      if (to && to !== g.sq) {
        this.dropped = true; // already there: effects.js does not slide it again
        this.grabbed = true;
        this.onClick(to);
        this.grabbed = false;
        if (!this.queue.length) this.dropped = false;
      } else this.render();
      if (this.refused) this.goBack(g); else g.ghost.remove();
      this.refused = false;
      this.skip = true; // some browsers send a click after the drop
      setTimeout(() => (this.skip = false));
    }
    // a move that is not allowed: the piece is seen going home, in 150 ms
    goBack({ ghost, sq }) {
      const home = this.el.querySelector(`[data-sq="${sq}"]`), r = home.getBoundingClientRect();
      if (!MC.motion.on()) { ghost.remove(); return; }
      home.classList.add("lifted");
      ghost.animate([{}, { translate: `calc(${r.left + r.width / 2}px - 50%) calc(${r.top + r.height / 2}px - 50%)` }], { duration: 150, easing: "steps(6)", fill: "forwards" })
        .onfinish = () => { ghost.remove(); home.classList.remove("lifted"); };
    }
    // where a piece may be sent while the other side is to move: its moves as if it were its turn, and squares of its own side it protects
    planTargets(from) {
      const f = this.opts.getGame().fen().split(" "), map = MC.pieceMap(f.join(" ")), me = map[from].color, g = new Chess();
      f[1] = me; f[3] = "-";
      g.load(f.join(" "));
      const own = Object.keys(map).filter((s) => map[s].color === me && MC.attackers(map, s.charCodeAt(0) - 97, +s[1] - 1, me).some((a) => MC.FILES[a.f] + (a.r + 1) === from));
      const pawn = map[from].type === "p" ? [-1, 1].map((d) => (MC.FILES[from.charCodeAt(0) - 97 + d] || "") + (+from[1] + (me === "w" ? 1 : -1))).filter((s) => s.length === 2 && !own.includes(s)) : []; // something may arrive there
      return new Set([...pawn, ...g.moves({ square: from, verbose: true }).map((m) => m.to), ...own]);
    }
    // the planned move, once: the owner plays it if it is still legal
    takePlan() { const p = this.pre; this.pre = null; return p; }

    setLastMove(m) { this.lastMove = m; if (this.plans.length) { this.plans = []; this.drawArrow(); } if (m) this.queue.push(m); else this.queue = []; }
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
      if (el.children.length !== 64) el.replaceChildren();
      if (this.ask) { this.ask.remove(); this.ask = null; }
      const targets = new Set();
      if (this.sel && this.opts.interactive !== false) {
        if (this.planning()) { if (game.get(this.sel)) this.planTargets(this.sel).forEach((s) => { if (!game.get(s) || game.get(s).color !== this.planning()) targets.add(s); }); }
        else game.moves({ square: this.sel, verbose: true }).forEach((m) => targets.add(m.to));
      }
      const hang = new Set(this.hanging.map((h) => h.square));
      const fog = this.opts.fog ? this.opts.fog() : null; // squares the player sees, when the rest is hidden
      const inCheck = this.lastMove && /[+#]$/.test(this.lastMove.san) ? game.turn() : ""; // only after a move: an exercise may ask who is in check
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const dr = this.flip ? 7 - r : r;
          const dc = this.flip ? 7 - c : c;
          const sq = MC.FILES[dc] + (8 - dr), hidden = !!fog && !fog.has(sq), cell = hidden ? null : b[dr][dc];
          const old = el.children[r * 8 + c], d = document.createElement("div");
          d.className = "sq " + ((dr + dc) % 2 === 0 ? "l" : "d") + (hidden ? " fog" : "");
          d.dataset.sq = sq;
          const checked = !!cell && cell.type === "k" && cell.color === inCheck;
          if (checked) d.classList.add("incheck");
          d.setAttribute("aria-label", (hidden ? sq + ", na névoa" : MC.squareLabel(sq, cell)) + (checked ? ", em xeque" : "") + (this.marks.includes(sq) ? ", marcada" : "") + (this.stars.includes(sq) ? ", estrela" : "") + (this.danger && this.danger.has(sq) ? ", atacada" : "") + (targets.has(sq) ? ", lance possível" : "") + (this.pre && this.pre.to === sq ? ", lance planejado" : ""));
          if (this.pre && (this.pre.from === sq || this.pre.to === sq)) d.classList.add("pre");
          if (cell && this.movable(sq)) d.classList.add("mine");
          if (this.grab && this.grab.ghost && this.grab.sq === sq) d.classList.add("lifted");
          d.setAttribute("aria-pressed", this.sel === sq);
          if (this.sel === sq) d.classList.add("sel");
          if (!hidden && this.lastMove && (this.lastMove.from === sq || this.lastMove.to === sq)) d.classList.add("lastmove");
          if (hang.has(sq)) d.classList.add("hang");
          if (this.danger && this.danger.has(sq)) d.classList.add("risk");
          if (this.hint === sq) d.classList.add("hintsq");
          if (this.marks.includes(sq)) d.classList.add("marked");
          const tag = checked ? "alert" : !d.classList.contains("lastmove") ? "" : this.lastMove.from === sq ? "from" : "to"; // a drawing for what the colour says
          const dear = (cell && this.opts.dear && this.opts.dear(cell.type, cell.color)) || "", star = !cell && this.stars.includes(sq);
          // only a square that changed is drawn again. One that another screen wrote on counts as changed
          const key = [sq, d.className, d.getAttribute("aria-label"), cell ? cell.type + cell.color : "", dear, star, targets.has(sq), tag, this.sel === sq, c === 0, r === 7].join("|");
          if (old && old.key === key && old.look === old.className && old.parts === old.childElementCount) continue;
          if (c === 0) d.insertAdjacentHTML("beforeend", `<span class="coord rank">${sq[1]}</span>`);
          if (r === 7) d.insertAdjacentHTML("beforeend", `<span class="coord file">${sq[0]}</span>`);
          if (cell) { const pc = d.appendChild(MC.piece(cell.type, cell.color)); if (dear) pc.classList.add(...dear.split(" ")); }
          else if (star) d.appendChild(MC.icon("star"));
          if (tag) { const t = d.appendChild(document.createElement("span")); t.className = "tag " + tag; t.appendChild(MC.icon(tag)); }
          if (targets.has(sq)) {
            const dot = document.createElement("span");
            dot.className = "dot-move" + (cell ? " cap" : "");
            d.appendChild(dot);
          }
          d.addEventListener("click", () => { if (!this.skip) this.onClick(sq); });
          Object.assign(d, { key, look: d.className, parts: d.childElementCount });
          if (old) old.replaceWith(d); else el.appendChild(d);
        }
      }
      MC.gridRestore(el, hadFocus);
      if (fog) this.queue = []; // a move seen sliding would show what the fog hides
      MC.effects.watch(this);
    }

    onClick(sq) {
      if (this.opts.onSquare) return this.opts.onSquare(sq);
      if (this.opts.interactive === false) return;
      const game = this.opts.getGame();
      const piece = game.get(sq), mine = this.planning();
      if (mine) {
        const from = this.sel !== sq && this.sel, own = !!piece && piece.color === mine;
        this.pre = null;
        // by click, one's own piece is another choice; dragged onto it, the move takes back there
        if (from && game.get(from) && (!own || this.dropped) && this.planTargets(from).has(sq)) { this.pre = { from, to: sq }; this.sel = null; MC.sound.fx("plan"); }
        else { this.sel = own ? sq : null; if (own) MC.sound.fx("pick"); }
        this.render();
        return;
      }
      if (this.sel && this.sel !== sq) {
        const from = this.sel, to = sq;
        this.sel = null;
        let promo = undefined;
        const mv = game.get(from);
        if (mv && mv.type === "p" && (to[1] === "8" || to[1] === "1")) promo = "q";
        if (promo && this.opts.choosePromo && game.moves({ square: from, verbose: true }).some((m) => m.to === to)) { this.render(); this.askPromo(from, to, mv.color); return; }
        const legal = game.moves({ square: from, verbose: true }).some((m) => m.to === to), own = !!piece && piece.color === game.turn();
        const ok = this.opts.onMove(from, to, promo);
        if (!ok && !legal && (!own || this.grabbed)) this.refuse(from);
        if (!ok && piece && piece.color === game.turn()) this.sel = sq;
        this.render();
        return;
      }
      this.sel = piece && piece.color === game.turn() ? sq : null;
      if (this.sel) MC.sound.fx("pick");
      this.render();
    }

    // the short "no" of a move that is not allowed. Dragged, the piece goes back by itself; by click it shakes where it is
    refuse(from) {
      MC.sound.fx("no");
      if (this.grabbed) { this.refused = true; return; }
      const pc = this.el.querySelector(`[data-sq="${from}"] .pc`);
      if (pc && MC.motion.on()) pc.animate([{ translate: "0" }, { translate: "-4px" }, { translate: "4px" }, { translate: "0" }], { duration: 150, easing: "steps(3)" });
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
      if (!this.arrow && !this.plans.length && !this.notes.length) return;
      const size = this.el.clientWidth / 8;
      this.tip = "tip-" + this.el.id; // each board its own: with one id for all, the tip takes the colour of another board
      svg.setAttribute("width", size * 8);
      svg.setAttribute("height", size * 8);
      svg.innerHTML = "<defs>" + ["", "plan", "found", "missed"].map((k) => `<marker id="${this.tip}${k}" class="${k}" orient="auto" markerWidth="4" markerHeight="4" refX="2" refY="2"><path d="M0,0 L4,2 L0,4 z" fill="currentColor"/></marker>`).join("") + "</defs>" +
        [...this.notes.map((n) => this.arrowLine(n.uci, size, n.kind)), ...this.plans.map((p) => this.arrowLine(p, size, "plan")), this.arrow ? this.arrowLine(this.arrow, size, "") : ""].join("");
    }
    arrowLine(uci, size, more) {
      const a = this.squareCenter(uci.slice(0, 2), size), b = this.squareCenter(uci.slice(2, 4), size);
      if (uci.slice(0, 2) === uci.slice(2, 4)) return `<circle class="${more}" cx="${a.x}" cy="${a.y}" r="${size * .42}" fill="none" stroke="currentColor" stroke-width="${size * .08}"/>`;
      const head = size * 0.33, dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
      const bx = b.x - (dx / len) * head, by = b.y - (dy / len) * head;
      return `<line class="${more}" x1="${a.x}" y1="${a.y}" x2="${bx}" y2="${by}" stroke="currentColor" stroke-width="${size * 0.16}" ` +
        `stroke-linecap="butt" opacity="0.85" marker-end="url(#${this.tip}${more})"/>`;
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
