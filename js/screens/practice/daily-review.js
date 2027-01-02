"use strict";
// Revisão de hoje: up to ten items that are about to be forgotten, first the exercises of the course, then the puzzles and the mistakes of own games.
// It uses the screens Desafios and Puzzles; this file only decides what comes next and when it ends.
(function (MC) {
  const SIZE = 10;
  let on = null; // {at, of}
  const lib = () => MC.library.review();
  const puzzles = async () => MC.srs.dueQueue((await MC.puzzlesReady).concat(MC.srs.mistakes(), MC.reviewPlan.lineItems()), true);

  const R = {
    SIZE,
    async count() { await MC.library.load(); return lib().length + (await puzzles()).length; },
    minutes: (n) => Math.max(1, Math.round(Math.min(SIZE, n) * .4)),
    stop() { on = null; },
    // "Revisão de hoje: 3 de 10", while one is going on
    label: () => (on ? `Revisão de hoje: ${Math.min(on.of, MC.events.reviews(on.at).n + 1)} de ${on.of}. ` : ""),
    async start() {
      const n = await R.count().catch(() => 0);
      if (!n) return MC.toast("Nada para rever agora.");
      on = { at: Date.now(), of: Math.min(SIZE, n) };
      R.next();
    },
    // true = there is a review going on, and it chose the next screen
    next() {
      if (!on) return false;
      const kept = on, done = MC.events.reviews(on.at);
      if (done.n >= on.of) { end(done); return true; }
      (async () => {
        const course = lib().length, rest = course ? 1 : (await puzzles()).length;
        if (on !== kept) return; // left meanwhile
        if (!rest) return end(done);
        if (course) MC.openChallenges("rever"); else MC.openPuzzles("", "srs");
        on = kept; // the two above put an end to any review
      })();
      return true;
    },
  };
  function end({ ok, n }) {
    on = null;
    MC.goTo("inicio");
    MC.effects.scene("done", "Revisão de hoje", `${ok} de ${n} na memória`);
    MC.magno.tell(ok === n ? "Tudo no lugar. O que você acertou agora demora o dobro para voltar." : `Você lembrou ${ok} de ${n}. O que escapou volta em algumas horas, e é assim que fixa.`, { mood: ok * 2 >= n ? "feliz" : "calmo" });
  }
  MC.review = R;
})(window.MC);
