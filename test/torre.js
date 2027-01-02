// node test/torre.js — the ten Torres: opponents, extra rules, cards, coins, shop, degrees.
// "node test/torre.js motor [torre ...]" makes the bosses play with Stockfish, by their own rule.
const assert = require("assert");
const { Chess } = require("../vendor/chess/chess.js");
const store = {};
Object.assign(global, { Chess, window: { MC: {} }, localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = String(v)) }, document: { addEventListener() {}, documentElement: { setAttribute() {} } }, addEventListener() {} });
for (const f of ["core/util", "study/progress/profile", "study/progress/srs", "study/progress/events", "study/coach/coach", "study/coach/tower-old", "study/coach/tower-extra", "study/coach/tower-book", "study/coach/tower", "study/coach/golpes", "study/coach/arena", "study/coach/notebook", "world/sprites"]) require(`../js/${f}.js`);
const { MC } = window, W = MC.tower, C = MC.coach, eq = assert.deepEqual;
let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const concepts = new Set(["1-fundamentos", "2-taticas", "3-estrategia", "4-aberturas", "5-meio-jogo-e-finais", "6-pensamento-e-pratica"].flatMap((f) => [...JSON.stringify(require(`../data/library/${f}.json`)).matchAll(/"id":"([a-z-]+)"/g)].map((m) => m[1])));
const run0 = (t = "classica", more = {}) => ({ ...W.newRun(t, { base: 800, seed: "s" }), ...more });
const uci = (m) => m.from + m.to + (m.promotion || "");

if (process.argv[2] !== "motor") {
  // ---------- opponents ----------
  const all = W.LIST.flatMap((t) => W.TOWERS[t].bots);
  eq([W.LIST.length, all.length, new Set(all.map((b) => b.id)).size, new Set(all.map((b) => b.bio)).size], [10, 60, 60, 60]);
  for (const t of W.LIST) {
    const x = W.TOWERS[t];
    assert(concepts.has(x.concept), x.concept); assert(x.bots[5].rule.text, t + ": chefe sem regra");
    x.bots.forEach((b) => {
      assert(MC.FACES[b.id], b.id); assert(b.how && Object.keys(b.likes).length, b.id);
      if (b.rule) { assert(concepts.has(b.rule.concept) || b.rule.kind === "embaralhado", b.rule.concept); if (b.rule.fen) assert(new Chess().load(b.rule.fen), b.id); }
    });
    // a whole climb: every opponent once, the boss on top, stronger at each floor
    const run = run0(t), foes = [0, 1, 2, 3, 4, 5].map((floor) => W.bot({ ...run, floor }));
    eq(new Set(foes.map((b) => b.id)).size, 6); assert(foes[5].boss);
    eq(foes.map((b) => b.r), [600, 700, 800, 875, 950, t === "nevoa" ? 850 : 1050]);
    for (let floor = 0; floor < 6; floor++) for (const pacts of [{}, { exposto: 3, penhor: 3 }]) {
      const at = { ...run, floor, pacts }, rule = W.rule(at), me = W.human(at, rule), g = new Chess();
      assert(g.load(rule.fen), rule.fen); eq(W.rule(at), rule, "a regra do andar não muda");
      if (pacts.penhor) { assert(!new RegExp(me === "w" ? "[KQ]" : "[kq]").test(rule.fen.split(" ")[2])); assert(Object.values(MC.pieceMap(rule.fen)).filter((p) => p.type === "r" && p.color === me).length < 2); }
    }
  }
  eq(W.bot(run0("classica", { grade: 5 })).r, 1000); eq(W.bot(run0("classica", { base: 2000, floor: 5 })).r, 2000);
  eq([W.rule(run0("sino")).clock, W.rule(run0("sino", { grade: 2 })).clock, W.rule(run0("sino", { grade: 5 })).clock], [undefined, [10, 0], [5, 0]]);
  eq(W.rule(run0("sino", { grade: 5, floor: 4 })).kind, "xeques"); eq(W.newRun("sino", { base: 1, grade: 3 }).fichas, 2);
  assert(new Set(Array.from({ length: 30 }, (_, i) => W.newRun("sino", { seed: "x" + i }).order.join())).size > 15, "a ordem é sorteada");
  for (let i = 0; i < 200; i++) { const row = W.rule(W.newRun("classica", { base: 800, seed: "f" + i }) && { ...run0(), seed: "f" + i, floor: 5 }).fen.split("/")[0]; eq([...row].sort().join(""), "bbknnqrr"); assert((row.indexOf("b") + row.lastIndexOf("b")) % 2); }

  // ---------- extra rules ----------
  const game = (fen, ...sans) => { const g = new Chess(fen); sans.forEach((s) => assert(g.move(s), s)); return g; };
  const rule = (t) => W.TOWERS[t].bots[5].rule, moves = (g) => g.moves({ verbose: true }).map(uci);
  eq(W.ended(rule("colina"), game("k7/8/8/8/8/4K3/8/8 w - - 0 1", "Ke4")).color, "w");
  eq(W.ended(rule("colina"), game("k7/8/8/8/8/4K3/8/8 w - - 0 1", "Kf3")), null);
  eq(W.allowed(rule("colina"), game("k7/8/8/8/8/4K3/8/8 w - - 0 1")).length, 1);
  { // it does not let the other king in, when it can help it
    const g = game("8/8/8/2k5/8/8/7r/K7 b - - 0 1"), r = rule("colina"); assert(W.allowed(r, g).every((m) => /[de][45]$/.test(m)));
    const h = game("7k/8/8/8/8/2K5/7r/8 b - - 0 1"), ok = W.allowed(r, h); assert(ok.length && ok.every((m) => { h.move({ from: m.slice(0, 2), to: m.slice(2) }); const x = !moves(h).includes("c3d4"); h.undo(); return x; }));
  }
  eq(W.ended(rule("sino"), game("4k3/8/8/8/8/8/8/R3K3 w - - 0 1", "Ra8+", "Kd7", "Ra7+", "Kd6")), null);
  eq(W.ended(rule("sino"), game("4k3/8/8/8/8/8/8/R3K3 w - - 0 1", "Ra8+", "Kd7", "Ra7+", "Kd6", "Ra6+")).color, "w");
  eq(W.ended(rule("baile"), game("4k3/8/8/3q4/8/4N3/8/4K3 w - - 0 1", "Nxd5")).text, "A dama caiu.");
  eq(W.ended(rule("poente"), game("4k3/P7/8/8/8/8/8/4K3 w - - 0 1", "a8=Q+")).color, "w");
  eq(W.allowed(rule("banquete"), game("4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1")), ["e4d5"]);
  eq(W.allowed(rule("banquete"), game("4k3/8/8/8/4P3/8/8/4K3 w - - 0 1")), null);
  { const g = game("4k3/8/8/8/8/8/8/R3K3 w - - 0 1"), dance = ["Ra2", "Kd8", "Ra1", "Ke8"]; for (let i = 0; i < 80; i++) g.move(dance[i % 4]); eq(W.ended(rule("banquete"), g).color, "w"); }
  { const r = rule("coroa"); eq([W.kindAt(r, 0), W.kindAt(r, 20), W.kindAt(r, 59), W.kindAt(r, 60)], ["rei", "xeques", "dama", "rei"]); assert(/caça à dama|três xeques/.test(W.state(r, game("4k3/8/8/8/8/8/8/R3K3 w - - 0 1"), "w"))); }
  const seen = W.seen(new Chess().fen(), "w"); assert(seen.has("e4") && seen.has("a3") && !seen.has("e5") && !seen.has("e7"));
  assert(W.seen("4k3/8/8/8/8/8/4r3/R3K3 w - - 0 1", "w").has("a8"));

  // ---------- cards: what each one gives ----------
  const one = (fen, san, more = {}, f = {}, at = {}) => { const run = run0("classica", more), mv = new Chess(fen).move(san); assert(mv, san); return W.move(run, { ...W.fight(run), ...f }, fen, mv, at); };
  const knight = "rnbqkb1r/pppppppp/8/3n4/8/2N5/PPPPPPPP/R1BQKBNR w KQkq - 0 1", take = (more, f, at) => one(knight, "Nxd5", more, f, at);
  eq([take().gain, take().text], [30, "Cavalo 30 = 30"]);
  eq(take({ cards: ["cavalaria"] }).gain, 60); eq(take({ cards: ["estribo"] }).gain, 90); eq(take({ cards: ["balanca"] }).gain, 50);
  eq(take({ cards: ["cavalaria", "estribo", "balanca"], marks: { n0: "dourado" } }, {}, { n0: "c3" }).gain, (60 + 50) * 3);
  eq(take({ cards: ["cavalaria", "estribo", "balanca"] }).by, ["cavalaria", "balanca", "estribo"]);
  eq(take({ marks: { n1: "dourado" } }, {}, { n0: "c3" }).gain, 30, "só a peça marcada");
  { const v = take({ marks: { n0: "veterano" }, vet: 5 }, { vet: 5 }, { n0: "c3" }); eq([v.gain, v.f.vet], [40, 10]); }
  const pawn = "rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 1";
  eq([one(pawn, "exd5").gain, one(pawn, "exd5", { cards: ["infantaria"] }).gain, one(pawn, "exd5", { cards: ["corrente"] }).gain], [10, 30, 30]);
  const check = "rnbqkbnr/ppp2ppp/8/3pp3/8/4P3/PPPP1PPP/RNBQKBNR w KQkq - 0 1", plain = one(check, "Bb5+").gain;
  eq(one(check, "Bb5+", { cards: ["sino"] }).gain, plain + 20); eq(one(check, "Bb5+", { studies: { xeque: 2 } }).gain, plain + 30);
  const fork = "r3k3/pppp4/8/3N4/8/8/PPPP4/4K3 w - - 0 1"; // Nxc7+ forks king and rook
  { const a = one(fork, "Nxc7+"), b = one(fork, "Nxc7+", { studies: { garfo: 1 } }); eq(b.gain - a.gain, 15); eq(one(fork, "Nxc7+", { cards: ["colecionador"] }).gain, a.gain * 2); }
  eq(one("4k3/8/8/3p4/8/8/8/3QK3 w - - 0 1", "Qxd5", { cards: ["ultimo"] }).gain, 20); eq(take({ cards: ["ultimo"] }).gain, 30);
  eq(W.mult(run0("classica", { cards: ["folego"] }), W.fight(run0("classica", { cards: ["folego"] }))), 2);
  eq([5, 8], [[], ["maratona"]].map((cards) => W.mult(run0("classica", { cards }), { streak: 99 })));
  eq(W.mult(run0(), W.fight(run0("classica", { pacts: { exposto: 3 } }))), 3);
  { const p = one(new Chess().fen(), "e4", { cards: ["paciencia"] }, { calm: 3 }); eq([p.gain, p.f.calm], [0, 4]); const r = take({ cards: ["paciencia"] }, { calm: 4 }); eq([r.gain, r.f.calm, r.by], [90, 0, ["paciencia"]]); }
  // the rule that holds everything: with something loose, no card counts and the multiplier goes back
  { const b = one("4k3/8/4p3/3p4/8/8/8/3QK3 w - - 0 1", "Qxd5", { cards: ["ultimo", "balanca", "sino", "folego"] }, { streak: 6 }); eq([b.gain, b.by, b.broke, b.f.streak], [30, [], true, 0]); }
  // a marked piece is followed, castling and capture included
  { const g = new Chess(), start = g.fen(); ["e4", "e5", "Nf3", "Nc6", "Bc4", "Nd4", "O-O", "Nxf3+"].forEach((m) => assert(g.move(m))); const at = W.track(start, g.history({ verbose: true }), "w"); eq([at.n1, at.r1, at.b1, at.n0], ["", "f1", "c4", "b1"]); eq(W.track(start, g.history({ verbose: true }), "b").n0, "f3"); }

  // ---------- money ----------
  const run = run0(), end = (points, more = {}, moves = 30, alive = []) => { const r = { ...run, ...more }; return W.end(r, { ...W.fight(r), points }, 1, moves, alive); }, sum = (e) => e.coins.reduce((t, c) => t + c[1], 0);
  eq([sum(end(0)), sum(end(500)), sum(end(625)), sum(end(5000)), sum(end(0, { coins: 11 }))], [4, 7, 8, 10, 6]);
  eq([end(0).run.offer.length, end(500).run.offer.length, end(0).run.floor, end(0).run.score], [2, 3, 1, 0]);
  eq(sum(end(0, { pacts: { promessa: 1 } })), 8); eq([end(0, { pacts: { promessa: 1 } }, 36).run.fichas, end(0, { pacts: { promessa: 1 }, fichas: 1 }, 36).run.fichas], [2, 1]);
  eq(sum(end(0, { marks: { q0: "escolta" } }, 30, ["q0"])), 7); eq(sum(end(0, { marks: { q0: "escolta" } })), 4);
  eq(end(0, { pacts: { exposto: 3 } }).run.pacts, { exposto: 2 }); eq(end(0, { pacts: { exposto: 1 } }).run.pacts, {});
  const lose = (more) => W.end({ ...run, ...more }, W.fight(run), 0, 20);
  eq([lose().run.fichas, lose({ fichas: 1 }).run, lose({ fichas: 1, items: ["ficha"] }).run.fichas, lose({ items: ["ficha"] }).run.items], [2, null, 1, []]);
  eq(lose({ coins: 9, cards: ["sino"] }).run.coins, 9, "perder não tira moedas"); eq(W.end(run, W.fight(run), .5, 20).run, run);
  { const e = end(1600, { floor: 5 }); assert(e.top && !e.run); }

  // chest and shop, over many climbs: never a card that cannot be used, never a debt, five slots
  for (let i = 0; i < 300; i++) {
    let r = W.newRun(W.LIST[i % 10], { base: 800, seed: "t" + i });
    for (let floor = 0; floor < 5; floor++) {
      r = W.end(r, { ...W.fight(r), points: rnd() * 2500 }, 1, 20 + rnd() * 30).run;
      eq(new Set(r.offer).size, r.offer.length);
      const pick = r.offer.find((id) => !W.full(r, id)), mark = () => W.free(r)[Math.floor(rnd() * W.free(r).length)];
      r = W.take(r, pick || null, mark());
      for (let n = 0; n < 6; n++) {
        const id = r.shop.list.find((c) => !W.full(r, c) && W.price(r, c) <= r.coins);
        assert(r.shop.list.every((c) => W.card(c).kind !== "pacto" && !r.cards.includes(c)), "oferta repetida");
        if (id) r = W.buy(r, id, mark()); else if (r.coins >= W.rollPrice(r)) { const p = W.rollPrice(r); r = W.roll(r); eq(W.rollPrice(r), p + 1); }
        if (rnd() < .1 && r.cards.length) { const c = r.coins, x = r.cards[0]; r = W.sell(r, x); eq(r.coins, c + W.sellPrice(x)); assert(!r.cards.includes(x)); }
      }
      assert(r.coins >= 0 && r.cards.length <= W.slots(r) && r.items.length <= W.ITEMS && new Set(r.cards).size === r.cards.length);
      assert(W.deck(r).every((d) => W.card(d.id))); r = W.leave(r);
    }
  }
  assert(W.CARDS.every((c) => MC.CARD_ART[c.id]), "carta sem desenho: " + W.CARDS.filter((c) => !MC.CARD_ART[c.id]).map((c) => c.id));
  { const a = W.weekRun("2026-12-21"), b = W.weekRun("2026-12-21"); eq([a.order, a.at, W.end(a, W.fight(a), 1, 20).run.offer], [b.order, b.at, W.end(b, W.fight(b), 1, 20).run.offer]); eq(W.week(new Date(2026, 11, 27)), "2026-12-21"); }
  eq([W.open({}, 800), W.open({ a: { tops: 2 } }, 800), W.open({}, 1400), W.open({ a: { tops: 40 } }, 800)], [3, 5, 10, 10]);
  eq([W.medal(0, 1), W.medal(3000, 1), W.medal(6000, 1), W.medal(9000, 1), W.medal(6000, 4)], ["", "Bronze", "Prata", "Ouro", "Bronze"]);

  // ---------- decks, contract, special cards, blessings ----------
  for (const [k, d] of Object.entries(W.DECKS)) {
    const r = W.newRun("classica", { base: 800, seed: "d", deck: k });
    eq([r.cards, r.coins, r.fichas], [d.cards || [], d.coins || 0, 3 + (d.fichas || 0)]); assert(r.cards.every((c) => W.card(c).kind === "estilo") && d.text);
  }
  { const r = (deck) => W.newRun("classica", { base: 800, seed: "d", deck });
    eq(W.goal(r("cavalaria")), 550); eq(W.end(r("finais"), W.fight(r("finais")), 1, 30).coins[0], ["vitória", 3]); eq([W.slots(r("estudioso")), W.slots(r("livre"))], [4, 5]); eq(r("estudioso").studies, { garfo: 1, cravada: 1 }); }
  { const r = (...clauses) => W.newRun("classica", { base: 800, seed: "c", clauses });
    eq([W.goal(r("metas")), W.bot(r("forca")).r, W.rule(r("relogio")).clock, r("ficha").fichas, W.fight(r("ajudas")).back, W.fight(r()).back], [600, 700, [10, 0], 2, 0, 1]);
    eq(W.newRun("classica", { grade: 5, deck: "mercador", clauses: ["ficha"] }).clauses, [], "a última ficha não sai"); eq(W.newRun("classica", { grade: 5, deck: "mercador", clauses: ["ficha"] }).fichas, 1);
    eq(W.rule({ ...W.newRun("sino", { base: 800, grade: 5, clauses: ["relogio"] }) }).clock, [3, 0]);
    const all = r(...W.CLAUSES.map((c) => c.id)), e = W.end(all, { ...W.fight(all), points: 1000 }, 1, 30); eq([W.heat(all), e.score], [7, 1700]); assert(e.coins.some(([k, n]) => k === "contrato" && n === 3));
    for (let i = 0; i < 60; i++) assert(W.draw({ ...all, seed: "a" + i }, "bau", 3).every((c) => W.card(c).kind !== "ajuda"), "ajuda oferecida contra o contrato"); }
  eq([take({ cards: ["cavalaria"], foils: { cavalaria: "brilho" } }).gain, take({ cards: ["cavalaria"], foils: { cavalaria: "prisma" } }).gain, take({ cards: ["cavalaria"], foils: { cavalaria: "leve" } }).gain], [70, 120, 60]);
  { const r = { ...run0(), cards: ["cavalaria", "estribo", "sino", "balanca", "ultimo"], foils: {} }; assert(W.full(r, "corrente") || W.foil(r, "corrente") === "leve"); eq(W.full({ ...r, foils: { sino: "leve" } }, "infantaria"), ""); eq(W.sell({ ...r, foils: { sino: "leve" } }, "sino").foils, {}); }
  { const n = {}; for (let i = 0; i < 4000; i++) { const f = W.foil(run0("classica", { seed: "e" + i }), "sino"); n[f] = (n[f] || 0) + 1; } assert(n[""] > 3100 && n[""] < 3500 && ["brilho", "prisma", "leve"].every((k) => n[k] > 120), JSON.stringify(n)); eq(W.foil(run0(), "volta"), ""); }
  eq([take({ bless: "morphy" }).gain, one(knight.replace(/0 1$/, "0 16"), "Nxd5", { bless: "morphy" }).gain], [50, 30]);
  eq([take({ bless: "petrosian" }, { streak: 4 }).gain - take({}, { streak: 4 }).gain, take({ bless: "petrosian" }, { streak: 3 }).gain - take({}, { streak: 3 }).gain], [20 * take({}, { streak: 4 }).gain / 30, 0]);
  { const sac = "rnbqkbnr/ppp2ppp/3p4/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 0 1", a = one(sac, "Bxf7+", {}, { streak: 6 }), b = one(sac, "Bxf7+", { bless: "tal" }, { streak: 6 }); eq([a.gain, a.f.streak, a.broke], [30, 0, true]); assert(b.gain >= 70 && b.f.streak === 6 && !b.broke); assert(one(sac, "Bb5+", { bless: "tal" }).gain === one(sac, "Bb5+").gain, "a bênção é só para quem entrega a peça"); }
  { const late = "4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 40", a = one(late, "exd5"), b = one(late, "exd5", { bless: "capablanca" }); eq(b.gain, a.gain * 3); }
  assert(W.SAINTS.every((x) => MC.CARD_ART[x.id]) && Object.keys(W.STORIES).length === 60 && all.every((b) => W.STORIES[b.id].length === W.MET.length), "falta história");
  eq([W.story("pingo", {}).length, W.story("pingo", { pingo: { w: 1, d: 0, l: 1 } }).length, W.story("pingo", { pingo: { w: 4, d: 0, l: 1 } }).length], [0, 1, 2]);

  // chest with presents, champions once, a prize for passing by the shop
  { const n = {}; let skips = new Set(), saints = 0;
    for (let i = 0; i < 1500; i++) {
      let r = W.newRun("classica", { base: 800, seed: "b" + i });
      for (let floor = 0; floor < 5; floor++) {
        r = W.end(r, W.fight(r), 1, 30).run; n[r.box.length] = (n[r.box.length] || 0) + 1;
        const before = r, up = r.box.reduce((t, x) => t + (x.coins || 0), 0); r = W.take(r, null); eq([r.coins, r.box], [before.coins + up, null]);
        eq(!!r.saints, floor === 1); if (r.saints) { saints++; eq(new Set(r.saints).size, 3); r = W.bless(r, r.saints[0]); }
        const s = W.skip(r); skips.add(s.id); assert(floor < 4 || !["moedas", "bau"].includes(s.id), "prêmio sem uso no último andar"); assert(s.id !== "ficha" || r.fichas < 3);
        if (i % 2) { const p = W.pass(r); assert(!p.shop && p.fichas <= 3); r = p; if (s.id === "ritmo") eq(W.mult(r, W.fight(r)), 2); } else r = W.leave(r);
      }
    }
    const t = n[0] + n[2] + n[4]; assert(n[0] / t > .62 && n[0] / t < .74 && n[4] / t > .04 && n[4] / t < .1, JSON.stringify(n)); eq(saints, 1500); eq(skips.size, 4);
    const r = W.take(W.end(run0(), W.fight(run0()), 1, 30).run, null); eq(W.skip({ ...r, shop: { list: r.shop.list.slice(1), rolls: 0 } }), null); eq(W.skip({ ...r, shop: { ...r.shop, rolls: 1 } }), null); }

  // one more goal in each fight, and never with a boss
  for (const t of W.LIST) for (let i = 0; i < 40; i++) for (let floor = 0; floor < 6; floor++) { const r = { ...run0(t, { seed: "o" + i }), floor }, a = W.aim(r); assert(floor === 5 ? a === null : a && a.text, t + floor); }
  { const aim = (id) => W.AIMS.find((a) => a.id === id), mv = (color, more = {}) => ({ color, san: "", ...more });
    eq([W.aimMet(aim("bispo"), [mv("b", { captured: "b" })], "w"), W.aimMet(aim("bispo"), [mv("w", { captured: "b" })], "w"), W.aimMet(null, [], "w")], [false, true, false]);
    eq([W.aimState(aim("roque"), [], "w"), W.aimState(aim("roque"), [mv("w", { san: "O-O" })], "w"), W.aimState(aim("dama"), [mv("b", { captured: "q" })], "w")], ["", "feito", "perdido"]);
    eq([30, 31].map((n) => W.aimMet(aim("rapido"), Array.from({ length: n }, () => mv("w")), "w")), [true, false]);
    assert(!aim("roque").fits("4k3/8/8/8/8/8/8/4K3 w - - 0 1", "w")); }
  assert(W.canHelp(run0(), "volta", W.fight(run0())) && !W.canHelp(run0(), "volta", { ...W.fight(run0()), back: 0 }) && !W.canHelp(run0(), "olho", W.fight(run0())));

  // a climb begun before decks and contracts goes on
  { let r = run0(); for (const k of ["deck", "clauses", "foils", "boost", "bless", "saints", "box"]) delete r[k]; eq([W.goal(r), W.heat(r), W.slots(r)], [500, 0, 5]); const f = W.fight(r); r = W.end(r, f, 1, 30).run; r = W.take(r, r.offer.find((c) => W.card(c).kind !== "reforco")); assert(r.shop && W.deck(r)); }

  // a climb begun with the old rules keeps them to the end
  const old = MC.towerOld.newRun("classica"); eq([W.bot(old).id, W.end(old, W.fight(old), 1, 20).run.offer.length, W.goal(old)], ["pingo", 3, 0]);

  // sets of cards, over recorded fights: cards that combine are worth more than one alone
  // the same positions come back for every set: judged once
  const once = (o, k) => { const f = o[k], seen = {}; o[k] = (fen, mv) => (seen[fen + (mv ? uci(mv) : "")] ??= f(fen, mv)); };
  once(C, "motifs"); once(MC, "hangingSquares");
  const fights = require("./lutas.json").map((x) => {
    const g = new Chess(x.start), past = [];
    return x.moves.map((san) => { const before = g.fen(), at = W.track(x.start, past, x.human), mv = g.move(san); assert(mv, san); past.push(mv); return { before, mv, at }; }).filter((m) => m.mv.color === x.human);
  });
  // what the screen counts, step by step, is what the move gave
  const same = ({ f, gain, steps }) => { const add = steps.reduce((t, s) => t + (s.add || 0), 0), last = steps.filter((s) => s.mult).pop(); assert.equal(add * (last ? last.mult : 1), gain); return f; };
  const total = (more) => fights.reduce((t, x) => { const r = run0("classica", more); return t + x.reduce((f, m) => same(W.move(r, f, m.before, m.mv, m.at)), W.fight(r)).points; }, 0);
  const none = total({}), SETS = {
    "Cavalaria sozinha": { cards: ["cavalaria"] }, Cavalos: { cards: ["cavalaria", "estribo"], marks: { n0: "dourado", n1: "dourado" } }, "Peões": { cards: ["infantaria", "corrente", "folego"] },
    "Trocas e final": { cards: ["balanca", "ultimo", "folego"] }, Espera: { cards: ["paciencia", "folego", "maratona"] }, Xeques: { cards: ["sino", "folego", "maratona"] },
    "Cavalos especiais": { cards: ["cavalaria", "estribo"], foils: { cavalaria: "brilho", estribo: "prisma" } }, "Tal e xeques": { cards: ["sino", "folego"], bless: "tal" }, "Capablanca e final": { cards: ["ultimo", "folego"], bless: "capablanca" }, "Petrosian e espera": { cards: ["paciencia", "folego"], bless: "petrosian" }, "Morphy e peões": { cards: ["infantaria", "corrente"], bless: "morphy" }, "Nimzowitsch e cravadas": { cards: ["folego", "maratona"], studies: { cravada: 2 }, bless: "nimzowitsch" },
    Garfos: { cards: ["colecionador", "estribo"], studies: { garfo: 1 } }, "Trocas, completo": { cards: ["balanca", "ultimo", "folego", "maratona", "paciencia"] } };
  const gain = Object.fromEntries(Object.entries(SETS).map(([k, v]) => [k, total(v) / none]));
  console.log(Object.entries(gain).map(([k, v]) => `${k} ${v.toFixed(2)}×`).join(", "));
  for (const [k, v] of Object.entries(gain)) assert(k === "Cavalaria sozinha" ? v > 1 : v > 1.2, `${k}: ${v}`);
  assert(Math.max(...Object.values(gain)) < 3, "um conjunto de cartas rende demais");
  assert(gain["Trocas, completo"] > gain["Trocas e final"] && gain.Cavalos > gain["Cavalaria sozinha"]);
  // ---------- Torre do Caderno, fantasma and report ----------
  {
    const B = MC.towerBook, P = MC.profile, game = (i, tags) => ({ at: 1e12 - i * 1e6, acc: 70, n: 20, bad: 1, tags, foe: "Pingo", mode: "" }), tagsOf = () => (P.set("retired", {}), B.tags());
    P.set("games", [game(0, {})]); eq(B.missing(), 2);
    P.set("games", [game(0, { garfo: 1, mate: 1 }), game(1, { garfo: 2, mate: 1 }), game(2, { garfo: 1, mate: 1 }), game(3, { garfo: 1, promocao: 1 })]);
    eq(B.missing(), 0); eq(tagsOf().slice(-3), ["promocao", "mate", "garfo"]); eq([tagsOf().length, new Set(tagsOf()).size], [6, 6]);
    P.set("retired", { indefesa: 1, chance: 2 }); const tags = B.tags();
    eq(tags.length, 8); eq([...tags.slice(0, 2)].sort(), ["chance", "indefesa"]); eq(tags[7], "garfo"); assert(!tags.slice(2).includes("chance"));
    P.set("retired", { garfo: 1 }); eq(B.tags().length, 6, "defeito que voltou não dá andar");
    P.set("retired", Object.fromEntries(Object.keys(MC.notes.KIND).map((t) => [t, 1]))); P.set("games", [game(0, {})]); eq(B.tags().length, 13);
    // the whole climb: the floors won are as light as the first, the boss is always the last
    const run = W.bookRun(tags, { base: 800, seed: "s" }), at = (floor) => ({ ...run, floor }), top = at(7);
    eq(Array.from({ length: 8 }, (_, i) => W.bot(at(i)).r), [600, 600, 600, 700, 800, 875, 950, 1050]);
    eq(Array.from({ length: 8 }, (_, i) => W.boss(at(i))).indexOf(true), 7); assert(W.bot(top).boss); eq(W.aim(top), null); eq(W.aim(at(0)).id, "limpo");
    for (const t in MC.notes.KIND) { assert(B.FLOOR[t].who.every((id) => W.known(id)), t); assert(concepts.has(B.lesson(t)), t); assert(B.rule(t, true).text.includes("encerra")); }
    eq([W.rule(at(0)).max, W.rule(top).max, W.rule(top).tag], [0, 2, "garfo"]);
    const f = { ...W.fight(at(0)), points: 80, streak: 4 }, once = B.fall(f); eq([once.points, once.streak, once.slips, B.fall(once).points], [30, 0, 1, 0]);
    const g0 = new Chess(); g0.move("e4"); eq(W.ended(W.rule(top), g0, { slips: 1 }, "w"), null); eq(W.ended(W.rule(top), g0, { slips: 2 }, "w").color, "b"); eq(W.ended(W.rule(at(0)), g0, { slips: 9 }, "w"), null);
    eq([W.aimMet(B.AIM, [], "w", { slips: 0 }), W.aimMet(B.AIM, [], "w", { slips: 1 })], [true, false]);
    // each mistake in one position: the player's move, the answer, and whether it counts
    const slip = (tag, fen, ...sans) => { const g = new Chess(fen), me = g.turn(); sans.forEach((s) => assert(g.move(s), s)); return !!B.slip(tag, fen, g.history({ verbose: true }), me); };
    const OPEN = new Chess().fen();
    eq([slip("mate", OPEN, "f3", "e5", "a3", "Qh4+"), slip("mate", OPEN, "e4", "e5")], [true, false]);
    eq([slip("promocao", "7k/8/8/8/8/8/p6K/8 w - - 0 1", "Kg2", "a1=Q"), slip("promocao", "7k/8/8/8/8/8/p6K/8 w - - 0 1", "Kg2", "Kg7")], [true, false]);
    eq([slip("indefesa", OPEN, "e4", "e5", "Qh5", "Nf6", "a3", "Nxh5"), slip("indefesa", OPEN, "e4", "d5", "Nf3", "dxe4")], [true, false]);
    eq(slip("garfo", "4k3/8/8/3n4/8/8/8/R3K3 w - - 0 1", "Ke2", "Nc3+"), false);
    eq(slip("garfo", "4k3/8/8/8/1n6/8/8/R3K3 w - - 0 1", "Kd1", "Kd7"), false);
    eq(slip("garfo", "4k3/8/8/8/1n6/8/8/R3K3 w - - 0 1", "Ke2", "Nc2"), false, "um cavalo que só ataca a torre não é garfo");
    eq(slip("garfo", "4k3/8/8/3n4/8/8/8/3RK2R w - - 0 1", "Rg1", "Nc3"), false);
    eq(slip("garfo", "4k3/8/8/8/1n6/8/P7/R2K4 w - - 0 1", "Ke1", "Nc2+"), true);
    eq([slip("chance", "4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1", "Ke2", "Ke7"), slip("chance", "4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1", "Rxd5", "Ke7")], [true, false]);
    eq([slip("plano", OPEN, "Nf3", "e6", "Ng1", "d6"), slip("plano", OPEN, "Nf3", "e6", "Nc3", "d6"), slip("plano", OPEN, "Nf3", "e5", "Ng1", "d6"), slip("plano", OPEN, "Nf3", "e5", "Nxe5", "d6")], [true, false, true, false]);
    // the fantasma: only positions with what was played; missed again first, found lately last
    MC.srs.clearMistakes(); eq([B.ghost().length, [1, 3, 4, 5].map(B.need)], [0, [1, 2, 2, 3]]);
    ["garfo", "garfo", "mate", "garfo", "mate", "indefesa", ""].forEach((tag, i) => MC.srs.addGameMistake(`4k3/8/8/8/8/8/8/${i ? i + "Q" + (6 - i || "") : "Q6"}K w - - 0 1`.replace("0", ""), "h1h2", { at: i, tag, played: "h1g1" }));
    const ids = B.ghost().map((m) => m.id); eq(ids.length, 5); eq(B.ghost().slice(0, 3).every((m) => m.tag === "garfo"), true); assert(B.ghost().every((m) => m.tag));
    MC.srs.record(ids[0], true); MC.srs.record(ids[1], true); MC.srs.record(ids[1], true); MC.srs.record(ids[4], false); eq(B.ghost()[0].id, ids[4]); assert(!B.ghost().some((m) => m.id === ids[1]), "o que foi achado descansa");
    // the report: only the games of that climb, never more than three, and nothing invented
    P.set("retired", {}); P.set("games", [{ ...game(0, { garfo: 2, mate: 1 }), at: 60, mode: "torre-caderno", foe: "Íris" }, { ...game(0, { garfo: 1 }), at: 50, mode: "torre-caderno" }, { ...game(0, { plano: 9 }), at: 55, mode: "" }, { ...game(0, { plano: 9 }), at: 10, mode: "torre-caderno" }]);
    eq(B.climb({ t: "caderno", began: 40, end: 70 }), { n: 2, list: [{ tag: "garfo", n: 3, foes: ["Pingo", "Íris"] }, { tag: "mate", n: 1, foes: ["Íris"] }] });
    eq(B.climb({ t: "sino", began: 40, end: 70 }), { n: 0, list: [] });
    P.reset(); MC.srs.clearMistakes();
  }
  console.log(`ok: ${all.length} inimigos, ${W.CARDS.length} cartas, ${fights.length} lutas; sem cartas, ${Math.round(none / fights.length)} pontos por luta`);
} else {
  delete global.window;
  const sf = require("../vendor/stockfish/stockfish.js")();
  const ask = (fen, bot, only) => new Promise((ok) => {
    const lines = {};
    sf.onmessage = (l) => { l = String(l); const m = /multipv (\d+) score (cp|mate) (-?\d+).* pv (\S+)/.exec(l); if (m) lines[m[1]] = { move: m[4], [m[2]]: +m[3] }; if (l.startsWith("bestmove")) ok(Object.values(lines)); };
    for (const c of ["ucinewgame", "setoption name MultiPV value " + (bot.depth <= 5 ? 40 : 8), "position fen " + fen, `go depth ${bot.depth} movetime 120` + (only ? " searchmoves " + only.join(" ") : "")]) sf.postMessage(c);
  });
  (async () => {
    for (const t of process.argv.slice(3).length ? process.argv.slice(3) : W.LIST) {
      const out = { chefe: 0, outro: 0, empate: 0 }, how = {}, N = 4; let plies = 0;
      for (let n = 0; n < N; n++) {
        const run = { ...W.newRun(t, { base: 700, seed: t + n }), floor: 5 }, rule = W.rule(run), me = W.human(run, rule), boss = W.bot(run), you = { ...C.machine(boss.r + (boss.r < 900 && rule.ease ? rule.ease : 0)) }, g = new Chess(rule.fen);
        let e = null;
        while (!e && !g.game_over() && g.history().length < 160) {
          const bot = g.turn() === me ? you : boss, only = W.allowed(rule, g), m = C.botMove(g.fen(), await ask(g.fen(), bot, only), bot, Math.random, only);
          assert(!only || only.includes(m), m); assert(g.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] }), m + " " + g.fen());
          e = W.ended(rule, g);
        }
        const won = e ? e.color : g.in_checkmate() ? (g.turn() === "w" ? "b" : "w") : "", why = e ? e.text : g.in_checkmate() ? "mate" : g.game_over() ? "empate" : "80 lances";
        out[!won ? "empate" : won === me ? "outro" : "chefe"]++; how[why] = (how[why] || 0) + 1; plies += g.history().length;
      }
      console.log(`${W.TOWERS[t].bots[5].name}: ${JSON.stringify(out)}, ${Math.round(plies / N / 2)} lances em média, ${JSON.stringify(how)}`);
      assert(t !== "banquete" || !how["80 lances"], "a conta não chegou");
    }
    process.exit(0);
  })();
}
