"use strict";
// Screen of a lesson (#licao/<topic>): one exercise at a time, without header or menu. The missed ones come back at the end.
(function (MC) {
  const $ = MC.$, L = MC.library;
  // steps: ids in the order they are played; the first n are the lesson, the others came back. i = the one on the screen.
  // missed: ids that were not right at the first try; xp: how much the player had at the beginning
  const U = { c: null, steps: [], i: 0, n: 0, missed: [], xp: 0, ex: null, board: null };

  const keep = (i) => MC.keep.set("unit", { id: U.c.id, steps: U.steps, i, n: U.n, missed: U.missed, xp: U.xp });
  const miss = (x) => { if (!U.missed.includes(x.id)) U.missed.push(x.id); };
  const word = (text, cls = "") => { $("li-foot").className = "foot " + cls; $("li-why").textContent = text; $("li-more").hidden = !cls; $("li-more").open = false; };
  function main(label, go, on) {
    $("li-go").textContent = label;
    $("li-go").onclick = go;
    $("li-go").disabled = !on;
    $("li-go").classList.toggle("primary", on);
  }

  function open() {
    const x = L.exById[U.steps[U.i]], back = U.i >= U.n;
    U.ex.load(x);
    word("");
    main("Continuar", next, false);
    $("li-count").textContent = back ? `De novo: ${U.i - U.n + 1} de ${U.steps.length - U.n}` : `${U.i + 1} de ${U.n}`;
    $("li-prog").style.setProperty("--v", (100 * U.i) / U.steps.length);
    MC.magno.tell(x.ask, { quiet: true, stay: true });
  }
  function next() {
    U.i++;
    if (U.i < U.steps.length) open(); else end();
  }
  function answered(ok) {
    const x = U.ex.x, back = U.i >= U.n;
    if (!ok) miss(x);
    if (!back && U.missed.includes(x.id)) U.steps.push(x.id);
    keep(U.i + 1);
    $("li-prog").style.setProperty("--v", (100 * (U.i + 1)) / U.steps.length);
    word(x.why, "ok");
    main("Continuar", next, true);
    $("li-go").focus({ preventScroll: true });
  }
  function wrong() {
    miss(U.ex.x);
    keep(U.i);
    word(U.ex.said[0].p[0], "err");
    main("Tentar de novo", () => { word(""); main("Continuar", next, false); }, true);
  }

  function end() {
    const right = U.n - U.missed.length, stars = 1 + (right >= U.n * .7) + (right === U.n);
    MC.keep.drop("unit");
    if (!MC.profile.get().seen[U.c.id]) MC.profile.set("seen." + U.c.id, true);
    $("li-work").hidden = true;
    $("li-end").hidden = false;
    $("li-count").textContent = "";
    $("li-prog").style.setProperty("--v", 100);
    $("li-endname").textContent = U.c.unit.name;
    $("li-stars").replaceChildren(...[1, 2, 3].map((n) => { const s = MC.icon("star"); if (n <= stars) s.classList.add("got"); return s; }));
    $("li-stars").setAttribute("aria-label", `${stars} de 3 estrelas nesta lição`);
    $("li-ok").textContent = `${right} de ${U.n}`;
    $("li-xp").textContent = "+" + Math.max(0, MC.profile.xp() - U.xp);
    MC.effects.scene("done", "Lição concluída", U.c.unit.name);
    MC.magno.tell(right === U.n ? "Tudo certo de primeira. Agora é usar na partida." : "Você refez o que errou. É assim que se aprende.", { mood: "feliz", stay: true });
    $("li-out").focus({ preventScroll: true });
  }

  MC.initUnit = async function () {
    const id = location.hash.split("/")[1];
    if (!U.board) {
      U.board = new MC.Board($("li-board"), $("li-arrowLayer"), { getGame: () => new Chess(), interactive: false });
      U.ex = MC.exercisePlayer("li", U.board, answered);
      U.ex.onMiss = wrong;
      $("li-close").onclick = () => MC.goTo("curso"); // every answer is already kept
      $("li-out").onclick = () => MC.closeStop(U.c.stop, U.c);
      $("li-read").onclick = () => MC.openConcept(U.c.id);
    }
    try { await L.load(); } catch (e) { MC.toast("Não foi possível carregar a lição. Verifique a internet e tente de novo."); return MC.goTo("curso"); }
    if (location.hash.split("/")[1] !== id) return; // left while loading
    const c = L.byId[id], old = MC.keep.get("unit");
    if (!c || !c.unit) return MC.goTo("biblioteca/" + id);
    document.title = c.unit.name + " | MagnumChess";
    $("li-name").textContent = c.unit.name;
    $("li-work").hidden = false;
    $("li-end").hidden = true;
    U.c = c;
    if (old && old.id === id && old.steps.every((k) => L.exById[k])) Object.assign(U, { steps: old.steps, i: old.i, n: old.n, missed: old.missed, xp: old.xp });
    else { Object.assign(U, { steps: c.unit.steps.map((x) => x.id), i: 0, n: c.unit.steps.length, missed: [], xp: MC.profile.xp() }); }
    if (id === "torre" && !U.i) MC.scenes.once("desce"); // he is a rook: he shows it himself
    if (U.i < U.steps.length) open(); else end();
  };
})(window.MC);
