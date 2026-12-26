"use strict";
// Screens of the competencies: panel with the 15 and one page for each.
(function (MC) {
  const $ = MC.$, S = MC.skills, L = MC.library;
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const button = (cls, text, onclick) => Object.assign(el("button", cls, text), { onclick });
  const open = (c) => MC.goTo("competencias/" + c.id);
  const train = (c) => MC.openChallenges("c:" + c.id);
  const day = (at) => new Date(at).toLocaleDateString("pt-BR");
  const FAIL = "Não foi possível carregar as competências. Verifique a internet e abra a tela de novo.";

  function meter(st) {
    const m = el("span", "meter" + (st.score === null ? " none" : st.proven ? " proven" : ""));
    m.setAttribute("aria-hidden", "true"); // the number beside it says the same
    if (st.score !== null) { m.style.setProperty("--v", st.score); m.appendChild(el("i")); }
    return m;
  }
  const word = (st) => (st.state === "planejada" ? "planejada" : st.score === null ? (st.n ? `${st.n} de ${S.MIN} respostas` : "sem dados") : st.state === "dominada" ? "dominada" : st.proven ? "comprovada" : "estimada");

  function skillItem(c) {
    const st = S.stats(c), b = button("item skill", "", () => open(c)), v = el("span", "value");
    if (st.score !== null) v.append(el("b", "", st.score), " ");
    v.append(word(st));
    b.append(el("span", "", c.name), meter(st), v);
    return b;
  }

  function goalRow(g, withName) {
    const r = S.goal(g), c = S.byId[g.c], row = el("div", "goal"), text = el("div", "", (withName ? c.name + ": " : "") + r.def.text);
    const need = r.def.days > 1 ? ` e ${Math.min(r.perDay.length, r.def.days)} de ${r.def.days} dias` : "";
    text.appendChild(el("div", "note", g.done ? `Concluída em ${day(g.done)}.` : `${Math.min(r.right, r.def.right)} de ${r.def.right} acertos${need}, dificuldade ${r.def.level} ou acima, desde ${day(g.at)}.`));
    if (r.perDay.length) text.appendChild(el("div", "note", "Acertos por dia: " + r.perDay.map((d) => `${d.day.slice(8)}/${d.day.slice(5, 7)}, ${d.n}`).join("; ") + "."));
    const del = button("chip", g.done ? "Arquivar" : "Desistir", () => { S.dropGoal(g); (withName ? renderPanel : renderSkill)(); });
    del.setAttribute("aria-label", `${del.textContent}: ${r.def.text}`);
    row.append(el("span", "disc " + (g.done ? "s2" : r.right ? "s1" : "")), text, del);
    return row;
  }

  MC.skillItem = skillItem;

  // Self-report about time and emotions: tips, never a score
  const OPTIONS = ["Quase nunca", "Às vezes", "Quase sempre"];
  MC.habits = function (c) {
    const box = el("div", "library");
    c.habits.forEach((h, i) => {
      const f = el("fieldset", "habit"), row = el("div", "chips"), tip = el("p", "note"), id = `habit-${c.id}-${i}`;
      f.appendChild(el("legend", "", h.text));
      const show = () => { const v = (MC.profile.get().habits[c.id] || [])[i]; tip.textContent = v === undefined || v === null ? "" : v === h.good ? "Bom hábito. Mantenha." : h.tip; };
      OPTIONS.forEach((t, v) => {
        const label = el("label", "chk"), input = el("input");
        Object.assign(input, { type: "radio", name: id, checked: (MC.profile.get().habits[c.id] || [])[i] === v });
        input.onchange = () => {
          const all = c.habits.map((_, k) => (MC.profile.get().habits[c.id] || [])[k] ?? null);
          all[i] = v;
          MC.profile.set("habits." + c.id, all);
          show();
        };
        label.append(input, " " + t);
        row.appendChild(label);
      });
      tip.setAttribute("role", "status");
      show();
      f.append(row, tip);
      box.appendChild(f);
    });
    return box;
  };

  // ---------- Panel ----------
  function renderPanel() {
    const p = MC.profile.get(), rec = S.recommend(), all = S.list.map((c) => S.stats(c)), o = S.overall(), now = S.levelNow();
    $("cs-next").replaceChildren(...(rec.length ? rec.map((r) => {
      const b = button("item", "", () => open(r.c)), t = el("span", "", r.c.name);
      t.appendChild(el("small", "", r.why));
      b.append(MC.icon("target"), t);
      return b;
    }) : [el("p", "note", "Tudo o que dá para medir está dominado. Volte quando houver revisão.")]));

    $("cs-overall").textContent = o.score === null ? "Nota geral: ainda sem dados" : `Nota geral: ${o.score} de 100`;
    const count = (s) => all.filter((x) => x.state === s).length;
    $("cs-stage").textContent = `Etapa atual: ${S.levels[now - 1].title.toLowerCase()}. ` +
      (o.n ? `A nota geral é a média de ${o.n} ${o.n === 1 ? "competência" : "competências"} com nota. Dominadas: ${count("dominada")}. Em desenvolvimento: ${count("em desenvolvimento")}.` : `Responda a ${S.MIN} exercícios de uma competência para ela ganhar nota.`);

    $("cs-list").replaceChildren(...S.levels.flatMap((lv, i) => [
      el("h3", "list-title", `${i + 1}. ${lv.title}`), el("p", "note", lv.goal),
      ...S.list.filter((c) => c.level === i + 1).map(skillItem)]));

    const goals = S.goals();
    $("cs-goals").replaceChildren(...(goals.length ? goals.map((g) => goalRow(g, true)) : [el("p", "note", "Nenhuma meta ativa. Abra uma competência para escolher uma.")]));

    const known = p.evid.map(S.read).filter(Boolean), ok = known.filter((e) => e.ok).length;
    const ms = Object.values(p.library).reduce((t, c) => t + c.ms, 0);
    $("cs-stats").replaceChildren(...[
      ["Respostas registradas", known.length],
      ["Certas de primeira", known.length ? `${Math.round((100 * ok) / known.length)}%` : "sem dados"],
      ["Tempo em exercícios da Biblioteca", `${Math.round(ms / 60000)} min`],
      ["Dias de estudo", Object.keys(p.days).length],
    ].map(([k, v]) => { const d = el("div"); d.append(el("dt", "", k), el("dd", "", v)); return d; }));
  }

  MC.initSkills = async function () {
    if (!S.list.length) MC.motion.skeleton($("cs-list"), 5);
    $("cs-list").textContent = "Carregando…";
    try { await L.load(); } catch (e) { $("cs-list").replaceChildren(el("p", "note", FAIL)); return; }
    renderPanel();
  };

  // ---------- One competency ----------
  const W = 640, H = 150, SVG = "http://www.w3.org/2000/svg";
  function trend(c) {
    const pts = S.history(c), box = $("cp-trend");
    box.replaceChildren(el("h2", "", "Evolução"));
    if (pts.length < 2) { box.appendChild(el("p", "note", "O gráfico aparece quando houver nota em dois dias diferentes.")); return; }
    const svg = document.createElementNS(SVG, "svg");
    const add = (tag, attrs, text) => {
      const e = document.createElementNS(SVG, tag);
      for (const k in attrs) e.setAttribute(k, attrs[k]);
      if (text !== undefined) e.textContent = text;
      svg.appendChild(e);
      return e;
    };
    const t0 = pts[0].at, span = pts[pts.length - 1].at - t0;
    const x = (p) => 34 + ((W - 74) * (p.at - t0)) / span, y = (s) => 10 + ((H - 36) * (100 - s)) / 100;
    const lastPt = pts[pts.length - 1];
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.setAttribute("class", "trend");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", `Nota de ${pts[0].score} em ${day(t0)} para ${lastPt.score} em ${day(lastPt.at)}`);
    [0, 50, 100].forEach((s) => { add("line", { x1: 34, x2: W - 40, y1: y(s), y2: y(s) }); add("text", { x: 26, y: y(s) + 4, "text-anchor": "end" }, s); });
    add("polyline", { points: pts.map((p) => `${x(p).toFixed(1)},${y(p.score).toFixed(1)}`).join(" ") });
    pts.forEach((p) => {
      const hit = add("circle", { class: "hit", cx: x(p), cy: y(p.score), r: 14 }), tip = document.createElementNS(SVG, "title");
      tip.textContent = `${day(p.at)}: ${p.score}`;
      hit.appendChild(tip);
      add("circle", { class: "pt", cx: x(p), cy: y(p.score), r: 4 }).setAttribute("pointer-events", "none");
    });
    add("text", { x: W - 32, y: y(lastPt.score) + 4 }, lastPt.score);
    add("text", { x: 34, y: H - 4 }, day(t0));
    add("text", { x: W - 40, y: H - 4, "text-anchor": "end" }, day(lastPt.at));
    const table = el("details"), dl = el("dl", "figures");
    dl.append(...pts.slice().reverse().map((p) => { const d = el("div"); d.append(el("dt", "", day(p.at)), el("dd", "", p.score)); return d; }));
    table.append(el("summary", "", "Ver os valores"), dl);
    box.append(svg, table);
  }

  // facts from the analysed games of Partida and Revisão, beside the score and never part of it
  function gameFacts(c) {
    const box = $("cp-games"), list = MC.profile.get().games.filter((g) => c.id !== "tempo" || g.ms), sum = (k) => list.reduce((t, g) => t + g[k], 0);
    box.hidden = !c.habits;
    if (!c.habits) return;
    box.replaceChildren(el("h2", "", "Nas suas partidas"));
    if (!list.length) { box.append(el("p", "note", "Jogue uma partida e use Analisar partida: os dados aparecem aqui."), button("", "Abrir a Partida", () => MC.goTo("treino"))); return; }
    const bad = sum("bad"), rows = c.id === "tempo"
      ? [["Tempo médio por lance", `${(sum("ms") / list.length / 1000).toFixed(1).replace(".", ",")} s`], [`Erros jogados em menos de ${MC.FAST / 1000} s`, `${sum("fast")} de ${bad}`], ["Derrotas no relógio", list.filter((g) => g.flag).length]]
      : [["Erros nas partidas", bad], ["Seguidos de outro erro em até 3 lances", `${sum("again")} de ${bad}`]];
    const dl = el("dl", "figures");
    dl.append(...rows.map(([k, v]) => { const d = el("div"); d.append(el("dt", "", k), el("dd", "", v)); return d; }));
    box.append(dl, el("p", "note", `${list.length === 1 ? "Uma partida analisada" : `Últimas ${list.length} partidas analisadas`}. Serve para observar um hábito: não entra na nota.`));
  }

  let shown = null;
  function renderSkill() {
    const c = shown, st = S.stats(c), can = S.measurable(c);
    const big = el("div", "bigscore"), line = el("div");
    if (st.score === null) line.textContent = can ? "Ainda sem nota" : "Medição planejada";
    else line.append(el("b", "", st.score), ` de 100, ${word(st)}`);
    big.append(line, meter(st));
    $("cp-score").replaceChildren(big);
    const maxLevel = Math.max(1, ...c.items.map((x) => x.level));
    $("cp-state").textContent = !can ? "Ainda não há exercícios nem medição desta competência. Eles estão planejados; por isso ela não entra na nota geral."
      : st.score === null ? `Responda a mais ${S.MIN - st.n} ${S.MIN - st.n === 1 ? "exercício" : "exercícios"} para ter uma nota.`
      : `${st.ok} certos em ${st.n} exercícios. ` + (st.cleared ? `Maior dificuldade vencida: ${st.cleared} de 5.` : "Nenhuma dificuldade vencida ainda.") + (maxLevel < 5 ? ` Os exercícios da Biblioteca vão até a dificuldade ${maxLevel}.` : "");

    const k = can && S.nextConcept(c), stages = can ? S.stages(c, st) : [];
    const learning = stages.length && stages[0].id === "aprender" && !stages[0].ok && k && k.level > st.cleared;
    $("cp-train").hidden = !can;
    $("cp-study").hidden = !k;
    $("cp-train").textContent = `Treinar na dificuldade ${S.target(c)}`;
    $("cp-train").onclick = () => train(c);
    if (k) { $("cp-study").textContent = "Aprender: " + k.name; $("cp-study").onclick = () => MC.openConcept(k.id); }
    $("cp-train").classList.toggle("primary", !learning); // one main action: learn first, then train
    $("cp-study").classList.toggle("primary", !!learning);

    $("cp-stages").parentNode.hidden = !can;
    $("cp-stages").replaceChildren(...stages.map((s) => {
      const li = el("li");
      li.append(el("span", "disc " + (s.ok ? "s2" : s.done ? "s1" : "")), s.title, el("span", "count", s.id === "dominar" ? (s.ok ? "comprovado" : "falta comprovar") : `${s.done} de ${s.need}`));
      return li;
    }));
    const P = S.PROOF;
    $("cp-proof").textContent = `Para dominar: nota ${P.score} ou mais, ${Math.min(st.n, P.items)} de ${P.items} exercícios, ${Math.min(st.days, P.days)} de ${P.days} dias e ${st.kept ? "um acerto repetido após 7 dias (feito)" : "um acerto repetido após 7 dias (falta)"}.`;

    $("cp-trend").hidden = !can;
    if (can) trend(c);

    const goals = S.goals().filter((g) => g.c === c.id), free = c.goals.map((d, i) => ({ d, i })).filter(({ i }) => !goals.some((g) => g.i === i));
    $("cp-goalbox").hidden = !c.goals.length;
    $("cp-goals").replaceChildren(...goals.map((g) => goalRow(g, false)), ...free.map(({ d, i }) => {
      const b = button("item", "", () => { S.addGoal(c, i); renderSkill(); }), t = el("span", "", d.text);
      t.appendChild(el("small", "", `Adotar esta meta. Dificuldade ${d.level} ou acima.`));
      b.append(MC.icon("plus"), t);
      return b;
    }));

    $("cp-topics").replaceChildren(...c.topics.map((t) => el("li", "", t)));
    $("cp-lessons").replaceChildren(...c.lessons.map((id) => button("chip", "Aula: " + MC.LESSONS.find((l) => l.id === id).title, () => MC.openLesson(id))));
    const srs = MC.srs.all();
    $("cp-conceptbox").hidden = !c.concepts.length;
    $("cp-concepts").replaceChildren(...c.concepts.map((id) => L.byId[id]).sort((a, b) => a.level - b.level).map((x) => MC.conceptItem(x, srs)));
    // competencies that share the most exercises with this one
    const rel = S.list.filter((o) => o !== c).map((o) => ({ o, n: o.items.filter((x) => x.comps.includes(c.id)).length })).filter((r) => r.n).sort((a, b) => b.n - a.n).slice(0, 4);
    $("cp-habits").hidden = !c.habits;
    if (c.habits) $("cp-habits").replaceChildren(el("h2", "", "Seus hábitos"), el("p", "note", "Autoavaliação: não é nota nem avaliação psicológica. Serve para escolher o que observar na próxima partida."), MC.habits(c));
    gameFacts(c);
    $("cp-relbox").hidden = !rel.length;
    $("cp-related").replaceChildren(...rel.map((r) => button("chip", r.o.name, () => open(r.o))));
  }

  MC.initSkill = async function () {
    const id = location.hash.split("/")[1];
    $("cp-def").textContent = "Carregando…";
    try { await L.load(); } catch (e) { $("cp-body").hidden = true; $("cp-def").textContent = FAIL; return; }
    if (location.hash.split("/")[1] !== id) return; // left while loading
    shown = S.byId[id] || null;
    $("cp-body").hidden = !shown;
    $("cp-name").textContent = shown ? shown.name : "Competência não encontrada";
    $("cp-def").textContent = shown ? shown.def : "Este endereço não existe. Volte ao painel de Competências.";
    if (!shown) return;
    document.title = shown.name + " | MagnumChess";
    renderSkill();
  };
})(window.MC);
