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
  const DRAW = {
    redemoinho(i, x, y, t) {
      const [r, a] = polar[i], turn = a + 2.6 / (r + .35) + t * .12;
      return 2 + 1.1 * Math.sin(turn * 3 + Math.sin(r * 5 - t * .5) * 1.3) + .9 * Math.sin(r * 7 + turn * 2 - t * .35);
    },
    mare: (i, x, y, t) => 2 + 1.2 * Math.sin(y * .16 + Math.sin(x * .06 + t * .4) * 1.8 + t * .3) + .8 * Math.sin(x * .05 - y * .07 + t * .25),
    casas(i, x, y, t) {
      const u = x + 7 * Math.sin(y * .07 + t * .35), v = y + 7 * Math.sin(x * .06 + t * .3);
      return (Math.floor(u / 12) + Math.floor(v / 12)) & 1 ? 2.6 + Math.sin(x * .05 + t * .3) : .8;
    },
  };
  const rgb = (name) => { const h = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); };
  let colours = [];
  function frame() {
    const f = DRAW[set().backdrop], d = img.data;
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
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
    if (!timer && !document.hidden && DRAW[set().backdrop] && MC.motion.on()) timer = setInterval(step, FRAME);
  }
  function backdrop() {
    const on = !!DRAW[set().backdrop];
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
    colours = ["--bg", "--bd-1", "--bd-2", "--bd-3"].map(rgb);
    frame();
    run();
  }

  MC.look = {
    apply() {
      document.documentElement.dataset.board = set().board;
      document.documentElement.dataset.pieces = set().pieces;
      MC.restyle();
      backdrop();
    },
    // also after a change of theme or of the animations, which the drawing depends on
    choose(kind, id) { MC.profile.set("settings." + kind, id); MC.look.apply(); },
  };

  // ---------- Magno ----------
  function portrait(mood) {
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("class", "magno");
    svg.setAttribute("aria-hidden", "true");
    const draw = (parts, group) => Object.entries(parts).forEach(([c, d]) => {
      const p = document.createElementNS(SVG, "path");
      p.setAttribute("class", "mg-" + ({ "#": "ink", s: "stone", d: "shade", w: "lens", m: "moss", y: "scarf", mouth: "ink" })[c]);
      p.setAttribute("d", d);
      group.appendChild(p);
    });
    draw(MC.MAGNO.base, svg);
    const face = document.createElementNS(SVG, "g");
    svg.appendChild(face);
    svg.mood = (m) => { face.replaceChildren(); draw(MC.MAGNO.moods[m], face); };
    svg.mood(mood);
    return svg;
  }

  let mouth = null; // timer of the moving mouth
  function speak(svg, text, mood) {
    clearInterval(mouth);
    let open = false;
    if (set().voice && MC.motion.on()) mouth = setInterval(() => svg.mood((open = !open) ? "fala" : mood), 170);
    MC.sound.say(text, () => { clearInterval(mouth); svg.mood(mood); });
  }
  MC.magno = {
    portrait,
    // opts: mood, actions [[label, onclick, "primary"?]], quiet = only written (touching him makes him speak)
    say(box, text, opts = {}) {
      const mood = opts.mood || "calmo", svg = portrait(mood), b = document.createElement("button"), bubble = document.createElement("div"), p = document.createElement("p");
      box.classList.add("teacher");
      b.className = "face";
      b.setAttribute("aria-label", "Ouvir o Magno");
      b.append(svg);
      b.onclick = () => speak(svg, text, mood);
      bubble.className = "bubble";
      p.textContent = text;
      p.setAttribute("role", "status");
      bubble.append(p);
      if (opts.actions) {
        const row = document.createElement("div");
        row.className = "row";
        row.append(...opts.actions.map(([label, go, cls]) => Object.assign(document.createElement("button"), { textContent: label, onclick: go, className: cls || "" })));
        bubble.append(row);
      }
      box.replaceChildren(b, bubble);
      if (!opts.quiet) speak(svg, text, mood);
    },
  };
})(window.MC);
