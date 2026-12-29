"use strict";
// Revisão: the patterns (what changed, each pattern, Magno's remark) and the goal of the Raio-X. The logic is in study/coach/review-plan.js.
(function (MC) {
  const $ = MC.$;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const button = (cls, text, onclick) => Object.assign(el("button", cls, text), { onclick });
  const date = (at) => new Date(at).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  const note = (t) => el("p", "note", t);
  const train = (k) => (k.theme ? MC.openPuzzles(k.theme) : MC.goTo("pensar/" + k.mode));
  const lesson = (tag) => { MC.reviewPlan.study(tag); MC.openConcept(MC.notes.KIND[tag].concept); };
  const STATE = { gone: ["ok", "check", "Sumiu"], down: ["ok", "check", "Diminuindo"], up: ["err", "alert", "Aumentando"], same: ["warn", "repeat", "Repete"], new: ["warn", "repeat", "Novo"] };
  const seen = new Set(); // what was already celebrated in this visit
  let said = "";

  // the last games, oldest first: filled = the mistake was there
  function dots(list, label) {
    const d = el("div", "games-dots");
    d.setAttribute("role", "img");
    d.setAttribute("aria-label", label);
    d.append(...list.map((hit, i) => { const x = el("i", hit ? "hit" : ""); x.style.setProperty("--d", i * 60 + "ms"); return x; }));
    return d;
  }
  function state(key) {
    const [cls, icon, text] = STATE[key], s = el("span", "tag-state " + cls);
    s.append(MC.icon(icon), text);
    return s;
  }
  function card(tag, t, demo) {
    const k = MC.notes.KIND[tag], box = el("article", "entry pattern"), head = el("div", "pattern-head"), row = el("div", "ctrl");
    head.append(el("b", "", k.name), state(t.state));
    box.append(head, note(`Em ${t.n} das últimas ${t.of} partidas. ${t.state === "gone" ? "Fora das cinco mais recentes." : k.focus}`), dots(t.dots, `Partidas da mais antiga à mais nova: o erro apareceu em ${t.dots.filter(Boolean).length} de ${t.dots.length}.`));
    if (t.studied) box.append(note(t.state === "gone" ? `Sumiu depois do estudo de ${date(t.studied)}.` : `Estudado em ${date(t.studied)}.`));
    if (demo) return box;
    row.append(button("", "Abrir a lição", () => lesson(tag)), button("", "Treinar", () => train(k)));
    if (t.state !== "gone") row.append(button("", "Virar meta", () => { MC.reviewPlan.setMeta(tag); MC.goTo("revisao/raiox"); MC.effects.scene("begin", "Meta criada", k.name); }));
    box.append(row);
    return box;
  }

  function since(n) {
    const box = $("r-since");
    if (n < 3) return box.replaceChildren();
    const look = MC.reviewPlan.look(), list = look ? MC.reviewPlan.changes(look) : [];
    if (!look.prev) return box.replaceChildren(note("Primeira leitura. Daqui em diante mostro aqui o que mudou."));
    if (!list.length) return box.replaceChildren(note(`Nada mudou desde ${date(look.prev.at)}.`));
    const ul = el("ul", "tips changes");
    ul.append(...list.map((c) => { const li = el("li", c.good ? "ok" : "err"); li.append(MC.icon(c.good ? "check" : "alert"), c.text); return li; }));
    box.replaceChildren(el("h3", "", `Desde ${date(look.prev.at)}`), ul);
  }

  // nothing analysed yet: what the screen will show, clearly marked as made up
  function example() {
    const box = el("div", "example");
    box.append(el("p", "example-tag", "Exemplo, não são os seus jogos"),
      card("indefesa", { state: "down", n: 4, of: 10, studied: 0, dots: [1, 1, 0, 1, 0, 1, 0, 0, 0, 0].map(Boolean) }, true),
      card("garfo", { state: "same", n: 3, of: 10, studied: 0, dots: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0].map(Boolean) }, true));
    return box;
  }

  function patterns(animate) {
    const games = MC.profile.get().games.filter((g) => Number.isFinite(g.acc)), box = $("r-patterns"), magno = $("r-magno");
    since(games.length);
    if (games.length < 3) {
      magno.hidden = true;
      box.replaceChildren(note(`Com ${3 - games.length === 1 ? "mais uma partida analisada" : `mais ${3 - games.length} partidas analisadas`} eu mostro os seus padrões. Veja como fica:`), example(),
        button("primary", "Buscar minhas partidas", () => MC.goTo("revisao/partidas")));
      return;
    }
    const list = MC.reviewPlan.trends(), top = list.find((t) => t.state !== "gone" && t.n >= 2), gone = list.filter((t) => t.state === "gone");
    const words = top ? `O que mais aparece é ${MC.notes.KIND[top.tag].name.toLowerCase()}: ${top.n} das últimas ${top.of} partidas. ${MC.notes.KIND[top.tag].focus}`
      : gone.length ? "Os defeitos antigos sumiram das últimas partidas. É assim que se sobe." : "Nada se repete nas últimas partidas.";
    magno.hidden = false;
    magno.replaceChildren(el("b", "", "Magno: "), words);
    box.replaceChildren(...(list.length ? list.map((t) => card(t.tag, t)) : [note("Nenhum erro grave nas últimas partidas.")]));
    if (!animate) return;
    MC.effects.cascade(box, 120);
    MC.effects.pop(magno);
    if (words !== said && MC.magno.wide()) MC.magno.tell(words, { quiet: true, mood: top ? "pensa" : "feliz" });
    said = words;
    gone.filter((t) => !seen.has("gone:" + t.tag)).forEach((t) => { seen.add("gone:" + t.tag); MC.sound.fx("glint", .5); });
  }

  // ---------- the goal ----------
  function step(done, title, text, actions, extra) {
    const li = el("li", "goal-step" + (done ? " done" : "")), mark = el("span", "goal-mark"), body = el("div"), row = el("div", "ctrl");
    mark.setAttribute("aria-hidden", "true");
    if (done) mark.append(MC.icon("check"));
    row.append(...actions);
    body.append(el("b", "", title + (done ? " (feito)" : "")), note(text), ...(extra ? [extra] : []), row);
    li.append(mark, body);
    return li;
  }
  function choose(box) {
    const top = MC.reviewPlan.trends().find((t) => t.state !== "gone"), field = el("div", "field"), label = el("label", "", "Qual erro você quer tirar do seu jogo?"), select = el("select");
    label.htmlFor = select.id = "r-metatag";
    select.append(...Object.entries(MC.notes.KIND).map(([t, k]) => new Option(k.name, t)));
    select.value = top ? top.tag : "indefesa";
    field.append(label, select);
    box.replaceChildren(note("Escolha um erro. Eu ensino a rotina para evitá-lo, você treina, e as suas próximas partidas conferem."), field,
      button("primary", "Criar meta", () => { MC.reviewPlan.setMeta(select.value); goal(true); MC.effects.scene("begin", "Meta criada", MC.notes.KIND[select.value].name); }));
  }
  function goal(animate) {
    const R = MC.reviewPlan, m = R.meta(), box = $("r-meta");
    if (!m) return choose(box);
    const fresh = R.check(), k = MC.notes.KIND[m.tag], s = R.steps(m), done = !!(m.done || fresh), mine = R.mistakesOf(m.tag);
    const routine = el("ol", "routine");
    routine.append(...R.HOW[m.tag].map((q) => el("li", "", q)));
    const list = el("ol", "goal-steps");
    list.append(
      step(done || s.lesson, "1. Aprender", "Abra a lição, veja o exemplo e responda pelo menos um exercício dela.", [button("", "Abrir a lição", () => lesson(m.tag))]),
      step(done || s.practice >= R.NEED, "2. Treinar", `${done ? R.NEED : s.practice} de ${R.NEED} acertos nos puzzles do tema ou nos seus próprios erros.`,
        [...(mine.length ? [button("", `Meus ${mine.length === 1 ? "1 erro" : mine.length + " erros"}`, () => MC.trainList(mine.slice(0, R.NEED)))] : []), button("", "Puzzles do tema", () => train(k))]),
      step(done || s.apply.ok, "3. Aplicar", `Nas próximas partidas, fazendo a rotina antes de cada lance: o erro pode aparecer em no máximo ${R.ALLOW} de ${R.RECENT}. ${s.apply.n ? `Jogadas desde a meta: ${s.apply.n}; com o erro: ${s.apply.bad}.` : "Nenhuma partida desde que a meta começou."}`,
        [button("", "Jogar uma partida", MC.quickPlay), button("", "Revisar uma partida", () => MC.goTo("revisao/partidas"))],
        dots(s.apply.marks.map((ok) => !ok), `${s.apply.n} de ${R.RECENT} partidas, ${s.apply.bad} com o erro.`)));
    box.replaceChildren(el("p", "goal-title", `${k.name}: no máximo ${R.ALLOW} vez em ${R.RECENT} partidas`),
      ...(done ? [el("p", "goal-won", `Meta alcançada em ${date(m.done || Date.now())}. A rotina agora é sua.`)] : []),
      el("h3", "", "Antes de cada lance, pergunte"), routine, el("h3", "", "O caminho"), list,
      button("", done ? "Nova meta" : "Desistir da meta", () => { R.dropMeta(); goal(true); }));
    const passed = [done || s.lesson, done || s.practice >= R.NEED, done || s.apply.ok];
    passed.forEach((ok, i) => {
      const key = `${m.at}:${i}`, node = list.children[i].querySelector(".goal-mark");
      if (ok && animate) MC.effects.pop(node, seen.has(key) ? null : "right");
      if (ok) seen.add(key);
    });
    if (fresh) MC.effects.scene("passed", "Meta alcançada", k.name);
  }

  MC.reviewPanels = { patterns, goal };
})(window.MC);
