"use strict";
// Runs before the page is drawn, and alone: the theme, and the first screen straight from the HTML while the rest arrives.
// It only guesses the two usual cases, Início and Chegada; main.js decides, and any screen it opens takes the place.
(function () {
  try {
    const p = JSON.parse(localStorage.getItem("mc_profile_v1")), root = document.documentElement;
    root.setAttribute("data-theme", p && p.settings && p.settings.theme === "light" ? "light" : "dark");
    if (location.hash && location.hash !== "#inicio") return;
    if (p && p.intro) root.classList.add("to-home"); else if (!p && !location.hash) root.classList.add("to-hello");
  } catch (e) { /* no storage, or damaged: the page waits for main.js, as always */ }
})();
