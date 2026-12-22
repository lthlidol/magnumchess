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
    ["Quatro dígitos", "alcance 1000 de Elo de treino", (p) => p.elo.r >= 1000],
  ];

  MC.syncThemeUI = function () { $("pf-theme").checked = MC.profile.get().settings.theme === "light"; };

  MC.initPerfil = function () {
    const p = MC.profile.get(), s = p.stats;
    $("pf-name").value = p.name || "";
    $("pf-name").oninput = () => MC.profile.set("name", $("pf-name").value);
    MC.initBackup();
    MC.syncThemeUI();
    $("pf-theme").onchange = () => MC.profile.toggleTheme();
    $("pf-motion").checked = MC.motion.on();
    $("pf-motion").onchange = () => MC.setMotion($("pf-motion").checked);
    MC.motion.hold($("pf-reset"), "Zerar progresso", () => {
      MC.profile.reset();
      MC.srs.forget("lib:");
      MC.motion.apply(MC.profile.get().settings.motion);
      MC.initPerfil();
      $("pf-status").textContent = "Progresso zerado. O diário foi mantido.";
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
      ["Biblioteca, certos de primeira", `${Object.values(p.library).reduce((t, c) => t + c.ok, 0)} de ${Object.values(p.library).reduce((t, c) => t + c.n, 0)}`],
      ["Puzzles resolvidos", `${s.puzzlesSolved} de ${s.puzzlesTried}`],
      ["Visualizações certas", s.visSolved],
      ["Linhas calculadas", s.calcSolved],
      ["Partidas revisadas", s.gamesReviewed],
      ["Partidas jogadas", s.gamesPlayed],
    ].map(([k, v]) => { const d = el("div"); d.append(el("dt", "", k), el("dd", "", v)); return d; }));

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
