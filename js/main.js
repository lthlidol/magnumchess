"use strict";
(function (MC) {
  const $ = MC.$;
  const inits = {
    analise: () => MC.initAnalysis(),
    revisao: () => MC.initReview(),
    puzzles: () => MC.initPuzzles(),
    treino: () => MC.initPlay(),
  };

  function activate(name) {
    document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("on", t.dataset.tab === name));
    document.querySelectorAll(".section").forEach((s) => s.classList.toggle("on", s.id === "tab-" + name));
    if (inits[name]) inits[name]();
  }

  MC.openFenInAnalysis = function (fen) {
    activate("analise");
    MC.initAnalysis();
    $("a-fenIn").value = fen;
    $("a-loadFen").click();
  };

  window.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll(".tab").forEach((t) => (t.onclick = () => activate(t.dataset.tab)));
    MC.loadOpenings();
    MC.engine.init();
    activate("analise");
  });
})(window.MC);
