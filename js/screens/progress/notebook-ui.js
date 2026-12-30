"use strict";
// Caderno do Magno: what repeats, the plan of the week, homework, what was overcome, the monthly bulletin, best moments and the card to share.
(function (MC) {
  const $ = MC.$, N = MC.notes;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const button = (cls, text, onclick) => Object.assign(el("button", cls, text), { onclick });
  const date = (at) => new Date(at).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  const note = (t) => el("p", "note", t);
  // the rows of a list, or a note while there is none
  const figures = (rows, empty) => { if (!rows.length) return note(empty); const dl = el("dl", "figures"); dl.append(...rows); return dl; };
  // opens what trains one kind of mistake
  const train = (k) => (k.theme ? MC.openPuzzles(k.theme) : MC.goTo("pensar/" + k.mode));
  const item = (title, small, go, count) => { const b = button("item", "", go), t = el("span", "", title); t.append(el("small", "", small)); b.append(t); if (count) b.append(el("span", "count", count)); return b; };
  // a position only to look at. move = {from, to} marks where it went; the board is then the one after the move
  MC.miniBoard = function (fen, move, flip) {
    const g = new Chess(fen), mv = move && g.move(move), grid = el("div", "mini-board");
    const order = [...MC.FILES].flatMap((f, x) => [1, 2, 3, 4, 5, 6, 7, 8].map((r) => ({ sq: f + r, x, r }))).sort((a, b) => (flip ? a.r - b.r || b.x - a.x : b.r - a.r || a.x - b.x));
    grid.append(...order.map(({ sq, x, r }) => { const s = el("span", ((x + r) % 2 ? "d" : "l") + (mv && sq === mv.from ? " from" : mv && sq === mv.to ? " to" : "")), p = g.get(sq); if (p) s.append(MC.piece(p.type, p.color)); return s; }));
    grid.setAttribute("aria-hidden", "true");
    return grid;
  };

  // a defect that is gone, with ceremony
  MC.celebrate = function (tag) {
    MC.effects.scene("stageEnd", "Erro aposentado", N.KIND[tag].name);
    MC.magno.tell(`${N.KIND[tag].name}: cinco partidas seguidas sem isso. Pode riscar do caderno. Fui eu que anotei, mas quem apagou foi você. A Torre do Caderno ganha um andar na próxima subida.`, { mood: "feliz", actions: [["Ver o andar novo", () => { MC.profile.set("towerAt", "caderno"); MC.goTo("torre"); }], ["Ver no caderno", () => MC.goTo("caderno")]] });
  };

  function week() {
    const list = N.week(), box = $("cm-week");
    box.replaceChildren(...list.map((w) => item(w.name, w.own ? `Aparece nas suas partidas. ${w.focus}` : w.focus, () => train(w), w.now >= w.of ? "Feito" : `${w.now} de ${w.of}`)));
    $("cm-weeknote").textContent = list.every((w) => w.now >= w.of) ? "Plano da semana cumprido. Segunda-feira tem outro." : "Oito acertos em cada treino. Vale até domingo.";
  }

  function defects() {
    const all = N.defects(), games = MC.profile.get().games.filter((g) => Number.isFinite(g.acc)).length, box = $("cm-defects");
    if (games < N.REPEAT) return box.replaceChildren(note(`Anoto um defeito só quando ele aparece em ${N.REPEAT} das últimas ${N.WINDOW} partidas. Analisadas até agora: ${games}.`), button("primary", "Jogar uma partida", MC.quickPlay));
    if (!all.length) return box.replaceChildren(note("Nada se repete nas últimas partidas. O caderno está limpo."));
    box.replaceChildren(...all.map((d) => {
      const e = el("div", "entry"), k = N.KIND[d.tag], row = el("div", "ctrl");
      row.append(button("", "Treinar", () => train(k)), button("", "Tarefa de casa", () => { N.give(d.tag); homework(); $("cm-task").scrollIntoView({ block: "center" }); }));
      e.append(el("b", "", `${k.name}: ${d.n} das últimas ${d.of} partidas`), note(k.focus), note("Partidas: " + d.games.map((g) => `${date(g.at)}${g.foe ? ` contra ${g.foe}` : ""}`).join("; ") + "."), row);
      return e;
    }));
  }

  function retired() {
    const r = Object.entries(MC.profile.get().retired).sort((a, b) => b[1] - a[1]);
    $("cm-retired").replaceChildren(figures(r.map(([t, at]) => { const d = el("div"); d.append(el("dt", "", N.KIND[t].name), el("dd", "", `desde ${date(at)}`)); return d; }), `Um defeito do caderno se aposenta depois de ${N.CLEAN} partidas seguidas sem ele.`));
  }

  function homework() {
    const h = N.homework(), box = $("cm-task"), tag = (N.defects()[0] || { tag: "indefesa" }).tag;
    if (!h) return box.replaceChildren(note("Um foco só, para as próximas cinco partidas analisadas. Valem as daqui e as que o Raio-X trouxer."), button("", `Aceitar: ${N.KIND[tag].name.toLowerCase()}`, () => { N.give(tag); homework(); }));
    const k = N.KIND[h.tag], marks = el("div", "marks");
    marks.append(...Array.from({ length: N.CLEAN }, (_, i) => { const g = h.games[i], m = el("span", g ? (g.ok ? "ok" : "err") : ""); if (g) m.append(MC.icon(g.ok ? "check" : "close")); return m; }));
    marks.setAttribute("role", "img");
    marks.setAttribute("aria-label", `${h.games.length} de ${N.CLEAN} partidas jogadas, ${h.clean} sem esse erro`);
    box.replaceChildren(el("b", "", k.focus), marks, note(h.done ? `Conferido: ${h.clean} de ${N.CLEAN} partidas sem "${k.name.toLowerCase()}".${h.clean >= 4 ? " Tarefa muito bem feita." : " Vale repetir o foco."}` : `${N.times(N.CLEAN - h.games.length, "partida", "partidas")} pela frente.`),
      button("", h.done ? "Nova tarefa" : "Trocar a tarefa", () => { MC.profile.set("task", null); homework(); }));
  }

  function lines() {
    const R = MC.reviewPlan, all = MC.profile.get().lines, box = $("cm-lines");
    if (!all.length) return box.replaceChildren(note("Na Revisão, aba Rival, guarde uma abertura de um adversário. Ela vira exercício aqui."), button("", "Preparar um rival", () => MC.goTo("revisao/rival")));
    box.replaceChildren(...all.map((l) => {
      const e = el("div", "entry"), row = el("div", "ctrl");
      row.append(button("", "Treinar", () => MC.trainList(R.items(l))), button("", "Remover", () => { R.dropLine(l); MC.sound.fx("back"); lines(); }));
      e.append(el("b", "", `${l.name}, contra ${l.rival}`), note(`Você de ${l.color === "w" ? "brancas" : "pretas"}: ${l.moves}`), row);
      return e;
    }));
  }

  function wants() {
    const all = N.intents(), sure = MC.profile.get().sure, row = (k, v) => { const d = el("div"); d.append(el("dt", "", k), el("dd", "", v)); return d; };
    $("cm-intents").replaceChildren(figures(all.map((x) => row(x.r.label, `${x.did} de ${x.n}`)), "Com o Magno ensinando durante a partida, ele pergunta o que você queria com um lance. Aqui fica quantas vezes o lance fez isso."));
    const names = { certeza: "Com certeza", acho: "Achando que sabia", chute: "No chute" }, rows = Object.keys(names).filter((k) => sure[k]).map((k) => row(names[k], `${sure[k].ok} de ${sure[k].n} certas`));
    $("cm-sure").replaceChildren(figures(rows, "Em alguns exercícios aparece a pergunta \"Quanta certeza você tem?\". Responder separa o que você sabe do que deu sorte."));
    const c = sure.certeza, g = sure.chute;
    $("cm-surenote").textContent = c && c.n >= 8 && c.ok / c.n < .6 ? "Você tem certeza em respostas que erra. Confira o adversário antes de fechar." : g && g.n >= 8 && g.ok / g.n > .6 ? "Seus chutes acertam bastante: você sabe mais do que pensa." : "";
  }

  function bulletin() {
    const b = N.bulletin(), box = $("cm-month"), ul = (t, l) => { const d = el("div"), u = el("ul", "tips"); u.append(...l.map((x) => el("li", "", x))); d.append(el("h3", "", t), u); return d; };
    if (b.short) return box.replaceChildren(note(`Faltam ${N.times(b.short, "partida analisada", "partidas analisadas")} neste mês para o boletim.`));
    const head = el("p", "", `${N.times(b.now.n, "partida", "partidas")} neste mês, com ${b.now.acc}% de precisão e ${b.now.bad.toFixed(1).replace(".", ",")} erros por partida.`);
    box.replaceChildren(head, ...(b.before.n < 3 ? [note("No mês que vem dá para comparar.")] : [...(b.up.length ? [ul("Melhorou", b.up)] : []), ...(b.down.length ? [ul("Pede atenção", b.down)] : []), ...(!b.up.length && !b.down.length ? [note("Parecido com o mês passado.")] : [])]));
  }

  function album() {
    const all = MC.profile.get().album;
    $("cm-album").replaceChildren(...(all.length ? all.slice(0, 9).map((a) => {
      const f = el("figure", "mini ok"), c = el("figcaption"), san = MC.sanOf(a.fen, a.uci);
      c.append(el("b", "", `${san}, ${MC.coach.LABELS[a.label].name.toLowerCase()}. `), `${date(a.at)}${a.foe ? ", contra " + a.foe : ""}. `, button("chip", "Abrir", () => MC.openFenInAnalysis(a.fen)));
      f.append(MC.miniBoard(a.fen, { from: a.uci.slice(0, 2), to: a.uci.slice(2, 4), promotion: a.uci[4] }, a.fen.split(" ")[1] === "b"), c);
      return f;
    }) : [note("Lances ótimos e brilhantes das suas partidas analisadas ficam guardados aqui.")]));
  }

  // ---------- card to share: drawn here, saved by the player; nothing is sent anywhere ----------
  function card() {
    const p = MC.profile.get(), css = getComputedStyle(document.documentElement), col = (k) => css.getPropertyValue(k).trim(), c = $("cm-canvas"), x = c.getContext("2d"), W = c.width, H = c.height;
    const r = MC.coach.report(p.games.slice(0, 20)), gone = Object.keys(p.retired), passed = Object.entries(p.exams).filter(([k, e]) => e.pass && MC.course.byId[k]).length;
    x.fillStyle = col("--surface"); x.fillRect(0, 0, W, H);
    x.fillStyle = col("--accent"); x.fillRect(0, 0, W, 16); x.fillRect(0, H - 16, W, 16);
    for (let i = 0; i < 8; i++) { x.fillStyle = col(i % 2 ? "--sq-dark" : "--sq-light"); x.fillRect(W - 96 - (i % 2) * 40, 60 + i * 60, 40, 60); }
    const say = (t, y, size, k, font = "--font-ui") => { x.fillStyle = col(k); x.font = `700 ${size}px ${col(font)}`; x.fillText(t, 64, y, W - 230); };
    say(p.name || "Meu xadrez", 130, 64, "--text", "--font-display");
    say(`Nível ${MC.profile.level(MC.profile.xp())}`, 190, 34, "--primary");
    const rows = [...(gone.length ? [`Aposentei: ${N.KIND[gone[gone.length - 1]].name.toLowerCase()}`] : []), ...(r.n >= 3 ? [`${r.acc}% de precisão nas últimas ${r.n} partidas`] : []), ...(passed ? [`${N.times(passed, "disciplina concluída", "disciplinas concluídas")}`] : []), ...(p.album.length ? [N.times(p.album.length, "lance de mestre guardado", "lances de mestre guardados")] : []), `${N.times(Object.keys(p.days).length, "dia", "dias")} de estudo`].slice(0, 4);
    rows.forEach((t, i) => say(t, 270 + i * 58, 32, "--text"));
    say("MagnumChess", H - 48, 28, "--text-2", "--font-display");
    c.setAttribute("aria-label", `Cartão: ${rows.join("; ")}`);
    return c;
  }

  MC.initNotebook = async function () {
    try { await MC.library.load(); } catch (e) { /* only the names of concepts and courses are missing */ }
    N.retire();
    week(); defects(); retired(); homework(); lines(); wants(); bulletin(); album();
    await document.fonts.ready;
    card();
    $("cm-lesson").onclick = () => MC.goTo("pensar/aula");
    $("cm-past").onclick = () => MC.goTo("pensar/antes");
    $("cm-save").onclick = () => card().toBlob((b) => { const a = document.createElement("a"), url = URL.createObjectURL(b); a.href = url; a.download = "magnumchess-cartao.png"; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); });
  };
})(window.MC);
