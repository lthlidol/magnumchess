"use strict";
// Torre: the climb seen from outside. The fights happen on the Partida screen.
(function (MC) {
  const $ = MC.$, W = MC.tower;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  // t = which Torre; without it, the one on the screen
  const at = () => MC.profile.get().towerAt;
  const saved = (t = at()) => (t === "classica" ? MC.profile.get().tower : MC.profile.get().towers[t]);
  const save = (v, t = at()) => MC.profile.set(t === "classica" ? "tower" : "towers." + t, { ...saved(t), ...v });
  MC.towerRun = (t) => saved(t).run;
  MC.saveTowerRun = (run, t) => save({ run }, t);

  function picker() {
    $("to-pick").replaceChildren(...Object.entries(W.TOWERS).map(([t, w]) => {
      const b = el("button", "chip" + (t === at() ? " on" : ""), w.name);
      b.setAttribute("aria-pressed", t === at());
      b.onclick = () => { MC.profile.set("towerAt", t); MC.sound.fx("step"); render(); $("to-pick").querySelector(".on").focus(); };
      return b;
    }));
    $("to-about").textContent = W.TOWERS[at()].text;
  }

  function floors(run) {
    const now = run ? run.floor : -1;
    return W.TOWERS[at()].bots.map((b, i) => {
      const li = el("li", "floor" + (i === now ? " now" : i < now ? " done" : "")), t = el("div"), rule = W.TOWERS[at()].rules[i];
      if (i === now) li.setAttribute("aria-current", "step");
      t.append(el("b", "", b.name), el("small", "", rule && rule.name ? rule.name : b.bio));
      li.append(el("span", "nth", i + 1), MC.botFace(b.id), t, el("span", "rate", b.r), el("span", "state", i < now ? "Vencido" : i === now ? "Agora" : ""));
      return li;
    }).reverse(); // the top is on top
  }
  const coins = (n) => { const s = el("span", "coins"); s.setAttribute("role", "img"); s.setAttribute("aria-label", `${n} ${n === 1 ? "ficha" : "fichas"}`); s.append(...Array.from({ length: n }, () => MC.icon("coin"))); return s; };

  const KIND = { ajuda: "Ajuda", pontos: "Pontos", ritmo: "Ritmo" };
  function card(run, id, i, hand) {
    const c = W.card(id), b = el("button", "tcard " + c.kind);
    b.style.setProperty("--i", i);
    b.append(MC.cardArt(id), el("b", "", c.name), el("small", "", c.text), el("i", "", KIND[c.kind]));
    b.onpointermove = (e) => {
      const r = b.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      Object.entries({ "--ty": (x - .5) * 22 + "deg", "--tx": (.5 - y) * 16 + "deg", "--mx": x * 100 + "%", "--my": y * 100 + "%" }).forEach(([k, v]) => b.style.setProperty(k, v));
    };
    b.onpointerleave = () => ["--tx", "--ty"].forEach((k) => b.style.removeProperty(k));
    b.onclick = () => {
      MC.saveTowerRun(W.take(run, id)); // saved before the show: leaving the page loses nothing
      MC.sound.fx("climb");
      MC.effects.party("done");
      hand.classList.remove("deal");
      for (const x of hand.children) { x.disabled = true; x.classList.add(x === b ? "taken" : "left"); }
      setTimeout(() => {
        hand.remove();
        render();
        if ($("tab-torre").classList.contains("on")) $("to-now").querySelector("button").focus();
      }, MC.motion.on() ? 700 : 0);
    };
    return b;
  }

  function render() {
    const { run, best, score, tops } = saved(), box = $("to-now"), bot = run && W.bot(run);
    picker();
    $("to-floors").replaceChildren(...floors(run));
    $("to-best").textContent = best ? `Andar mais alto: ${best} de ${W.size(at())}. Maior placar: ${score}.${tops ? ` Topo alcançado: ${tops} ${tops === 1 ? "vez" : "vezes"}.` : ""}` : "Você ainda não subiu.";
    $("to-quit").hidden = !run;
    $("to-cardbox").hidden = !run;
    if (run) $("to-cards").replaceChildren(...(run.cards.length ? run.cards.map((id) => { const c = W.card(id), li = el("li", "tcard-row tcard " + c.kind), t = el("span", "", c.name + ": "); t.append(c.text); li.append(MC.cardArt(id), t); return li; }) : [el("li", "note", "Nenhuma ainda. Você escolhe uma a cada andar vencido.")]));
    if (!run) {
      box.replaceChildren(el("h2", "", "Oito andares, oito adversários"),
        el("p", "", `Vença para subir. Perder gasta uma das ${W.FICHAS} fichas; empate não gasta. A cada andar você escolhe uma carta.`),
        Object.assign(el("button", "primary", "Começar a subida"), { id: "to-start", onclick: () => { MC.saveTowerRun(W.newRun(at())); MC.startTower(); } }));
      return;
    }
    if (run.offer) {
      const old = box.querySelector(".hand"), hand = el("div", "hand deal"), key = run.t + run.floor;
      if (old && old.dataset.key === key) return; // already on the table: do not deal again
      hand.dataset.key = key;
      hand.append(...run.offer.map((id, i) => card(run, id, i, hand)));
      box.replaceChildren(el("h2", "", "Escolha uma carta"), hand);
      run.offer.forEach((_, i) => MC.sound.fx("step", i * .13));
      return;
    }
    const vs = el("div", "versus"), you = el("div"), it = el("div"), rule = W.rule(run);
    const king = el("span", "you"); king.append(MC.piece("k", W.human(run)));
    you.append(king, el("b", "", MC.profile.get().name || "Você"));
    it.append(MC.botFace(bot.id), el("b", "", bot.name), el("small", "", "Elo " + bot.r));
    vs.append(you, el("span", "vs", "VS"), it);
    const facts = el("div", "row fact"); facts.append(coins(run.fichas), el("span", "", `Placar ${run.score}`));
    box.replaceChildren(el("h2", "", `Andar ${run.floor + 1}`), vs, el("p", "", rule && rule.text ? `${bot.bio} ${rule.name}: ${rule.text}` : bot.bio), facts, Object.assign(el("button", "primary", "Lutar"), { onclick: () => MC.startTower() }));
  }

  // called when a fight ends; returns what Magno says about it
  MC.towerEnd = function (res, f, moves, id) {
    const t = saved(id), run = t.run, bot = W.bot(run), rule = W.rule(run), out = W.end(run, f, res, moves);
    save({ run: out.run, best: Math.max(t.best, run.floor + (res === 1 ? 1 : 0)), score: Math.max(t.score, out.score), tops: t.tops + (out.top ? 1 : 0) }, id);
    MC.unlocks();
    const back = [out.top ? "Ver a torre" : "Voltar à torre", () => MC.goTo("torre"), "primary"], again = ["Tentar de novo", MC.startTower, "primary"];
    const study = rule && rule.concept ? [["Estudar: " + rule.theme.toLowerCase(), () => MC.openConcept(rule.concept)]] : [];
    if (out.top) return { text: `O topo. Você passou pelos oito, com ${out.score} pontos. Eu guardo esta torre há muito tempo, e poucos chegam aqui.`, actions: [back] };
    if (res === 1) return { text: `${bot.name} caiu. ${f.points} de jogadas, ${bot.r} do andar${out.speed ? ` e ${out.speed} de rapidez` : ""}: mais ${out.prize} pontos. Suba e escolha uma carta.`, actions: [back] };
    if (res === .5) return { text: "Empate. Ninguém desce, ninguém sobe. Outra vez?", actions: [again, ["Voltar à torre", back[1]]] };
    if (out.run) return { text: `${bot.name} segurou o andar. ${out.run.fichas === 1 ? "Resta uma ficha" : `Restam ${out.run.fichas} fichas`}. Quer rever o que aconteceu antes de voltar?`, actions: [again, ...study, ["Voltar à torre", back[1]]] };
    return { text: `As fichas acabaram no andar ${run.floor + 1}, com ${out.score} pontos. Analise esta partida: ela mostra o que treinar antes da próxima subida.`, actions: [back, ...study] };
  };

  MC.initTower = function () {
    MC.motion.hold($("to-quit"), "Desistir da subida", () => { MC.saveTowerRun(null); render(); });
    render();
  };
})(window.MC);
