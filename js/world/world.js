"use strict";
// The look of the site: moving backdrop, piece and board styles, and Magno's portrait with his speech.
(function (MC) {
  const $ = MC.$, SVG = "http://www.w3.org/2000/svg";
  const set = () => MC.profile.get().settings;

  // ---------- backdrop: 4 colours in big dots, drawn small and enlarged by the browser ----------
  const W = 128, H = 72, FRAME = 130, REST = 30000; // ms between drawings; stops after 30 s without use, to spare the battery
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  let ctx = null, img = null, clock = 0, timer = null, used = 0, polar = null;
  // value from 0 to 4 for a dot, at a time in seconds
  let scene = null; // a screen may ask for its own backdrop; "liso" is respected
  const kind = () => (scene && set().backdrop !== "liso" ? scene : set().backdrop);
  const DRAW = {
    redemoinho(i, x, y, t) {
      const [r, a] = polar[i], turn = a + 2.6 / (r + .35) + t * .12;
      return 2 + 1.1 * Math.sin(turn * 3 + Math.sin(r * 5 - t * .5) * 1.3) + .9 * Math.sin(r * 7 + turn * 2 - t * .35);
    },
    mare: (i, x, y, t) => 2 + 1.2 * Math.sin(y * .16 + Math.sin(x * .06 + t * .4) * 1.8 + t * .3) + .8 * Math.sin(x * .05 - y * .07 + t * .25),
    // rows of blocks falling, like an old arcade
    arcada: (i, x, y, t) => ((x >> 3) + (Math.floor(y - t * 3) >> 3)) % 3 ? .7 : 1.6 + ((Math.floor(y - t * 3) & 7) > 5 || (x & 7) > 5 ? 0 : 1.6),
    // the table of the Torre: slow smoke folding over itself
    mesa(i, x, y, t) {
      const u = x * .045 + 1.4 * Math.sin(y * .06 + t * .11), v = y * .07 + 1.4 * Math.sin(x * .04 - t * .09);
      return 2 + 1.5 * Math.sin(u + 1.7 * Math.sin(v + t * .07)) * Math.cos(v * .8 - u * .5 + t * .05);
    },
    // sparks going up over a glow
    brasas: (i, x, y, t) => (y / H) * 2.2 + .7 * Math.sin(x * .09 + t * .5 + Math.sin(y * .1 + t)) + ((x * 7 + Math.floor((y + t * 5) / 3) * 13) % 41 ? 0 : 2.4),
    // diamonds of a card back, breathing
    naipes(i, x, y, t) {
      const d = Math.abs(((x + t * 1.5) % 16) - 8) + Math.abs(((y + t * .8) % 16) - 8);
      return d < 4 + Math.sin(t * .6 + x * .04) ? 2.7 : d < 6.5 ? 1.5 : .8;
    },
    casas(i, x, y, t) {
      const u = x + 7 * Math.sin(y * .07 + t * .35), v = y + 7 * Math.sin(x * .06 + t * .3);
      return (Math.floor(u / 12) + Math.floor(v / 12)) & 1 ? 2.6 + Math.sin(x * .05 + t * .3) : .8;
    },
  };
  const rgb = (name) => { const h = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); };
  let colours = [], calm = false, room = null, walls = []; // calm: screens for reading and studying, where the drawing only hints
  function frame() {
    const f = DRAW[kind()], d = img.data, art = room, wide = art ? art[0].length : 1, from = art ? H - art.length : H;
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
      const at = y >= from ? art[y - from][x % wide] : "."; // the furniture of the area stands in front of the pattern
      if (at !== ".") { const c = walls[at]; d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255; continue; }
      const v = f(i, x, y, clock) + (BAYER[(y & 3) * 4 + (x & 3)] / 16 - .5) * .9, c = colours[v < 1 ? 0 : v < 2 ? 1 : v < 3 ? 2 : 3];
      d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  function step() {
    if (document.hidden || Date.now() - used > REST) { clearInterval(timer); timer = null; return; }
    clock += FRAME / 1000;
    frame();
  }
  function run() {
    used = Date.now();
    if (!timer && !document.hidden && DRAW[kind()] && MC.motion.on()) timer = setInterval(step, FRAME);
  }
  function backdrop() {
    const on = !!DRAW[kind()];
    $("backdrop").hidden = !on;
    clearInterval(timer);
    timer = null;
    if (!on) return;
    if (!ctx) {
      ctx = $("backdrop").getContext("2d");
      img = ctx.createImageData(W, H);
      polar = Array.from({ length: W * H }, (_, i) => { const x = ((i % W) - W / 2) / H, y = (Math.floor(i / W) - H / 2) / H; return [Math.hypot(x, y) * 2, Math.atan2(y, x)]; });
      ["pointermove", "pointerdown", "keydown", "scroll"].forEach((e) => addEventListener(e, run, { passive: true }));
    }
    const [bg, ...rest] = ["--bg", "--bd-1", "--bd-2", "--bd-3"].map(rgb), share = calm ? .25 : .6;
    walls = [bg, ...rest];
    colours = [bg, ...rest.map((c) => c.map((v, i) => Math.round(bg[i] + (v - bg[i]) * share)))];
    frame();
    run();
  }

  MC.look = {
    // area: what stands at the bottom (MC.ROOMS); none in the screens without an area
    scene(name, quiet, area) {
      const next = MC.ROOMS[area] ? area : "";
      if (name === scene && quiet === calm && next === MC.look.room) return;
      scene = name; calm = quiet; MC.look.room = next;
      room = next ? MC.ROOMS[next].split(" ") : null;
      requestAnimationFrame(backdrop);
    },
    room: "",
    apply() {
      const root = document.documentElement;
      MC.profile.applyTheme();
      root.dataset.palette = set().palette;
      root.dataset.letter = set().letter;
      root.toggleAttribute("data-tv", set().tv);
      root.dataset.board = set().board;
      root.dataset.pieces = set().pieces;
      MC.restyle();
      backdrop();
    },
    // also after a change of theme or of the animations, which the drawing depends on
    choose(kind, id) { MC.profile.set("settings." + kind, id); MC.look.apply(); },
  };

  // ---------- Magno ----------
  // Layers that move by themselves (css/motion.css): the head breathes, the scarf sways, the eyes look, the hand comes up to point
  const part = (name, cls) => { const e = document.createElementNS(SVG, name); if (cls) e.setAttribute("class", cls); return e; };
  const dots = (cls, d) => { const p = part("path", cls); p.setAttribute("d", d); return p; };
  const TONE = { "#": "mg-ink", s: "mg-stone", d: "mg-shade", w: "mg-lens", m: "mg-moss", y: "mg-scarf" };
  function portrait(mood) {
    const svg = part("svg", "magno"), A = MC.MAGNO, layer = (cls, paths) => { const g = part("g", cls); g.append(...Object.entries(paths).map(([c, d]) => dots(TONE[c], d))); return g; };
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const { chest, tail, hand, head, moss } = A.layers, face = part("g", "mg-face"), top = { lids: dots("mg-stone", ""), eyes: dots("mg-ink mg-eyes", ""), brows: dots("mg-moss mg-brows", ""), mouth: dots("mg-ink", "") };
    face.append(layer("", head), top.lids, top.eyes, layer("mg-lid", A.blink), top.brows, layer("mg-whiskers", moss), top.mouth);
    svg.append(layer("", chest), layer("mg-tail", tail), face, layer("mg-hand", hand));
    let now = mood;
    svg.mood = (m) => { now = m; for (const k in top) top[k].setAttribute("d", A.moods[m][k]); };
    svg.talk = (open) => { top.mouth.setAttribute("d", A.moods[open ? "fala" : now].mouth); svg.classList.toggle("talks", open); };
    svg.look = (x, y) => { top.eyes.style.transform = `translate(${x}px, ${y}px)`; };
    svg.mood(mood);
    return svg;
  }

  // He blinks and glances around while someone is there; after a while without a touch he stands still, to spare the battery
  const alive = { used: 0, timer: null, back: null }, IDLE = 45000;
  const all = (fn) => document.querySelectorAll(".magno").forEach(fn);
  const center = () => all((m) => m.look(0, 0));
  function lookAt(x, y, ms = 1500) {
    if (!MC.motion.on()) return;
    const side = (v) => (Math.abs(v) < 40 ? 0 : Math.sign(v));
    all((m) => { const r = m.getBoundingClientRect(); m.look(side(x - r.left - r.width / 2), side(y - r.top - r.height / 2)); });
    clearTimeout(alive.back);
    alive.back = setTimeout(center, ms);
  }
  function live() {
    if (document.hidden || !MC.motion.on() || Date.now() - alive.used > IDLE) { clearInterval(alive.timer); alive.timer = null; document.documentElement.classList.add("still"); return; }
    const luck = Math.random();
    if (luck < .16) { all((m) => m.classList.add("blinks")); setTimeout(() => all((m) => m.classList.remove("blinks")), 150); }
    else if (luck < .2) { all((m) => m.look(Math.random() < .5 ? -1 : 1, 0)); clearTimeout(alive.back); alive.back = setTimeout(center, 900); }
  }
  function wake() {
    alive.used = Date.now();
    if (alive.timer || !MC.motion.on()) return;
    document.documentElement.classList.remove("still");
    alive.timer = setInterval(live, 500);
  }

  let mouth = null; // timer of the moving mouth
  // only the mouth: the words come from a recording
  function talking(on) {
    clearInterval(mouth);
    if (!M.face) return;
    let open = false;
    if (on && MC.motion.on()) mouth = setInterval(() => M.face.talk((open = !open)), 170); else M.face.talk(false);
  }
  function speak(svg, text, mood) {
    if (set().voice) MC.listen.stop(); // one voice at a time
    clearInterval(mouth);
    let open = false;
    if (set().voice && MC.motion.on()) mouth = setInterval(() => svg.talk((open = !open)), 170);
    MC.sound.say(text, () => { clearInterval(mouth); svg.talk(false); svg.mood(mood); });
  }
  const buttons = (actions, after) => actions.map(([label, go, cls]) => Object.assign(document.createElement("button"), { textContent: label, className: cls || "", onclick: () => { after(); go(); } }));

  // Magno floats over every screen. Touching him brings his last words back, or a tip about the screen
  const M = { face: null, last: null, tips: {}, screen: "", nth: {}, seen: new Set(), timer: null, leaving: null };
  // quiet: no exit to watch, the whole screen is changing
  function open(on, quiet) {
    if (M.dock) { // his place is fixed: the last words stay, only the buttons leave
      clearTimeout(M.timer);
      $("mg-bubble").hidden = false;
      if (!on) $("mg-actions").replaceChildren();
      if (!$("mg-text").textContent) $("mg-text").textContent = "Antes de mover: xeques, capturas e ameaças.";
      return;
    }
    const bubble = $("mg-bubble"), was = !bubble.hidden && !M.leaving, whole = !set().mentor, node = whole ? $("mentor") : bubble;
    clearTimeout(M.timer);
    if (on) news(false);
    $("mg-face").setAttribute("aria-expanded", on);
    if (on || quiet) {
      if (M.leaving) M.leaving.cancel();
      M.leaving = null;
      bubble.hidden = !on;
      if (on && !was) MC.effects.magno(node, true, whole);
    } else if (was) {
      const a = (M.leaving = MC.effects.magno(node, false, whole)), end = () => { bubble.hidden = true; if (a) a.cancel(); M.leaving = null; };
      if (a) a.onfinish = end; else end();
    }
  }
  // on a phone he shares the screen: a remark leaves at the first touch elsewhere, and a question pushes the board up, out from under it
  const small = () => matchMedia("(max-width: 860px)").matches;
  function clear() {
    const board = document.querySelector(".section.on .board-stage");
    if (!board) return;
    const b = board.getBoundingClientRect(), over = b.bottom + 8 - $("mg-bubble").getBoundingClientRect().top, room = b.top - document.querySelector(".top").offsetHeight - 4;
    if (over > 0 && room > 0) scrollBy({ top: Math.min(over, room), behavior: MC.motion.on() ? "smooth" : "auto" });
  }
  // a mark on his face: he has something to say, and waits for the touch
  function news(on) {
    M.news = on;
    $("mg-face").classList.toggle("news", on);
    $("mg-face").setAttribute("aria-label", on ? "Ouvir o que o Magno tem a dizer" : "Falar com o Magno");
  }
  // his words appear little by little while the mouth moves. The whole text is there from the start, for screen readers; a touch shows it at once
  function write(text) {
    const p = $("mg-text"), rest = put("span", text, "unsaid"), said = document.createTextNode("");
    let i = 0, open = false;
    p.replaceChildren(said, rest);
    const end = () => { clearInterval(M.pen); removeEventListener("pointerdown", end); p.textContent = text; M.face.talk(false); };
    addEventListener("pointerdown", end);
    M.endPen = end;
    M.pen = setInterval(() => { i += 2; said.data = text.slice(0, i); rest.textContent = text.slice(i); if (i % 8 === 0) M.face.talk((open = !open)); if (i >= text.length) end(); }, 24);
  }
  function tell(text, opts = {}) {
    const mood = opts.mood || "calmo";
    if (M.endPen) M.endPen();
    M.endPen = null;
    clearTimeout(M.back); // a look from before must not undo this one
    M.last = { text, opts };
    M.face.mood(mood);
    M.face.classList.toggle("points", !!opts.actions);
    if (MC.motion.on()) write(text); else $("mg-text").textContent = text;
    $("mg-actions").replaceChildren(...buttons(opts.actions || [], () => open(false)));
    if (opts.quiet && small() && set().mentor && !M.dock) { open(false); news(true); return; } // on a phone only what was asked for, or needs an answer, opens by itself
    open(true);
    // without a question he goes quiet again after time to read twice; touching him brings the words back
    if (!opts.actions && !opts.stay && !M.dock) M.timer = setTimeout(() => open(false), small() ? 3000 + text.length * 60 : 5000 + text.length * 90);
    if (opts.actions && small() && !M.dock) clear();
    $("mg-face").classList.remove("bob");
    requestAnimationFrame(() => requestAnimationFrame(() => $("mg-face").classList.add("bob"))); // two frames: the animation starts again
    if (!opts.quiet) MC.scenes.then(() => { if (M.last && M.last.text === text) speak(M.face, text, mood); }); // during a show he has other lines
  }
  function tip() {
    const list = M.tips[M.screen] || [], n = (M.nth[M.screen] = (M.nth[M.screen] ?? -1) + 1);
    if (list.length) tell(list[n % list.length]);
  }
  // blocks of MC.explain: a title, paragraphs and one line for each move
  const put = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text, className: cls || "" });
  const blocks = (list) => list.flatMap(({ h, p = [], ol = [] }) => {
    const line = (t) => { const li = put("li", ""), i = t.indexOf(": "); li.append(put("b", t.slice(0, i)), t.slice(i)); return li; }, box = document.createElement("ol");
    box.append(...ol.map(line));
    return [put("h3", h), ...p.map((t) => put("p", t)), ...(ol.length ? [box] : [])];
  });
  // his explanation, in the page and beside the exercise: it covers nothing and does not go away by itself.
  // Where he has a place of his own he says the one thing that matters now, and the whole text waits folded
  function card(node, list, mood = "calmo") {
    node.hidden = !list || !list.length;
    node.classList.remove("folded");
    if (node.hidden) return node.replaceChildren();
    const lead = M.dock && !node.closest(".foot") && MC.explain.lead(list);
    if (lead) {
      tell(lead.text, { quiet: true, stay: true, mood });
      node.hidden = !lead.more;
      node.classList.add("folded");
      const box = put("details", ""), text = put("div", "", "said");
      text.append(...blocks(list));
      box.append(put("summary", lead.more), text);
      return node.replaceChildren(...(lead.more ? [box] : []));
    }
    const body = put("div", "", "said"), top = put("div", "", "row");
    top.append(...(set().mentor ? [portrait(mood)] : []), put("h2", "Magno explica"));
    body.append(...blocks(list));
    node.replaceChildren(top, body);
  }
  MC.magno = {
    portrait, tell, blocks, card,
    // he has a column of his own (style.css): what he says covers nothing
    wide: () => !!M.dock || (matchMedia("(min-width: 1180px)").matches && set().mentor),
    close: () => open(false),
    // a new screen: he introduces it once a visit, and then waits to be called
    enter(screen, silent) {
      if (M.endPen) M.endPen(); // words still being written belong to the screen left behind
      M.endPen = null;
      M.screen = screen;
      M.silent = silent;
      const away = $("mentor").hidden || !M.last && !M.seen.size;
      $("mentor").hidden = screen === "chegada"; // there he is already on the page
      M.last = null;
      M.dock = set().mentor && document.querySelector(`#tab-${screen} .talk`); // a screen may keep a place for him, beside the board
      (M.dock || document.body).append($("mentor"));
      $("mg-text").textContent = "";
      news(false);
      open(false, true);
      if (away && screen !== "chegada" && set().mentor) MC.effects.magno($("mentor"), true, true);
      if (M.face) { M.face.mood("calmo"); M.face.classList.remove("points"); }
      const list = M.tips[screen];
      if (silent || !list || M.seen.has(screen)) return;
      M.seen.add(screen);
      M.nth[screen] = 0;
      tell(list[0], { quiet: true });
    },
    // news on top of what he is already saying, so its buttons and his face are not lost
    add(text, action) {
      const l = !$("mg-bubble").hidden && M.last && (M.last.opts.actions || M.last.opts.stay) ? M.last : null, actions = [...(l && l.opts.actions || []), ...(action ? [action] : [])];
      tell(l ? l.text + " " + text : text, { mood: "feliz", ...(l && l.opts), actions: actions.length ? actions : null });
    },
    // a look, without words
    react(ok) {
      if (!M.face) return;
      M.face.mood(ok ? "feliz" : "estranha");
      if (MC.motion.on()) M.face.animate(ok ? [{ translate: "0" }, { translate: "0 -22%", scale: "1 1.08" }, { translate: "0 4%", scale: "1.06 .94" }, { translate: "0" }] : [{ rotate: "0deg" }, { rotate: "-9deg", offset: .3 }, { rotate: "-9deg", offset: .75 }, { rotate: "0deg" }], { duration: ok ? 420 : 900, easing: "steps(6)" });
      clearTimeout(M.back); M.back = setTimeout(() => M.face.mood("calmo"), 1800);
    },
    look: lookAt, talk: talking,
    // while the engine checks a move
    think(on) { if (M.face) { clearTimeout(M.back); M.face.mood(on ? "pensa" : "calmo"); } },
    apply() { $("mentor").classList.toggle("away", !set().mentor); },
    async init() {
      M.face = portrait("calmo");
      ["pointermove", "pointerdown", "keydown", "scroll"].forEach((e) => addEventListener(e, wake, { passive: true }));
      wake();
      $("mg-face").append(M.face);
      $("mg-face").onclick = () => {
        const shown = !$("mg-bubble").hidden, l = M.last;
        if (M.dock) return l ? tell(l.text, { ...l.opts, quiet: false }) : tip();
        if (!shown && l && (l.opts.actions || M.news)) return tell(l.text, { ...l.opts, quiet: false });
        if (shown && l && l.opts.quiet) { l.opts.quiet = false; return tell(l.text, l.opts); } // written only: now he says it
        if (shown && l && l.opts.actions) return open(false);
        tip();
      };
      addEventListener("pointerdown", (e) => { if (small() && !$("mentor").contains(e.target) && !$("mg-bubble").hidden && !(M.last && M.last.opts.actions)) open(false); });
      $("mg-close").onclick = () => { open(false); MC.sound.hush(); $("mg-face").focus(); };
      MC.magno.apply();
      M.tips = await fetch("data/magno/falas.json").then((r) => r.json()).catch(() => ({}));
      if (!M.last && M.screen) MC.magno.enter(M.screen, M.silent); // the first screen opened before the lines arrived
    },
    // the large Magno inside a screen (Chegada)
    say(box, text, opts = {}) {
      const mood = opts.mood || "calmo", svg = portrait(mood), b = document.createElement("button"), bubble = document.createElement("div"), p = document.createElement("p"), row = document.createElement("div");
      box.classList.add("teacher");
      svg.classList.toggle("points", !!(opts.actions || []).length);
      const first = !box.firstChild;
      b.className = "face";
      b.setAttribute("aria-label", "Ouvir o Magno");
      b.append(svg);
      b.onclick = () => speak(svg, text, mood);
      bubble.className = "bubble";
      p.textContent = text;
      p.setAttribute("role", "status");
      row.className = "row";
      row.append(...buttons(opts.actions || [], () => {}));
      bubble.append(p, row);
      box.replaceChildren(b, bubble);
      if (first) MC.effects.magno(b, true);
      speak(svg, text, mood);
    },
  };

  // face of an opponent of the Torre, and the drawing of a card (MC.cardArt)
  MC.botFace = (id) => drawing(MC.FACES[id], "bot-face", (c) => ({ "#": "--mg-ink", w: "--pc-white" }[c] || `--bt-${id}-${c}`));
  // one of the ten Torres on the horizon, in the colour --tw of whoever shows it
  MC.skyline = (id) => {
    const art = MC.SKYLINE[id], svg = drawing({ a: art.a, b: art.b, c: art.c, w: art.w }, "skyline", (c) => ({ a: "--tw", b: "--tw-2", c: "--tw-3", w: "--tw-lit" })[c]);
    svg.setAttribute("viewBox", `0 ${art.size[1] - 18} 16 18`); // all stand on the same ground
    return svg;
  };
  MC.cardArt = (id) => drawing(MC.CARD_ART[id], "card-art", (c) => ({ "#": "--mg-ink", w: "--mg-lens", c: "--mg-scarf", a: "--kind", b: "--kind-2" })[c]);
  MC.badge = (stage) => drawing(MC.BADGE, "badge-art", (c) => ({ "#": "--mg-ink", w: "--mg-lens", c: "--mg-scarf", a: `--st-${stage}`, b: `--st-${stage}-2` })[c]);
  // the box of pieces of the trail, for other screens
  MC.scenery = (name, cls) => { const { size, ...art } = MC.SCENE[name], svg = drawing(art, cls, (c) => ({ "#": "--mg-ink", a: "--mg-scarf", b: "--mp-now-2", c: "--mg-shade", w: "--mg-lens" })[c]); svg.setAttribute("viewBox", `0 0 ${size[0]} ${size[1]}`); return svg; };
  function drawing(parts, cls, color) {
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", "0 0 16 16");
    svg.setAttribute("class", cls);
    svg.setAttribute("aria-hidden", "true");
    for (const [c, d] of Object.entries(parts)) {
      const p = document.createElementNS(SVG, "path");
      p.setAttribute("d", d);
      p.style.fill = `var(${color(c)})`;
      svg.append(p);
    }
    return svg;
  }
})(window.MC);
