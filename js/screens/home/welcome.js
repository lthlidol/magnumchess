"use strict";
// Chegada: Magno meets the player. Every question can be skipped and changed later in Perfil.
(function (MC) {
  const $ = MC.$, A = {};
  const tell = (text, mood, actions) => MC.magno.say($("in-teacher"), text, { mood, actions });
  const set = (k, v) => MC.profile.set(k, v);
  function step(n) { $("in-step").textContent = n ? `Pergunta ${n} de 4` : ""; $("in-namebox").hidden = n !== 1; }

  function hello() {
    step(0);
    tell("Bem-vindo. Eu sou o Magno. Já fui torre de muita partida; hoje eu ensino. Posso falar com você em voz alta, com um jazz baixinho durante as partidas?", "calmo",
      [["Pode, com som", () => { sound(true); name(); }, "primary"], ["Prefiro silêncio", () => { sound(false); name(); }]]);
  }
  function sound(on) { set("settings.voice", on); set("settings.music", on); MC.sound.apply(); }
  function name() {
    step(1);
    $("in-name").value = MC.profile.get().name || "";
    tell("Como devo chamar você?", "calmo");
    $("in-name").focus();
  }
  function experience() {
    const n = $("in-name").value.trim();
    set("name", n);
    step(2);
    const pick = (exp) => () => { A.exp = exp; goal(); };
    tell(`${n ? n + ". Bom nome para uma súmula." : "Sem nome, então. Mistério também é estratégia."} Quanto xadrez você já jogou?`, "feliz",
      [["Nunca joguei", pick("nunca")], ["Sei mover as peças", pick("basico")], ["Jogo de vez em quando", pick("casual")], ["Jogo sempre, estudo", pick("serio")]]);
  }
  function goal() {
    step(3);
    const pick = (g) => () => { set("goal", g); test(); };
    tell("Pouco todo dia vale mais que muito no domingo. Quanto por dia?", "calmo",
      [["Leve, 5 minutos", pick(20)], ["Normal, 10 minutos", pick(30)], ["Intensa, 20 minutos", pick(60)]]);
  }
  function test() {
    set("intro", { at: Date.now(), exp: A.exp });
    step(4);
    // someone who does not know the rules has nothing to measure yet
    if (A.exp === "nunca") {
      return tell("Então temos sorte: nenhum vício para corrigir. Primeiro as regras. Quando você souber mover todas as peças, eu proponho cinco partidas contra a máquina para medir a sua força.", "feliz",
        [["Começar pelas regras", () => MC.goTo("curso"), "primary"], ["Ver o site", () => MC.goTo("inicio")]]);
    }
    tell(`Tenho um desafio: cinco partidas curtas, e eu estimo o seu Elo. ${A.exp === "serio" ? "Quem estuda costuma achar que já sabe o resultado. Quase sempre erra." : "A maioria deixa para depois. Curioso: são os mesmos que me perguntam por que não melhoram."} Dá para parar entre uma e outra. Aceita?`, "pensa",
      [["Aceito o desafio", MC.startTest, "primary"], ["Agora não", later]]);
  }
  function later() {
    tell("Tudo bem. O desafio fica no Início, sem prazo. Começamos pelo curso, do seu ponto.", "calmo", [["Ir para o Início", () => MC.goTo("inicio"), "primary"]]);
  }

  MC.initWelcome = function () {
    $("in-form").onsubmit = (e) => { e.preventDefault(); experience(); };
    $("in-skip").onclick = () => { if (!MC.profile.get().intro) set("intro", { at: Date.now(), exp: "basico" }); MC.goTo("inicio"); };
    hello();
  };
})(window.MC);
