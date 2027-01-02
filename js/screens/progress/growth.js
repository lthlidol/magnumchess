"use strict";
// Evolução: profile and achievements, study diary.
(function (MC) {
  const $ = MC.$;
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };

  // ---------- Perfil ----------
  const games = (p) => Object.values(p.pace).reduce((t, m) => t + m.n, 0), done = (l, p) => l.filter((x) => p.lessons[x.id]).length;
  // name, how, icon, how much is needed (a number, or a function), how much there is
  MC.ACHIEVEMENTS = [
    ["Primeira aula", "Conclua uma aula", "book", 1, (p) => Object.keys(p.lessons).length],
    ["Base sólida", "Conclua as aulas de Iniciante", "tower", () => MC.LESSONS.filter((l) => l.level === "Iniciante").length, (p) => done(MC.LESSONS.filter((l) => l.level === "Iniciante"), p)],
    ["Formado", "Conclua todas as aulas", "cap", () => MC.LESSONS.length, (p) => done(MC.LESSONS, p)],
    ["Autoconhecimento", "Faça o diagnóstico", "search", 1, (p) => +(!!p.diag && !!(p.diag.end || p.diag.areas))],
    ["Caçador de mates", "Acerte 10 mates em 1 de primeira", "target", 10, (p) => (p.themes.mateIn1 || { ok: 0 }).ok],
    ["Tático", "Resolva 50 puzzles", "swords", 50, (p) => p.stats.puzzlesSolved],
    ["Olhos fechados", "Acerte 20 visualizações", "eye", 20, (p) => p.stats.visSolved],
    ["Calculista", "Complete 10 linhas de cálculo", "chart", 10, (p) => p.stats.calcSolved],
    ["Autocrítico", "Revise 3 partidas", "repeat", 3, (p) => p.stats.gamesReviewed],
    ["Uma semana", "Chegue a uma sequência de 7 dias", "flame", 7, () => MC.profile.streak()],
    ["Apresentações feitas", "Termine o desafio das 5 partidas", "pawn", 5, (p) => (!p.test ? 0 : p.test.end ? 5 : Math.min(4, p.test.games.length))],
    ["Técnica de final", "Cumpra 5 finais com objetivo", "flag", 5, (p) => p.stats.goals],
    ["Meio caminho", "Vença o 4º andar da Torre Clássica", "steps", 4, (p) => p.tower.best],
    ["Dono da Torre", "Chegue ao topo da Torre Clássica", "crown", 6, (p) => (p.tower.tops ? 6 : Math.min(5, p.tower.best))],
    ["Olho tático", "Chegue ao topo da Torre da Tática", "hint", 6, (p) => (p.towers.tatica.tops ? 6 : Math.min(5, p.towers.tatica.best))],
    ["No ritmo", "Jogue 10 partidas com relógio de campeonato", "clock", 10, games],
    ["Campeão", "Vença um campeonato", "trophy", 1, (p) => Object.values(p.pace).reduce((t, m) => t + m.cups, 0)],
    ["Bom reflexo", "Acerte 100 perguntas em Reflexos", "bolt", 100, (p) => p.stats.drills],
    ["Palavra cumprida", "Alcance a meta do dia 10 vezes", "check", 10, (p) => Object.keys(p.hits).length],
    ["Quatro dígitos", "Alcance 1000 de Elo de treino", "gem", 1000, (p) => (p.elo.n ? p.elo.r : 0)],
  ].map(([name, how, icon, of, now]) => ({ name, how, icon, of: () => (typeof of === "number" ? of : of()), now }));

  MC.syncThemeUI = function () { $("pf-theme").checked = document.documentElement.getAttribute("data-theme") === "light"; };

  MC.syncSoundUI = function () {
    const s = MC.profile.get().settings;
    $("pf-voice").checked = s.voice;
    $("pf-speech").checked = s.speech;
    $("pf-music").checked = $("p-music").checked = s.music;
    $("pf-volume").value = s.volume;
  };
  function initSound() {
    MC.syncSoundUI();
    for (const k of ["voice", "speech", "music"]) $("pf-" + k).onchange = () => { MC.profile.set("settings." + k, $("pf-" + k).checked); MC.sound.apply(); };
    $("pf-volume").onchange = () => { MC.profile.set("settings.volume", +$("pf-volume").value); MC.sound.apply(); };
    $("pf-listen").onclick = () => {
      if (!MC.profile.get().settings.voice) { $("pf-voice").checked = true; $("pf-voice").onchange(); }
      MC.magno.tell(MC.profile.get().settings.speech && !MC.sound.canRead() ? "Este aparelho não tem uma voz em português instalada. Continuo no meu murmúrio." : "Calma. A posição não vai a lugar nenhum. Olhe outra vez.");
    };
    $("pf-mentor").checked = MC.profile.get().settings.mentor;
    $("pf-mentor").onchange = () => { MC.profile.set("settings.mentor", $("pf-mentor").checked); MC.magno.apply(); };
    $("pf-goal").value = MC.profile.get().items;
    $("pf-goal").onchange = () => MC.profile.set("items", +$("pf-goal").value);
  }

  // pieces, boards and backdrops; what is locked says how to earn it
  function renderLooks() {
    for (const [kind, box] of [["pieces", $("pf-pieces")], ["board", $("pf-boards")], ["backdrop", $("pf-backdrops")], ["palette", $("pf-palettes")]]) {
      box.replaceChildren(...MC.LOOKS[kind].map((x) => {
        const free = MC.habit.free(kind, x), on = MC.profile.get().settings[kind] === x.id, b = el("button", "item" + (on ? " on" : "")), t = el("span", "", x.name);
        if (!free) { b.append(MC.icon("lock")); t.append(el("small", "", x.need[0])); }
        b.append(t);
        b.disabled = !free;
        b.setAttribute("aria-pressed", on);
        b.onclick = () => { MC.look.choose(kind, x.id); MC.syncThemeUI(); renderLooks(); box.children[MC.LOOKS[kind].indexOf(x)].focus(); };
        return b;
      }));
    }
    $("pf-sample").replaceChildren(..."kqrbnp".split("").flatMap((t, i) => ["w", "b"].map((c, j) => { const d = el("div", "sq " + ((i + j) % 2 ? "d" : "l")); d.append(MC.piece(t, c)); return d; })));
  }

  // does the player come back, and remember? Only what there is already enough to tell
  function renderHabit() {
    const { back, reviews, week, usual } = MC.events.habit(), pct = (x) => `${Math.round((100 * x.ok) / x.n)}%`, rows = [
      ["Voltou no dia seguinte", back[1]], ["Voltou em até 7 dias", back[7]], ["Voltou em até 30 dias", back[30]], ["Acertos nas revisões, em 30 dias", reviews],
    ].filter(([, x]) => x.n).map(([k, x]) => [k, `${pct(x)} (${x.ok} de ${x.n})`]);
    if (week) rows.push(["Visitas em 7 dias", `${week}${usual === null ? "" : `, antes ${usual.toFixed(1).replace(".", ",")} por semana`}`]);
    $("pf-habit").replaceChildren(...rows.map(([k, v]) => { const d = el("div"); d.append(el("dt", "", k), el("dd", "", v)); return d; }));
    $("pf-habitn").textContent = rows.length ? "Conta depois de cada dia de estudo. A sequência mostra hábito; o que importa é voltar e lembrar. Estes números ficam só neste aparelho." : "Estude em dois dias diferentes para começar a medir.";
  }

  // done, right at the first try and mistakes, for each kind of exercise
  async function renderTally() {
    const L = MC.library, puzzles = new Set((await MC.puzzlesReady).map((p) => p.id));
    await L.load().catch(() => {}); // without it, every exercise is taken as still existing
    const saved = new Set(MC.srs.mistakes().map((m) => m.id));
    $("pf-tally").replaceChildren(...[
      ["Puzzles", MC.srs.tally("puzzle", (id) => puzzles.has(id)), () => MC.openPuzzles("", "erros")],
      ["Desafios e Biblioteca", MC.srs.tally("lib", (id) => !L.index || !!L.exById[id.slice(4)]), () => MC.openChallenges("erros")],
      ["Erros das suas partidas", MC.srs.tally("game", (id) => saved.has(id)), () => MC.openPuzzles("", "mistakes"), saved.size],
    ].map(([name, t, go, stock], i) => {
      const box = el("div", "done-kind"), dl = el("dl", "figures"), rows = [["Feitos", stock === undefined ? t.n : `${t.n} de ${Math.max(t.n, stock)}`]];
      if (t.tried) rows.push(["Certos de primeira", `${Math.round((100 * t.ok) / t.tried)}% (${t.ok} de ${t.tried})`]);
      if (t.n) rows.push(["Erros a recuperar", t.errors ? `${t.errors} (${t.due} para agora)` : 0], ["Erros recuperados", t.won]);
      dl.append(...rows.map(([k, v]) => { const d = el("div"); d.append(el("dt", "", k), el("dd", "", v)); return d; }));
      if (!t.n && !stock) {
        const [text, first] = [["Resolver o primeiro puzzle", () => MC.goTo("puzzles")], ["Fazer o primeiro desafio", () => MC.goTo("desafios")], ["Analisar uma partida sua", () => MC.goTo("revisao")]][i];
        box.append(el("h3", "", name), invite(text, first));
        return box;
      }
      box.append(el("h3", "", name), dl);
      const n = stock === undefined ? t.due : MC.srs.dueQueue(MC.srs.mistakes()).length; // a position of a game waits even before the first try
      if (n > 0) box.append(Object.assign(el("button", "", n === 1 ? "Rever 1 erro" : `Rever ${n} erros`), { onclick: go }));
      return box;
    }));
  }

  MC.initSettings = function () {
    const p = MC.profile.get();
    $("pf-name").value = p.name || "";
    $("pf-name").oninput = () => MC.profile.set("name", $("pf-name").value);
    MC.initBackup();
    MC.syncThemeUI();
    $("pf-theme").onchange = () => { MC.profile.toggleTheme(); MC.look.apply(); renderLooks(); };
    initSound();
    renderLooks();
    $("pf-letter").checked = p.settings.letter === "pixel";
    $("pf-letter").onchange = () => MC.look.choose("letter", $("pf-letter").checked ? "pixel" : "leitura");
    $("pf-tv").checked = p.settings.tv;
    $("pf-tv").onchange = () => MC.look.choose("tv", $("pf-tv").checked);
    $("pf-motion").checked = MC.motion.on();
    $("pf-motion").onchange = () => MC.setMotion($("pf-motion").checked);
    MC.motion.hold($("pf-reset"), "Zerar progresso", () => {
      if (!MC.keepCopy()) { $("pf-status").textContent = "Nada mudou: não há espaço para a cópia que permite desfazer. Baixe um backup e use \"Apagar todos os meus dados\"."; return; }
      MC.profile.reset();
      MC.srs.forget("");
      MC.events.clear();
      MC.keep.drop("play");
      MC.keep.drop("exam");
      MC.motion.apply(MC.profile.get().settings.motion);
      MC.initSettings();
      $("pf-status").textContent = "Progresso zerado. O diário, o nome e as preferências ficaram. Mudou de ideia? Use o botão de desfazer.";
      $("pf-undo").focus();
    });
    const copy = MC.keep.get("undo");
    $("pf-undo").hidden = !copy;
    if (copy) MC.motion.hold($("pf-undo"), `Desfazer: voltar ao progresso de ${new Date(copy.at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}`, () => {
      if (MC.undoCopy()) location.reload(); else $("pf-status").textContent = "O navegador não deixou desfazer. Nada mudou.";
    });
    $("pf-save").onclick = async () => { $("pf-status").textContent = await MC.saveBackup() ? "Backup baixado." : "O backup não foi salvo."; };

    MC.motion.hold($("pf-wipe"), "Apagar todos os meus dados", () => {
      if (!MC.wipe()) { $("pf-wiped").textContent = "O navegador não deixou apagar. Limpe os dados do site nas opções dele."; return; }
      history.replaceState(null, "", location.pathname);
      location.reload();
    });
  };

  // a row of zeros tells a beginner nothing: until there is something to count, an invitation
  const invite = (text, go) => Object.assign(el("button", "", text), { onclick: go });

  // ---- one month at a time: days of study and days off
  let month = 0; // 0 = this one, -1 = the one before
  function calendar() {
    const days = MC.profile.get().days, offs = MC.profile.chain().offs, now = new Date(), first = new Date(now.getFullYear(), now.getMonth() + month, 1), key = (d) => d.toLocaleDateString("en-CA");
    const t = $("pf-days"), week = el("tr"), rows = [], last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    for (let i = 0; i < 7; i++) { const d = new Date(2023, 0, 1 + i), th = el("th", "", d.toLocaleDateString("pt-BR", { weekday: "narrow" })); th.scope = "col"; th.setAttribute("aria-label", d.toLocaleDateString("pt-BR", { weekday: "long" })); week.append(th); }
    let n = 0;
    for (let i = 1 - first.getDay(); i <= last; i += 7) {
      const tr = el("tr");
      for (let k = i; k < i + 7; k++) {
        const td = el("td"), id = key(new Date(first.getFullYear(), first.getMonth(), k));
        if (k >= 1 && k <= last) {
          const what = days[id] ? "estudo" : offs.includes(id) ? "folga" : "";
          td.append(el("span", what + (id === key(now) ? " today" : ""), k));
          if (what || id === key(now)) td.setAttribute("aria-label", [k, what, id === key(now) ? "hoje" : ""].filter(Boolean).join(", "));
          if (what === "estudo") n++;
        }
        tr.append(td);
      }
      rows.push(tr);
    }
    t.replaceChildren(week, ...rows);
    const name = first.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
    $("pf-month").textContent = name[0].toUpperCase() + name.slice(1);
    $("pf-run").textContent = `${n} ${n === 1 ? "dia" : "dias"} de estudo neste mês.`;
    $("pf-after").disabled = month === 0;
    $("pf-before").disabled = !Object.keys(days).some((d) => d < key(first));
    $("pf-before").onclick = () => { month--; calendar(); };
    $("pf-after").onclick = () => { month++; calendar(); };
  }

  MC.initPerfil = function () {
    const p = MC.profile.get(), s = p.stats;
    $("pf-test").textContent = p.test && p.test.end ? `Desafio do Magno: Elo estimado em ${p.test.r}.` : "Desafio do Magno: ainda não terminado.";
    $("pf-retest").textContent = !p.test ? "Fazer o desafio das 5 partidas" : p.test.end ? "Medir de novo" : "Continuar o desafio";
    $("pf-retest").onclick = MC.startTest;
    const xp = MC.profile.xp(), lv = MC.profile.level(xp);
    $("pf-level").textContent = `Nível ${lv}`;
    $("pf-orb").firstElementChild.textContent = lv;
    $("pf-orb").style.setProperty("--fill", (xp - 50 * (lv - 1) ** 2) / (50 * (2 * lv - 1)));
    $("pf-xp").textContent = `${xp} XP. Faltam ${50 * lv * lv - xp} para o nível ${lv + 1}.`;
    month = 0;
    calendar();
    $("pf-streak").textContent = MC.profile.streakText() + ".";
    $("pf-elo").textContent = p.elo.n ? `Elo de treino: ${p.elo.r} (${p.elo.n} resultado${p.elo.n > 1 ? "s" : ""})` : "Elo de treino: faça o Diagnóstico para estimar.";

    const rows = [
      ["Aulas concluídas", Object.keys(p.lessons).length, ` de ${MC.LESSONS.length}`],
      ["Visualizações certas", s.visSolved],
      ["Linhas calculadas", s.calcSolved],
      ["Partidas revisadas", s.gamesReviewed],
      ["Partidas jogadas", s.gamesPlayed],
      ["Finais com objetivo cumprido", s.goals],
      ["Acertos em Reflexos", s.drills],
      ["Acertos em Pensar e textos da Faculdade", s.think],
      ["Dias com a meta cumprida", Object.keys(p.hits).length],
    ].filter(([, v]) => v);
    $("pf-stats").replaceChildren(...rows.map(([k, v, of = ""]) => { const d = el("div"); d.append(el("dt", "", k), el("dd", "", v + of)); return d; }));
    $("pf-first").replaceChildren(...(rows.length ? [] : [el("p", "", "Tudo começa com um. Escolha o seu:"), invite("Fazer a primeira aula", () => MC.goTo("aulas")), invite("Resolver o primeiro puzzle", () => MC.goTo("puzzles")), invite("Jogar a primeira partida", () => MC.goTo("treino"))]));

    renderHabit();
    renderTally();

    const themes = $("pf-themes");
    themes.innerHTML = "";
    Object.entries(p.themes).sort(([, a], [, b]) => a.ok / a.n - b.ok / b.n)
      .forEach(([k, t]) => themes.appendChild(el("li", "", `${MC.THEMES[k]}: ${Math.round((100 * t.ok) / t.n)}% de primeira (${t.ok}/${t.n})`)));
    if (!themes.children.length) themes.appendChild(el("li", "", "Resolva puzzles para ver seus pontos fortes e fracos."));

    const ach = $("pf-ach");
    ach.innerHTML = "";
    const all = MC.ACHIEVEMENTS.map((x) => { const of = x.of(), now = Math.min(of, x.now(p)); return { ...x, of, now, got: now >= of }; });
    $("pf-achn").textContent = `${all.filter((x) => x.got).length} de ${all.length} conquistadas.`;
    // earned first, then the closest ones
    all.sort((x, y) => y.got - x.got || y.now / y.of - x.now / x.of).forEach((x) => {
      const li = el("li", x.got ? "got" : ""), t = el("div");
      t.append(el("b", "", x.name), el("small", "", x.how));
      if (!x.got && x.of > 1) { const m = el("span", "meter proven"), i = el("i"); i.style.setProperty("--v", (100 * x.now) / x.of); m.append(i); t.append(m); }
      li.append(MC.icon(x.icon), t, el("span", "count", x.got ? "Conquistada" : `${x.now} de ${x.of}`));
      ach.appendChild(li);
    });
  };

  // ---------- Diário ----------
  function renderDiary() {
    const box = $("dy-list");
    box.innerHTML = "";
    const list = MC.profile.get().diary;
    if (!list.length) box.appendChild(el("p", "note", "Nenhuma anotação ainda. Comece com uma frase sobre o último erro que você percebeu."));
    list.forEach((e) => {
      const card = el("article", "entry");
      const del = el("button", "chip danger");
      MC.motion.hold(del, "Excluir", () => { MC.profile.set("diary", MC.profile.get().diary.filter((x) => x !== e)); renderDiary(); });
      const head = el("div", "row");
      head.append(el("span", "meta", new Date(e.at).toLocaleString("pt-BR", { dateStyle: "medium", timeStyle: "short" })), del);
      card.append(head, el("p", "entry-text", e.text));
      box.appendChild(card);
    });
  }

  MC.initDiary = function () {
    $("dy-save").onclick = () => {
      const text = $("dy-text").value.trim();
      if (!text) { MC.fieldError($("dy-text"), "Escreva algo antes de salvar."); return; }
      const before = MC.profile.get().diary;
      if (!MC.profile.set("diary", [{ at: Date.now(), text }, ...before])) {
        MC.profile.set("diary", before);
        $("dy-status").textContent = "Não foi possível salvar: o navegador recusou o armazenamento. Copie o texto.";
        return;
      }
      $("dy-text").value = "";
      $("dy-status").textContent = "Salvo.";
      renderDiary();
    };
    renderDiary();
  };
})(window.MC);
