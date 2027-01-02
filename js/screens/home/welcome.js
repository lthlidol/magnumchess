"use strict";
// Chegada: one question, and then the first puzzle. Name, goal and sound wait in Configurações; measuring the strength is an offer for later.
(function (MC) {
  const $ = MC.$;
  const FIRST = { basico: ["mateIn1", 400], casual: ["mateIn1", 900], serio: ["mateIn2", 1300] }; // theme and difficulty of the first puzzle
  const meet = (exp) => MC.profile.set("intro", { at: Date.now(), exp });

  async function begin(exp) {
    meet(exp);
    // someone who does not know the rules begins by them, on the board too
    if (exp === "nunca") {
      try { await MC.library.load(); } catch (e) { MC.goTo("curso"); return; }
      return MC.nextStep().go();
    }
    const [theme, r] = FIRST[exp], all = await MC.puzzlesReady, p = all.filter((x) => x.themes.includes(theme)).sort((a, b) => Math.abs(a.rating - r) - Math.abs(b.rating - r))[0];
    if (!p) return MC.goTo("inicio"); // no internet on the first visit: the home says what failed
    MC.trainList([{ ...p, meta: "Seu primeiro puzzle aqui.", first: true }]);
  }
  // after the first puzzle, whatever the result
  MC.firstDone = function (ok) {
    MC.magno.tell(`${ok ? "Mate. Bom começo." : "Agora você já viu a ideia, e ela volta na revisão para conferir."} Guardei o seu lugar: nada de cadastro.`, { mood: "feliz", stay: true,
      actions: [["Ir para o Início", () => MC.goTo("inicio")], ["Medir a minha força", MC.startTest]] });
  };

  MC.initWelcome = function () {
    MC.puzzlesReady; // on its way while the player reads
    $("in-sound").checked = MC.profile.get().settings.voice;
    $("in-sound").onchange = () => { for (const k of ["voice", "music"]) MC.profile.set("settings." + k, $("in-sound").checked); MC.sound.apply(); };
    $("in-skip").onclick = () => { if (!MC.profile.get().intro) meet("basico"); MC.goTo("inicio"); };
    MC.magno.say($("in-teacher"), "Eu sou o Magno. Já fui torre de muita partida; hoje eu ensino. Quanto xadrez você já jogou?", { mood: "calmo",
      actions: [["Nunca joguei", "nunca"], ["Sei mover as peças", "basico"], ["Jogo de vez em quando", "casual"], ["Jogo sempre, estudo", "serio"]].map(([text, exp]) => [text, () => begin(exp)]) });
  };
})(window.MC);
