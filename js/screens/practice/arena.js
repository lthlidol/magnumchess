"use strict";
// Arena: three ways to practise under pressure. #arena/<mode>. The rules are in study/coach/arena.js.
(function (MC) {
  const $ = MC.$, A = MC.arena, NAMES = { p: "peão", n: "cavalo", b: "bispo", r: "torre", q: "dama", k: "rei" };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const button = (cls, text, onclick) => Object.assign(el("button", cls, text), { onclick });
  const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
  const ask = (t) => ($("ar-ask").textContent = t), say = (t, cls = "") => { $("ar-status").textContent = t; $("ar-dot").className = "dot " + cls; };
  const best = (k) => MC.profile.get().best[k] || 0, won = () => MC.profile.bump("arena");
  const MODES = {
    salvar: { name: "Salve a posição", text: `O adversário já ameaça algo. Jogue ${A.TURNS} lances sem perder nada.` },
    horda: { name: "Horda", text: "Ondas de peças diferentes, sem rei. Capture todas, e receba reforço entre uma e outra. O seu exército não se recompõe." },
    mini: { name: "Mini tabuleiros", text: "Xadrez de bolso: poucas casas, partida curta, e a tática começa no segundo lance." },
  };
  const S = { mode: "", turn: 0, data: null, board: null, game: new Chess() };

  // ---------- a board of any size: click, drag or keyboard ----------
  const G = { s: null, sel: -1, last: null, flip: false, on: false, act: null, grab: null };
  function draw(slide) {
    const box = $("ar-grid"), { s } = G, had = box.contains(document.activeElement), can = G.on && G.sel >= 0 ? new Set(A.moves(s).filter((m) => m[0] === G.sel).map((m) => m[1])) : new Set(), hurt = ["w", "b"].filter((c) => A.check(s, c)).map((c) => A.king(s, c));
    box.style.setProperty("--n", s.n);
    box.replaceChildren(...s.cells.map((_, k) => {
      const i = G.flip ? s.cells.length - 1 - k : k, p = s.cells[i], name = A.name(s, i), r = Math.floor(i / s.n), c = i % s.n, d = el("div", "sq " + ((r + c) % 2 ? "d" : "l"));
      d.dataset.sq = name; d.dataset.i = i;
      if (p) d.append(MC.piece(p[1], p[0]));
      if (Math.floor(k / s.n) === s.n - 1) d.append(el("span", "coord file", name[0]));
      if (k % s.n === 0) d.append(el("span", "coord rank", name.slice(1)));
      if (can.has(i)) d.append(el("span", "dot-move" + (p ? " cap" : "")));
      d.classList.toggle("sel", G.sel === i); d.classList.toggle("lastmove", !!G.last && G.last.includes(i)); d.classList.toggle("incheck", hurt.includes(i)); d.classList.toggle("mine", G.on && !!p && p[0] === s.turn);
      d.setAttribute("aria-pressed", G.sel === i);
      const female = p && "rq".includes(p[1]);
      d.setAttribute("aria-label", `${name}, ${p ? `${NAMES[p[1]]} ${p[0] === "w" ? "branc" : "pret"}${female ? "a" : "o"}` : "vazia"}${hurt.includes(i) ? ", em xeque" : ""}${can.has(i) ? ", lance possível" : ""}`);
      d.onclick = () => touch(i);
      return d;
    }));
    MC.gridRestore(box, had);
    if (!slide || !G.last || !MC.motion.on()) return;
    const [from, to] = G.last, at = (i) => { const k = G.flip ? s.cells.length - 1 - i : i; return [k % s.n, Math.floor(k / s.n)]; }, [x, y] = at(from), [u, v] = at(to), pc = box.querySelector(`[data-i="${to}"] .pc`), size = box.clientWidth / s.n;
    if (pc) pc.animate([{ transform: `translate(${(x - u) * size}px, ${(y - v) * size}px)` }, { transform: "none" }], { duration: 190, easing: "steps(6)" });
  }
  function touch(i) {
    if (!G.on || G.skip) return;
    const { s } = G, p = s.cells[i], move = G.sel >= 0 && A.moves(s).find((m) => m[0] === G.sel && m[1] === i);
    if (move) { G.sel = -1; return go(move, !G.dropped); }
    G.sel = p && p[0] === s.turn && G.sel !== i ? i : -1;
    if (G.sel >= 0) MC.sound.fx("pick");
    draw();
  }
  // a move on the small board, by either side; then the owner decides
  function go(m, slide = true) {
    const took = !!G.s.cells[m[1]];
    G.s = A.make(G.s, m); G.last = m; G.dropped = false;
    MC.sound.fx(took ? "take" : "move");
    if (A.check(G.s, G.s.turn)) MC.sound.fx("check", .15);
    draw(slide);
    G.act();
  }
  function drags(box) {
    const drop = (e) => {
      const g = G.grab; G.grab = null;
      if (!g || !g.ghost) return;
      g.ghost.remove();
      const d = e && document.elementFromPoint(e.clientX, e.clientY), sq = d && d.closest("#ar-grid [data-i]");
      if (sq && +sq.dataset.i !== g.i) { G.dropped = true; touch(+sq.dataset.i); G.dropped = false; } else draw();
      G.skip = true; setTimeout(() => (G.skip = false));
    };
    box.addEventListener("pointerdown", (e) => { const sq = e.target.closest("[data-i]"), i = sq ? +sq.dataset.i : -1, p = i >= 0 && G.s.cells[i]; if (G.on && !e.button && e.isPrimary && p && p[0] === G.s.turn) G.grab = { i, x: e.clientX, y: e.clientY, id: e.pointerId }; });
    addEventListener("pointermove", (e) => {
      const g = G.grab;
      if (!g || e.pointerId !== g.id) return;
      if (!g.ghost) {
        if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 5) return;
        const p = G.s.cells[g.i], size = box.clientWidth / G.s.n;
        g.ghost = el("div", "held"); g.ghost.style.width = g.ghost.style.height = size + "px"; g.ghost.append(MC.piece(p[1], p[0])); document.body.append(g.ghost);
        box.setPointerCapture(g.id); // drawing again removes the square under the finger
        G.sel = g.i; draw(); box.querySelector(`[data-i="${g.i}"]`).classList.add("lifted");
      }
      g.ghost.style.translate = `calc(${e.clientX}px - 50%) calc(${e.clientY}px - 50%)`;
    });
    addEventListener("pointerup", (e) => { if (G.grab && e.pointerId === G.grab.id) drop(e); });
    addEventListener("pointercancel", () => drop(null));
  }
  const small = (on) => { $("ar-grid").hidden = !on; $("ar-board").hidden = $("ar-arrowLayer").toggleAttribute("hidden", on); };
  const options = (label, ...list) => { $("ar-opts").replaceChildren(...(label ? [el("h3", "", label)] : []), ...list); };
  const main = (label, f) => { $("ar-go").hidden = !label; $("ar-go").textContent = label; $("ar-go").onclick = f; $("ar-go").classList.toggle("primary", label !== "Desistir"); };
  const score = (big, left, record) => { $("ar-score").textContent = big; $("ar-left").textContent = left; $("ar-best").textContent = record; };
  // the machine answers after a moment; nothing happens if the player left this game meanwhile
  const later = (f, ms = 380) => { const t = S.turn; setTimeout(() => { if (t === S.turn) f(); }, ms); };

  // ---------- save the position ----------
  const R = { q: null, left: 0, run: 0 };
  async function engine(fen) {
    const t = S.turn;
    for (;;) {
      const r = await MC.engine.analyze(fen, { movetime: 450 });
      if (t !== S.turn) return null;
      if (!r.superseded) return r;
      await new Promise((ok) => setTimeout(ok, 400));
    }
  }
  const mv = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" });
  const tally = () => score(R.run, "seguidas", best("salvar") ? `Recorde: ${best("salvar")} seguidas.` : "Sem recorde ainda.");
  function pose(q) {
    S.turn++;
    Object.assign(R, { q, left: A.TURNS, first: "", busy: false });
    S.game.load(q.fen);
    const me = (R.me = q.fen.split(" ")[1]), b = S.board;
    b.flip = me === "b"; b.sel = null; b.setLastMove(null); b.setHint(null); b.setArrow(null); b.opts.interactive = true;
    warn();
    b.render();
    ask(`Você joga de ${me === "w" ? "brancas" : "pretas"}. Sobreviva.`);
    say(`Ache a ameaça antes de mover. ${many(R.left, "lance", "lances")} para salvar.`, "busy");
    $("ar-text").replaceChildren(); options(""); main("", null); tally();
  }
  const warn = () => { const t = MC.profile.get().settings.threats; S.board.danger = (t === null ? MC.coach.level(MC.profile.get()) < 500 : t) ? new Set(MC.attacked(S.game.fen(), R.me === "w" ? "b" : "w")) : null; };
  function nextSave() {
    const mine = MC.profile.get().elo.r, seen = new Set(MC.profile.get().evid.slice(-200).map((e) => e.id)), near = S.data.filter((q) => !R.q || q.id !== R.q.id).sort((x, y) => Math.abs(x.rating - mine) - Math.abs(y.rating - mine)), fresh = near.filter((q) => !seen.has("pen:salvar:" + q.id));
    pose(MC.pickOne((fresh.length ? fresh : near).slice(0, 8)));
  }
  function saved(ok, text) {
    const again = R.tried === R.q.id;
    R.tried = R.q.id;
    S.board.opts.interactive = false; S.board.danger = null; S.board.render();
    if (!again) { R.run = ok ? R.run + 1 : 0; MC.profile.evidence({ id: "pen:salvar:" + R.q.id, ok, by: "pen", d: Math.min(5, Math.max(1, Math.round((R.q.rating - 300) / 400))), t: ["pensar", "calculo"] }); }
    const record = R.run > best("salvar");
    if (record) MC.profile.set("best.salvar", R.run);
    if (ok) won();
    MC.effects.answer(S.board, ok);
    if (ok) MC.effects.scene(record ? "win" : "done", record ? "Novo recorde" : "Posição salva", many(R.run, "seguida", "seguidas"));
    say(ok ? "Salva. Nada se perdeu." : "Não segurou.", ok ? "ok" : "err");
    $("ar-text").replaceChildren(el("p", "", text));
    tally();
    options("", ...(ok ? [] : [button("", "Tentar esta de novo", () => pose(R.q))]));
    main("Próxima posição", nextSave);
  }
  async function defend(from, to, promotion) {
    if (R.busy) return false;
    const before = S.game.fen(), m = S.game.move({ from, to, promotion: promotion || "q" });
    if (!m) return false;
    R.busy = true; R.left--;
    S.board.danger = null; S.board.setHint(null); S.board.setLastMove(m); S.board.render();
    if (S.game.in_checkmate()) return saved(true, `${m.san} é mate. A melhor defesa foi essa.`), true;
    if (S.game.game_over()) return saved(true, "Empate. Você não perdeu nada."), true;
    say("O adversário procura o ponto fraco…", "busy");
    const r = await engine(S.game.fen());
    if (!r || !r.bestmove) return true;
    const cp = r.top.mate !== undefined ? (r.top.mate > 0 ? 9999 : -9999) : r.top.cp, reply = S.game.move(mv(r.bestmove));
    S.board.setLastMove(reply);
    if (cp >= 180) {
      const good = await engine(before);
      if (!good) return true;
      S.board.render();
      return saved(false, `Depois de ${m.san}, ${reply.san} ${cp > 9000 ? "leva ao mate" : "ganha material"}. ${good.bestmove ? `Aqui segurava ${MC.sanOf(before, good.bestmove)}: ${MC.tellMove(new Chess(before), MC.sanOf(before, good.bestmove))}` : ""}`), true;
    }
    if (!R.left || S.game.game_over()) { S.board.render(); return saved(true, `Você passou por ${many(A.TURNS - R.left, "lance", "lances")} e continua inteiro. A ordem que funciona: ver a ameaça, procurar o lance que a impede, e só depois o seu plano.`), true; }
    R.busy = false;
    warn(); S.board.render();
    say(`${reply.san}. ${R.left === 1 ? "Falta 1 lance." : `Faltam ${R.left} lances.`}`, "busy");
    return true;
  }

  // ---------- the horde ----------
  const H = { k: 0, alone: 0, over: true, pick: false };
  const horde = () => { score(H.k ? H.k - 1 : 0, H.k === 2 ? "onda vencida" : "ondas vencidas", best("horda") ? `Recorde: ${many(best("horda"), "onda", "ondas")}.` : "Sem recorde ainda."); };
  function wave() {
    const w = A.wave(H.k);
    H.pick = false;
    G.s = A.land(G.s, w.pieces); G.last = null; G.sel = -1; G.on = true;
    draw(); horde(); options("");
    ask(`Onda ${H.k}: ${w.name}`);
    say(`${many(A.alive(G.s), "peça inimiga", "peças inimigas")}. Seu lance.`, "busy");
    MC.effects.scene("stage", `Onda ${H.k}`, w.name);
  }
  function newHorde() {
    S.turn++;
    Object.assign(H, { k: 1, alone: 0, over: false }); G.s = A.army(); G.flip = false; G.act = hordeTurn;
    $("ar-text").replaceChildren();
    main("Desistir", () => endHorde("Você parou."));
    wave();
  }
  function endHorde(text) {
    const n = H.k - 1, record = n > best("horda");
    S.turn++; H.over = true; H.pick = false; G.on = false; G.sel = -1; draw();
    if (record) MC.profile.set("best.horda", n);
    say(`${text} ${many(n, "onda vencida", "ondas vencidas")}.`, record ? "ok" : "err");
    MC.effects.scene(record ? "win" : "lose", record ? "Novo recorde" : "Fim da horda", many(n, "onda", "ondas"));
    options(""); horde(); main("Começar de novo", newHorde);
    $("ar-text").replaceChildren(el("p", "", "Contra muitas peças, junte as suas: uma defendendo a outra. Troque sempre que a sua valer menos."));
  }
  function hordeTurn() {
    let fled = false;
    if (G.s.turn === "b") H.alone = A.alive(G.s) === 1 ? H.alone + 1 : 0; // the player has just moved
    if (H.alone > A.FLEE) { fled = true; H.alone = 0; G.s = { ...G.s, cells: G.s.cells.map((p) => (p && p[0] === "b" ? null : p)) }; }
    const e = A.horde(G.s);
    if (e === "onda") {
      won(); H.k++; H.pick = true; G.on = false; draw(); horde();
      if (H.k - 1 > best("horda")) MC.profile.set("best.horda", H.k - 1);
      const two = A.offers(H.k);
      ask("Escolha o reforço"); say((fled ? "A última peça fugiu: onda vencida." : "Onda vencida.") + " Quem entra no seu exército?", "ok");
      options("", ...two.map((t) => { const b = button("item", ""), x = A.HELP[t]; b.append(MC.piece(t, "w"), el("span", "", x[0].toUpperCase() + x.slice(1))); b.onclick = () => { G.s = A.help({ ...G.s, turn: "w" }, t); MC.sound.fx("promo"); wave(); }; return b; }));
      return MC.sound.fx("ko");
    }
    if (e === "fim") return endHorde(A.check(G.s, "w") ? "Xeque-mate." : "Você ficou sem lance.");
    if (G.s.turn === "w") { G.on = true; draw(); return say(`${many(A.alive(G.s), "peça inimiga", "peças inimigas")}. Seu lance.`, "busy"); }
    G.on = false;
    draw();
    later(() => { const m = A.think(G.s, H.k < 3 ? 1 : 2, H.k < 6 ? 40 : 0); if (m) go(m); else { G.s = { ...G.s, turn: "w" }; hordeTurn(); } });
  }

  // ---------- mini boards ----------
  const N = { size: "cinco", level: "", me: "w", over: true };
  const minis = () => score(best(N.size), best(N.size) === 1 ? "vitória" : "vitórias", `No tabuleiro ${A.MINIS[N.size].name}.`);
  function setMini() {
    if (!N.level) { const r = MC.coach.level(MC.profile.get()); N.level = r < 500 ? "leve" : r < 1100 ? "normal" : "firme"; }
    const chips = (label, list, now, pick) => { const g = el("div", "chips"); g.setAttribute("role", "group"); g.setAttribute("aria-label", label); g.append(...list.map(([id, name]) => { const b = button("chip" + (id === now ? " on" : ""), name, () => { pick(id); newMini(); $("ar-opts").querySelector(`[data-id="${id}"]`).focus(); }); b.dataset.id = id; b.setAttribute("aria-pressed", id === now); return b; })); return g; };
    options("Tamanho", chips("Tamanho", Object.entries(A.MINIS).map(([id, m]) => [id, m.name]), N.size, (id) => { N.size = id; }), el("h3", "", "Força da máquina"), chips("Força da máquina", A.LEVELS.map((l) => [l.id, l.name]), N.level, (id) => { N.level = id; }));
  }
  function newMini() {
    S.turn++;
    N.over = false;
    Object.assign(G, { s: A.parse(A.MINIS[N.size].rows), sel: -1, last: null, flip: N.me === "b", act: miniTurn });
    ask(`Tabuleiro ${A.MINIS[N.size].name}`);
    $("ar-text").replaceChildren(el("p", "", A.MINIS[N.size].text));
    main("", null); setMini(); minis(); miniTurn();
  }
  function miniTurn() {
    const r = A.result(G.s);
    G.on = !r && G.s.turn === N.me;
    draw(true);
    if (r) {
      const res = r.color === N.me;
      N.over = true;
      if (res) { MC.profile.set("best." + N.size, best(N.size) + 1); won(); }
      say(`${r.text}${r.color ? (res ? " Você venceu." : " Você perdeu.") : ""}`, r.color && !res ? "err" : "ok");
      MC.effects.scene(res ? "win" : r.color ? "lose" : "draw", res ? "Vitória" : r.color ? "Derrota" : "Empate", `Tabuleiro ${A.MINIS[N.size].name}`);
      minis();
      N.me = N.me === "w" ? "b" : "w";
      return main("Jogar de novo", newMini);
    }
    if (G.on) return say(`Seu lance. Você joga de ${N.me === "w" ? "brancas" : "pretas"}.`, "busy");
    say("A máquina pensa…", "busy");
    const l = A.LEVELS.find((x) => x.id === N.level);
    later(() => go(A.think(G.s, l.depth, l.miss)));
  }

  // ---------- the screen ----------
  function open(mode) {
    S.mode = mode;
    S.turn++;
    H.over = N.over = true;
    $("ar-about").textContent = MODES[mode].text;
    $("ar-modes").querySelectorAll(".chip").forEach((b) => { const on = b.dataset.m === mode; b.classList.toggle("on", on); if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
    small(mode !== "salvar");
    $("ar-text").replaceChildren(); options("");
    if (mode === "salvar") return nextSave();
    if (mode === "mini") return newMini();
    G.s = A.army(); G.on = false; G.last = null; G.sel = -1; G.flip = false; draw(); horde();
    ask("Horda"); say("Seu exército espera a primeira onda."); main("Começar", newHorde);
  }
  MC.initArena = async function () {
    if (!S.board) {
      S.board = new MC.Board($("ar-board"), $("ar-arrowLayer"), { getGame: () => S.game, interactive: false, choosePromo: true, onMove: (a, b, p) => { const g = new Chess(S.game.fen()); if (R.busy || !g.move({ from: a, to: b, promotion: p || "q" })) return false; defend(a, b, p); return true; } });
      $("ar-modes").append(...Object.entries(MODES).map(([id, m]) => { const b = button("chip", m.name, () => MC.goTo("arena/" + id)); b.dataset.m = id; return b; }));
      MC.gridNav($("ar-grid"));
      drags($("ar-grid"));
    }
    const want = location.hash.split("/")[1], mode = Object.hasOwn(MODES, want || "") ? want : S.mode || "salvar";
    if (S.mode === mode && (mode !== "salvar" || S.data)) return; // back to what was going on
    if (mode === "salvar" && !S.data) {
      S.mode = "";
      say("Carregando posições…", "busy");
      try { const r = await fetch("data/puzzles/salvar.json"); if (!r.ok) throw new Error("HTTP " + r.status); S.data = await r.json(); }
      catch (e) { ask("Salve a posição"); say("Não foi possível carregar as posições. Verifique a internet e abra a tela de novo.", "err"); return; }
      if (!/^#arena/.test(location.hash) || (location.hash.split("/")[1] || "salvar") !== "salvar") return;
    }
    open(mode);
  };
})(window.MC);
