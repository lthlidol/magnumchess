"use strict";
// What the player sees and hears when something happens: moves, captures, threats, check and mate on any board,
// and the short scenes for the start and the end of a game, a lesson or a stage. Nothing here repeats or blocks a click.
// With animations off only the sounds remain; the screens already say everything in text.
(function (MC) {
  const SLIDE = 190, GAP = 420; // ms: one move, and from one move to the next when several are shown
  let until = 0; // when the effects now on a board end: what follows waits for it
  const still = () => !MC.motion.on();
  const at = (sq, flip) => { const f = sq.charCodeAt(0) - 97, r = +sq[1]; return flip ? [7 - f, r - 1] : [f, 8 - r]; };
  const after = (fn) => setTimeout(() => setTimeout(fn, Math.max(0, until - performance.now())), 40); // 40: the board draws first

  // Pieces that move or fall between two positions: {type, color, hops: [{t, from, to}], sq, dead (ms)}.
  // null when these moves do not lead from one to the other (the player jumped to another position).
  function plan(before, moves, now) {
    const g = new Chess(), tokens = [];
    if (!g.load(before)) return null;
    const on = {}, token = (sq, p) => { if (!on[sq]) tokens.push((on[sq] = { ...p, hops: [], sq })); return on[sq]; };
    const hop = (t, from, to, p) => { const k = token(from, p); delete on[from]; k.hops.push({ t, from, to }); k.sq = to; on[to] = k; return k; };
    for (const [i, m] of moves.entries()) {
      const t = i * GAP, p = g.get(m.from), hit = m.flags.includes("e") ? m.to[0] + m.from[1] : m.to, prey = m.captured && g.get(hit);
      if (!p || !g.move({ from: m.from, to: m.to, promotion: m.promotion })) return null;
      if (prey) { token(hit, prey).dead = t + SLIDE; delete on[hit]; }
      const k = hop(t, m.from, m.to, p);
      if (m.promotion) k.type = m.promotion;
      const row = m.from[1];
      if (m.flags.includes("k")) hop(t, "h" + row, "f" + row, { type: "r", color: p.color });
      if (m.flags.includes("q")) hop(t, "a" + row, "d" + row, { type: "r", color: p.color });
    }
    return g.fen() === now ? tokens : null;
  }

  // one animation for all the hops of a piece, measured from the square where it ends
  function travel(node, k, flip, size, end) {
    const [x, y] = at(k.sq, flip), place = (sq) => { const [a, b] = at(sq, flip); return `translate(${(a - x) * size}px, ${(b - y) * size}px)`; };
    const frames = [{ offset: 0, transform: place(k.hops[0].from) }];
    for (const h of k.hops) frames.push({ offset: h.t / end, transform: place(h.from), easing: "steps(6)" }, { offset: Math.min(1, (h.t + SLIDE) / end), transform: place(h.to) });
    node.animate(frames, { duration: end });
  }
  function dot(box, x, y, color, size) {
    const d = document.createElement("i");
    d.className = "bit";
    d.style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${size}px;background:var(--${color})`;
    box.append(d);
    return d;
  }
  // a piece breaks into its own dots
  function shatter(box, x, y, size, color, delay) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 2 * Math.PI, far = size * (.5 + Math.random() * .6), d = dot(box, x, y, i % 3 ? color : "accent", Math.max(4, size / 9));
      d.animate([{ opacity: 1, transform: "none" }, { opacity: 1, offset: .6 }, { opacity: 0, transform: `translate(${Math.cos(a) * far}px, ${Math.sin(a) * far + size * .4}px)` }], { duration: 420, delay, easing: "steps(9)", fill: "both" });
    }
  }
  // a capture lights its square for a couple of frames
  function flash(box, x, y, size, delay) {
    const d = dot(box, x - size / 2, y - size / 2, "pc-white", size);
    d.animate([{ opacity: .9 }, { opacity: .9, offset: .6 }, { opacity: 0 }], { duration: 90, delay, easing: "steps(1)", fill: "both" });
  }
  // the two squares of a move blink twice, two frames each: where it came from, then where it landed
  function blink(box, x, y, size, delay) {
    const d = dot(box, x - size / 2, y - size / 2, "accent", size);
    d.animate([{ opacity: .8 }, { opacity: 0 }, { opacity: .8 }, { opacity: 0 }, { opacity: 0 }], { duration: 132, delay, easing: "steps(1)", fill: "both" });
  }
  function ring(box, x, y, size, delay) {
    const d = document.createElement("i");
    d.className = "ring";
    d.style.cssText = `left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size}px`;
    box.append(d);
    d.animate([{ opacity: 0, scale: 2.4 }, { opacity: 1, scale: 1, offset: .4 }, { opacity: 1, scale: 1.15, offset: .7 }, { opacity: 0, scale: 1 }], { duration: 560, delay, easing: "steps(10)", fill: "both" });
  }
  const shiver = (node, delay) => node && node.animate([{ translate: "0" }, { translate: "-3px" }, { translate: "3px" }, { translate: "-3px" }, { translate: "0" }], { duration: 320, delay, easing: "steps(4)" });

  function play(board) {
    const game = board.opts.getGame(), now = game.fen(), before = board.shownFen, moves = board.queue.splice(0), fresh = board.fresh || [], dropped = board.dropped;
    board.shownFen = now;
    board.fresh = [];
    board.dropped = false;
    if (!before || !moves.length || !board.el.offsetParent) return;
    const tokens = plan(before, moves, now);
    if (!tokens) return;
    const end = (moves.length - 1) * GAP + SLIDE, last = moves[moves.length - 1], mate = last.san.endsWith("#"), check = last.san.endsWith("+");
    const me = board.opts.me && board.opts.me(), scared = !mate && fresh.some((h) => h.color === me);
    moves.forEach((m, i) => {
      const t = (i * GAP + (m.captured ? SLIDE : 40)) / 1000;
      MC.sound.fx(m.captured ? (board.opts.heavy && board.opts.heavy() ? "hit" : "take") : /[kq]/.test(m.flags) ? "castle" : "move", t);
      if (m.promotion) MC.sound.fx("promo", t + .1);
    });
    if (mate || check) MC.sound.fx(mate ? "mate" : "check", end / 1000 + .06);
    else if (scared) MC.sound.fx("threat", end / 1000 + .1);
    until = performance.now() + (still() ? 0 : end) + (mate ? 1000 : check || scared ? 400 : last.captured ? 250 : 0);
    if (still()) return;
    const [col, line] = at(last.to, board.flip), area = board.el.getBoundingClientRect();
    MC.magno.look(area.left + ((col + .5) * area.width) / 8, area.top + ((line + .5) * area.height) / 8, end + 1500);

    const size = board.el.clientWidth / 8, stage = board.el.parentNode, box = document.createElement("div"), centre = (sq) => at(sq, board.flip).map((v) => (v + .5) * size);
    const piece = (sq) => board.el.querySelector(`[data-sq="${sq}"] .pc`);
    box.className = "fx";
    box.setAttribute("aria-hidden", "true");
    stage.append(box);
    setTimeout(() => box.remove(), end + 1300);
    blink(box, ...centre(last.from), size, Math.max(0, end - SLIDE));
    blink(box, ...centre(last.to), size, dropped ? 0 : end);
    for (const k of tokens) {
      if (dropped && k.hops.length && !k.hops[0].t && k.hops[0].to === moves[0].to) k.hops.shift(); // the hand already took it there
      if (!k.dead) { if (k.hops.length && piece(k.sq)) travel(piece(k.sq), k, board.flip, size, end); continue; }
      const [x, y] = centre(k.sq), ghost = document.createElement("div");
      ghost.className = "ghost";
      ghost.style.cssText = `left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size}px`;
      ghost.append(MC.piece(k.type, k.color));
      box.append(ghost);
      if (k.hops.length) travel(ghost, k, board.flip, size, end);
      flash(box, x, y, size, k.dead - 60);
      ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 60, delay: k.dead - 60, fill: "forwards" });
      shatter(box, x, y, size, k.color === "w" ? "pc-white" : "pc-black", k.dead - 40);
    }
    if (last.captured) board.el.animate([{ translate: "0" }, { translate: "3px 2px" }, { translate: "-2px -2px" }, { translate: "0" }], { duration: 160, delay: end, easing: "steps(3)" });
    fresh.forEach((h) => shiver(piece(h.square), end + 80));
    if (!mate && !check) return;
    const king = Object.entries(MC.pieceMap(now)).find(([, p]) => p.type === "k" && p.color === game.turn())[0], [x, y] = centre(king);
    ring(box, x, y, size, end);
    shiver(piece(king), end + 60);
    if (!mate) return;
    crumble(box, piece(king), x, y, size, end + 300);
  }

  // mate: the crown drops and the king comes apart, dot by dot, in 0.6 s. Then he is back on the red square: the final position stays there to be read
  function crumble(box, king, x, y, size, delay) {
    const LIFE = 600, c = document.createElement("canvas"), css = getComputedStyle(king), n = king.viewBox.baseVal.width, u = king.getBoundingClientRect().width / n, dots = [];
    c.width = c.height = box.clientWidth || size * 8;
    c.style.cssText = "position:absolute;inset:0";
    for (const [part, name] of [["pc-edge", "--pc-black"], ["pc-body", king.classList.contains("w") ? "--pc-white" : "--pc-black"]])
      for (const [, col, row, w] of (king.querySelector("." + part).getAttribute("d") || "").matchAll(/M(\d+) (\d+)h(\d+)/g))
        for (let i = 0; i < +w; i++) dots.push({ x: x + (+col + i - n / 2) * u, y: y + (+row - n / 2) * u, color: css.getPropertyValue(name), crown: +row < n * .38, wait: (+row / n) * .45, side: Math.random() - .5, up: Math.random() });
    king.animate([{ opacity: 0 }, { opacity: 0, offset: .85 }, { opacity: 1 }], { duration: LIFE + 200, delay, easing: "steps(4, end)" });
    const paint = c.getContext("2d"), t0 = performance.now() + delay;
    box.append(c);
    const draw = (now) => {
      const t = Math.round(((now - t0) / LIFE) * 14) / 14; // in steps, as everything here
      if (t > 1 || !c.isConnected) return c.remove();
      paint.clearRect(0, 0, c.width, c.height);
      if (t >= 0) for (const d of dots) {
        const k = Math.max(0, (t - d.wait - .2) / (.8 - d.wait)), dx = d.crown ? size * .5 * t : d.side * size * 1.6 * k, dy = d.crown ? size * (1.7 * t * t - .5 * t) : size * (1.3 * k * k - d.up * .7 * k);
        paint.globalAlpha = d.crown ? 1 - Math.max(0, t - .7) * 3.3 : 1 - k;
        paint.fillStyle = d.color;
        paint.fillRect(d.x + dx, d.y + dy, u + .5, u + .5);
      }
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  }

  // ---------- Scenes: a band across the screen for a second and a half ----------
  // kind: [sound, what falls, how many]
  const KINDS = {
    begin: ["begin"], done: ["done", ["success", "accent"], 14],
    stage: ["stage"], stageEnd: ["stageEnd", ["accent", "success", "primary", "cl-chance"], 30],
    unlock: ["unlock", ["accent", "cl-chance", "cl-brilhante", "success"], 36],
    level: ["level", ["accent", "primary", "cl-brilhante"], 26], passed: ["passed", ["success", "accent", "primary"], 30],
    win: ["win", ["accent", "success", "primary"], 26], lose: ["lose", ["control", "line"], 12], draw: ["draw", ["primary", "control"], 12],
  };
  const waiting = [];
  let now = null, turn = 0, busy = false; // turn: a cleared scene must not start later

  function rain(colors, count, slow) {
    const box = document.createElement("div");
    box.className = "fx rain";
    box.setAttribute("aria-hidden", "true");
    document.body.append(box);
    const w = innerWidth, h = innerHeight;
    for (let i = 0; i < count; i++) {
      const d = dot(box, Math.random() * w, -20, colors[i % colors.length], 6 + (i % 3) * 3), side = (Math.random() - .5) * 160;
      d.animate([{ transform: "none", opacity: 1 }, { opacity: 1, offset: .8 }, { transform: `translate(${side}px, ${h * (.55 + Math.random() * .45)}px) rotate(${slow ? 0 : 360}deg)`, opacity: 0 }], { duration: (slow ? 1400 : 1200) + Math.random() * 350, delay: Math.random() * 250, easing: "steps(24)", fill: "both" });
    }
    setTimeout(() => box.remove(), 2000);
    return box;
  }
  const party = (kind) => { const [, colors, count] = KINDS[kind]; return colors && !still() ? rain(colors, count, kind === "lose") : null; };
  function next(id) {
    if (id !== turn) return;
    const s = waiting.shift();
    busy = !!s;
    if (!s) return;
    MC.sound.fx(KINDS[s.kind][0]);
    if (!still()) {
      const band = document.createElement("div"), b = document.createElement("b"), t = document.createElement("span");
      band.className = "scene " + s.kind;
      band.setAttribute("aria-hidden", "true");
      b.textContent = s.title;
      t.textContent = s.text || "";
      band.append(b, t);
      document.body.append(band);
      band.onanimationend = (e) => { if (e.target === band) band.remove(); };
      now = [band, party(s.kind)];
    }
    setTimeout(next, still() ? 700 : 1450, id);
  }

  // ---------- Shows: one at a time, never longer than two seconds, ended by any touch or key ----------
  let ending = null;
  // end(left): left = the player went to another screen
  function show(ms, end) {
    if (ending) ending();
    const skip = () => stop(), stop = (left) => { if (ending !== stop) return; ending = null; clearTimeout(timer); removeEventListener("pointerdown", skip, true); removeEventListener("keydown", skip, true); end(!!left); }, timer = setTimeout(skip, ms);
    ending = stop;
    addEventListener("pointerdown", skip, true);
    addEventListener("keydown", skip, true);
  }
  const tag = (name, cls, text) => { const e = document.createElement(name); e.className = cls; if (text !== undefined) e.textContent = text; return e; };

  // the boss: the screen goes dark and the face comes in; then `done`
  function boss(face, name, done) {
    if (still()) return done();
    const box = tag("div", "boss-in");
    box.setAttribute("aria-hidden", "true");
    box.append(tag("span", "", "Chefe"), face, tag("b", "", name));
    document.body.append(box);
    show(1250, (left) => { box.remove(); done(left); });
  }
  // the chest: it shakes once for each prize inside, and opens. Then `done`
  function chest(art, n, done) {
    if (still()) return done();
    const each = 260, timers = Array.from({ length: n }, (_, i) => setTimeout(() => { MC.sound.fx("card"); art.animate([{ translate: "0" }, { translate: "-6px -4px" }, { translate: "6px 0" }, { translate: "-3px -2px" }, { translate: "0" }], { duration: 220, easing: "steps(4)" }); }, i * each));
    timers.push(setTimeout(() => art.replaceWith(MC.scenery("caixa-aberta", "chest-art open")), n * each));
    show(n * each + 420, (left) => { timers.forEach(clearTimeout); if (left) return; MC.sound.fx(n > 1 ? "unlock" : "climb"); rain(["accent", "cl-chance", "success"], 8 * n + 6); done(); });
  }
  // the points of a move, one step after the other: the piece, each card in its turn, the multiplier, the total.
  // steps: [{t: name, add} or {t, mult: the multiplier from here on}, with the id of the card that did it]; card(id) = its node now
  // goal: the numbers shake when this move alone is worth a third of it, and catch fire when it is worth all of it
  function count(box, steps, gain, card, done, goal = 0) {
    if (still() || !steps.length) return done();
    const sum = tag("b", ""), what = tag("span", ""), each = Math.min(280, 640 / steps.length), timers = [];
    let points = 0, mult = 1;
    box.replaceChildren(sum, what);
    box.parentNode.classList.add("counting");
    const heat = () => { const x = goal ? (points * mult) / goal : 0; box.classList.toggle("warm", x >= 1 / 3); box.classList.toggle("fire", x >= 1); };
    heat();
    steps.forEach((s, i) => timers.push(setTimeout(() => {
      if (s.add) points += s.add; else mult = s.mult;
      sum.textContent = `${points} × ${mult}`;
      heat();
      what.textContent = s.add ? `${s.t} +${s.add}` : `${s.t} ×${s.mult}`;
      MC.sound.fx(s.id ? "card" : "step");
      const c = s.id && card(s.id);
      if (!c) return;
      c.classList.add("act");
      c.append(tag("em", "", s.add ? "+" + s.add : "×" + s.mult));
      timers.push(setTimeout(() => { c.classList.remove("act"); c.querySelectorAll("em").forEach((x) => x.remove()); }, 420));
    }, i * each)));
    timers.push(setTimeout(() => { sum.textContent = "+" + gain; what.textContent = "pontos"; }, steps.length * each));
    show(steps.length * each + 340, (left) => {
      timers.forEach(clearTimeout);
      steps.forEach((s) => { const c = s.id && card(s.id); if (c) { c.classList.remove("act"); c.querySelectorAll("em").forEach((x) => x.remove()); } });
      box.parentNode.classList.remove("counting");
      box.classList.remove("warm", "fire");
      if (!left) done();
    });
  }

  // the sound of each mark of the report; "livro" (book move) stays silent
  const STAMP = { brilhante: "great", otimo: "great", melhor: "great", excelente: "good", bom: "good", imprecisao: "slip", chance: "slip", erro: "miss", capivarada: "blunder" };
  let stamped = 0; // when the last mark sounded: going through moves quickly, the sound does not pile up
  MC.effects = {
    plan, after, party, show, boss, count, chest, STAMP,
    // the mark of a move hits its square: too big, then it settles. label = the name of the mark
    stamp(node, label) {
      const name = STAMP[label];
      if (!node || !name) return;
      if (performance.now() - stamped > 350) MC.sound.fx(name);
      stamped = performance.now();
      if (still()) return;
      node.classList.remove("stamp"); void node.offsetWidth; node.classList.add("stamp");
    },
    // the lines of a report fall one after the other; each part of it (a list, a title, a paragraph) plays one card sound.
    // gap = ms between parts: short where there are many. Only the first five parts sound
    cascade(box, gap = 250) {
      let part = 0;
      for (const block of [...box.children]) {
        const rows = block.matches("dl, ul") ? [...block.children] : [block];
        rows.forEach((r, i) => { r.classList.add("fall"); r.style.setProperty("--d", part * gap + i * 90 + "ms"); });
        if (part < 5) MC.sound.fx("card", (part * gap) / 1000);
        part++;
      }
    },
    // a message that stays on screen: it pops in, and the sound says that something was saved
    note(node, text) {
      node.textContent = text;
      node.hidden = false;
      MC.sound.fx("note");
      if (still()) return;
      node.classList.remove("pop"); void node.offsetWidth; node.classList.add("pop");
    },
    // something changed state: it jumps into place, with its sound
    pop(node, sound) {
      if (sound) MC.sound.fx(sound);
      if (still() || !node) return;
      node.classList.remove("pop"); void node.offsetWidth; node.classList.add("pop");
    },
    // called by every drawing of a board; one look per frame, when all is drawn
    watch(board) { board.frame = board.frame || requestAnimationFrame(() => { board.frame = 0; play(board); }); },
    // a right or a wrong answer, on the board where it was given
    answer(board, ok) {
      MC.magno.react(ok);
      MC.scenes.answered(ok);
      after(() => {
        MC.sound.fx(ok ? "right" : "wrong");
        if (still()) return;
        const stage = board.el.parentNode;
        if (!ok) shiver(stage, 0);
        stage.classList.remove("yes", "no");
        void stage.offsetWidth; // restart the animation
        stage.classList.add(ok ? "yes" : "no");
      });
    },
    // the same kind again replaces the one still waiting
    scene(kind, title, text) {
      if (MC.scenes.busy()) return MC.scenes.then(() => MC.effects.scene(kind, title, text)); // under a show nobody would see it
      const i = waiting.findIndex((s) => s.kind === kind);
      if (i >= 0) waiting.splice(i, 1);
      waiting.push({ kind, title, text });
      if (!busy) { busy = true; const id = ++turn; after(() => next(id)); }
    },
    // another screen: what was about the last one goes away
    clear() { MC.scenes.stop(); if (ending) ending(true); waiting.length = 0; turn++; busy = false; if (now) now.forEach((n) => n && n.remove()); now = null; },
    // Magno, or only his bubble, comes in (true) or leaves. Returns the animation, or null when nothing moves
    magno(node, on, whole) {
      MC.sound.fx(on ? "magnoIn" : "magnoOut");
      if (still()) return null;
      const out = whole ? { translate: "0 130%" } : { scale: .15, opacity: 0 }, home = whole ? { translate: "0" } : { scale: 1, opacity: 1 };
      return node.animate(on ? [out, home] : [home, out], { duration: on ? 260 : 180, easing: `steps(${on ? 6 : 4})`, fill: on ? "none" : "forwards" });
    },
  };
})(window.MC);
