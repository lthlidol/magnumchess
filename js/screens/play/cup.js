"use strict";
// Campeonato: choose the clock, prepare for it, and play the rounds. The games happen on the Partida screen.
(function (MC) {
  const $ = MC.$, C = MC.cup;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const S = { mode: "normal", mins: 10 };
  const get = () => MC.profile.get(), save = (c) => MC.profile.set("cup", c);
  const nameOf = (id) => (id === C.YOU ? get().name || "Você" : "Máquina " + id.slice(1));
  const rating = () => MC.coach.level(get());
  const points = (n) => String(n).replace(".5", ",5");
  const chip = (box, text, icon, on, go) => {
    const b = el("button", "chip" + (on ? " on" : ""));
    b.append(...(icon ? [MC.icon(icon)] : []), text);
    b.setAttribute("aria-pressed", on);
    b.onclick = () => { go(); MC.sound.fx("step"); render(); box.querySelector(".on").focus(); };
    return b;
  };

  function render() {
    const p = get(), c = p.cup, mode = C.MODES[S.mode], rec = p.pace[S.mode];
    $("ch-modes").replaceChildren(...Object.entries(C.MODES).map(([id, m]) => chip($("ch-modes"), m.name, m.icon, id === S.mode, () => { S.mode = id; S.mins = m.mins[0]; })));
    $("ch-about").textContent = mode.about;
    $("ch-mins").hidden = mode.mins.length < 2;
    $("ch-mins").replaceChildren(...mode.mins.map((n) => chip($("ch-mins"), MC.notes.times(n, "minuto", "minutos"), null, n === S.mins, () => { S.mins = n; })));
    $("ch-tips").replaceChildren(...mode.tips.map((t) => el("li", "", t)));
    const steps = mode.steps.map(([text, go, done]) => ({ text, go, done: !!done(p, rec) }));
    $("ch-ready").textContent = `Preparação ${steps.filter((s) => s.done).length}/${steps.length}`;
    $("ch-steps").replaceChildren(...steps.map((s) => {
      const b = el("button", "item", s.text);
      if (s.done) { b.append(MC.icon("check")); b.setAttribute("aria-label", s.text + ", feito"); }
      b.onclick = () => (s.go ? MC.goTo(s.go) : MC.startPace({ mode: s.text.includes("Blitz") ? "blitz" : S.mode, mins: s.text.includes("Blitz") ? 3 : S.mins }));
      return b;
    }));
    const row = (k, v) => { const d = el("div"); d.append(el("dt", "", k), el("dd", "", v)); return d; };
    const record = el("dl", "figures");
    if (rec.n) record.append(row("Partidas", rec.n), row("Vitórias, empates e derrotas", `${rec.w}, ${rec.d} e ${rec.l}`), row("Derrotas no tempo", rec.flag), row("Campeonatos vencidos", rec.cups), row("Melhor colocação", rec.best ? rec.best + "º" : "nenhuma"));
    $("ch-record").replaceChildren(rec.n ? record : el("p", "note", `Nenhuma partida de ${mode.name} ainda. A primeira serve só para sentir o relógio.`));

    const box = $("ch-now"), train = Object.assign(el("button", "", "Treinar uma partida"), { onclick: () => MC.startPace({ mode: S.mode, mins: S.mins }) });
    const fresh = Object.assign(el("button", "primary", "Começar campeonato"), { onclick: () => { save(C.start(S.mode, S.mins, rating())); render(); $("ch-now").querySelector("button").focus(); } });
    $("ch-tablebox").hidden = !c;
    if (!c) {
      box.replaceChildren(el("h2", "", `Campeonato de ${mode.name}`), el("p", "", `Oito jogadores, ${C.ROUNDS} rodadas, ${S.mins} ${S.mins === 1 ? "minuto" : "minutos"} para cada um. Vitória vale 1 ponto, empate vale meio. Partida começada e abandonada conta como derrota.`), fresh, train);
      return;
    }
    const title = `${C.MODES[c.mode].name}, ${c.mins} min`, table = C.table(c);
    if (C.over(c)) {
      const place = C.place(c);
      box.replaceChildren(el("h2", "", place === 1 ? "Campeão" : `${place}º lugar`), el("p", "", `${title}. Você fez ${points(table[place - 1].pts)} de ${C.ROUNDS} pontos.`), Object.assign(fresh, { textContent: `Novo campeonato de ${mode.name}` }), train);
    } else {
      const bot = C.bot(c, C.rival(c)), vs = el("div", "versus"), you = el("div"), it = el("div"), king = el("span", "you"), rook = el("span", "you");
      king.append(MC.piece("k", C.color(c)));
      rook.append(MC.piece("k", C.color(c) === "w" ? "b" : "w"));
      you.append(king, el("b", "", nameOf(C.YOU)), el("small", "", C.color(c) === "w" ? "brancas" : "pretas"));
      it.append(rook, el("b", "", bot.name), el("small", "", "nível " + bot.r));
      vs.append(you, el("span", "vs", "VS"), it);
      const quit = el("button", "danger");
      MC.motion.hold(quit, "Abandonar campeonato", () => { save(null); render(); });
      box.replaceChildren(el("h2", "", `${title}: rodada ${c.round + 1} de ${C.ROUNDS}`), vs,
        Object.assign(el("button", "primary", MC.paceOn() ? "Voltar à partida" : c.live && held() ? "Continuar a rodada" : "Jogar a rodada"), { onclick: () => (MC.paceOn() ? MC.goTo("treino") : MC.startPace({ mode: c.mode, mins: c.mins, cup: true })) }), quit);
    }
    const head = el("thead"), tr = el("tr"), body = el("tbody");
    for (const t of ["Nº", "Jogador", "Pontos"]) { const th = el("th", "", t); th.scope = "col"; tr.append(th); }
    head.append(tr);
    body.append(...table.map((q, i) => { const r = el("tr", q.id === C.YOU ? "me" : ""); r.append(el("td", "", i + 1), el("td", "", nameOf(q.id)), el("td", "", points(q.pts))); return r; }));
    $("ch-table").replaceChildren(head, body);
  }

  // called when a timed game ends; returns what Magno says about it
  MC.paceEnd = function (g, res, clock) {
    const p = get(), rec = { ...p.pace[g.mode] };
    rec.n++;
    rec[res === 1 ? "w" : res === 0 ? "l" : "d"]++;
    if (clock.flagged) rec.flag++;
    let text = C.clockTalk({ ...clock, mins: g.mins, res }), again = ["Outra partida", () => MC.startPace(g), "primary"];
    if (g.cup && p.cup) {
      const c = C.close(p.cup, res), place = C.place(c), over = C.over(c);
      if (over) { rec.cups += place === 1 ? 1 : 0; rec.best = rec.best ? Math.min(rec.best, place) : place; }
      save(c);
      text = (over ? (place === 1 ? "Campeão. Pode comemorar, eu deixo. " : `Fim do campeonato: ${place}º lugar. `) : `Rodada ${c.round} de ${C.ROUNDS} encerrada. Você está em ${place}º. `) + text;
      again = [over ? "Ver a classificação" : "Próxima rodada", () => MC.goTo("campeonato"), "primary"];
      if (over && place === 1) MC.effects.scene("stageEnd", "Campeão", `${C.MODES[c.mode].name}, ${c.mins} min`);
    }
    MC.profile.set("pace." + g.mode, rec);
    return { text, actions: [again] };
  };

  // the round is still kept from an earlier visit: it goes on, with the clock that did not stop
  const held = () => { const g = MC.savedGame(); return !!(g && g.pace && g.pace.cup); };

  MC.initCup = function () {
    const c = get().cup;
    if (c && c.live && !MC.paceOn() && !held()) { // the page was closed, or another game took the board, in the middle of a round
      const said = MC.paceEnd({ mode: c.mode, mins: c.mins, cup: true }, 0, { ms: [], left: 0, flagged: false });
      MC.magno.tell("A partida da rodada ficou pela metade e contou como derrota. " + said.text, { mood: "calmo" });
    }
    if (c && !C.over(c) && !S.seen) { S.mode = c.mode; S.mins = c.mins; }
    S.seen = true;
    render();
  };
})(window.MC);
