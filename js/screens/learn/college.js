"use strict";
// Faculdade: the culture around the game, experiments, problems, the map of what is known and the final work.
// #faculdade is the hall; #faculdade/<id> opens one text, one problem ("composicao") or the final work ("mestrado").
(function (MC) {
  const $ = MC.$, NS = "http://www.w3.org/2000/svg";
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const button = (cls, text, onclick) => Object.assign(el("button", cls, text), { onclick });
  const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
  const mv = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" });
  const date = (at) => new Date(at).toLocaleDateString("pt-BR");
  const AREAS = [
    ["magna", "Aulas magnas", "Uma partida clássica por semana, com perguntas no meio."],
    ["jogadores", "Grandes jogadores", "Quem foi, o que pensava e o que dá para copiar hoje."],
    ["historia", "História", "De onde veio o jogo e como ele mudou."],
    ["experimentos", "Experimentos", "Uma posição, um detalhe trocado. Preveja o efeito."],
    ["pergunta", "Perguntas sem resposta fácil", "Escolha um lado. O Magno defende o outro."],
    ["computador", "Xadrez e computador", "Como as máquinas jogam e como usá-las bem."],
    ["torneio", "Vida de torneio", "Regras, relógio e o dia seguinte."],
  ];
  const FAIL = "Não foi possível carregar a Faculdade. Verifique a internet e abra a tela de novo.";
  const C = { data: null, loading: null, board: null, game: new Chess(), onMove: null, turn: 0, line: [], at: 0 };

  MC.college = {
    load() {
      const get = async (f) => { const r = await fetch(`data/college/${f}.json`); if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); };
      return (C.loading = C.loading || Promise.all([get("textos"), get("problemas"), MC.library.load()]).then(([t, p]) => (C.data = { ...t, problems: p })).catch((e) => { C.loading = null; throw e; }));
    },
    games: () => (C.data ? C.data.games : {}),
    // the lecture of the week: the same one for everybody, from Monday to Sunday
    weekly(items, now = Date.now()) { const all = items.filter((x) => x.area === "magna"); return all[Math.floor(((now - new Date(now).getTimezoneOffset() * 60000) / 86400000 + 3) / 7) % all.length]; }, // day 0 was a Thursday; midnight is the one of the player
  };
  const seen = (id) => MC.profile.get().texts[id];
  function done(id, ok, n) {
    if (!seen(id)) MC.profile.bump("think");
    MC.profile.set("texts", { ...MC.profile.get().texts, [id]: { ok, n, at: Date.now() } });
  }

  // a position worth keeping, from any screen
  MC.keepPosition = function (fen) {
    const all = MC.profile.get().studies;
    if (all.some((s) => s.fen === fen)) return MC.toast("Esta posição já está no seu caderno de estudos.");
    if (all.length >= 200) return MC.toast("O caderno de estudos está cheio: são 200 posições. Apague alguma antes.");
    MC.profile.set("studies", [{ at: Date.now(), fen, text: "" }, ...all]);
    MC.toast("Posição guardada em Faculdade, Caderno de estudos.");
  };

  // ---------- the hall ----------
  const item = (title, small, go, mark) => { const b = button("item", "", go), t = el("span", "", title); t.append(el("small", "", small)); b.append(t); if (mark) b.append(MC.icon("check")); return b; };

  // every concept is a star; the lines are what one needs from the other. The list for who cannot see it is the Biblioteca itself
  function sky() {
    const L = MC.library, srs = MC.srs.all(), groups = L.all.reduce((o, c) => ((o[c.module.id] = o[c.module.id] || []).push(c), o), {});
    const svg = $("fa-sky"), ids = Object.keys(groups), at = {}, make = (tag, o, text) => { const e = document.createElementNS(NS, tag); for (const k in o) e.setAttribute(k, o[k]); if (text) e.textContent = text; return e; };
    const states = Object.fromEntries(L.all.map((c) => [c.id, L.state(c, srs)])), state = (c) => states[c.id];
    const cols = innerWidth < 700 ? 2 : 3, W = 260, H = 250, rows = Math.ceil(ids.length / cols);
    svg.setAttribute("viewBox", `0 0 ${cols * W} ${rows * H}`);
    ids.forEach((id, g) => groups[id].forEach((c, i) => { const r = 15 * Math.sqrt(i + .4), a = i * 2.39996; at[c.id] = [(g % cols) * W + W / 2 + r * Math.cos(a), Math.floor(g / cols) * H + H / 2 + 12 + r * Math.sin(a)]; }));
    const lines = make("g", { class: "links" }), stars = make("g", {}), names = make("g", { class: "names" });
    L.all.forEach((c) => c.requires.forEach((r) => at[r] && at[c.id] && lines.append(make("line", { x1: at[r][0], y1: at[r][1], x2: at[c.id][0], y2: at[c.id][1], class: state(c) !== "novo" && state(L.byId[r]) !== "novo" ? "lit" : "" }))));
    L.all.forEach((c) => { const s = make("circle", { cx: at[c.id][0], cy: at[c.id][1], r: 5, class: "star " + state(c), "data-id": c.id }); s.append(make("title", {}, c.name)); stars.append(s); });
    ids.forEach((id, g) => names.append(make("text", { x: (g % cols) * W + W / 2, y: Math.floor(g / cols) * H + 16 }, groups[id][0].module.title)));
    svg.replaceChildren(lines, stars, names);
    svg.onclick = (e) => { const s = e.target.closest("[data-id]"); if (s) MC.openConcept(s.dataset.id); };
    const lit = L.all.filter((c) => state(c) !== "novo").length;
    svg.setAttribute("aria-label", `Mapa do conhecimento: ${lit} de ${L.all.length} conceitos acesos`);
    $("fa-lit").textContent = `${lit} de ${L.all.length} conceitos acesos. Toque em uma estrela para abrir. A lista completa está na Biblioteca.`;
  }

  function studies() {
    const all = MC.profile.get().studies, box = $("fa-studies");
    if (!all.length) return box.replaceChildren(el("p", "note", "Guarde posições pela Análise, pelo Laboratório ou pelo relatório de uma partida. Aqui você escreve o que aprendeu com cada uma."));
    box.replaceChildren(...all.map((s, i) => {
      const f = el("figure", "mini"), c = el("figcaption"), field = el("div", "field"), lab = el("label", "", `Nota de ${date(s.at)}`), t = el("textarea"), row = el("div", "ctrl"), drop = button("", "Apagar", () => {
        if (!drop.dataset.sure) { drop.dataset.sure = "1"; drop.textContent = "Apagar mesmo?"; return; }
        MC.profile.set("studies", MC.profile.get().studies.filter((x) => x.fen !== s.fen));
        studies();
      });
      t.id = "fa-note-" + i; lab.htmlFor = t.id; t.rows = 3; t.maxLength = 2000; t.value = s.text;
      t.onchange = () => MC.profile.set("studies", MC.profile.get().studies.map((x) => (x.fen === s.fen ? { ...x, text: t.value } : x)));
      field.append(lab, t);
      row.append(button("", "Abrir", () => MC.openFenInAnalysis(s.fen)), drop);
      c.append(field, row);
      f.append(MC.miniBoard(s.fen, null, s.fen.split(" ")[1] === "b"), c);
      return f;
    }));
  }

  function advanced() {
    const K = MC.course, old = K.recycle(), rook = K.free[0], r = K.result(rook), th = MC.profile.get().thesis[0], srs = MC.srs.all(), known = rook.concepts.filter((c) => MC.library.state(c, srs) !== "novo").length;
    $("fa-recycle").replaceChildren(...(old.length ? old.slice(0, 4).map(({ e, at }) => item(e.of.name, `Aprovado ou conferido em ${date(at)}. Seis questões.`, () => MC.goTo(`curso/${e.id}/prova`))) : [el("p", "note", "Dois meses depois de uma aprovação, a disciplina volta aqui com seis questões. Só para ver o que ficou.")]));
    $("fa-special").replaceChildren(
      el("p", "", "Finais de torre são os que mais aparecem. Nove tópicos, puzzles próprios e uma prova de doze questões."),
      el("p", "note", `${known} de ${rook.concepts.length} tópicos começados.${r ? ` ${r.pass ? "Especialista" : "Última tentativa"}: ${r.ok} de ${r.n} em ${date(r.at)}.` : ""}`),
      ...rook.concepts.map((c) => MC.conceptItem(c, srs)),
      button("", "Puzzles de finais de torre", () => MC.openPuzzles("rookEndgame")), button(known === rook.concepts.length ? "primary" : "", "Fazer a prova", () => MC.goTo(`curso/${rook.id}/prova`)));
    $("fa-thesis").textContent = th ? `Última defesa em ${date(th.at)}. Fazer outra mostra o quanto você mudou.` : "Três posições. Em cada uma, você escreve o que vê, joga o seu lance e compara com o motor. Recomendado depois da terceira etapa do Curso.";
  }

  MC.initCollege = async function () {
    try { await MC.college.load(); } catch (e) { $("fa-lead").textContent = FAIL; return; }
    const items = C.data.items, week = MC.college.weekly(items);
    $("fa-lead").textContent = week.lead;
    $("fa-week").textContent = week.title;
    $("fa-go").onclick = () => MC.goTo("faculdade/" + week.id);
    $("fa-areas").replaceChildren(...AREAS.map(([id, name, about]) => {
      const all = items.filter((x) => x.area === id), d = el("details"), s = el("summary", "", name), box = el("div", "library");
      s.append(el("span", "note", `${all.filter((x) => seen(x.id)).length} de ${all.length}`));
      box.append(el("p", "note", about), ...all.map((x) => item(x.title, x.lead, () => MC.goTo("faculdade/" + x.id), !!seen(x.id))));
      d.append(s, box);
      return d;
    }));
    const solved = C.data.problems.filter((p) => seen("comp-" + p.id)).length;
    $("fa-compose").textContent = `${solved} de ${C.data.problems.length} problemas resolvidos.`;
    $("fa-solve").onclick = () => MC.goTo("faculdade/composicao");
    $("fa-create").onclick = () => MC.goTo("lab");
    $("fa-defend").onclick = () => MC.goTo("faculdade/mestrado");
    sky(); studies(); advanced();
  };

  // ---------- one text ----------
  function show(fen, flip) {
    C.game.load(fen);
    C.board.flip = !!flip;
    C.board.sel = null; C.board.marks = [];
    C.board.setLastMove(null);
    C.board.render();
    C.board.setArrow(null);
  }
  function play(f) { C.onMove = f; C.board.opts.interactive = !!f; C.board.render(); }
  const say = (t, cls) => { $("le-status").textContent = t; $("le-dot").className = "dot " + (cls || ""); };
  function goLine(i) {
    C.at = Math.max(0, Math.min(C.line.length, i));
    const g = new Chess(); let last = null;
    C.line.slice(0, C.at).forEach((s) => (last = g.move(s)));
    show(g.fen(), C.flip);
    if (last) { C.board.setLastMove(last); C.board.render(); }
    $("le-caption").textContent = last ? `${Math.ceil(C.at / 2)}${C.at % 2 ? "." : "…"} ${last.san}` : "Posição inicial";
    $("le-prev").disabled = !C.at;
    $("le-next").disabled = C.at === C.line.length || (C.wait !== null && C.at >= C.wait);
  }
  // questions one after the other, the right option first in the data; end(right, asked)
  function quiz(list, end) {
    let i = 0, right = 0;
    const ask = () => {
      const x = list[i];
      if (!x) return end(right, list.length);
      $("le-ask").textContent = x.q;
      if (x.ply !== undefined) { C.wait = x.ply; goLine(x.ply); }
      say(list.length > 1 ? `Pergunta ${i + 1} de ${list.length}.` : "", "");
      const all = shuffle(x.options.map((t, n) => ({ n, t }))).map(({ n, t }) => ({ n, b: button("item", t, () => {
        all.forEach((y) => { y.b.disabled = true; if (!y.n) { y.b.classList.add("on"); y.b.append(MC.icon("check")); } });
        if (n) all.find((y) => y.n === n).b.append(MC.icon("close")); else right++;
        MC.effects.answer(C.board, !n);
        say(x.why, n ? "err" : "ok");
        if (x.ply !== undefined) { C.wait = null; goLine(x.ply + 1); }
        if (C.item.after) reveal();
        i++;
        next(list[i] ? "Próxima pergunta" : "Concluir", ask);
      }) }));
      $("le-opts").replaceChildren(...all.map((y) => y.b));
      next("");
    };
    ask();
  }
  function next(label, f) { const b = $("le-go"); b.hidden = !label; if (label) { b.textContent = label; b.onclick = f; } }
  const reveal = () => { $("le-caption").textContent = "Depois da mudança"; };
  function finish(id, ok, n) {
    done(id, ok, n);
    $("le-ask").textContent = "Lido.";
    $("le-opts").replaceChildren();
    say(n ? `${ok} de ${n} certas.` : "Conversa encerrada.", "ok");
    const all = C.data.items.filter((x) => x.area === C.item.area), after = all[all.indexOf(C.item) + 1];
    next(after ? "Seguir para: " + after.title : "Voltar à Faculdade", () => MC.goTo(after ? "faculdade/" + after.id : "faculdade"));
  }

  function openText(x) {
    C.item = x;
    $("le-name").textContent = x.title;
    $("le-lead").textContent = x.lead;
    document.title = x.title + " | MagnumChess";
    $("le-text").replaceChildren(...x.parts.flatMap((p) => [el("h2", "", p.h), el("p", "", p.p)]));
    const g = x.game && (C.data.games[x.game] || MC.library.index.games[x.game]);
    $("le-col").hidden = !g && !x.fen;
    $("le-line").hidden = !g;
    C.line = g ? g.moves.split(" ") : [];
    C.wait = null; C.flip = false;
    if (g) { goLine(0); $("le-text").prepend(el("p", "note", `${g.title}. ${g.players}.`)); }
    else if (x.after) { show(x.after, x.after.split(" ")[1] === "b"); $("le-caption").textContent = "Já com a mudança"; $("le-text").replaceChildren(el("h2", "", "Antes da mudança"), MC.miniBoard(x.fen, null, x.after.split(" ")[1] === "b"), button("", "Conferir com o motor", () => MC.openFenInAnalysis(x.after))); }
    else if (x.fen) { show(x.fen); $("le-caption").textContent = x.caption; }
    if (x.sides) return debate(x);
    quiz(x.ask, (ok, n) => finish(x.id, ok, n));
  }

  // Magno takes the side the student left, and then admits that both have a point
  function debate(x) {
    $("le-ask").textContent = "De que lado você fica?";
    say("", ""); next("");
    $("le-opts").replaceChildren(...x.sides.map((s) => button("item", s.name, () => {
      $("le-text").replaceChildren(el("h2", "", `Você: ${s.name}`), el("p", "", s.say), el("h2", "", "Magno"), el("p", "", s.against));
      $("le-ask").textContent = "E agora?";
      const end = (t) => () => { $("le-text").append(el("h2", "", "Fechando"), el("p", "", `${t} ${x.end}`)); finish(x.id, 0, 0); };
      $("le-opts").replaceChildren(button("item", "Mantenho a minha posição", end("Gosto de gente firme.")), button("item", "Você me convenceu", end("Eu teria defendido o contrário com a mesma cara.")));
    })));
  }

  // ---------- problems of composition: find the key ----------
  // what makes the key work: the threat, or the lack of a good move for the other side
  function T(p) {
    const g = new Chess(p.fen); g.move(p.key);
    if (g.in_check()) return "A chave dá xeque, e cada resposta perde para um mate diferente.";
    const f = g.fen().split(" "), again = new Chess(); f[1] = "w"; f[3] = "-";
    const win = again.load(f.join(" ")) && again.moves().find((s) => s.endsWith("#"));
    return win ? `Ela ameaça ${win}. As defesas param essa ameaça, mas cada uma abre outro mate.` : "Ela não ameaça nada. As pretas estariam bem se pudessem passar a vez: qualquer lance delas abre um mate.";
  }
  function problem() {
    C.item = null;
    const all = C.data.problems, p = all.find((x) => !seen("comp-" + x.id)) || MC.pickOne(all), n = all.indexOf(p) + 1;
    $("le-name").textContent = "Composição";
    $("le-lead").textContent = "Problemas inventados: brancas jogam e dão mate em dois lances, contra qualquer defesa. Há um só primeiro lance.";
    $("le-text").replaceChildren(el("h2", "", "Como procurar"), el("p", "", "A chave costuma ser um lance quieto. Veja para onde o rei pode ir e prepare um mate para cada saída."), button("", "Criar um problema no Laboratório", () => MC.goTo("lab")));
    $("le-col").hidden = false; $("le-line").hidden = true;
    $("le-caption").textContent = `Problema ${n} de ${all.length}`;
    $("le-ask").textContent = "Brancas jogam. Mate em 2.";
    $("le-opts").replaceChildren();
    let clean = true;
    show(p.fen);
    say("Faça o primeiro lance das brancas.", "busy");
    next("Ver a solução", () => { clean = false; end(); });
    const end = () => {
      play(null);
      show(p.fen);
      C.board.setLastMove(C.game.move(p.key)); C.board.render();
      const after = C.game.fen(), ways = C.game.moves().map((r) => { const g = new Chess(after); g.move(r); return `${r}, ${g.moves().find((s) => s.endsWith("#"))}`; });
      if (clean) done("comp-" + p.id, 1, 1);
      MC.effects.answer(C.board, clean);
      $("le-text").replaceChildren(el("h2", "", `A chave: ${p.key}`), el("p", "", MC.tellMove(new Chess(p.fen), p.key)), el("p", "", T(p)), el("h3", "", "E contra cada defesa"), ...ways.map((w) => el("p", "note", w)));
      say(clean ? "Chave encontrada." : "Entenda o mate de cada saída e siga.", clean ? "ok" : "");
      next("Outro problema", problem);
    };
    play((m) => {
      if (m.san === p.key) { end(); return false; }
      const g = new Chess(p.fen); g.move(m);
      const hole = g.moves().find((r) => { g.move(r); const ok = g.moves().some((s) => s.endsWith("#")); g.undo(); return !ok; });
      say(hole ? `Depois de ${m.san}, as pretas jogam ${hole} e não há mate.` : `${m.san} termina a partida sem mate.`, "err");
      return false;
    });
  }

  // ---------- final work: three positions explained by the student ----------
  async function thesis() {
    C.item = null;
    const id = C.turn, items = [];
    $("le-name").textContent = "Mestrado";
    $("le-lead").textContent = "Escreva como se explicasse a um colega: o que o adversário quer, qual peça trabalha menos e por que o seu lance.";
    $("le-text").replaceChildren();
    $("le-col").hidden = false; $("le-line").hidden = true; $("le-opts").replaceChildren();
    say("Carregando posições…", "busy"); next("");
    let pool;
    try { const r = await fetch("data/library/posicoes.json"); if (!r.ok) throw new Error("HTTP " + r.status); pool = shuffle((await r.json()).calmas).slice(0, 3); } catch (e) { say("Não foi possível carregar as posições. Tente de novo com internet.", "err"); return; }
    if (id !== C.turn) return;
    const area = $("le-write");
    const step = (i) => {
      const x = pool[i], white = x.fen.split(" ")[1] === "w"; let mine = null;
      show(x.fen, !white);
      $("le-caption").textContent = `Posição ${i + 1} de 3. As ${white ? "brancas" : "pretas"} jogam.`;
      $("le-ask").textContent = "Escreva a sua explicação e faça o lance.";
      $("le-field").hidden = false;
      area.value = "";
      MC.fieldError(area);
      say("Falta o lance no tabuleiro.", "busy");
      play((m) => { mine = m; say(`Seu lance: ${m.san}. Para trocar, faça outro.`, "ok"); return false; });
      next(i < 2 ? "Entregar e seguir" : "Entregar o trabalho", () => {
        if (area.value.trim().length < 60) return MC.fieldError(area, "Escreva um pouco mais: pelo menos duas frases.");
        if (!mine) return say("Faça o seu lance no tabuleiro antes de entregar.", "err");
        items.push({ fen: x.fen, text: area.value.trim(), best: x.best, mine: mine.from + mine.to + (mine.promotion || ""), good: x.good });
        if (i < 2) step(i + 1); else end();
      });
    };
    const end = () => {
      play(null);
      $("le-field").hidden = true;
      MC.profile.set("thesis", [{ at: Date.now(), items: items.map(({ fen, text, best }) => ({ fen, text, best })) }, ...MC.profile.get().thesis].slice(0, 20));
      if (!seen("mestrado")) MC.profile.bump("think");
      const ok = items.filter((x) => x.mine === x.best || x.good.includes(x.mine)).length;
      done("mestrado", ok, 3);
      $("le-ask").textContent = "Trabalho entregue";
      say(`${ok} de 3 lances entre os melhores do motor. O texto quem confere é você: compare com o que a posição pedia.`, "ok");
      $("le-text").replaceChildren(...items.flatMap((x, i) => [el("h2", "", `Posição ${i + 1}`), MC.miniBoard(x.fen, null, x.fen.split(" ")[1] === "b"), el("h3", "", "Você escreveu"), el("p", "", x.text), el("h3", "", "O que o motor prefere"), el("p", "", `Você jogou ${MC.sanOf(x.fen, x.mine)}. ${MC.coach.suggest(x.fen, x.best)}`)]),
        el("h2", "", "Confira o seu texto"), (() => { const u = el("ul", "tips"); u.append(...["Falei do que o adversário queria?", "Apontei a peça que trabalha menos?", "Comparei com outro lance?", "Alguém que não viu a posição entenderia?"].map((t) => el("li", "", t))); return u; })());
      MC.effects.scene("stageEnd", "Trabalho entregue", "Mestrado");
      next("Voltar à Faculdade", () => MC.goTo("faculdade"));
    };
    step(0);
  }

  MC.initReader = async function () {
    const id = location.hash.split("/")[1], turn = ++C.turn;
    if (!C.board) {
      C.board = new MC.Board($("le-board"), $("le-arrowLayer"), { getGame: () => C.game, interactive: false, choosePromo: true, onMove: (from, to, promotion) => {
        const m = C.onMove && new Chess(C.game.fen()).move({ from, to, promotion: promotion || "q" });
        return m ? C.onMove(m) : false;
      } });
      $("le-prev").onclick = () => goLine(C.at - 1);
      $("le-next").onclick = () => goLine(C.at + 1);
      $("le-back").onclick = () => MC.goTo("faculdade");
    }
    $("le-field").hidden = true;
    play(null);
    next("");
    $("le-opts").replaceChildren();
    try { await MC.college.load(); } catch (e) { $("le-lead").textContent = FAIL; return; }
    if (turn !== C.turn) return;
    if (id === "composicao") return problem();
    if (id === "mestrado") return thesis();
    const x = C.data.items.find((y) => y.id === id);
    if (x) return openText(x);
    $("le-name").textContent = "Texto não encontrado";
    $("le-lead").textContent = "Este endereço não existe na Faculdade. Volte e escolha outro.";
    $("le-col").hidden = true;
    $("le-text").replaceChildren(); $("le-opts").replaceChildren(); $("le-ask").textContent = ""; say("", ""); next("");
  };
})(window.MC);
