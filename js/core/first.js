"use strict";
// Runs before the page is drawn, and alone: the theme, and the first screen straight from the HTML while the rest arrives.
// It only guesses the two usual cases, Início and Chegada; main.js decides, and any screen it opens takes the place.
(function () {
  try {
    const p = JSON.parse(localStorage.getItem("mc_profile_v1")), root = document.documentElement;
    root.setAttribute("data-theme", p && p.settings && p.settings.theme === "light" && (p.settings.palette || "original") === "original" ? "light" : "dark");
    if (p && p.settings) { root.dataset.palette = p.settings.palette || "original"; root.dataset.letter = p.settings.letter || "pixel"; }
    if (location.hash && location.hash !== "#inicio") return;
    // the title of the first visit of the day; js/screens/home/title.js fills and closes it
    const still = p && p.settings && p.settings.motion !== null && p.settings.motion !== undefined ? !p.settings.motion : matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (p && p.intro && !still && !(p.shows && p.shows.titulo === new Date().toLocaleDateString("en-CA"))) root.classList.add("to-title");
    if (p && p.intro) root.classList.add("to-home"); else if (!p && !location.hash) root.classList.add("to-hello");
  } catch (e) { /* no storage, or damaged: the page waits for main.js, as always */ }
})();
