"use strict";
// Torre: the climb seen from outside, with the chest and the shop. The fights happen on the Partida screen.
(function (MC) {
  const $ = MC.$, W = MC.tower, B = MC.towerBook, N = MC.notes, WEEK = "semana", BOOK = "caderno";
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const button = (cls, text, onclick) => Object.assign(el("button", cls, text), { onclick });
  const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
  const EMPTY = { run: null, best: 0, score: 0, tops: 0, grade: 1, medals: {} };
  // t = which Torre; without it, the one on the screen
  const at = () => MC.profile.get().towerAt, level = () => MC.coach.level(MC.profile.get());
  const saved = (t = at()) => (t === "classica" ? MC.profile.get().tower : MC.profile.get().towers[t] || EMPTY);
  const save = (v, t = at()) => MC.profile.set(t === "classica" ? "tower" : "towers." + t, { ...saved(t), ...v });
  const open = () => { const { semana, caderno, ...rest } = MC.profile.get().towers; return W.open({ classica: MC.profile.get().tower, ...rest }, level()); };
  MC.towerRun = (t) => saved(t).run;
  MC.saveTowerRun = (run, t) => { save({ run }, t); collect(run); };
  // the Coleção keeps every card that was ever in the hand, and its special versions
  function collect(run) {
    if (!run || W.old(run)) return;
    const all = MC.profile.get().cards, next = { ...all };
    for (const { id, foil } of W.deck(run)) if (!next[id] || (foil && !next[id].includes(foil))) next[id] = [...(next[id] || []), ...(foil ? [foil] : [])];
    if (Object.keys(next).some((id) => next[id] !== all[id])) MC.profile.set("cards", next);
  }
  MC.towerText = () => (at() === WEEK ? "A mesma subida para todo mundo, até domingo." : t0().text);
  let grade = 0, asking = null, opened = ""; // degree chosen on the screen; card waiting for the piece it marks; chest already opened on this visit
  let start = "livre", terms = []; // deck and contract of the next climb

  // ---------- which Torre ----------
  function picker() {
    const n = open(), go = (t) => () => { MC.profile.set("towerAt", t); grade = 0; asking = null; MC.sound.fx("step"); render(); $("to-pick").querySelector(".on").focus(); };
    $("to-pick").replaceChildren(...[...W.LIST, BOOK, WEEK].map((t, i) => {
      const b = button("spire" + (t === at() ? " on" : ""), "", go(t)), name = t === WEEK ? "Semana" : t === BOOK ? "Caderno" : W.TOWERS[t].name.replace(/Torre (d[aeo] )?/, ""), top = t !== WEEK && saved(t).tops;
      b.style.setProperty("--tw", `var(--tw-${t})`);
      b.append(MC.skyline(t), el("span", "", name));
      b.setAttribute("aria-label", (t === WEEK ? "Subida da Semana" : t === BOOK ? B.name : W.TOWERS[t].name) + (top ? ", topo alcançado" : ""));
      if (top) b.classList.add("topped");
      b.setAttribute("aria-pressed", t === at());
      if (W.TOWERS[t] && i >= n && !saved(t).run) { b.disabled = true; b.append(MC.icon("lock")); b.setAttribute("aria-label", W.TOWERS[t].name + ", fechada"); }
      return b;
    }));
    $("to-about").textContent = `${t0() ? t0().theme + ". " : ""}${MC.towerText()}${W.TOWERS[at()] && n < W.LIST.length ? " Cada topo alcançado abre mais uma torre." : ""}`;
  }
  const t0 = () => (at() === BOOK ? B : W.TOWERS[at()]);

  // ---------- floors ----------
  // the way of playing of who has already beaten the player
  const known = (b) => { const f = MC.profile.get().foes[b.id]; return b.how && f && f.l ? ` Você já sabe: ${b.how}.` : ""; };
  function floors(run) {
    const now = run ? run.floor : -1, old = W.old(run), book = at() === BOOK;
    if (!run && (at() === WEEK || (book && B.missing()))) return []; // the climb of the week, or of the Caderno, before it can be known
    if (!run && book) run = W.bookRun(); // its order is never drawn: it can be seen before
    const t = run ? W.of(run) : t0(), last = t.bots.length - 1, bots = run && !old ? [...run.order.map((i) => t.bots[i]), t.bots[last]] : t.bots;
    return bots.map((b, i) => {
      const li = el("li", "floor" + (i === now ? " now" : i < now ? " done" : "") + (i === bots.length - 1 ? " boss" : "")), x = el("div", "sign"), win = el("span", "window"), rule = old ? t.rules[i] : i === last || book ? b.rule : null, here = run && !old && W.bot({ ...run, floor: i });
      if (i === now) li.setAttribute("aria-current", "step");
      x.append(el("b", "", b.name), el("small", "", rule && rule.name ? `${old || i !== last ? "" : "Chefe. "}${rule.name}` : b.bio));
      win.append(MC.botFace(b.id));
      const rate = old ? b.r : here ? here.r : "", state = i < now ? "Vencido" : i === now ? "Agora" : "";
      if (rate || state) { const line = el("span", "row-info"); line.append(...(rate ? [el("span", "rate", rate)] : []), ...(state ? [el("span", "state", state)] : [])); x.append(line); }
      li.append(el("span", "nth", run || i === last ? i + 1 : "?"), win, x);
      return li;
    }).reverse(); // the top is on top
  }
  const coins = (n, one, more, icon) => { const s = el("span", "coins"); s.setAttribute("role", "img"); s.setAttribute("aria-label", many(n, one, more)); s.append(...Array.from({ length: n }, () => MC.icon(icon))); return s; };

  // the building: the camera stands on the floor of now, and rises when a floor was beaten since the last look
  const looked = {};
  function camera(run) {
    const box = $("to-floors"), li = box.querySelector(".now"), key = at(), before = looked[key], place = (x) => x.offsetTop + x.offsetHeight / 2 - box.clientHeight / 2;
    looked[key] = run ? { seed: run.seed, floor: run.floor } : null;
    if (!li) { box.scrollTop = run ? 0 : box.scrollHeight; return; }
    const rose = before && before.seed === run.seed && run.floor > before.floor && MC.motion.on(), from = rose && [...box.children].reverse()[before.floor];
    box.scrollTop = place(from || li);
    if (from) setTimeout(() => box.scrollTo({ top: place(li), behavior: "smooth" }), 350);
  }

  // ---------- cards ----------
  const OLDKIND = { ajuda: "Ajuda", pontos: "Pontos", ritmo: "Ritmo" }, kindName = (k) => (W.KINDS[k] || [OLDKIND[k]])[0];
  // what a card in the hand says about itself: level, piece, fights left
  const detail = (d, c) => (d.mark ? W.MARKS[d.mark] : c.kind === "estudo" ? `nível ${d.n}` : c.fights > 1 ? many(d.n, "luta", "lutas") : "");
  MC.towerCard = (d, run) => { const c = W.card(d.id, run), x = d.foil && W.FOILS[d.foil]; return { ...c, name: c.name + (x ? " " + x.name : ""), text: c.text + (x ? " " + x.text : ""), more: detail(d, c) }; };
  function tilt(b) {
    b.onpointermove = (e) => {
      const r = b.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      Object.entries({ "--ty": (x - .5) * 22 + "deg", "--tx": (.5 - y) * 16 + "deg", "--mx": x * 100 + "%", "--my": y * 100 + "%" }).forEach(([k, v]) => b.style.setProperty(k, v));
    };
    b.onpointerleave = () => ["--tx", "--ty"].forEach((k) => b.style.removeProperty(k));
  }
  function card(id, i, price, why, foil) {
    const c = MC.towerCard({ id, foil }, MC.towerRun()), b = el("button", "tcard " + c.kind + (foil ? " foil " + foil : ""));
    b.style.setProperty("--i", i);
    b.append(MC.cardArt(id), el("b", "", c.name), el("small", "", c.text), el("i", "", price === undefined ? kindName(c.kind) : `${kindName(c.kind)}, ${many(price, "moeda", "moedas")}`));
    tilt(b);
    if (why) { b.setAttribute("aria-disabled", "true"); b.classList.add("cant"); }
    return b;
  }
  const say = (t) => { $("to-say").textContent = t; };
  const focus = () => { if ($("tab-torre").classList.contains("on")) { const b = $("to-now").querySelector("button:not(:disabled)"); if (b) b.focus(); } };
  // a Reforço needs a piece: the question takes the place of the cards
  function pick(id, then) {
    const run = MC.towerRun();
    if (W.card(id, run).kind !== "reforco") return then();
    asking = id;
    const list = el("div", "chips"), x = W.card(id);
    list.append(...W.free(run).map((k) => button("chip", W.MARKS[k], () => { asking = null; then(k); })), button("chip", "Voltar", () => { asking = null; render(); focus(); }));
    $("to-now").replaceChildren(el("h2", "", `${x.name}: em qual peça?`), el("p", "", `${x.text} A marca vale até o fim da subida.`), list);
    focus();
  }
  // the chosen card flies, the others leave; what it did is already saved: closing the page loses nothing
  function chosen(hand, b, sound) {
    MC.sound.fx(sound);
    MC.effects.party("done");
    if (!hand.isConnected) { render(); return focus(); }
    hand.classList.remove("deal");
    for (const x of hand.children) { x.disabled = true; x.classList.add(x === b ? "taken" : "left"); }
    setTimeout(() => { hand.remove(); render(); focus(); }, MC.motion.on() ? 700 : 0);
  }
  function chest(run, box) {
    const old = box.querySelector(".hand"), hand = el("div", "hand deal"), key = "bau" + run.t + run.floor;
    if (old && old.dataset.key === key) return; // already on the table: do not deal again
    if (!W.old(run) && opened !== key + run.seed) return shut(run, box, key + run.seed);
    hand.dataset.key = key;
    hand.append(...run.offer.map((id, i) => {
      const why = W.old(run) ? "" : W.full(run, id), b = card(id, i, undefined, why, W.foil(run, id));
      b.onclick = () => (why ? say(why) : pick(id, (mark) => { MC.saveTowerRun(W.take(run, id, mark)); chosen(hand, b, "climb"); }));
      return b;
    }));
    box.replaceChildren(el("h2", "", W.old(run) ? "Escolha uma carta" : `Escolha 1 entre ${run.offer.length}`), ...inside(run), hand);
    if (!W.old(run)) box.append(button("", "Não quero nenhuma", () => { MC.saveTowerRun(W.take(run, null)); render(); focus(); }));
    run.offer.forEach((_, i) => MC.sound.fx("step", i * .13));
  }
  // closed at first: one touch opens it, and it shakes for a moment. What is inside was already drawn
  function shut(run, box, key) {
    const art = MC.scenery("caixa", "chest-art"), extra = (run.box || []).length;
    const b = button("primary", "Abrir o baú", () => {
      b.disabled = true;
      const show = () => { if (opened === key) return; opened = key; if (at() === run.t && $("tab-torre").classList.contains("on")) { render(); focus(); } };
      MC.effects.chest(art, extra + 1, show);
    });
    box.replaceChildren(el("h2", "", "Baú"), el("p", "", "Pode ter 1, 3 ou 5 prêmios."), art, b);
  }
  // the presents that come with the card
  function inside(run) {
    const list = run.box || [];
    if (!list.length) return [];
    const row = el("ul", "gifts"), names = Object.fromEntries(W.CARDS.filter((c) => c.idea).map((c) => [c.idea, c]));
    row.append(...list.map((x, i) => { const li = el("li", x.idea ? "tcard estudo" : ""); li.style.setProperty("--i", i); li.append(x.idea ? MC.cardArt(names[x.idea].id) : MC.icon("coin"), x.idea ? names[x.idea].name + ", mais 1 nível" : many(x.coins, "moeda", "moedas")); return li; }));
    return [el("p", "", `${list.length + 1} prêmios: a carta que você escolher, e mais estes.`), row];
  }
  // one champion for the rest of the climb
  function champions(run, box) {
    const hand = el("div", "hand deal"), old = box.querySelector(".hand");
    if (old && old.dataset.key === "campeao") return;
    hand.dataset.key = "campeao";
    hand.append(...run.saints.map((id, i) => { const b = card(id, i); b.onclick = () => { MC.saveTowerRun(W.bless(run, id)); chosen(hand, b, "climb"); }; return b; }));
    box.replaceChildren(el("h2", "", "Bênção dos campeões"), el("p", "", "Um campeão ajuda até o fim da subida. Escolha qual."), hand);
  }
  function shop(run, box) {
    const price = W.rollPrice(run), hand = el("div", "hand"), key = "loja" + run.t + run.floor + run.shop.rolls, old = box.querySelector(".hand");
    hand.dataset.key = key;
    if (!old || old.dataset.key !== key) hand.classList.add("deal");
    hand.append(...run.shop.list.map((id, i) => {
      const c = W.card(id), cost = W.price(run, id), why = W.full(run, id) || (cost > run.coins ? `${c.name} custa ${many(cost, "moeda", "moedas")}, e você tem ${run.coins}.` : ""), b = card(id, i, cost, why, W.foil(run, id));
      b.onclick = () => (why ? say(why) : pick(id, (mark) => { MC.saveTowerRun(W.buy(run, id, mark)); chosen(hand, b, "card"); }));
      return b;
    }));
    const roll = button("", `Trocar as ofertas (${many(price, "moeda", "moedas")})`, () => { MC.saveTowerRun(W.roll(run)); MC.sound.fx("step"); render(); focus(); });
    roll.disabled = price > run.coins;
    const row = el("div", "row"); row.append(button("primary", `Subir ao andar ${run.floor + 1}`, () => { MC.saveTowerRun(W.leave(run)); MC.sound.fx("climb"); render(); focus(); }), roll);
    const have = el("p", "purse"); have.append(MC.icon("coin"), `${many(run.coins, "moeda", "moedas")}. Cada 5 guardadas rendem 1 na próxima vitória, até 3.`);
    box.replaceChildren(el("h2", "", "Loja"), have, ...(run.shop.list.length ? [hand] : [el("p", "note", "Você levou tudo.")]), row);
    const gift = W.skip(run);
    if (gift) box.append(el("p", "note", "Ou não compre nada, e leve um prêmio:"), button("", `Pular a loja: ${gift.name}, ${gift.text}`, () => { MC.saveTowerRun(W.pass(run)); MC.sound.fx("climb"); render(); say(`Você pulou a loja e levou ${gift.name}.`); focus(); }));
  }
  function deck(run) {
    const list = W.deck(run);
    $("to-cardbox").hidden = !run;
    $("to-slots").textContent = W.old(run) ? "" : `Estilos: ${run.cards.length} de ${W.slots(run)}. Ajudas: ${run.items.length} de ${W.ITEMS}.`;
    $("to-cards").replaceChildren(...(list.length ? list.map((d) => {
      const c = MC.towerCard(d, run), li = el("li", "tcard-row tcard " + c.kind + (d.foil ? " foil " + d.foil : "")), t = el("span", "", `${c.name}${c.more ? ` (${c.more})` : ""}: `);
      t.append(c.text); li.append(MC.cardArt(d.id), t);
      if (c.concept) li.append(button("chip", "Ler o tema", () => MC.openConcept(c.concept)));
      if (!W.old(run) && ["estilo", "ajuda"].includes(c.kind)) li.append(button("chip", `Vender por ${W.sellPrice(d.id)}`, () => { MC.saveTowerRun(W.sell(MC.towerRun(), d.id)); MC.sound.fx("card"); $("to-now").replaceChildren(); render(); say(`${W.card(d.id).name}: vendida.`); }));
      return li;
    }) : [el("li", "note", "Nenhuma ainda. Você escolhe uma a cada andar vencido.")]));
  }

  // ---------- beginning ----------
  function begin(box) {
    const s = saved(), top = W.grades(s, level());
    if (at() === WEEK) {
      const week = W.week(), run = W.weekRun(week), done = s.last && s.last.week === week;
      box.replaceChildren(el("h2", "", "Subida da Semana"), el("p", "", `Nesta semana, ${W.TOWERS[run.at].name}. Os adversários, os baús e as lojas são os mesmos para todo mundo; a força segue o nível de cada um.`));
      if (done) box.append(el("p", "", `Seu resultado: ${s.last.score} pontos, ${s.last.top ? "no topo" : `${s.last.floor} de ${W.FLOORS} andares vencidos`}.`), button("", "Baixar o cartão", () => share(s.last)));
      box.append(Object.assign(button("primary", done ? "Subir de novo" : "Começar a subida", () => { save({ run: W.weekRun(week), week }); MC.startTower(); }), { id: "to-start" }));
      return;
    }
    const book = at() === BOOK, short = book && B.missing();
    if (short) return box.replaceChildren(el("h2", "", B.name), el("p", "", `Os andares saem das suas partidas. Quando elas acabam, eu analiso e anoto o que se repete. ${short === 1 ? "Falta 1 partida analisada" : `Faltam ${short} partidas analisadas`} para a torre abrir.`), button("primary", "Jogar uma partida", MC.quickPlay));
    grade = grade && grade <= top ? grade : top;
    const g = el("div", "chips"); g.setAttribute("role", "group"); g.setAttribute("aria-label", "Grau");
    g.append(...W.GRADES.map((x, i) => { const n = i + 1, b = button("chip" + (n === grade ? " on" : ""), `Grau ${x.name}${s.medals[n] ? `, ${s.medals[n].toLowerCase()}` : ""}`, () => { grade = n; render(); $("to-now").querySelector(".chip.on").focus(); }); b.setAttribute("aria-pressed", n === grade); b.disabled = n > top; return b; }));
    box.replaceChildren(...(book ? plan() : [el("h2", "", "Cinco adversários e um chefe"),
      el("p", "", "A ordem dos cinco é sorteada, e a força parte do seu nível. Vencer sobe; perder gasta uma ficha; empate não gasta. A meta de pontos melhora o baú e rende moedas.")]),
      g, el("p", "note", `Grau ${W.GRADES[grade - 1].name}. ${W.GRADES[grade - 1].text}${grade > 1 ? " Soma as regras dos anteriores." : ""}${top < W.GRADES.length ? " Chegar ao topo abre o grau seguinte." : ""}`),
      ...choices(),
      Object.assign(button("primary", "Começar a subida", () => { const opts = { grade, deck: start, clauses: terms }; MC.saveTowerRun(book ? W.bookRun(undefined, opts) : W.newRun(at(), opts)); MC.startTower(); }), { id: "to-start" }));
  }
  // what the floors of the Caderno are made of
  function plan() {
    const tags = B.tags(), extra = tags.length - W.FLOORS, own = N.defects().length, name = (t) => N.KIND[t].name.toLowerCase();
    return [el("h2", "", `${tags.length} andares, um erro em cada`),
      el("p", "", `${own ? `O chefe é o que mais se repete nas suas partidas: ${name(tags[tags.length - 1])}. ${own < W.FLOORS ? "Os outros andares completam com o que apareceu pouco e com erros comuns." : ""}` : "Nada se repete nas últimas partidas. Os andares treinam os erros mais comuns."} Cair no erro do andar custa ${B.COST} pontos e o multiplicador. Vencer sem cair vale uma estrela.`),
      el("p", "note", extra ? `${many(extra, "andar a mais", "andares a mais")}, por erro que você aposentou: ${tags.slice(0, extra).map(name).join(", ")}.` : "Cada erro que você aposentar no Caderno dá um andar novo à torre.")];
  }
  // the fantasma waits beside the Torre do Caderno, and costs nothing
  function ghost() {
    const box = $("to-ghost"), n = B.ghost().length, f = MC.profile.get().foes.fantasma, row = el("div", "row fact"), text = el("div");
    box.hidden = at() !== BOOK;
    if (box.hidden) return;
    text.append(el("h2", "", "Seu fantasma"), el("p", "", "Ele joga com as posições em que você mais errou. Para vencer, ache o lance que você não achou antes."));
    row.append(MC.botFace("fantasma"), text);
    const go = button("", "Enfrentar o fantasma", () => MC.goTo("pensar/fantasma")), left = B.LEAST - n;
    go.disabled = left > 0;
    box.replaceChildren(row, go, el("p", "note", left > 0 ? `${left === 1 ? "Falta 1 erro" : `Faltam ${left} erros`} de partida analisada para ele aparecer.` : f ? `Até aqui: ${many(f.w, "vitória sua", "vitórias suas")} e ${many(f.l, "dele", "dele")}. Não gasta fichas.` : "Não gasta fichas."));
  }

  // ---------- report of a climb that ended ----------
  // a climb that ended leaves this until the report is closed
  const ended = (run, top, floor, score) => ({ began: run.began || 0, end: Date.now(), n: run.n || 0, size: W.size(run), top, floor, score });
  function report(box, c) {
    const seen = B.climb({ t: at(), ...c }), close = () => { save({ climb: null }); $("to-now").replaceChildren(); render(); focus(); };
    const places = (l) => (l.length > 1 ? `${l.slice(0, -1).join(", ")} e ${l[l.length - 1]}` : l[0]);
    const rows = seen.list.map((w) => {
      const e = el("div", "entry"), k = N.KIND[w.tag];
      e.append(el("h3", "", k.name), el("p", "", w.of ? `Não apareceu nesta subida, mas está no Caderno: ${w.of[0]} das últimas ${w.of[1]} partidas.` : `${many(w.n, "vez", "vezes")} nesta subida${w.foes.length ? `, contra ${places(w.foes)}` : ""}.`),
        button("", "Estudar isto agora", () => { MC.reviewPlan.study(w.tag); MC.openTopic(B.lesson(w.tag)); }));
      return e;
    });
    const read = MC.looking() ? "Ainda estou lendo a última luta. O relatório se completa sozinho." : seen.n < c.n ? `Li ${seen.n} de ${many(c.n, "luta", "lutas")}. As muito curtas, as de regra diferente e as interrompidas ficam de fora.` : `Li ${seen.n === 1 ? "a luta" : `as ${seen.n} lutas`} desta subida.`;
    const h = N.homework(), busy = h && !h.done, tag = seen.list.length && seen.list[0].tag, task = [];
    if (busy) task.push(el("h3", "", "Sua tarefa"), el("p", "", `${N.KIND[h.tag].focus} Já foram ${h.games.length} de ${N.CLEAN} partidas, ${h.clean} sem esse erro.`));
    else if (tag) task.push(el("h3", "", "Sua tarefa"), el("p", "", `${N.KIND[tag].focus} Vale para as próximas ${N.CLEAN} partidas analisadas.`), button("primary", "Aceitar a tarefa", () => { N.give(tag); render(); say("Tarefa anotada no Caderno."); focus(); }));
    box.replaceChildren(el("h2", "", "Relatório da subida"), el("p", "", `${c.top ? "Você chegou ao topo" : `Parou no andar ${Math.min(c.floor + 1, c.size)} de ${c.size}`}, com ${c.score} pontos.`), el("p", "note", read),
      ...(rows.length ? rows : MC.looking() ? [] : [el("p", "", seen.n ? "Nenhum erro se destacou nesta subida." : "Sem luta analisada, não há fraqueza para apontar.")]), ...task,
      button(busy || !tag ? "primary" : "", "Fechar o relatório", close));
  }
  // the analysis of the last fight ends after the climb
  MC.climbSeen = () => { if ($("tab-torre").classList.contains("on") && !saved().run && saved().climb) { const held = $("to-now").contains(document.activeElement); render(); if (held) focus(); } };

  // the deck one begins with, and the contract: what gets worse, and what it pays
  function choices() {
    const d = W.DECKS[start], decks = el("div", "chips"), list = el("div", "terms"), w = W.heat({ clauses: terms }), last = W.tokens(grade, start) < 2, pact = el("details");
    if (last) terms = terms.filter((c) => c !== "ficha");
    decks.setAttribute("role", "group"); decks.setAttribute("aria-label", "Baralho inicial");
    decks.append(...Object.entries(W.DECKS).map(([k, x]) => { const b = button("chip" + (k === start ? " on" : ""), x.name, () => { start = k; render(); $("to-now").querySelector(`[data-deck="${k}"]`).focus(); }); b.dataset.deck = k; b.setAttribute("aria-pressed", k === start); return b; }));
    list.append(...W.CLAUSES.map((c) => {
      const l = el("label", "chk"), i = Object.assign(el("input"), { type: "checkbox", checked: terms.includes(c.id), disabled: c.id === "ficha" && last });
      i.onchange = () => { terms = i.checked ? [...terms, c.id] : terms.filter((x) => x !== c.id); sum.textContent = pays(); title.textContent = head(); };
      l.append(i, ` ${c.name}: ${c.text} `, el("b", "", "+" + c.w)); return l;
    }));
    const pays = () => { const n = W.heat({ clauses: terms }); return n ? `Peso ${n}: cada luta rende ${n * 10}% a mais de placar${n > 1 ? ` e ${many(Math.floor(n / 2), "moeda", "moedas")} por vitória` : ""}.` : "Marque o que você aceita piorar. Quanto mais peso, maior o prêmio."; };
    const head = () => { const n = W.heat({ clauses: terms }); return n ? `Contrato, peso ${n}` : "Contrato de dificuldade"; };
    const sum = Object.assign(el("p", "note", pays()), { role: "status" }), title = el("summary", "", head()), inner = el("div");
    inner.append(sum, list); pact.append(title, inner); pact.open = pactOpen || w > 0; pact.ontoggle = () => { pactOpen = pact.open; };
    return [el("h3", "", "Baralho inicial"), decks, el("p", "note", `${d.name}. ${d.text}`), pact];
  }
  let pactOpen = false;

  function render() {
    const s = saved(), { run } = s, box = $("to-now");
    picker();
    say("");
    ghost();
    const place = run ? run.at || run.t : at() === WEEK ? W.weekRun().at : at();
    $("to-floors").style.setProperty("--tw", `var(--tw-${place})`);
    $("to-floors").replaceChildren(...floors(run));
    $("to-floors").hidden = !$("to-floors").childElementCount;
    camera(run);
    $("to-best").textContent = s.best ? `Andar mais alto: ${s.best}${at() === BOOK ? "" : ` de ${W.FLOORS}`}. Maior placar: ${s.score}.${s.tops ? ` Topo alcançado: ${many(s.tops, "vez", "vezes")}.` : ""}` : "Você ainda não subiu.";
    $("to-quit").hidden = !run;
    if (!run) { $("to-cardbox").hidden = true; return s.climb ? report(box, s.climb) : begin(box); }
    deck(run);
    if (asking && box.childElementCount && (run.offer || run.shop || run.saints)) return;
    asking = null;
    if (run.offer) return chest(run, box);
    if (run.saints) return champions(run, box);
    if (run.shop) return shop(run, box);
    const bot = W.bot(run), rule = W.rule(run), old = W.old(run), vs = el("div", "versus"), you = el("div"), it = el("div");
    const king = el("span", "you"); king.append(MC.piece("k", W.human(run, rule)));
    you.append(king, el("b", "", MC.profile.get().name || "Você"), ...(old ? [] : [el("small", "", `Nível ${run.base}`)]));
    it.append(MC.botFace(bot.id), el("b", "", bot.name), el("small", "", `${old ? "Elo" : "Força"} ${bot.r}`));
    vs.append(you, el("span", "vs", "VS"), it);
    const facts = el("div", "row fact"); facts.append(coins(run.fichas, "ficha", "fichas", "flame"), ...(old ? [] : [el("span", "", many(run.coins, "moeda", "moedas"))]), el("span", "", `Placar ${run.score}`));
    const about = el("p", "", bot.bio + known(bot)), lines = [about];
    if (rule && rule.text) lines.push(el("p", "rule", `${rule.name}. ${rule.text}`));
    if (!old) lines.push(el("p", "", `Meta: ${W.goal(run)} pontos.${rule.clock ? ` Relógio: ${many(rule.clock[0], "minuto", "minutos")}${rule.clock[1] ? ` e ${rule.clock[1]} segundos por lance` : ""}.` : ""}`));
    const aim = W.aim(run), told = W.story(bot.id, MC.profile.get().foes);
    if (aim) lines.push(el("p", "", `Objetivo extra: ${aim.text} Vale uma estrela e 2 moedas.`));
    if (!old && W.heat(run)) lines.push(el("p", "", `Contrato: ${W.CLAUSES.filter((c) => W.signed(run, c.id)).map((c) => c.name.toLowerCase()).join(", ")}.`));
    if (told.length) lines.push(el("p", "story", told[told.length - 1]));
    box.replaceChildren(el("h2", "", bot.boss ? `Andar ${run.floor + 1}, o chefe` : `Andar ${run.floor + 1}`), vs, ...lines, facts, button("primary", "Lutar", () => MC.startTower()));
  }

  // ---------- end of a fight; returns what Magno says about it ----------
  MC.towerEnd = function (res, f, moves, id, alive, star) {
    const t = saved(id), run = t.run, old = W.old(run), bot = W.bot(run), rule = W.rule(run), goal = W.goal(run), out = W.end(run, f, res, moves, alive, star);
    const height = old ? (out.top ? W.FLOORS : Math.min(W.FLOORS - 1, run.floor + (res === 1 ? 1 : 0))) : run.floor + (res === 1 ? 1 : 0), medal = !old && out.top ? W.medal(out.score, run.grade, W.size(run)) : "", rank = (m) => W.MEDALS.findIndex((x) => x[0] === m);
    const before = open(), n = (run.n || 0) + 1;
    if (out.run) out.run = { ...out.run, n };
    if (star) MC.profile.bump("stars");
    save({ run: out.run, ...(out.run || old ? {} : { climb: ended({ ...run, n }, !!out.top, height, out.score) }), best: Math.max(t.best, height), score: Math.max(t.score, out.score), tops: t.tops + (out.top ? 1 : 0),
      grade: Math.max(t.grade || 1, old ? (out.top ? 2 : 1) : run.grade, out.top && !old && id !== WEEK ? Math.min(W.GRADES.length, run.grade + 1) : 1),
      medals: medal && (!t.medals[run.grade] || rank(medal) < rank(t.medals[run.grade])) ? { ...t.medals, [run.grade]: medal } : t.medals || {} }, id);
    if (id === WEEK && !out.run) { const last = saved(id).last, now = { week: t.week || W.week(), at: run.at, score: out.score, floor: height, top: !!out.top, level: run.base }; if (!last || last.week !== now.week || last.score <= now.score) save({ last: now }, id); }
    MC.unlocks();
    const news = out.top && id !== WEEK && open() > before ? ` Abriu mais uma torre: ${W.TOWERS[W.LIST[before]].name}.` : "";
    const back = [!out.run && !old ? "Ver o relatório da subida" : out.top ? "Ver a torre" : "Voltar à torre", () => { MC.goTo("torre"); if (!out.run && !old) $("to-now").scrollIntoView({ block: "start" }); }, "primary"], again = ["Tentar de novo", MC.startTower, "primary"];
    const study = rule && rule.concept ? [["Estudar o tema", () => MC.openConcept(rule.concept)]] : [];
    const told = W.story(bot.id, MC.profile.get().foes), f0 = MC.profile.get().foes[bot.id], fights = f0 ? f0.w + f0.d + f0.l : 0, friend = W.MET.includes(fights) && told.length ? ` ${bot.name} se abriu com você: ${told[told.length - 1]}` : "";
    const earned = (out.coins || []).length ? ` Moedas: ${out.coins.map(([k, n]) => `${n} de ${k}`).join(", ")}.` : "", how = bot.how ? ` Agora você sabe: ${bot.name} ${bot.how}.` : "";
    if (out.top) return { text: `O topo. ${bot.name} caiu, e a subida fecha com ${out.score} pontos${medal ? `: medalha de ${medal.toLowerCase()}` : ""}.${friend}${news}${!old && id !== WEEK && run.grade < W.GRADES.length ? ` O grau ${W.GRADES[run.grade].name} está aberto.` : ""}`, actions: [back] };
    if (res === 1) return old ? { text: `${bot.name} caiu. ${f.points} de jogadas, ${bot.r} do andar${out.speed ? ` e ${out.speed} de rapidez` : ""}: mais ${out.prize} pontos. Suba e escolha uma carta.`, actions: [back] }
      : { text: `${bot.name} caiu. ${f.points} pontos para uma meta de ${goal}: ${out.met ? "o baú vem com três cartas" : "o baú vem com duas cartas"}.${earned}${out.paid ? " Passou de 35 lances, e a Promessa levou uma ficha." : ""}${friend}`, actions: [["Abrir o baú", back[1], "primary"]] };
    if (res === .5) return { text: "Empate. Ninguém desce, ninguém sobe. Outra vez?" + friend, actions: [again, ["Voltar à torre", back[1]]] };
    if (out.run) return { text: `${bot.name} segurou o andar. ${out.saved ? "A Ficha extra pagou por você." : out.run.fichas === 1 ? "Resta uma ficha." : `Restam ${out.run.fichas} fichas.`}${how}${friend}`, actions: [again, ...study, ["Voltar à torre", back[1]]] };
    return { text: `As fichas acabaram no andar ${run.floor + 1}, com ${out.score} pontos.${how} Analise esta partida: foi ela que decidiu a subida.${friend}`, actions: [back, ...study] };
  };

  // ---------- card of the week: drawn here, saved by the player; nothing is sent anywhere ----------
  function share(r) {
    const css = getComputedStyle(document.documentElement), col = (k) => css.getPropertyValue(k).trim(), c = document.createElement("canvas"), x = c.getContext("2d"), t = W.TOWERS[r.at];
    c.width = 1080; c.height = 720;
    x.fillStyle = col("--surface"); x.fillRect(0, 0, 1080, 720);
    x.fillStyle = col("--accent"); x.fillRect(0, 0, 1080, 16); x.fillRect(0, 704, 1080, 16);
    const say = (text, y, size, k, font = "--font-ui") => { x.fillStyle = col(k); x.font = `700 ${size}px ${col(font)}`; x.fillText(text, 64, y, 950); };
    say("Subida da Semana", 116, 64, "--text", "--font-display");
    say(`${t.name}, semana de ${new Date(r.week + "T12:00").toLocaleDateString("pt-BR")}`, 170, 32, "--text-2");
    W.weekRun(r.week).order.concat(5).forEach((n, i) => {
      const b = t.bots[n];
      x.save(); x.translate(64 + i * 162, 214); x.scale(8.5, 8.5);
      x.globalAlpha = i < r.floor ? 1 : .3;
      for (const [k, d] of Object.entries(MC.FACES[b.id])) { x.fillStyle = col({ "#": "--mg-ink", w: "--pc-white" }[k] || `--bt-${b.id}-${k}`); x.fill(new Path2D(d)); }
      x.restore();
    });
    say(`${r.score} pontos`, 468, 96, "--primary", "--font-display");
    say(r.top ? "Topo alcançado" : `${r.floor} de ${W.FLOORS} andares vencidos`, 530, 40, "--text");
    say(`${MC.profile.get().name || "Jogador"}, nível ${r.level}`, 590, 34, "--text");
    say("lthlidol.github.io/magnumchess", 656, 28, "--text-2");
    c.toBlob((b) => { const a = document.createElement("a"), url = URL.createObjectURL(b); a.href = url; a.download = `magnumchess-semana-${r.week}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); });
  }

  MC.initTower = function () {
    MC.motion.hold($("to-quit"), "Desistir da subida", () => {
      const { run } = saved(), c = run && !W.old(run) && run.n ? ended(run, false, run.floor, run.score) : null;
      save({ run: null, climb: c }); asking = null; $("to-now").replaceChildren(); render(); });
    render();
  };
})(window.MC);
