"use strict";
// Map of the course: a winding road over a small land, drawn in big pixels. One land for each stage. course-ui.js puts the stops on it.
(function (MC) {
  const LANDS = [
    { name: "Campo do Peão", plants: ["arvore", "arvore", "arbusto", "cogumelo", "casa", "torre", "lampiao", "pedra"], statues: "pn" },
    { name: "Bosque do Cavalo", plants: ["arvore", "pinheiro", "arvore", "cogumelo", "arbusto", "casa", "lampiao"], statues: "nb" },
    { name: "Vale das Torres", plants: ["cacto", "cacto", "pedra", "torre", "arbusto", "pedra", "casa"], statues: "rb" },
    { name: "Montanha do Rei", plants: ["pinheiro", "pinheiro", "pedra", "torre", "lampiao", "pinheiro"], statues: "kq" },
  ];
  const TOP = 200, TAIL = 70; // room for the ribbon with the name, and under the last stop

  // always the same numbers for the same seed, so the land does not change from one visit to the next
  const random = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  // The road goes from side to side: flat in the crossings, round in the turns. Returns {pts, nodes, height}
  function road(width, n, turn) {
    const small = width < 560, reach = Math.min(width * 0.36, width / 2 - 52), fall = small ? 158 : 176, gap = small ? 92 : 128;
    const at = (t) => [width / 2 + turn * reach * Math.sin(t), TOP + (fall / Math.PI) * (t - 0.42 * Math.sin(2 * t))];
    const walk = (k) => { const p = [[...at(0), 0]]; for (let t = 0.02; t <= k * Math.PI + 0.001; t += 0.02) { const [x, y] = at(t), q = p.at(-1); p.push([x, y, q[2] + Math.hypot(x - q[0], y - q[1])]); } return p; };
    const pts = walk(Math.max(2, Math.round(((n + 0.4) * gap) / walk(1).at(-1)[2]))), step = pts.at(-1)[2] / (n + 0.4);
    const nodes = Array.from({ length: n }, (_, i) => pts.find((p) => p[2] >= (i + 0.7) * step));
    return { pts, nodes, height: Math.ceil(pts.at(-1)[1] + TAIL), small };
  }

  const paths = {};
  const shape = (name, part, d) => (paths[name + part] = paths[name + part] || new Path2D(d));

  // draws one course. marks = [[index of a stop, sprite that stands next to it]], the biggest first
  function draw(canvas, way, land, seed, marks) {
    const width = canvas.parentNode.clientWidth, dot = way.small ? 3 : 4, W = Math.ceil(width / dot), H = Math.ceil(way.height / dot), g = canvas.getContext("2d"), css = getComputedStyle(canvas);
    const ink = (k) => css.getPropertyValue("--" + k).trim(), tone = (k) => ink(`mp-${land + 1}-${k}`), rnd = random(seed * 7919 + 13), L = LANDS[land];
    canvas.width = W;
    canvas.height = H;
    const box = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const disc = (x, y, r, c) => { g.fillStyle = c; for (let j = -r; j <= r; j++) { const h = Math.floor(Math.sqrt(r * r - j * j + r * 0.8)); g.fillRect(Math.round(x) - h, Math.round(y) + j, 2 * h + 1, 1); } };
    // the ground is a huge, faint chessboard
    box(0, 0, W, H, tone("ground"));
    for (let y = 0; y * 16 < H; y++) for (let x = y % 2; x * 16 < W; x += 2) box(x * 16, y * 16, 16, 16, tone("ground-2"));

    const mid = Math.round(W / 2), line = [];
    for (let y = 0; y < TOP / dot; y++) line.push([mid, y, y * dot - TOP]);
    way.pts.forEach(([x, y, s]) => line.push([x / dot, y / dot, s]));
    for (let y = way.pts.at(-1)[1] / dot; y < H + 4; y++) line.push([mid, y, way.pts.at(-1)[2] + (y * dot - way.pts.at(-1)[1])]);
    const wide = way.small ? 6 : 7, spots = [];
    // free = this rectangle touches neither the road nor what was already placed
    const free = (x, y, w, h, air = 3) => x >= 1 && y >= 1 && x + w < W - 1 && y + h < H - 1 && !spots.some((s) => x < s.x + s.w + 2 && s.x < x + w + 2 && y < s.y + s.h + 1 && s.y < y + h + 1)
      && !line.some(([a, b]) => a > x - wide - air && a < x + w + wide + air && b > y - wide - air && b < y + h + wide + air) && !way.nodes.some(([a, b]) => a / dot > x - 11 && a / dot < x + w + 11 && b / dot > y - 11 && b / dot < y + h + 17);
    const size = (name) => (MC.SCENE[name] ? MC.SCENE[name].size : [16, 20]);
    const put = (name, x, y) => { const [w, h] = size(name); spots.push({ name, x, y, w, h }); };
    spots.push({ x: 0, y: 0, w: W, h: Math.round((TOP - 60) / dot) }); // behind the ribbon
    for (const [i, name] of marks) { // as near the stop as there is room
      const [a, b] = way.nodes[i], [w, h] = size(name), tries = [];
      for (let r = 14; r < 64; r += 3) for (let k = 0; k < 16; k++) tries.push([Math.round(a / dot + r * Math.cos((k * Math.PI) / 8) - w / 2), Math.round(b / dot + r * Math.sin((k * Math.PI) / 8) - h / 2)]);
      const t = tries.find(([x, y]) => free(x, y, w, h, 0));
      if (t) put(name, ...t);
    }
    for (let i = 0; i < 30; i++) { // up to two ponds
      const w = 16 + Math.floor(rnd() * 12), h = 8 + Math.floor(rnd() * 5), x = Math.floor(rnd() * (W - w)), y = Math.floor(rnd() * (H - h));
      if (spots.filter((s) => s.water).length < 2 && free(x, y, w, h)) spots.push({ water: true, x, y, w, h });
    }
    const most = Math.round((W * H) / 430);
    for (let i = 0; i < 900 && spots.length < most; i++) {
      const name = i % 9 === 0 ? L.statues[i % 2] : L.plants[Math.floor(rnd() * L.plants.length)], [w, h] = size(name), x = Math.floor(rnd() * (W - w)), y = Math.floor(rnd() * (H - h));
      if (free(x, y, w, h)) put(name, x, y);
    }
    // grass and flowers under everything
    for (let i = 0; i < (W * H) / 260; i++) { const x = Math.floor(rnd() * W), y = Math.floor(rnd() * H); if (i % 4) { box(x, y, 1, 2, tone("leaf")); box(x + 2, y, 1, 2, tone("leaf")); } else { box(x, y, 2, 2, tone("petal")); } }

    // the road: its side, edge, then stripes across it
    line.forEach(([x, y]) => disc(x, y + 2, wide + 1, tone("edge")));
    line.forEach(([x, y]) => disc(x, y, wide + 1, tone("edge")));
    line.forEach(([x, y, s]) => disc(x, y, wide - 1, Math.floor((s + 6000) / (dot * 7)) % 2 ? tone("road") : tone("road-2")));

    const dye = { tree: { "#": ink("mg-ink"), a: tone("leaf"), b: tone("leaf-2"), c: tone("trunk"), w: ink("mp-light") }, stone: { "#": ink("mg-ink"), a: ink("mp-stone"), b: ink("mp-stone-2"), c: ink("mp-roof"), w: ink("mp-light") } };
    spots.filter((s) => s.name || s.water).sort((a, b) => a.y + a.h - b.y - b.h).forEach((s) => {
      if (s.water) { for (const [k, c] of [[0, tone("edge")], [1, tone("water")]]) for (let j = k; j < s.h - k; j++) { const u = (j + 0.5 - s.h / 2) / (s.h / 2 - k), h = Math.round((s.w / 2 - k) * Math.sqrt(Math.max(0, 1 - u * u))); box(s.x + Math.round(s.w / 2) - h, s.y + j, 2 * h, 1, c); } box(s.x + Math.round(s.w / 3), s.y + Math.round(s.h / 2) - 1, 5, 1, ink("mp-stone")); box(s.x + Math.round(s.w / 2), s.y + Math.round(s.h / 2) + 1, 4, 1, ink("mp-stone")); return; }
      g.save();
      g.translate(s.x, s.y);
      const art = MC.SCENE[s.name];
      if (art) { const d = /arv|pin|cact|arb/.test(s.name) ? dye.tree : dye.stone; for (const c of "#abcw") if (art[c]) { g.fillStyle = c === "b" && s.name === "tenda" ? ink("mp-roof") : d[c]; g.fill(shape(s.name, c, art[c])); } }
      else { // a statue: a piece on its plinth
        box(1, 15, 14, 5, ink("mg-ink")); box(2, 16, 12, 3, ink("mp-stone-2")); box(2, 16, 12, 1, ink("mp-stone"));
        MC.SPRITES.classico[s.name].forEach((d, i) => { g.fillStyle = [ink("mg-ink"), ink("mp-stone"), ink("mg-ink")][i]; g.fill(shape("statue" + s.name, i, d)); });
      }
      g.restore();
    });
  }
  MC.map = { LANDS, road, draw };
})(window.MC);
