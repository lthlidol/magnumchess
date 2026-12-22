"use strict";
(function (MC) {
  const $ = MC.$;

  const SECTIONS = {
    analise: { label: "Análise", init: () => MC.initAnalysis() },
    revisao: { label: "Revisão", init: () => MC.initReview() },
    puzzles: { label: "Puzzles", init: () => MC.initPuzzles() },
    treino: { label: "Treino", init: () => MC.initPlay() },
    lab: { label: "Laboratório", init: () => MC.initLab() },
    perfil: { label: "Perfil", init: () => initPerfil() },
  };
  const PILLARS = [
    { id: "academia", label: "Academia", sections: [] },
    { id: "treinamento", label: "Treinamento", sections: ["puzzles", "lab"] },
    { id: "inteligencia", label: "Inteligência", sections: [] },
    { id: "competicao", label: "Competição", sections: ["treino", "analise", "revisao"] },
    { id: "evolucao", label: "Evolução", sections: ["perfil"] },
  ];

  function ensureSoon() {
    if ($("tab-soon")) return;
    const m = document.createElement("main");
    m.className = "section";
    m.id = "tab-soon";
    m.innerHTML = '<div class="panel wide"><div class="card"><div class="lbl">Em construção</div>' +
      '<p>Este pilar chega nas próximas fases do plano.</p></div></div>';
    document.body.appendChild(m);
  }

  function showSection(id) {
    document.querySelectorAll(".section").forEach((s) => s.classList.toggle("on", s.id === "tab-" + id));
    if (SECTIONS[id] && SECTIONS[id].init) SECTIONS[id].init();
  }

  function buildSubnav(pillar) {
    const sn = $("subnav");
    sn.innerHTML = "";
    if (!pillar.sections.length) { showSection("soon"); return; }
    pillar.sections.forEach((sid, i) => {
      const b = document.createElement("button");
      b.className = "subtab" + (i === 0 ? " on" : "");
      b.textContent = SECTIONS[sid].label;
      b.onclick = () => {
        sn.querySelectorAll(".subtab").forEach((x) => x.classList.toggle("on", x === b));
        showSection(sid);
      };
      sn.appendChild(b);
    });
    showSection(pillar.sections[0]);
  }

  function activatePillar(p) {
    $("pillars").querySelectorAll(".pillar").forEach((x) => x.classList.toggle("on", x.dataset.p === p.id));
    buildSubnav(p);
  }

  // open a FEN in Analysis from anywhere (used by Review "abrir")
  MC.openFenInAnalysis = function (fen) {
    const comp = PILLARS.find((p) => p.id === "competicao");
    activatePillar(comp);
    const sn = $("subnav");
    sn.querySelectorAll(".subtab").forEach((x) => x.classList.toggle("on", x.textContent === "Análise"));
    showSection("analise");
    $("a-fenIn").value = fen;
    $("a-loadFen").click();
  };

  // ---- Perfil ----
  function initPerfil() {
    const p = MC.profile.get();
    $("pf-name").value = p.name || "";
    $("pf-name").oninput = () => MC.profile.set("name", $("pf-name").value);
    $("pf-theme").checked = p.settings.theme === "light";
    $("pf-theme").onchange = () => { MC.profile.toggleTheme(); syncThemeUI(); };
    $("pf-reset").onclick = () => {
      MC.profile.reset();
      initPerfil(); syncThemeUI();
      $("pf-status").textContent = "Progresso zerado.";
    };
    const s = p.stats;
    $("pf-stats").innerHTML =
      `<li>Puzzles resolvidos: ${s.puzzlesSolved}/${s.puzzlesTried}</li>` +
      `<li>Partidas revisadas: ${s.gamesReviewed}</li>` +
      `<li>Partidas jogadas: ${s.gamesPlayed}</li>`;
  }

  function syncThemeUI() {
    const light = MC.profile.get().settings.theme === "light";
    const cb = $("pf-theme"); if (cb) cb.checked = light;
  }

  window.addEventListener("DOMContentLoaded", () => {
    MC.profile.applyTheme();
    ensureSoon();
    const nav = $("pillars");
    PILLARS.forEach((p, i) => {
      const b = document.createElement("button");
      b.className = "pillar" + (i === 0 ? "" : "");
      b.dataset.p = p.id;
      b.textContent = p.label;
      b.onclick = () => activatePillar(p);
      nav.appendChild(b);
    });
    $("themeBtn").onclick = () => { MC.profile.toggleTheme(); syncThemeUI(); };
    MC.loadOpenings();
    MC.engine.init();
    activatePillar(PILLARS.find((p) => p.id === "competicao")); // start on Análise/Treino
  });
})(window.MC);
