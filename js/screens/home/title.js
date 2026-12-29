"use strict";
// Title screen: once a day, on the way to Início. core/first.js decides and shows it before the page is drawn; here it gets its words and closes.
// A touch outside the menu, or Escape, goes on to Início. With the animations off it never appears.
(function (MC) {
  const $ = MC.$, root = document.documentElement, open = () => root.classList.contains("to-title"), wait = [];
  let ready = false;

  function close() {
    if (!open()) return;
    root.classList.remove("to-title");
    document.querySelectorAll("body > [data-behind]").forEach((n) => { n.inert = false; n.removeAttribute("data-behind"); });
    MC.profile.set("shows.titulo", MC.profile.day());
    $("conteudo").focus({ preventScroll: true });
    wait.splice(0).forEach((fn) => fn());
  }
  const leave = (go) => () => { wait.length = 0; close(); go(); }; // another screen: what waited for Início is lost

  MC.title = {
    // now, or when the title closes
    then(fn) { if (open()) wait.push(fn); else fn(); },
    init() {
      if (ready || !open()) return;
      ready = true;
      for (const n of document.body.children) if (n !== $("title") && !n.inert && !["SCRIPT", "svg"].includes(n.tagName)) { n.inert = true; n.dataset.behind = ""; } // the keyboard stays in the menu
      const face = MC.magno.portrait("feliz"), items = [...$("title").querySelectorAll("button")];
      $("ti-magno").replaceChildren(face);
      $("ti-go").onclick = leave(() => MC.nextStep().go());
      $("ti-play").onclick = leave(() => MC.quickPlay());
      $("ti-home").onclick = close;
      $("title").onclick = (e) => { if (!e.target.closest(".menu-box")) close(); };
      $("title").onkeydown = (e) => {
        if (e.key === "Escape") return close();
        const by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
        if (!by) return;
        e.preventDefault();
        items[(items.indexOf(document.activeElement) + by + items.length) % items.length].focus();
        MC.sound.fx("cursor");
      };
      $("ti-go").focus();
      const p = MC.profile, save = `Nível ${p.level(p.xp())} · ${p.streakText()}`;
      $("ti-save").textContent = save;
      MC.library.load().then(() => { $("ti-save").textContent = `${save} · ${MC.nextStep().label}`; }).catch(() => {}); // without the course, the level is enough
    },
    close,
  };
})(window.MC);
