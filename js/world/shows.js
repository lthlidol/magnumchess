"use strict";
// The seven shows of Magno, over the whole screen: drawing, light and sound, with no image or audio file.
// This file is dist/cenas.js, downloaded only before the first show (js/world/scenes.js, which also decides when each one plays).
// Times are in ms from the beginning of the show. The stage is a drawing 128 wide: a board of squares of 16, and Magno, 2 units to each of his dots.
(function (MC) {
  const NS = "http://www.w3.org/2000/svg",
    A = MC.MAGNO,
    PC = MC.SPRITES.classico;
  const hue = (n) => `var(--${n})`,
    INK = hue("mg-ink"),
    DEEP = hue("sc-deep"),
    WHITE = hue("sc-white"),
    GOLD = hue("mg-scarf"),
    LIGHT = hue("mg-lens"),
    GREEN = hue("mg-moss"),
    BLUE = hue("sc-blue");
  const TONE = { "#": INK, s: hue("mg-stone"), d: hue("mg-shade"), w: LIGHT, m: GREEN, y: GOLD };
  // colours are tokens, and only a style can read them
  const mk = (n, at = {}, ...f) => {
    const e = document.createElementNS(NS, n);
    for (const k in at)
      if (/^(fill|stroke|font-family)$/.test(k)) e.style.setProperty(k, at[k]);
      else e.setAttribute(k, at[k]);
    e.append(...f);
    return e;
  };
  const layer = (o) => Object.entries(o).map(([c, d]) => mk("path", { fill: TONE[c], d }));
  const el = (n, c) => Object.assign(document.createElement(n), { className: c });

  // one show, from the opening to the end. done() runs once, however it ends. Returns the function that ends it
  MC.playScene = function (name, done) {
    const box = el("div", "show-box"),
      said = el("p", "show-said"),
      tip = el("p", "show-tip"),
      skip = el("button", "show-skip");
    said.setAttribute("role", "status");
    skip.textContent = "Pular";
    said.hidden = tip.hidden = true;
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-label", "Magno");
    const L = {
      beams: mk("g"),
      floor: mk("g"),
      night: mk("rect", { x: -400, y: -400, width: 928, height: 900, fill: hue("sc-night"), opacity: 0 }),
      back: mk("g"),
      shadow: mk("rect", { x: 38, y: 66, width: 52, height: 2, fill: DEEP, opacity: 0.45 }),
      rig: mk("g"),
      fx: mk("g"),
    };
    const pit = mk("g", {}, L.rig),
      world = mk(
        "g",
        {},
        mk("clipPath", { id: "show-ground" }, mk("rect", { x: -400, y: -400, width: 928, height: 466 })),
        L.beams,
        mk("rect", { x: -400, y: 64, width: 928, height: 400, fill: DEEP }),
        L.floor,
        L.night,
        L.back,
        L.shadow,
        pit,
        L.fx,
      );
    const svg = mk("svg", { viewBox: "0 0 128 112", "aria-hidden": "true" }, world);
    box.append(svg, said, tip, skip);

    // ---------- sound: the desk of js/world/sound.js, or silence ----------
    const desk = MC.sound.desk(),
      ctx = desk && desk.ctx,
      noise = desk && desk.noise;
    let bus = desk && desk.bus(),
      t0 = ctx ? ctx.currentTime + 0.02 : 0;
    const hz = (m) => 440 * 2 ** ((m - 69) / 12),
      audible = () => !!bus;
    const freshBus = () => {
      if (!ctx) return;
      const m = bus;
      m.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
      setTimeout(() => m.disconnect(), 200);
      bus = desk.bus();
    };
    const rebase = () => {
      if (ctx) t0 = ctx.currentTime + 0.02;
    }; // the sounds count from now on
    // a note; `after` = ms from the beginning, `to` = the note it slides to
    function note(m, after, { type = "triangle", vol = 0.15, dur = 0.2, low = 0, to = null, attack = 0.005 } = {}) {
      if (!audible()) return;
      const t = t0 + after / 1000,
        o = ctx.createOscillator(),
        g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(hz(m), t);
      if (to !== null) o.frequency.exponentialRampToValueAtTime(hz(to), t + dur);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      let f = o.connect(g);
      if (low) {
        const l = ctx.createBiquadFilter();
        l.type = "lowpass";
        l.frequency.value = low;
        f = g.connect(l);
      }
      f.connect(bus);
      o.start(t);
      o.stop(t + dur + 0.03);
    }
    function hiss(after, { vol = 0.15, dur = 0.1, type = "highpass", from = 5000, to = from, q = 0.7, attack = 0.003 } = {}) {
      if (!audible()) return;
      const t = t0 + after / 1000,
        s = ctx.createBufferSource(),
        f = ctx.createBiquadFilter(),
        g = ctx.createGain();
      s.buffer = noise;
      s.loop = true;
      f.type = type;
      f.Q.value = q;
      f.frequency.setValueAtTime(from, t);
      f.frequency.exponentialRampToValueAtTime(to, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f).connect(g).connect(bus);
      s.start(t, Math.random());
      s.stop(t + dur + 0.03);
    }
    const thud = (after, f = 1) => {
      note(36, after, { vol: 0.5 * f, dur: 0.22, low: 500, to: 27 });
      hiss(after, { vol: 0.22 * f, dur: 0.12, type: "lowpass", from: 1400, to: 200 });
    };
    const bell = (m, after, vol = 0.1) => {
      note(m, after, { type: "sine", vol, dur: 0.7 });
      note(m + 12, after, { type: "sine", vol: vol * 0.4, dur: 0.4 });
    };
    const blip = (m, after, vol = 0.07) => note(m, after, { type: "square", vol, dur: 0.14, low: 3000 });
    const clap = (after, vol = 0.16) => [0, 14, 30].forEach((d) => hiss(after + d, { vol, dur: 0.07, type: "bandpass", from: 1700, q: 1.2 }));

    // ---------- the board ----------
    const tiles = [];
    for (let r = 0; r < 9; r++) {
      tiles.push([]);
      for (let c = -10; c < 18; c++) {
        const q = mk("rect", { x: c * 16, y: 64 + r * 16, width: 16.1, height: 16.1 });
        q.style.transformBox = "fill-box";
        q.style.transformOrigin = "50% 50%";
        q.c = c;
        q.r = r;
        tiles[r][c + 10] = q;
        L.floor.append(q);
      }
    }
    const tint = (q, color) => {
        q.style.fill = color;
      },
      paint = (q) => tint(q, (q.r + q.c) & 1 ? TONE.d : hue("sc-tile")),
      all = tiles.flat();
    all.forEach(paint);
    const fan = mk("g");
    for (let i = 0; i < 10; i++) fan.append(mk("path", { d: "M64 42L10 -400H118z", fill: i % 2 ? GOLD : BLUE, transform: `rotate(${i * 36} 64 42)` }));
    L.beams.append(fan);
    L.beams.style.opacity = 0;
    fan.style.transformOrigin = "64px 42px";

    // ---------- Magno, in layers ----------
    const runs = (d) => [...d.matchAll(/M(\d+) (\d+)h(\d+)/g)].map((m) => m.slice(1).map(Number)),
      jun = (l) => l.map(([x, y, w]) => `M${x} ${y}h${w}v1h-${w}z`).join("");
    const headRuns = {},
      merlonRuns = [{}, {}, {}];
    for (const [c, d] of Object.entries(A.layers.head)) {
      const l = runs(d);
      headRuns[c] = jun(l.filter((r) => r[1] > 2));
      l.filter((r) => r[1] <= 2).forEach((r) => {
        const i = r[0] < 8 ? 0 : r[0] < 16 ? 1 : 2;
        (merlonRuns[i][c] ??= []).push(r);
        if (r[1] === 2) for (let y = 3; y < 7; y++) merlonRuns[i][c].push([r[0], y, r[2]]);
      });
    }
    const merlons = merlonRuns.map((o) => mk("g", {}, ...layer(Object.fromEntries(Object.entries(o).map(([c, l]) => [c, jun(l)])))));
    const top = { lids: mk("path", { fill: TONE.s }), eyes: mk("path", { fill: TONE["#"] }), brows: mk("path", { fill: TONE.m }), mouth: mk("path", { fill: TONE["#"] }) };
    const lids = mk("g", { opacity: 0 }, ...layer(A.blink)),
      whiskers = mk("g", {}, ...layer(A.layers.moss)),
      hand = mk("g", { opacity: 0 }, ...layer(A.layers.hand)),
      tail = mk("g", {}, ...layer(A.layers.tail)),
      gaze = mk("g", {}, top.eyes);
    const lens = mk("clipPath", { id: "show-lens" }, mk("path", { d: "M6 8h4v3h-4zM14 8h4v3h-4z" })),
      glare = mk("path", { d: "M-6 12l3-5h3l-3 5z", fill: WHITE }),
      shine = mk("path", { d: "M6 8h4v3h-4zM14 8h4v3h-4z", fill: WHITE, opacity: 0 }),
      glass = mk("g", { "clip-path": "url(#show-lens)" }, glare);
    const head_ = mk("g", {}, ...merlons, ...layer(headRuns), top.lids, gaze, lids, shine, glass, top.brows, whiskers, top.mouth),
      breath = mk("g", {}, head_),
      sway = mk("g", {}, tail);
    const body = mk("g", { transform: "translate(40 18) scale(2)" }, lens, mk("g", {}, ...layer(A.layers.chest)), sway, breath, hand),
      rig = L.rig;
    rig.append(body);
    rig.style.transformOrigin = "64px 66px";
    for (const e of [head_, whiskers, top.brows, tail]) e.style.transformBox = "fill-box";
    head_.style.transformOrigin = "50% 100%";
    tail.style.transformOrigin = "50% 0";
    whiskers.style.transformOrigin = "50% 50%";

    let now = "calmo",
      asleep = false;
    const mood = (m) => {
      now = m;
      for (const k in top) top[k].setAttribute("d", A.moods[m][k]);
    };
    mood("calmo");

    // ---------- engine ----------
    let mouth = null,
      over = false,
      onAct = null;
    const timers = [],
      moves = [];
    const move = (e, f, o) => {
      const a = e.animate(f, typeof o === "number" ? { duration: o } : o);
      moves.push(a);
      return a;
    };
    const after = (t, fn) => timers.push(setTimeout(fn, t)),
      T = (x = 0, y = 0, r = "") => `translate(${x}px,${y}px) ${r}`;
    move(breath, [{ transform: "translateY(0)" }, { transform: "translateY(.5px)" }], { duration: 1700, iterations: Infinity, direction: "alternate", easing: "steps(2)" });
    move(sway, [{ transform: "translateX(0)" }, { transform: "translateX(-.5px)" }], { duration: 2100, iterations: Infinity, direction: "alternate", easing: "steps(2)" });
    const blinks = setInterval(() => {
      if (asleep || Math.random() > 0.3) return;
      lids.setAttribute("opacity", 1);
      setTimeout(() => asleep || lids.setAttribute("opacity", 0), 130);
    }, 900);
    // he speaks with his own voice, the one of the site
    function say(text, t = 0, m) {
      after(t, () => {
        if (m) mood(m);
        said.textContent = text;
        said.hidden = false;
        move(said, [{ transform: "translateY(10px) scale(.7)" }, { transform: "translateY(-3px) scale(1.05)", offset: 0.7 }, { transform: "none" }], { duration: 220, easing: "steps(5)" });
        clearInterval(mouth);
        let a = false,
          quietAt = performance.now() + text.length * 45;
        const close = () => {
          clearInterval(mouth);
          top.mouth.setAttribute("d", A.moods[now].mouth);
        };
        mouth = setInterval(() => {
          a = !a;
          top.mouth.setAttribute("d", A.moods[a ? "fala" : now].mouth);
          if (performance.now() > quietAt) close();
        }, 130);
        MC.sound.say(text, () => {});
      });
    }
    const bit = (x, y, s, color, dx, dy, ms = 600, drop = 10) => {
      const p = mk("rect", { x, y, width: s, height: s, fill: color });
      L.fx.append(p);
      move(
        p,
        [
          { transform: T(), opacity: 1 },
          { transform: T(dx * 0.7, dy), opacity: 1, offset: 0.5 },
          { transform: T(dx, dy + drop), opacity: 0 },
        ],
        { duration: ms, easing: "steps(10)", fill: "forwards" },
      ).onfinish = () => p.remove();
    };
    const burst = (x, y, n, colors, reach = 26, ms = 620) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 + 0.2;
        bit(x, y, i % 3 ? 2 : 3, colors[i % colors.length], Math.cos(a) * reach, Math.sin(a) * reach, ms, 5);
      }
    };
    const sparkle = (x, y, k = 1, ms = 520) => {
      const g = mk("g", {}, mk("path", { d: "M-1 -8h2v6h6v2h-6v6h-2v-6h-6v-2h6z", fill: LIGHT, transform: `translate(${x} ${y})` }));
      g.style.transformOrigin = `${x}px ${y}px`;
      L.fx.append(g);
      move(g, [{ scale: 0 }, { scale: 1.5 * k, offset: 0.4 }, { scale: 0 }], { duration: ms, easing: "steps(7)", fill: "both" });
    };
    const ring = (x, y, color = GOLD, to = 3, ms = 420) => {
      const a = mk("rect", { x: x - 8, y: y - 8, width: 16, height: 16, fill: "none", stroke: color, "stroke-width": 2 });
      a.style.transformOrigin = `${x}px ${y}px`;
      L.fx.append(a);
      move(
        a,
        [
          { scale: 0.3, opacity: 1 },
          { scale: to, opacity: 0 },
        ],
        { duration: ms, easing: "steps(8)", fill: "both" },
      );
    };
    const sign = (t, x, y, s, dx, dy, ms, color = GOLD) => {
      const e = mk("text", { x, y, "font-size": s, "font-family": hue("font-display"), fill: color, stroke: DEEP, "stroke-width": 1.2, "paint-order": "stroke" }, t);
      L.fx.append(e);
      move(
        e,
        [
          { transform: T(0, 6), opacity: 0 },
          { transform: T(), opacity: 1, offset: 0.12 },
          { transform: T(dx, dy), opacity: 1, offset: 0.75 },
          { transform: T(dx * 1.3, dy * 1.3), opacity: 0 },
        ],
        { duration: ms, easing: "steps(14)", fill: "forwards" },
      );
    };
    const dust = (x, y, n = 8, f = 1) => {
      for (let i = 0; i < n; i++) bit(x + (i % 2 ? 4 : -4), y, i % 3 ? 2 : 3, i % 2 ? TONE.s : TONE.d, (i % 2 ? 1 : -1) * (6 + i * 2.2) * f, -3 - (i % 4) * 3, 460, 5);
    };
    const shake = (k = 3, ms = 260) =>
      move(world, [{ transform: T() }, { transform: T(-k, k * 0.6) }, { transform: T(k, -k * 0.5) }, { transform: T(-k * 0.6, k * 0.3) }, { transform: T(k * 0.3) }, { transform: T() }], {
        duration: ms,
        easing: "steps(2)",
      });
    // the board ripples, starting at a square
    const ripple = (c0, r0, height = 4, color) =>
      all.forEach((q) => {
        const d = Math.hypot(q.c - c0, q.r - r0);
        if (d > 7) return;
        move(q, [{ transform: T() }, { transform: T(0, -height * (1 - d / 8)) }, { transform: T(0, 1) }, { transform: T() }], { duration: 260, delay: d * 48, easing: "steps(4)" });
        if (color && d < 5)
          after(d * 48, () => {
            tint(q, color);
            after(150, () => paint(q));
          });
      });
    const night = (q, ms) => move(L.night, q, { duration: ms, easing: "steps(24)", fill: "forwards" });
    const spotlight = (ms, op = 0.5, turnBy = 60) => {
      move(L.beams, [{ opacity: 0 }, { opacity: op, offset: 0.12 }, { opacity: op, offset: 0.85 }, { opacity: 0 }], { duration: ms });
      move(fan, [{ transform: "rotate(0deg)" }, { transform: `rotate(${turnBy}deg)` }], { duration: ms, easing: `steps(${Math.round(ms / 70)})` });
    };
    const piece = (t, x, y, k, light) =>
      mk("g", { transform: `translate(${x} ${y}) scale(${k})` }, ...(light ? [INK, LIGHT, INK] : [LIGHT, INK, TONE.d]).map((fill, i) => mk("path", { fill, d: PC[t][i] })));

    // a star of four points, in dots
    const star = (R, k) => {
      let d = "";
      for (let y = -R; y <= R; y++) {
        const w = Math.round((Math.sqrt(R) - Math.sqrt(Math.abs(y))) ** 2 - 0.35);
        if (w >= 0) d += `M${(-w - 0.5) * k} ${(y - 0.5) * k}h${(2 * w + 1) * k}v${k}h${-(2 * w + 1) * k}z`;
      }
      return d;
    };
    // a square that glows: a frame that pulses and a light inside
    const lit = (c, r, i, to) => {
      const g = mk(
        "g",
        {},
        mk("rect", { x: c * 16 - 2, y: 62 + r * 16, width: 20, height: 20, fill: GOLD, opacity: 0.38 }),
        mk("rect", { x: c * 16, y: 64 + r * 16, width: 16, height: 16, fill: GOLD }),
        mk("rect", { x: c * 16 + 2, y: 66 + r * 16, width: 12, height: 12, fill: LIGHT }),
      );
      L.back.append(g);
      const [halo, , luz] = g.children;
      move(halo, [{ opacity: 0.12 }, { opacity: 0.6 }, { opacity: 0.12 }], { duration: 620, delay: i * 50, iterations: Math.ceil(to / 620), easing: "steps(6)" });
      move(luz, [{ opacity: 0.95 }, { opacity: 0.15 }, { opacity: 0.95 }], { duration: 620, delay: i * 50, iterations: Math.ceil(to / 620), easing: "steps(6)" });
      return g;
    };
    const FIST = [
      ".###.###.###.###.",
      "#sss#sss#sss#sss#",
      "#sws#sws#sws#sws#",
      "#sss#sss#sss#sss#",
      "#sss#sss#sss#ssd#",
      "#ddd#ddd#ddd#ddd#",
      "#################",
      "#ssssssss##sssdd#",
      "#sssssssss#sssdd#",
      ".########ssssdd#.",
      "..#ssssssssssd#..",
      "...#yyyyyyyyy#...",
      "...###########...",
    ];
    const fist = () => mk("g", {}, ...FIST.flatMap((l, y) => [...l].map((c, x) => (c === "." ? null : mk("rect", { x, y, width: 1.04, height: 1.04, fill: TONE[c] }))).filter(Boolean)));

    // a show may go on until the player acts: fn is what happens then
    function wait(text, fn) {
      tip.textContent = text;
      tip.hidden = false;
      onAct = () => {
        onAct = null;
        tip.hidden = true;
        rebase();
        fn();
        after(SHOWS[name].ms, end);
      };
    }
    function end() {
      if (over) return;
      over = true;
      timers.forEach(clearTimeout);
      clearInterval(mouth);
      clearInterval(blinks);
      moves.forEach((a) => a.cancel());
      if (bus) {
        const m = bus;
        m.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
        setTimeout(() => m.disconnect(), 250);
      }
      removeEventListener("wheel", act);
      const back = box.contains(document.activeElement);
      box.remove();
      if (back && before && before.isConnected) before.focus({ preventScroll: true });
      done();
    }
    // touch, key or wheel: moves a waiting show on; any other, ends it
    function act() {
      if (onAct) onAct();
      else end();
    }

    const SHOWS = {
      // a new day
      entrada: {
        ms: 7300,
        go() {
          // act 1: a tower comes in. act 2: it leaves, breaking down to the last brick. act 3: only then Magno appears
          const RISE = 1150,
            CRACK = 2250,
            FALL = 2900,
            POP = 5050;
          move(rig, [{ opacity: 0 }, { opacity: 0 }], POP);
          move(L.shadow, [{ opacity: 0 }, { opacity: 0 }], POP + 330);
          const rumble = (ms, k, at) => {
            for (let t = 0; t < ms; t += 130) after(at + t, () => shake(k * (0.5 + t / ms / 2), 130));
          };
          const tower = mk("g"),
            window_ = mk("g", { "clip-path": "url(#show-ground)" }, tower),
            bricks = [];
          const brick = (x, y, w, h, color) => {
            const b = mk(
              "g",
              {},
              mk("rect", { x, y, width: w, height: h, fill: INK }),
              mk("rect", { x: x + 1, y: y + 1, width: w - 1, height: h - 1, fill: color }),
              mk("rect", { x: x + 1, y: y + 1, width: w - 1, height: 1, fill: hue("sc-brick-light") }),
            );
            b.style.transformBox = "fill-box";
            b.style.transformOrigin = "50% 50%";
            b.x = x;
            b.y = y;
            tower.append(b);
            bricks.push(b);
          };
          for (let f = 0; f < 9; f++) for (let c = 0; c < 5; c++) brick(43 + c * 8 + (f % 2 ? 3 : 0), 12 + f * 6, 8, 6, [TONE.s, hue("sc-brick"), TONE.d][(c * 2 + f) % 3]);
          for (let c = 0; c < 6; c++) brick(40 + c * 8.4, 6, 8.4, 6, TONE.d);
          for (let c = 0; c < 3; c++) brick(40 + c * 20, -2, 10, 8, TONE.s);
          const door = mk("path", { d: "M58 66v-13h2v-3h10v3h2v13z", fill: INK }),
            lamp = mk("path", { d: "M61 24h8v2h1v9h-10v-9h1z", fill: INK }),
            flag = mk("g", {}, mk("rect", { x: 64, y: -16, width: 2, height: 16, fill: INK }), mk("path", { d: "M66 -16h12v2h-3v3h3v2h-12z", fill: GOLD }));
          flag.style.opacity = 0;
          tower.prepend(flag);
          tower.append(door, lamp);
          L.back.append(window_);
          // it comes in
          rumble(RISE, 2.4, 0);
          hiss(0, { vol: 0.6, dur: 1.25, type: "lowpass", from: 110, to: 420, attack: 0.3 });
          for (let i = 0; i < 8; i++) {
            note(28 + (i % 3), i * 140, { vol: 0.3, dur: 0.13, low: 260 });
            after(i * 140, () => {
              all.forEach((q) => Math.random() < 0.3 && move(q, [{ transform: T() }, { transform: T(0, -1 - Math.random() * 2.5) }, { transform: T() }], { duration: 130, easing: "steps(2)" }));
              dust(28 + Math.random() * 72, 64, 3, 0.6);
            });
          }
          move(
            tower,
            [
              { transform: T(0, 72) },
              { transform: T(-1, 48), offset: 0.3 },
              { transform: T(1, 28), offset: 0.55 },
              { transform: T(-1, 8), offset: 0.82 },
              { transform: T(0, -3), offset: 0.94 },
              { transform: T() },
            ],
            { duration: RISE, easing: "steps(28)", fill: "both" },
          );
          thud(RISE, 1.2);
          after(RISE, () => {
            shake(3);
            ripple(3.5, 0, 4);
            dust(64, 64, 14);
          });
          // it stands whole: the window lights up, the flag goes up
          after(1420, () => {
            tint(lamp, GOLD);
            ring(65, 29, GOLD, 1.8);
          });
          blip(72, 1420);
          after(1620, () => {
            flag.style.opacity = 1;
            move(flag, [{ transform: T(0, 18) }, { transform: T() }], { duration: 260, easing: "steps(6)" });
            sparkle(78, -12, 0.8);
          });
          [60, 64, 67, 72].forEach((m, i) => note(m, 1620 + i * 85, { type: "square", vol: 0.07, dur: i === 3 ? 0.4 : 0.14, low: 2400 }));
          // it leaves: three cracks, a sway, and down it goes
          const cracks = ["M52 4l5 9l-4 8l8 9", "M78 8l-5 10l6 9l-7 12l3 9", "M61 30l-3 10l7 9l-6 8M50 34l8 6"].map((d) => {
            const p = mk("path", { d, fill: "none", stroke: INK, "stroke-width": 2, opacity: 0 });
            tower.append(p);
            return p;
          });
          cracks.forEach((p, i) => {
            const t = CRACK + i * 200;
            note(70 - i * 6, t, { type: "square", vol: 0.13, dur: 0.05, low: 1800 });
            hiss(t, { vol: 0.25 + i * 0.05, dur: 0.09, type: "bandpass", from: 1500, q: 1.5 });
            after(t, () => {
              p.setAttribute("opacity", 1);
              shake(1.2 + i * 0.6, 140);
              for (let j = 0; j < 4; j++) bit(50 + j * 9, 14 + i * 14, 2, TONE.s, (j - 1.5) * 4, 4, 460, 34);
              if (i === 1) tint(lamp, INK);
            });
          });
          after(CRACK + 420, () =>
            move(tower, [{ transform: T() }, { transform: T(-2) }, { transform: T(2) }, { transform: T(-3) }, { transform: T(3) }, { transform: T() }], {
              duration: FALL - CRACK - 420,
              easing: "steps(2)",
            }),
          );
          hiss(CRACK + 350, { vol: 0.3, dur: 0.35, type: "lowpass", from: 300, to: 900, attack: 0.2 });
          after(FALL, () => {
            [door, lamp, ...cracks].forEach((e) => e.remove());
            window_.removeAttribute("clip-path");
            move(flag, [{ transform: T() }, { transform: T(20, 40, "rotate(70deg)") }, { transform: T(34, 86, "rotate(100deg)") }], { duration: 900, easing: "steps(16)", fill: "forwards" });
            bricks.forEach((b, i) => {
              const side = (b.x - 62) / 22,
                g = 60 - b.y,
                at = (b.y + 2) * 6 + ((i * 37) % 90),
                dx = side * (12 + ((i * 29) % 32)),
                y = g + ((i * 13) % 14),
                turn = side * 250;
              b.landed = [dx, y, turn];
              move(
                b,
                [
                  { transform: T(), easing: "cubic-bezier(.5,0,.9,.6)" },
                  { transform: T(dx * 0.6, g, `rotate(${side * 120}deg)`), offset: 0.52, easing: "ease-out" },
                  { transform: T(dx * 0.85, g - 9 - (i % 5) * 2, `rotate(${side * 190}deg)`), offset: 0.72, easing: "ease-in" },
                  { transform: T(dx, y, `rotate(${turn}deg)`) },
                ],
                { duration: 1050, delay: at, fill: "forwards" },
              );
            });
          });
          rumble(700, 4.5, FALL + 60);
          hiss(FALL, { vol: 0.7, dur: 1.2, type: "lowpass", from: 1600, to: 120, attack: 0.05 });
          for (let i = 0; i < 20; i++) {
            const t = FALL + 120 + i * 50 + (i % 3) * 18;
            note(40 - (i % 5) * 2, t, { vol: 0.28 * (1 - i / 28), dur: 0.1, low: 600, to: 28 });
            hiss(t, { vol: 0.13 * (1 - i / 28), dur: 0.05, type: "bandpass", from: 900 + (i % 4) * 400 });
          }
          after(FALL + 180, () => {
            for (let i = 0; i < 40; i++) {
              const k = 5 + (i % 4) * 3,
                x = 34 + ((i * 37) % 58),
                y = 62 - ((i * 23) % 36),
                p = mk("rect", { x, y, width: k, height: k, fill: [TONE.s, TONE.d, hue("sc-brick-light")][i % 3] });
              p.style.transformBox = "fill-box";
              p.style.transformOrigin = "50% 50%";
              L.fx.append(p);
              move(
                p,
                [
                  { scale: 0, opacity: 0.8 },
                  { scale: 1.15, opacity: 0.8, offset: 0.3 },
                  { transform: T((x - 60) * 0.9, -8), scale: 0.2, opacity: 0 },
                ],
                { duration: 1050, delay: (i % 8) * 50, easing: "steps(14)", fill: "both" },
              ).onfinish = () => p.remove();
            }
          });
          // silence: only the rubble and one last pebble
          note(84, 4430, { vol: 0.12, dur: 0.05, low: 4000 });
          note(79, 4560, { vol: 0.08, dur: 0.05, low: 4000 });
          after(4430, () => bit(92, 58, 3, hue("sc-brick-light"), 9, -6, 420, 12));
          // the rubble moves... and Magno jumps out
          [4700, 4860].forEach((t, k) => {
            note(33 + k * 3, t, { vol: 0.3, dur: 0.1, low: 400 });
            after(t, () => bricks.forEach((b, i) => i % 2 && move(b, [{ translate: "0 0" }, { translate: `0 ${-2 - (i % 3)}px` }, { translate: "0 0" }], { duration: 130, easing: "steps(2)" })));
          });
          after(POP, () => {
            mood("alerta");
            pit.setAttribute("clip-path", "url(#show-ground)");
            bricks.forEach((b, i) => {
              const [dx, y, g] = b.landed,
                l = dx < 0 ? -1 : 1;
              move(
                b,
                [
                  { transform: T(dx, y, `rotate(${g}deg)`), opacity: 1 },
                  { transform: T(dx + l * (14 + (i % 6) * 4), y - 16 - (i % 4) * 5, `rotate(${g + l * 120}deg)`), opacity: 1, offset: 0.45 },
                  { transform: T(dx + l * (26 + (i % 6) * 7), y + 6, `rotate(${g + l * 220}deg)`), opacity: 0 },
                ],
                { duration: 620, easing: "steps(14)", fill: "forwards" },
              );
            });
            move(flag, [{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: "forwards" });
            move(
              rig,
              [
                { transform: T(0, 52) },
                { transform: T(0, -16, "scale(.92,1.12)"), offset: 0.42 },
                { transform: T(0, -14), offset: 0.55 },
                { transform: T(0, 0, "scale(1.15,.8)"), offset: 0.8 },
                { transform: T(0, -2, "scale(.97,1.05)"), offset: 0.9 },
                { transform: T() },
              ],
              { duration: 620, easing: "steps(7)" },
            );
            shake(3);
          });
          note(45, POP, { type: "square", vol: 0.12, dur: 0.3, to: 72, low: 2600 });
          thud(POP + 490);
          after(POP + 490, () => {
            shake(3);
            ripple(3.5, 0, 5);
            dust(64, 64, 12);
          });
          after(POP + 640, () => {
            pit.removeAttribute("clip-path");
            mood("feliz");
            sparkle(86, 24);
            spotlight(1500, 0.35, 20);
          });
          bell(69, POP + 640, 0.09);
          bell(76, POP + 730, 0.12);
          say("Reforma rápida. Só sobrou o melhor pedaço.", POP + 760);
        },
      },
      // there is something to find on the board
      brilho: {
        ms: 2700,
        waits: true,
        go() {
          mood("pensa");
          note(33, 0, { vol: 0.2, dur: 1.5, low: 300, attack: 0.5 });
          note(40, 0, { vol: 0.12, dur: 1.5, low: 400, attack: 0.5 });
          move(L.night, [{ opacity: 0 }, { opacity: 0.78 }], { duration: 420, easing: "steps(8)", fill: "forwards" });
          move(top.brows, [{ transform: T() }, { transform: T(0, -1) }], { duration: 300, easing: "steps(2)", fill: "forwards" });
          for (const [t, b] of [
            [450, 84],
            [900, 88],
          ]) {
            after(t, () => move(glare, [{ transform: T() }, { transform: T(28) }], { duration: 380, easing: "steps(14)" }));
            for (let i = 0; i < 7; i++) note(b + [0, 2, 4, 7, 9, 12, 16][i], t + i * 42, { type: "sine", vol: 0.05, dur: 0.3 });
          }
          after(1450, () => {
            for (const x of [56, 72]) {
              const f = mk("path", { d: `M${x - 3} 37h6L${x + 17} 128H${x - 17}z`, fill: LIGHT, opacity: 0.34 });
              f.style.transformOrigin = `${x}px 37px`;
              L.back.append(f);
              move(f, [{ transform: "rotate(34deg)" }, { transform: "rotate(-34deg)", offset: 0.65 }, { transform: "rotate(0deg)" }], {
                duration: 1050,
                easing: "steps(20)",
                fill: "forwards",
              }).onfinish = () => f.remove();
            }
          });
          hiss(1450, { vol: 0.07, dur: 1, type: "bandpass", from: 900, to: 4200, q: 4, attack: 0.3 });
          // the star is born on the lens and keeps blinking, each blink with its chime, until the player acts
          const k = 1.7,
            g = mk("g"),
            place = mk("g", { transform: "translate(78 31)" }, g),
            halo = mk("g", {}, mk("path", { d: star(13, k), fill: GOLD, opacity: 0.5 })),
            disc = mk("path", { d: `M${-7 * k} ${-4 * k}h${3 * k}v${-3 * k}h${8 * k}v${3 * k}h${3 * k}v${8 * k}h${-3 * k}v${3 * k}h${-8 * k}v${-3 * k}h${-3 * k}z`, fill: GOLD, opacity: 0.3 }),
            star4 = mk("g", {}, mk("path", { d: star(10, k), fill: GOLD }), mk("path", { d: star(7, k), fill: WHITE }));
          g.append(disc, halo, star4);
          after(1450, () => {
            L.fx.append(place);
            ring(78, 31, LIGHT, 3);
            move(g, [{ scale: 0 }, { scale: 1.6, offset: 0.4 }, { scale: 0.85, offset: 0.7 }, { scale: 1 }], { duration: 420, easing: "steps(9)" });
            move(halo, [{ transform: "rotate(45deg)" }, { transform: "rotate(405deg)" }], { duration: 7000, iterations: Infinity, easing: "steps(90)" });
          });
          [81, 88, 93, 100].forEach((m, i) => bell(m, 1450 + i * 70, 0.1));
          let n = 0;
          const blink = () => {
            rebase();
            const m = [93, 96, 100, 96][n % 4],
              v = n < 4 ? 1 : 0.6;
            note(m, 0, { type: "sine", vol: 0.085 * v, dur: 0.5 });
            note(m + 12, 40, { type: "sine", vol: 0.05 * v, dur: 0.4 });
            note(m + 7, 130, { type: "sine", vol: 0.05 * v, dur: 0.45 });
            {
              move(
                star4,
                [
                  { scale: 1, opacity: 1 },
                  { scale: 0.12, opacity: 0.15, offset: 0.22 },
                  { scale: 1.45, opacity: 1, offset: 0.5 },
                  { scale: 1, opacity: 1 },
                ],
                { duration: 640, easing: "steps(14)" },
              );
              move(
                disc,
                [
                  { scale: 1, opacity: 0.3 },
                  { scale: 0.3, opacity: 0, offset: 0.22 },
                  { scale: 2.1, opacity: 0.5, offset: 0.5 },
                  { scale: 1, opacity: 0.3 },
                ],
                { duration: 640, easing: "steps(14)" },
              );
              move(halo, [{ opacity: 1 }, { opacity: 0, offset: 0.22 }, { opacity: 1, offset: 0.5 }, { opacity: 0.7 }], { duration: 640, easing: "steps(10)" });
              move(L.night, [{ opacity: 0.78 }, { opacity: 0.84, offset: 0.22 }, { opacity: 0.6, offset: 0.5 }, { opacity: 0.78 }], { duration: 640, easing: "steps(10)" });
              move(shine, [{ opacity: 0 }, { opacity: 0, offset: 0.3 }, { opacity: 0.9, offset: 0.5 }, { opacity: 0 }], { duration: 640, easing: "steps(8)" });
              const [x, y] = [
                [24, 30],
                [108, 8],
                [104, 56],
                [34, 6],
                [118, 36],
                [14, 52],
              ][n % 6];
              after(300, () => sparkle(x, y, 0.55, 560));
            }
            n++;
            after(950, blink);
          };
          after(2000, blink);
          after(2650, () =>
            wait(
              "Toque na tela para procurar",
              () => {
                timers.forEach(clearTimeout);
                mood("feliz");
                move(g, [{ scale: 1 }, { scale: 1.9, offset: 0.35 }, { scale: 0 }], { duration: 420, easing: "steps(9)", fill: "forwards" }).onfinish = () => g.remove();
                move(L.night, [{ opacity: 0.78 }, { opacity: 0 }], { duration: 420, easing: "steps(8)", fill: "forwards" });
                after(160, () => {
                  burst(78, 31, 24, [LIGHT, GOLD, WHITE], 44, 800);
                  move(rig, [{ transform: T() }, { transform: T(0, -8), offset: 0.5 }, { transform: T() }], { duration: 320, easing: "steps(6)" });
                });
                [88, 93, 97, 100].forEach((m, i) => bell(m, 120 + i * 70, 0.1));
                say("Agora é com você. Está no tabuleiro.", 480);
              },
              4200,
            ),
          );
          after(2100, () => {
            rebase();
            say("Hum. Tem coisa boa aí. Procure.");
          });
        },
      },
      // news
      toc: {
        ms: 6000,
        go() {
          // layers, back to front: Magno, hand, cracks, pieces of glass. The glass is always in front of the hand
          const X = 34,
            Y = 24,
            B = [950, 1600, 2450],
            FIM = 4000;
          mood("alerta");
          note(45, 0, { vol: 0.16, dur: 0.4, to: 62 });
          hiss(0, { vol: 0.08, dur: 0.4, type: "bandpass", from: 400, to: 2400, q: 2, attack: 0.2 });
          for (const e of [rig, L.shadow])
            move(
              e,
              [{ transform: T() }, { transform: T(26, 0, e === rig ? "rotate(3deg)" : ""), offset: 0.08 }, { transform: T(26, 0, e === rig ? "rotate(3deg)" : ""), offset: 0.86 }, { transform: T() }],
              { duration: 4700, easing: "steps(26)" },
            );
          // the hand turns at the wrist: it draws back and knocks
          const wrist = mk("g", {}, mk("g", { transform: "translate(-8.5 -3)" }, fist())),
            bigHand = mk("g", {}, wrist),
            trail = mk("g"),
            pane = mk("g");
          wrist.style.transformOrigin = "0px 10px";
          L.fx.append(trail, bigHand, pane);
          const P = (x, y, k) => `translate(${x}px,${y}px) scale(${k})`,
            o = (t) => t / FIM,
            path = [{ transform: P(64, 54, 0.3) }, { transform: P(X + 6, Y + 30, 2.7), offset: o(480) }],
            turn = [{ transform: "rotate(0deg)" }, { transform: "rotate(8deg)", offset: o(480) }];
          B.forEach((t, i) => {
            const f = 1 + i * 0.09,
              q = i === 2 ? 430 : 290;
            path.push(
              { transform: P(X + 6, Y + 30, 2.7), offset: o(t - q) },
              { transform: P(X + 15 + i * 2, Y + 42 + i * 2, 2.05 - i * 0.1), offset: o(t - 110) },
              { transform: P(X, Y, 3.9 * f), offset: o(t) },
              { transform: P(X, Y + 1, 3.7 * f), offset: o(t + 80) },
              { transform: P(X + 6, Y + 30, 2.7), offset: o(t + 260) },
            );
            turn.push(
              { transform: "rotate(8deg)", offset: o(t - q) },
              { transform: `rotate(${38 + i * 6}deg)`, offset: o(t - 110) },
              { transform: "rotate(-10deg)", offset: o(t) },
              { transform: "rotate(-5deg)", offset: o(t + 80) },
              { transform: "rotate(8deg)", offset: o(t + 260) },
            );
          });
          // after the last one it hurts, and he shakes it
          for (let i = 0; i < 7; i++) {
            const t = 2850 + i * 90;
            path.push({ transform: P(X + 6 + (i % 2 ? 4 : -4), Y + 32, 2.7), offset: o(t) });
            turn.push({ transform: `rotate(${i % 2 ? 22 : -14}deg)`, offset: o(t) });
          }
          path.push({ transform: P(X + 6, Y + 32, 2.7), offset: o(3560) }, { transform: P(66, 54, 0.25) });
          turn.push({ transform: "rotate(0deg)", offset: o(3560) }, { transform: "rotate(0deg)" });
          {
            move(bigHand, path, { duration: FIM, fill: "forwards" }).onfinish = () => bigHand.remove();
            move(wrist, turn, { duration: FIM, fill: "forwards" });
          }
          const TR = [
            "M34 24l-6-4l-2-6M34 24l7-5M34 24l3 8M34 24l-8 4",
            "M26 14l-9-5l-3-9M41 19l9-4l3-9M37 32l-4 9l3 9M26 28l-12 4l-6 8M34 24l12 5l6 9",
            "M14 0l-9-10M53 6l12-6l5-12M36 50l-8 11l4 14M8 40l-14 4l-9 12M52 38l14 5l12 14l20 5M50 15l22 3l16-9M14 32l-8-12l-16-3M33 41l16 10l6 18l-4 16",
          ];
          B.forEach((t, i) => {
            const f = 1 + i * 0.35;
            hiss(t - 110, { vol: 0.1, dur: 0.11, type: "bandpass", from: 700, to: 2400, q: 2, attack: 0.06 });
            note(76 - i * 3, t, { vol: 0.28 * f, dur: 0.07, low: 3800 });
            note(48 - i * 3, t, { vol: 0.4 * f, dur: 0.16, low: 700, to: 34 });
            hiss(t, { vol: 0.18 * f, dur: 0.05, type: "bandpass", from: 2600, q: 2 });
            hiss(t + 15, { vol: 0.07 * f, dur: 0.16 + i * 0.12, from: 6500 });
            after(t - 100, () => {
              for (let j = 0; j < 4; j++) {
                const l = mk("rect", { x: X + 4 + j * 8, y: Y + 22 + j * 3, width: 2, height: 16, fill: LIGHT, opacity: 0.6, transform: `rotate(-24 ${X + 4 + j * 8} ${Y + 22})` });
                trail.append(l);
                move(l, [{ opacity: 0.7 }, { opacity: 0 }], { duration: 200, easing: "steps(4)", fill: "forwards" }).onfinish = () => l.remove();
              }
            });
            after(t, () => {
              shake(1.6 + i * 1.6, 220 + i * 60);
              const v = mk(
                "g",
                {},
                mk("path", { d: TR[i], fill: "none", stroke: INK, "stroke-width": 3.2 + i * 0.2, opacity: 0.55 }),
                mk("path", { d: TR[i], fill: "none", stroke: hue("sc-crack"), "stroke-width": 1, transform: "translate(1 1)" }),
                mk("path", { d: TR[i], fill: "none", stroke: WHITE, "stroke-width": 1.4 + i * 0.2 }),
              );
              pane.append(v);
              ring(X, Y, LIGHT, 2 + i);
              if (i === 1) mood("estranha");
              L.fx.querySelector(".toc")?.remove();
              const [x, y, z] = [
                  [82, 0, 13],
                  [84, 2, 17],
                  [76, 2, 21],
                ][i],
                w = mk(
                  "g",
                  { class: "toc" },
                  mk(
                    "text",
                    {
                      x,
                      y: y + 8,
                      "font-size": z,
                      "font-family": hue("font-display"),
                      fill: [LIGHT, GOLD, hue("sc-orange")][i],
                      stroke: DEEP,
                      "stroke-width": 1.8,
                      "paint-order": "stroke",
                      transform: `rotate(${[-8, 6, -6][i]} ${x} ${y})`,
                    },
                    i === 2 ? "TOC!" : "TOC",
                  ),
                );
              w.style.transformOrigin = `${x + 14}px ${y}px`;
              L.fx.append(w);
              move(w, [{ scale: 2 }, { scale: 0.9, offset: 0.5 }, { scale: 1 }], { duration: 190, easing: "steps(5)" });
              after(i === 2 ? 700 : 480, () => w.remove());
            });
          });
          for (let i = 0; i < 14; i++) note(98 - ((i * 37) % 17), B[2] + 10 + i * 38, { type: "sine", vol: 0.05, dur: 0.12 });
          hiss(B[2] + 5, { vol: 0.28, dur: 0.5, from: 5200, to: 3000 });
          for (let i = 0; i < 9; i++) note(100 - ((i * 41) % 15), B[2] + 620 + i * 55, { type: "sine", vol: 0.03, dur: 0.07 });
          after(B[2], () => {
            const c = mk("rect", { x: -160, y: -160, width: 448, height: 360, fill: WHITE });
            L.fx.append(c);
            move(c, [{ opacity: 0.35 }, { opacity: 0 }], { duration: 260, easing: "steps(4)", fill: "forwards" }).onfinish = () => c.remove();
            for (let i = 0; i < 26; i++) {
              const a = i * 2.4,
                d = 6 + i * 1.5,
                x = X + Math.cos(a) * d,
                y = Y + Math.sin(a) * d * 0.8,
                k = 4 + (i % 5) * 1.7,
                h = mk(
                  "g",
                  {},
                  mk("path", {
                    d: [`M0 0l${k} 2l-${k * 0.6} ${k}z`, `M0 0h${k}l-2 ${k}l-${k * 0.5} -2z`][i % 2],
                    fill: i % 3 ? hue("sc-glass") : WHITE,
                    stroke: INK,
                    "stroke-width": 0.6,
                    opacity: 0.9,
                    transform: `translate(${x} ${y})`,
                  }),
                );
              h.style.transformBox = "fill-box";
              h.style.transformOrigin = "50% 50%";
              pane.after(h);
              move(
                h,
                [
                  { transform: T(), opacity: 1, easing: "ease-out" },
                  { transform: T(Math.cos(a) * 9, -5 - (i % 4) * 3, `rotate(${i * 23}deg)`), opacity: 1, offset: 0.25, easing: "ease-in" },
                  { transform: T(Math.cos(a) * 24, 104 - y, `rotate(${i * 70}deg)`), opacity: 1, offset: 0.85 },
                  { transform: T(Math.cos(a) * 26, 108 - y, `rotate(${i * 72}deg)`), opacity: 0 },
                ],
                { duration: 900 + (i % 6) * 90, fill: "both" },
              ).onfinish = () => h.remove();
            }
          });
          for (let i = 0; i < 4; i++) note(72 + (i % 2) * 4, 2850 + i * 150, { type: "square", vol: 0.04, dur: 0.06, low: 2200 });
          after(4300, () => move(pane, [{ opacity: 1 }, { opacity: 0 }], { duration: 400, easing: "steps(6)", fill: "forwards" }));
          after(4900, () => mood("feliz"));
          say("Ei! Chegou coisa nova. O vidro já estava assim.", 3650);
        },
      },
      // right answers in a row
      aplauso: {
        ms: 3300,
        go() {
          const row = MC.scenes.row();
          mood("feliz");
          spotlight(2500, 0.42, 70);
          merlons.forEach((g, i) =>
            move(g, [{ transform: T() }, { transform: T(0, -3.4), offset: 0.35 }, { transform: T(0, 0.5), offset: 0.7 }, { transform: T() }], {
              duration: 440,
              delay: i * 110,
              iterations: 3,
              easing: "steps(5)",
            }),
          );
          move(head_, [{ transform: T() }, { transform: T(0, -1), offset: 0.5 }, { transform: T() }], { duration: 220, iterations: 6, easing: "steps(2)" });
          // three rounds, each one higher; each merlon is a note
          [0, 1, 2].forEach((k) => {
            [0, 1, 2].forEach((i) => {
              const t = 80 + k * 440 + i * 110,
                m = [60, 64, 67][i] + k * [5, 5, 5][i];
              blip(m + 12, t, 0.08);
              clap(t, 0.1 + k * 0.04);
              after(t, () => {
                for (let j = 0; j < 5; j++) bit([50, 64, 78][i] + j * 2 - 4, 17, 2, [GOLD, LIGHT, GREEN][(i + j) % 3], (j - 2) * 7, -12 - (j % 2) * 6 - k * 4, 620, 14);
              });
            });
            after(80 + k * 440, () => {
              L.fx.querySelector(".conta")?.remove();
              const g = mk(
                "g",
                { class: "conta" },
                mk(
                  "text",
                  {
                    x: 108,
                    y: 44,
                    "font-size": 20 + k * 7,
                    "text-anchor": "middle",
                    "font-family": hue("font-display"),
                    fill: [LIGHT, GREEN, GOLD][k],
                    stroke: DEEP,
                    "stroke-width": 1.6,
                    "paint-order": "stroke",
                  },
                  `${row - 2 + k}`,
                ),
              );
              g.style.transformOrigin = "108px 36px";
              L.fx.append(g);
              ring(108, 36, [LIGHT, GREEN, GOLD][k], 2.2 + k * 0.5);
              move(g, [{ scale: 2 }, { scale: 0.85, offset: 0.5 }, { scale: 1 }], { duration: 200, easing: "steps(5)" });
              if (k === 2)
                after(760, () => {
                  g.remove();
                  burst(108, 36, 12, [GOLD, LIGHT], 20);
                });
            });
            note(38, 80 + k * 440, { vol: 0.3, dur: 0.14, low: 500, to: 30 });
          });
          after(1480, () => {
            shake(2, 200);
            ripple(3.5, 0, 5, GOLD);
            burst(64, 18, 26, [GOLD, LIGHT, GREEN], 58, 900);
            move(
              rig,
              [{ transform: T(0, 0, "scale(1.08,.88)") }, { transform: T(0, -12, "scale(.95,1.08)"), offset: 0.4 }, { transform: T(0, 0, "scale(1.08,.9)"), offset: 0.8 }, { transform: T() }],
              { duration: 520, easing: "steps(9)" },
            );
          });
          [72, 76, 79, 84].forEach((m) => note(m, 1480, { vol: 0.09, dur: 0.8 }));
          hiss(1480, { vol: 0.2, dur: 0.5, from: 4500 });
          thud(1900, 0.6);
          say(`${row === 3 ? "Três" : row} seguidas! Até o telhado aplaudiu.`, 1850);
        },
      },
      // how the rook moves
      desce: {
        ms: 6200,
        go() {
          const p = (c, r, e = "scale(.31)") => T(c * 16 + 8 - 64, 64 + r * 16 + 15 - 66, e),
            TOTAL = 5200,
            o = (t) => t / TOTAL;
          mood("feliz");
          move(L.shadow, [{ opacity: 0 }, { opacity: 0 }], TOTAL - 150);
          // the rest goes darker, so the path is the light of the scene
          night([{ opacity: 0 }, { opacity: 0.55, offset: 0.16 }, { opacity: 0.55, offset: 0.8 }, { opacity: 0, offset: 0.93 }, { opacity: 0 }], TOTAL);
          move(
            rig,
            [
              { transform: T() },
              { transform: T(0, 2, "scale(1.1,.82)"), offset: o(200) },
              { transform: T(-26, -26, "scale(.75)"), offset: o(420) },
              { transform: p(0, 2), offset: o(700) },
              { transform: p(0, 2, "scale(.36,.24)"), offset: o(780) },
              { transform: p(0, 2), offset: o(900) },
              { transform: p(6, 2), offset: o(1980) },
              { transform: p(6, 2, "scale(.34,.27)"), offset: o(2060) },
              { transform: p(6, 2), offset: o(2200) },
              { transform: p(6, 0), offset: o(2560) },
              { transform: p(6, 0, "scale(.36,.25)"), offset: o(2660) },
              { transform: p(6, 0), offset: o(4300) },
              { transform: T(26, -28, "scale(.8)"), offset: o(4620) },
              { transform: T(0, 0, "scale(1.12,.84)"), offset: o(4900) },
              { transform: T() },
            ],
            { duration: TOTAL, easing: "linear" },
          );
          note(57, 180, { vol: 0.16, dur: 0.5, to: 81, type: "sine" });
          thud(700, 0.7);
          after(700, () => {
            dust(8, 110, 8);
            ripple(0, 2, 3);
            shake(1.5, 160);
          });
          const SCALE = [60, 62, 64, 65, 67, 69, 71, 72, 74],
            route = [],
            light_ = (c, r, t, i) => {
              blip(SCALE[i] + 12, t, 0.08);
              note(SCALE[i], t, { vol: 0.16, dur: 0.16 });
              after(t, () => {
                route.push([c, r]);
                lit(c, r, i, 4700 - t);
                for (let j = 0; j < 4; j++) bit(c * 16 + 7, 72 + r * 16, 2, j % 2 ? LIGHT : GOLD, (j - 1.5) * 8, -10, 420, 4);
              });
            };
          light_(0, 2, 760, 0);
          for (let c = 1; c < 7; c++) light_(c, 2, 900 + c * 170, c);
          hiss(900, { vol: 0.14, dur: 1.1, type: "lowpass", from: 500, to: 900, attack: 0.1 });
          light_(6, 1, 2300, 7);
          light_(6, 0, 2480, 8);
          // the path is done: a light runs along it twice
          [2800, 3500].forEach((t, k) => {
            for (let i = 0; i < 9; i++) note(SCALE[i] + 24, t + i * 55, { type: "sine", vol: 0.045, dur: 0.2 });
            after(t, () =>
              route.forEach(([c, r], i) =>
                after(i * 55, () => {
                  const l = mk("rect", { x: c * 16 - 1, y: 63 + r * 16, width: 18, height: 18, fill: WHITE });
                  L.back.append(l);
                  move(l, [{ opacity: 1 }, { opacity: 0 }], { duration: 300, easing: "steps(6)", fill: "forwards" }).onfinish = () => l.remove();
                  if ((i + k) % 2) sparkle(c * 16 + 12, 68 + r * 16, 0.45, 420);
                }),
              ),
            );
          });
          after(2620, () => {
            sparkle(104, 68, 1.4);
            burst(104, 72, 14, [GOLD, LIGHT], 24);
          });
          [84, 88, 91].forEach((m, i) => bell(m, 2620 + i * 70, 0.1));
          after(4720, () => [...L.back.children].forEach((e) => move(e, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: "steps(4)", fill: "forwards" })));
          note(81, 4320, { vol: 0.14, dur: 0.5, to: 60, type: "sine" });
          thud(4880);
          after(4880, () => {
            shake(3);
            ripple(3.5, 0, 5);
            dust(64, 64, 12);
          });
          say("Viu? Reto, quantas casas eu quiser.", 5000);
        },
      },
      // nobody there
      cochilo: {
        ms: 5600,
        waits: true,
        go() {
          // part 1: he sleeps for as long as it takes. part 2: the first thing the player does wakes him up
          move(L.night, [{ opacity: 0 }, { opacity: 0.66 }], { duration: 500, easing: "steps(8)", fill: "forwards" });
          after(350, () => {
            asleep = true;
            lids.setAttribute("opacity", 1);
          });
          const sky = mk(
            "g",
            {},
            mk("path", { d: "M14 -2h8v2h3v3h-5v3h-2v6h2v3h5v3h-3v2h-8v-2h-3v-3h-2v-12h2v-3h3z", fill: GOLD }),
            ...[
              [40, 6],
              [70, -10],
              [84, 2],
              [4, 34],
              [30, 26],
              [24, 48],
            ].map(([x, y], i) => mk("rect", { x, y, width: (i % 2) + 1, height: (i % 2) + 1, fill: LIGHT })),
          );
          L.back.append(sky);
          move(sky, [{ opacity: 0 }, { opacity: 1 }], { duration: 600, easing: "steps(6)" });
          [...sky.children].slice(1).forEach((e, i) => move(e, [{ opacity: 1 }, { opacity: 0.2 }, { opacity: 1 }], { duration: 1500 + i * 230, iterations: Infinity, easing: "steps(4)" }));
          const bigZ = (x, y, k, face, side) => {
            const d = "M0 0h9v3h-1v1h-1v1h-1v1h-1v1h4v3h-9v-3h1v-1h1v-1h1v-1h1v-1h-4z",
              g = mk(
                "g",
                { transform: `translate(${x} ${y}) scale(${k})` },
                mk("path", { d, fill: DEEP, stroke: DEEP, "stroke-width": 2.4, transform: "translate(.8 .9)" }),
                mk("path", { d, fill: side, transform: "translate(.8 .9)" }),
                mk("path", { d, fill: face }),
                mk("path", { d: "M1 1h4v1h-4z", fill: WHITE }),
              ),
              q = mk("g", {}, g),
              m = mk("g", {}, q);
            q.style.transformBox = "fill-box";
            q.style.transformOrigin = "50% 50%";
            m.style.opacity = 0;
            L.fx.append(m);
            return { q, m, on: false };
          };
          const Z = [bigZ(85, 28, 0.8, hue("sc-z1"), hue("sc-z1-side")), bigZ(94, 15, 1.3, hue("sc-z2"), hue("sc-z2-side")), bigZ(110, -13, 2.2, hue("sc-z3"), hue("sc-z3-side"))];
          // each breath: a snore in, a whistle out; the Zs pop from small to large and keep floating
          const breathe = (n) => {
            rebase();
            const C = 2300;
            hiss(0, { vol: 0.34, dur: 0.95, type: "bandpass", from: 150, to: 430, q: 3, attack: 0.6 });
            for (let i = 0; i < 15; i++) note(31 + i * 0.25, 60 + i * 56, { type: "sawtooth", vol: 0.05 + i * 0.004, dur: 0.045, low: 330 + i * 14 });
            note(81, 1150, { type: "sine", vol: 0.05, dur: 0.85, to: 66, attack: 0.12 });
            hiss(1150, { vol: 0.05, dur: 0.8, type: "bandpass", from: 2600, to: 1000, q: 10, attack: 0.15 });
            move(
              head_,
              [
                { transform: T(0, 2, "rotate(-7deg)") },
                { transform: T(0, -0.6, "rotate(-3deg)"), offset: 0.42 },
                { transform: T(0, -0.6, "rotate(-3deg)"), offset: 0.5 },
                { transform: T(0, 2.4, "rotate(-8deg)"), offset: 0.92 },
                { transform: T(0, 2, "rotate(-7deg)") },
              ],
              { duration: C, easing: "steps(22)", fill: "forwards" },
            );
            move(top.mouth, [{ scale: 1 }, { scale: 1 }], 1);
            Z.forEach((z, i) => {
              const t = 250 + i * 330;
              note([72, 67, 60][i], t, { type: "triangle", vol: n ? 0.05 : 0.1, dur: 0.22, to: [76, 71, 64][i] });
              after(t, () => {
                z.on = true;
                z.m.style.opacity = 1;
                move(z.q, [{ scale: n ? 1 : 0 }, { scale: n ? 1.28 : 1.4, offset: 0.5 }, { scale: 1 }], { duration: 340, easing: "steps(7)" });
                if (!z.v)
                  z.v = move(z.m, [{ transform: T() }, { transform: T(1.5 + i, -2.5) }, { transform: T(-1 - i * 0.5, -0.5) }, { transform: T() }], {
                    duration: 2300 + i * 350,
                    iterations: Infinity,
                    easing: "steps(14)",
                  });
              });
            });
            after(C, () => breathe(n + 1));
          };
          after(420, () => breathe(0));
          after(900, () =>
            wait(
              "Toque na tela para acordar o Magno",
              () => {
                timers.forEach(clearTimeout);
                moves.forEach((a) => a.effect.target === head_ && a.cancel());
                if (bus && ctx) {
                  freshBus();
                }
                asleep = false;
                lids.setAttribute("opacity", 0);
                mood("alerta");
                move(sky, [{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: "forwards" });
                move(L.night, [{ opacity: 0.66 }, { opacity: 0 }], { duration: 80, fill: "forwards" });
                hiss(0, { vol: 0.4, dur: 0.06, from: 2600 });
                note(57, 20, { type: "square", vol: 0.12, dur: 0.3, to: 86, low: 3500 });
                note(41, 20, { type: "sawtooth", vol: 0.14, dur: 0.12, low: 1200 });
                merlons.forEach((g) => move(g, [{ transform: T(0, -4) }, { transform: T() }], { duration: 500, easing: "steps(5)" }));
                sign("!", 22, 18, 30, 0, -3, 900);
                move(
                  rig,
                  [
                    { transform: T() },
                    { transform: T(0, -24, "scale(.86,1.2)"), offset: 0.4 },
                    { transform: T(0, -22, "scale(.9,1.14)"), offset: 0.55 },
                    { transform: T(0, 0, "scale(1.2,.76)"), offset: 0.8 },
                    { transform: T(0, -2, "scale(.96,1.05)"), offset: 0.9 },
                    { transform: T() },
                  ],
                  { duration: 620, easing: "steps(6)" },
                );
                thud(490, 1);
                after(490, () => {
                  shake(3, 260);
                  dust(64, 64, 12);
                });
                const [p, m, G] = Z;
                Z.forEach((z) => z.v && z.v.cancel());
                // the small one is a leaf: it glides from side to side and lands almost without a sound
                if (p.on) {
                  move(
                    p.q,
                    [
                      { transform: T() },
                      { transform: T(9, 6, "rotate(28deg)"), offset: 0.14 },
                      { transform: T(-8, 15, "rotate(-30deg)"), offset: 0.32 },
                      { transform: T(8, 25, "rotate(28deg)"), offset: 0.5 },
                      { transform: T(-12, 36, "rotate(-26deg)"), offset: 0.68 },
                      { transform: T(-2, 46, "rotate(18deg)"), offset: 0.85 },
                      { transform: T(-14, 52, "rotate(-6deg)") },
                    ],
                    { duration: 3000, delay: 150, easing: "ease-in-out", fill: "forwards" },
                  );
                  for (let i = 0; i < 6; i++) note([88, 84, 86, 81, 83, 79][i], 250 + i * 480, { type: "sine", vol: 0.035, dur: 0.42, to: [84, 86, 81, 83, 79, 81][i], attack: 0.1 });
                  bell(88, 3150, 0.05);
                  after(3150, () => dust(76, 86, 3, 0.4));
                }
                // the middle one is rubber: it bounces across the board, lower each time
                if (m.on) {
                  const q = [
                    [0, 0, 0, 0],
                    [-10, 62, -120, 0.2],
                    [-24, 30, -240, 0.36],
                    [-38, 68, -360, 0.52],
                    [-49, 48, -450, 0.64],
                    [-60, 74, -540, 0.76],
                    [-67, 65, -590, 0.85],
                    [-74, 77, -630, 0.93],
                    [-76, 77, -630, 1],
                  ];
                  move(
                    m.q,
                    q.map(([x, y, g, f], i) => ({
                      transform: T(x, y, `rotate(${g}deg)` + (i % 2 && i < 8 ? " scale(1.15,.85)" : "")),
                      offset: f,
                      easing: i % 2 ? "cubic-bezier(.2,.7,.5,1)" : "cubic-bezier(.5,0,.8,.4)",
                    })),
                    { duration: 2100, delay: 120, fill: "forwards" },
                  );
                  [
                    [0.2, 55, 1],
                    [0.52, 60, 0.75],
                    [0.76, 65, 0.5],
                    [0.93, 70, 0.3],
                  ].forEach(([f, n, v], i) => {
                    const t = 120 + f * 2100;
                    note(n, t, { type: "sine", vol: 0.26 * v, dur: 0.26, to: n + 14 });
                    note(n - 12, t, { vol: 0.25 * v, dur: 0.08, low: 900 });
                    after(t, () => {
                      dust([90, 62, 40, 26][i], [84, 90, 96, 98][i], 5, 0.7);
                      ripple([5, 3, 2, 1][i], 1, 3 * v);
                    });
                  });
                }
                // the large one is an anvil: it hangs for a moment, notices, and drops
                if (G.on) {
                  move(
                    G.q,
                    [
                      { transform: T() },
                      { transform: T(-1.5), offset: 0.08 },
                      { transform: T(1.5), offset: 0.16 },
                      { transform: T(-1.5), offset: 0.24 },
                      { transform: T(0, -3, "scale(.95,1.08)"), offset: 0.6, easing: "cubic-bezier(.7,0,1,.5)" },
                      { transform: T(-16, 82, "scale(.88,1.2)"), offset: 0.8 },
                      { transform: T(-16, 86, "scale(1.3,.55)"), offset: 0.84 },
                      { transform: T(-16, 82, "scale(.95,1.08) rotate(4deg)"), offset: 0.92 },
                      { transform: T(-16, 82, "rotate(8deg)") },
                    ],
                    { duration: 1750, delay: 80, fill: "forwards" },
                  );
                  const t = 80 + 0.8 * 1750;
                  note(84, t - 420, { type: "sine", vol: 0.09, dur: 0.4, to: 45 });
                  thud(t, 1.3);
                  note(26, t, { type: "sawtooth", vol: 0.2, dur: 0.5, low: 260 });
                  hiss(t, { vol: 0.25, dur: 0.3, type: "lowpass", from: 1800, to: 200 });
                  after(t, () => {
                    shake(5, 380);
                    ripple(6, 1, 8);
                    dust(104, 94, 20, 1.3);
                    const c = mk("path", { d: "M104 94l-14 6l-9-3M104 94l-5 14M104 94l14 9l10-2M104 94l3-13l9-5", fill: "none", stroke: INK, "stroke-width": 1.6 });
                    L.back.append(c);
                    move(rig, [{ transform: T() }, { transform: T(0, -5) }, { transform: T() }], { duration: 220, easing: "steps(4)" });
                    after(2700, () => c.remove());
                  });
                }
                // his eyes follow the mess
                move(gaze, [{ transform: T(1, 0) }, { transform: T(1, 1), offset: 0.4 }, { transform: T(-1, 1), offset: 0.62 }, { transform: T(0, 1), offset: 0.9 }, { transform: T() }], {
                  duration: 3100,
                  delay: 640,
                  easing: "steps(5)",
                });
                after(1700, () => mood("estranha"));
                after(5000, () => Z.forEach((z) => move(z.m, [{ opacity: 1 }, { opacity: 0 }], { duration: 400, easing: "steps(5)", fill: "forwards" })));
                say("Eu não estava dormindo. Estava calculando.", 3350);
              },
              6400,
            ),
          );
        },
      },
      // checkmate
      mate: {
        ms: 5600,
        go() {
          const king = mk("g", {}, piece("k", 20, 45, 1.2, false));
          king.style.transformOrigin = "20px 64px";
          L.back.append(king);
          mood("alerta");
          // silence, the king sways, falls, and only then the party
          night([{ opacity: 0.6 }, { opacity: 0.6, offset: 0.8 }, { opacity: 0 }], 1250);
          note(26, 0, { type: "sawtooth", vol: 0.2, dur: 1.1, low: 300 });
          for (let i = 0; i < 6; i++) note(43 + (i % 2) * 3, 80 + i * 110, { vol: 0.14, dur: 0.06, low: 900 });
          move(
            king,
            [
              { transform: "rotate(0)" },
              { transform: "rotate(7deg)", offset: 0.15 },
              { transform: "rotate(-8deg)", offset: 0.32 },
              { transform: "rotate(10deg)", offset: 0.5 },
              { transform: "rotate(-14deg)", offset: 0.66 },
              { transform: "rotate(-90deg)", offset: 0.88 },
              { transform: "rotate(-80deg)", offset: 0.94 },
              { transform: "rotate(-90deg)" },
            ],
            { duration: 1150, easing: "steps(24)", fill: "forwards" },
          );
          thud(1010, 1.1);
          hiss(1010, { vol: 0.3, dur: 0.5, from: 3000 });
          after(1010, () => {
            shake(5, 360);
            ripple(0, 0, 7, LIGHT);
            dust(14, 64, 16);
          });
          // the dance: kick, clap and the tune of the victory
          const B = 1350,
            b = 230;
          // floor of light: colours run in diagonal, some squares spark and three coloured spots wander over the board
          const STRONG = [hue("sc-pink"), hue("sc-orange"), GOLD, hue("sc-green"), hue("sc-sky"), hue("sc-violet")],
            PALE = [hue("sc-pink-2"), hue("sc-orange-2"), hue("sc-gold-2"), hue("sc-green-2"), hue("sc-sky-2"), hue("sc-violet-2")];
          const dance = (n) => {
            all.forEach((q) => {
              const k = (((q.c + q.r * 2 - n) % 6) + 6) % 6;
              tint(q, ((q.r + q.c) & 1 ? STRONG : PALE)[k]);
              if ((q.c * 5 + q.r * 3 + n * 7) % 9 === 0 && q.c > -2 && q.c < 10)
                after((q.c + 2) * 26, () => {
                  const x = q.c * 16 + 8,
                    y = 72 + q.r * 16,
                    l = mk("rect", { x: q.c * 16, y: 64 + q.r * 16, width: 16, height: 16, fill: WHITE });
                  L.back.prepend(l);
                  move(l, [{ opacity: 0.75 }, { opacity: 0 }], { duration: 420, easing: "steps(7)", fill: "forwards" }).onfinish = () => l.remove();
                  sparkle(x, y, 0.6, 480);
                });
            });
          };
          after(B, () => {
            [hue("sc-pink"), hue("sc-sky"), GOLD].forEach((color, i) => {
              const f = mk(
                "g",
                {},
                mk("path", { d: "M-14 74h28v4h8v5h5v10h-5v5h-8v4h-28v-4h-8v-5h-5v-10h5v-5h8z", fill: color, opacity: 0.5 }),
                mk("path", { d: "M-9 80h18v4h5v7h-5v4h-18v-4h-5v-7h5z", fill: WHITE, opacity: 0.5 }),
              );
              L.back.prepend(f);
              move(f, [{ transform: T(10 + i * 50, 0) }, { transform: T(110 - i * 46, 18), offset: 0.33 }, { transform: T(20 + i * 30, 6), offset: 0.66 }, { transform: T(64, 8) }], {
                duration: b * 13,
                easing: "steps(60)",
                fill: "forwards",
              });
              after(b * 10, () => move(f, [{ opacity: 1 }, { opacity: 0 }], { duration: b * 3, easing: "steps(6)", fill: "forwards" }));
            });
          });
          for (let i = 0; i < 22; i++) note([84, 88, 91, 96, 100][(i * 3) % 5], B + i * 125, { type: "sine", vol: 0.028, dur: 0.25 });
          after(B, () => {
            mood("feliz");
            spotlight(3400, 0.6, 150);
            move(
              rig,
              [
                { transform: T() },
                { transform: T(-7, -9, "rotate(-7deg)"), offset: 0.2 },
                { transform: T(-9, 0, "scale(1.08,.88)"), offset: 0.45 },
                { transform: T(7, -9, "rotate(7deg)"), offset: 0.7 },
                { transform: T(9, 0, "scale(1.08,.88)"), offset: 0.95 },
                { transform: T() },
              ],
              { duration: b * 4, iterations: 3, easing: "steps(24)" },
            );
            move(L.shadow, [{ transform: T() }, { transform: T(-9), offset: 0.45 }, { transform: T(9), offset: 0.95 }, { transform: T() }], { duration: b * 4, iterations: 3, easing: "steps(24)" });
            move(tail, [{ transform: "rotate(-45deg)" }, { transform: "rotate(45deg)" }], { duration: b, iterations: 12, direction: "alternate", easing: "steps(5)" });
            merlons.forEach((g, i) => move(g, [{ transform: T() }, { transform: T(0, -3) }, { transform: T() }], { duration: b * 2, delay: i * 90, iterations: 6, easing: "steps(4)" }));
          });
          for (let i = 0; i < 12; i++) {
            const t = B + i * b;
            if (i % 2) clap(t, 0.17);
            else note(38, t, { vol: 0.45, dur: 0.16, low: 500, to: 27 });
            hiss(t + b / 2, { vol: 0.05, dur: 0.04 });
            note([48, 48, 53, 53, 55, 55][(i % 12) >> 1], t, { type: "square", vol: 0.08, dur: 0.16, low: 700 });
            if (i % 2 === 0) after(t, () => dance(i / 2));
          }
          [
            [0, 72],
            [1, 76],
            [1.5, 79],
            [2, 84],
            [3, 79],
            [4, 77],
            [5, 81],
            [5.5, 84],
            [6, 89],
            [7, 84],
            [8, 79],
            [8.5, 83],
            [9, 86],
            [10, 84],
            [10, 88],
            [10, 91],
          ].forEach(([k, m]) => note(m, B + k * b, { type: "square", vol: 0.075, dur: k === 10 ? 1 : 0.2, low: 3000 }));
          for (let i = 0; i < 80; i++)
            after(B + i * 32, () => bit(Math.random() * 150 - 10, -14, (i % 3) + 2, [GOLD, GREEN, LIGHT, BLUE, hue("sc-rose")][i % 5], Math.random() * 20 - 10, 50, 1400, 50));
          [0, 4, 8].forEach((k) =>
            after(B + k * b, () => {
              const x = [14, 114, 64][k / 4],
                y = [8, 4, -4][k / 4];
              ring(x, y, LIGHT, 2);
              burst(x, y, 20, [GOLD, LIGHT, GREEN], 32, 800);
            }),
          );
          after(B + 10 * b, () => {
            all.forEach(paint);
            shake(2);
            ripple(3.5, 0, 6, GOLD);
          });
          say("Xeque-mate! Hoje a torre dança.", B + 10 * b);
        },
      },
    };
    const before = document.activeElement;
    box.onclick = (e) => {
      if (e.target === skip) end();
      else act();
    };
    box.onkeydown = (e) => {
      if (/^(Tab|Shift|Control|Alt|Meta)$/.test(e.key)) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") end();
      else act();
    };
    addEventListener("wheel", act, { passive: true });
    document.body.append(box);
    skip.focus({ preventScroll: true });
    try {
      SHOWS[name].go();
    } catch (e) {
      end();
      throw e;
    }
    if (!SHOWS[name].waits) after(SHOWS[name].ms, end);
    return end;
  };
})(window.MC);
