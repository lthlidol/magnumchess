"use strict";
// When Magno puts on a show, and when he does not. The shows are in js/world/shows.js: that file (dist/cenas.js) is asked for only before the first one.
// None in the middle of a game or of an exam. Every one ends with a touch, and with the animations off nothing here plays.
(function (MC) {
  const NAP = 180000, ROW = 3; // ms without a touch until he sleeps; right answers in a row that deserve applause
  const QUIET = ["inicio", "curso", "torre", "campeonato", "perfil", "competencias", "caderno"]; // only here he sleeps: no board and nothing long to read
  const HIS = ["entrada", "brilho", "aplauso", "cochilo"]; // these are about him: not for who keeps him off the screen
  const S = { now: null, screen: "", used: Date.now(), row: 0, seen: new Set(), wait: [], star: null };
  let file = null;
  const load = () => (file = file || new Promise((ok, no) => {
    const s = document.createElement("script");
    s.src = "dist/cenas.js";
    s.onload = ok;
    s.onerror = () => { file = null; s.remove(); no(new Error("cenas.js")); };
    document.head.append(s);
  }));

  // what was waiting for the end of the show
  function over(run) {
    if (S.now !== run) return;
    S.now = null;
    S.used = Date.now();
    MC.sound.duck(false);
    S.wait.splice(0).forEach((fn) => fn());
  }

  MC.scenes = {
    busy: () => !!S.now,
    row: () => Math.max(ROW, S.row), // right answers in a row, for the applause to count
    // now, or when the show ends
    then(fn) { if (S.now) S.wait.push(fn); else fn(); },
    // false: it will not play, and the caller goes on as if there were no shows
    play(name) {
      if (S.now || !MC.motion.on() || document.hidden || (HIS.includes(name) && !MC.profile.get().settings.mentor)) return false;
      const run = (S.now = { end: null });
      MC.scenes.star(false);
      MC.sound.hush();
      // after what is still moving on the board
      MC.effects.after(() => load().then(() => {
        if (S.now !== run) return;
        MC.sound.duck(true);
        run.end = MC.playScene(name, () => over(run));
      }).catch(() => over(run)));
      return true;
    },
    // another screen: the show goes away, with what waited for it
    stop() {
      const run = S.now;
      S.wait.length = 0;
      MC.scenes.star(false);
      if (run && run.end) run.end(); else if (run) over(run);
    },
    // once in each visit
    once(name) { if (S.seen.has(name) || !MC.scenes.play(name)) return false; S.seen.add(name); return true; },
    // once a day
    daily(name) {
      const today = MC.profile.day();
      if (MC.profile.get().shows[name] === today || !MC.scenes.play(name)) return false;
      MC.profile.set("shows." + name, today);
      return true;
    },
    // called by every answer on a board. Reflexos runs against the clock: no applause there
    answered(ok) {
      MC.scenes.star(false);
      S.row = ok && S.screen !== "reflexos" ? S.row + 1 : 0;
      if (S.row === ROW) MC.scenes.once("aplauso"); else if (S.row && S.row % 10 === 0) MC.scenes.play("aplauso");
    },
    // there is something to find on this board: the whole show in the first puzzle of the visit, and a star on his glasses in every one
    find() { MC.scenes.once("brilho"); MC.scenes.then(() => MC.scenes.star(true)); },
    star(on) {
      if (S.star) { S.star.remove(); S.star = null; }
      if (!on || !MC.motion.on() || !MC.profile.get().settings.mentor) return;
      const star = (S.star = document.createElement("i"));
      star.className = "glint";
      star.onanimationend = () => { if (S.star === star) MC.scenes.star(false); };
      document.getElementById("mg-face").append(star);
      [0, 1, 2].forEach((i) => MC.sound.fx("glint", i + .35)); // it blinks on in silence: the player is thinking
    },
    enter(screen) { S.screen = screen; S.used = Date.now(); },
    // nobody there: he sleeps until somebody touches the page. Coming back to a tab left open also finds him asleep
    nap(now = Date.now()) { return now - S.used >= NAP && QUIET.includes(S.screen) && MC.scenes.play("cochilo"); },
  };
  ["pointerdown", "pointermove", "keydown", "wheel", "scroll"].forEach((e) => addEventListener(e, () => { S.used = Date.now(); }, { passive: true }));
  setInterval(() => MC.scenes.nap(), 5000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) MC.scenes.nap(); });
})(window.MC);
