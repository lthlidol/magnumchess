"use strict";
// Daily goal, missions and what the player may put on the board. No screen code here.
(function (MC) {
  // `need` = [text, test]: shown while locked
  const level = (n) => [`Chegue ao nível ${n}`, () => MC.profile.level(MC.profile.xp()) >= n];
  MC.LOOKS = {
    pieces: [
      { id: "classico", name: "Clássicas" },
      { id: "silhueta", name: "Silhueta" },
      { id: "fichas", name: "Fichas com letras" },
      { id: "criaturas", name: "Criaturas", need: level(3) },
      { id: "neon", name: "Neon", need: ["Seja aprovado em uma prova do Curso", () => Object.values(MC.profile.get().exams).some((e) => e.pass)] },
    ],
    board: [
      { id: "azul", name: "Planilha" },
      { id: "madeira", name: "Madeira" },
      { id: "jardim", name: "Jardim" },
      { id: "ameixa", name: "Ameixa", need: ["Estude 7 dias seguidos", () => MC.profile.streak() >= 7] },
    ],
    backdrop: [
      { id: "redemoinho", name: "Redemoinho" },
      { id: "mare", name: "Maré" },
      { id: "casas", name: "Casas" },
      { id: "arcada", name: "Arcada", need: ["Vença o 4º andar da Torre", () => MC.profile.get().tower.best >= 4] },
      { id: "liso", name: "Liso, sem desenho" },
    ],
  };
  const saved = (k) => MC.profile.get().settings[k];
  const MISSIONS = [
    { key: "study", of: 3, text: "Acerte 3 exercícios do curso", go: "curso" },
    { key: "puzzles", of: 5, text: "Resolva 5 puzzles", go: "puzzles" },
    { key: "games", of: 1, text: "Jogue uma partida", go: "treino" },
    { key: "drills", of: 10, text: "Acerte 10 perguntas em Reflexos", go: "reflexos" },
  ];

  const H = {
    GOALS: { 20: "Leve", 30: "Normal", 60: "Intensa" },
    open: (look) => !look.need || look.need[1](),
    // a look once in use stays, even if a streak ends
    free: (kind, look) => H.open(look) || saved(kind) === look.id,

    // three a day: the course always, two others that change with the date
    missions(date = new Date()) {
      const n = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000), today = MC.profile.today(), rest = MISSIONS.slice(1);
      return [MISSIONS[0], rest[n % 3], rest[(n + 1) % 3]].map((m) => ({ ...m, now: Math.min(m.of, today[m.key]) }));
    },
    // called after each gain; returns what has just been reached, once a day each
    check() {
      const P = MC.profile, today = P.today(), p = P.get(), out = [];
      if (today.xp >= p.goal && !p.hits[p.day.d]) { P.set("hits." + p.day.d, true); out.push("goal"); }
      if (p.stats.missions === p.day.missions && H.missions().every((m) => m.now >= m.of)) { P.set("stats.missions", p.stats.missions + 1); out.push("missions"); }
      return out;
    },
  };
  MC.habit = H;
})(window.MC);
