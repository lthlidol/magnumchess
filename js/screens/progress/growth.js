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
  MC.ACHIEVEMENTS = [
    ["Primeira aula", "conclua uma aula", (p) => Object.keys(p.lessons).length >= 1],
    ["Base sólida", "conclua a trilha Iniciante", (p) => MC.LESSONS.every((l) => l.level !== "Iniciante" || p.lessons[l.id])],
    ["Formado", "conclua todas as aulas", (p) => MC.LESSONS.every((l) => p.lessons[l.id])],
    ["Autoconhecimento", "faça o diagnóstico", (p) => !!p.diag && !!(p.diag.end || p.diag.areas)],
    ["Caçador de mates", "acerte 10 mates em 1 de primeira", (p) => (p.themes.mateIn1 || { ok: 0 }).ok >= 10],
    ["Tático", "resolva 50 puzzles", (p) => p.stats.puzzlesSolved >= 50],
    ["Olhos fechados", "acerte 20 visualizações", (p) => p.stats.visSolved >= 20],
    ["Calculista", "complete 10 linhas de cálculo", (p) => p.stats.calcSolved >= 10],
    ["Autocrítico", "revise 3 partidas", (p) => p.stats.gamesReviewed >= 3],
    ["Uma semana", "estude 7 dias seguidos", () => MC.profile.streak() >= 7],
    ["Apresentações feitas", "termine o desafio das 5 partidas", (p) => !!p.test && !!p.test.end],
    ["Técnica de final", "cumpra 5 finais com objetivo", (p) => p.stats.goals >= 5],
    ["Meio caminho", "vença o 4º andar da Torre", (p) => p.tower.best >= 4],
    ["Dono da Torre", "chegue ao topo da Torre", (p) => p.tower.tops >= 1],
    ["Olho tático", "chegue ao topo da Torre da Tática", (p) => p.towers.tatica.tops >= 1],
    ["No ritmo", "jogue 10 partidas com relógio de campeonato", (p) => Object.values(p.pace).reduce((t, m) => t + m.n, 0) >= 10],
    ["Campeão", "vença um campeonato", (p) => Object.values(p.pace).some((m) => m.cups >= 1)],
    ["Bom reflexo", "acerte 100 perguntas em Reflexos", (p) => p.stats.drills >= 100],
    ["Palavra cumprida", "alcance a meta do dia 10 vezes", (p) => Object.keys(p.hits).length >= 10],
    ["Quatro dígitos", "alcance 1000 de Elo de treino", (p) => p.elo.r >= 1000],
  ];

  MC.syncThemeUI = function () { $("pf-theme").checked = MC.profile.get().settings.theme === "light"; };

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
    $("pf-goal").value = MC.profile.get().goal;
    $("pf-goal").onchange = () => MC.profile.set("goal", +$("pf-goal").value);
  }

  // pieces, boards and backdrops; what is locked says how to earn it
  function renderLooks() {
    for (const [kind, box] of [["pieces", $("pf-pieces")], ["board", $("pf-boards")], ["backdrop", $("pf-backdrops")]]) {
      box.replaceChildren(...MC.LOOKS[kind].map((x) => {
        const free = MC.habit.free(kind, x), on = MC.profile.get().settings[kind] === x.id, b = el("button", "item" + (on ? " on" : "")), t = el("span", "", x.name);
        if (!free) { b.append(MC.icon("lock")); t.append(el("small", "", x.need[0])); }
        b.append(t);
        b.disabled = !free;
        b.setAttribute("aria-pressed", on);
        b.onclick = () => { MC.look.choose(kind, x.id); renderLooks(); box.children[MC.LOOKS[kind].indexOf(x)].focus(); };
        return b;
      }));
    }
    $("pf-sample").replaceChildren(..."kqrbnp".split("").flatMap((t, i) => ["w", "b"].map((c, j) => { const d = el("div", "sq " + ((i + j) % 2 ? "d" : "l")); d.append(MC.piece(t, c)); return d; })));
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
    ].map(([name, t, go, stock]) => {
      const box = el("div", "done-kind"), dl = el("dl", "figures"), rows = [["Feitos", stock === undefined ? t.n : `${t.n} de ${Math.max(t.n, stock)}`]];
      if (t.tried) rows.push(["Certos de primeira", `${Math.round((100 * t.ok) / t.tried)}% (${t.ok} de ${t.tried})`]);
      if (t.n) rows.push(["Erros a recuperar", t.errors ? `${t.errors} (${t.due} para agora)` : 0], ["Erros recuperados", t.won]);
      dl.append(...rows.map(([k, v]) => { const d = el("div"); d.append(el("dt", "", k), el("dd", "", v)); return d; }));
      box.append(el("h3", "", name), dl);
      const n = stock === undefined ? t.due : MC.srs.dueQueue(MC.srs.mistakes()).length; // a position of a game waits even before the first try
      if (n > 0) box.append(Object.assign(el("button", "", n === 1 ? "Rever 1 erro" : `Rever ${n} erros`), { onclick: go }));
      return box;
    }));
  }

  MC.initPerfil = function () {
    const p = MC.profile.get(), s = p.stats;
    $("pf-name").value = p.name || "";
    $("pf-name").oninput = () => MC.profile.set("name", $("pf-name").value);
    MC.initBackup();
    MC.syncThemeUI();
    $("pf-theme").onchange = () => { MC.profile.toggleTheme(); MC.look.apply(); };
    initSound();
    renderLooks();
    $("pf-test").textContent = p.test && p.test.end ? `Nível pelo desafio do Magno: perto de ${p.test.r}.` : "Nível: ainda não medido.";
    $("pf-retest").textContent = !p.test ? "Fazer o desafio das 5 partidas" : p.test.end ? "Medir de novo" : "Continuar o desafio";
    $("pf-retest").onclick = MC.startTest;
    $("pf-motion").checked = MC.motion.on();
    $("pf-motion").onchange = () => MC.setMotion($("pf-motion").checked);
    MC.motion.hold($("pf-reset"), "Zerar progresso", () => {
      MC.profile.reset();
      MC.srs.forget("");
      MC.motion.apply(MC.profile.get().settings.motion);
      MC.initPerfil();
      $("pf-status").textContent = "Progresso zerado. O diário, o nome e as preferências ficaram.";
    });

    MC.motion.hold($("pf-wipe"), "Apagar todos os meus dados", () => {
      if (!MC.wipe()) { $("pf-wiped").textContent = "O navegador não deixou apagar. Limpe os dados do site nas opções dele."; return; }
      history.replaceState(null, "", location.pathname);
      location.reload();
    });

    const xp = MC.profile.xp(), lv = MC.profile.level(xp), days = MC.profile.streak();
    $("pf-level").textContent = `Nível ${lv}`;
    $("pf-orb").firstElementChild.textContent = lv;
    $("pf-orb").style.setProperty("--fill", (xp - 50 * (lv - 1) ** 2) / (50 * (2 * lv - 1)));
    $("pf-xp").textContent = `${xp} XP. Faltam ${50 * lv * lv - xp} para o nível ${lv + 1}.`;
    $("pf-streak").textContent = days ? `${days} dia${days > 1 ? "s" : ""} seguido${days > 1 ? "s" : ""} de estudo` : "Estude hoje para começar uma sequência.";
    $("pf-elo").textContent = p.elo.n ? `Elo de treino: ${p.elo.r} (${p.elo.n} resultado${p.elo.n > 1 ? "s" : ""})` : "Elo de treino: faça o Diagnóstico para estimar.";

    $("pf-stats").replaceChildren(...[
      ["Aulas concluídas", `${Object.keys(p.lessons).length} de ${MC.LESSONS.length}`],
      ["Visualizações certas", s.visSolved],
      ["Linhas calculadas", s.calcSolved],
      ["Partidas revisadas", s.gamesReviewed],
      ["Partidas jogadas", s.gamesPlayed],
      ["Finais com objetivo cumprido", s.goals],
      ["Acertos em Reflexos", s.drills],
      ["Dias com a meta cumprida", Object.keys(p.hits).length],
    ].map(([k, v]) => { const d = el("div"); d.append(el("dt", "", k), el("dd", "", v)); return d; }));

    renderTally();

    const themes = $("pf-themes");
    themes.innerHTML = "";
    Object.entries(p.themes).sort(([, a], [, b]) => a.ok / a.n - b.ok / b.n)
      .forEach(([k, t]) => themes.appendChild(el("li", "", `${MC.THEMES[k]}: ${Math.round((100 * t.ok) / t.n)}% de primeira (${t.ok}/${t.n})`)));
    if (!themes.children.length) themes.appendChild(el("li", "", "Resolva puzzles para ver seus pontos fortes e fracos."));

    const ach = $("pf-ach");
    ach.innerHTML = "";
    MC.ACHIEVEMENTS.forEach(([name, how, test]) => {
      const got = test(p);
      const li = el("li", got ? "got" : "");
      li.append(MC.icon("star"), `${name}: ${how}${got ? " (conquistada)" : ""}`);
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
      if (!text) { $("dy-status").textContent = "Escreva algo antes de salvar."; return; }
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
