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
      { id: "ouro", name: "Ouro e vinho", need: ["Chegue ao topo da Torre Clássica", () => MC.profile.get().tower.tops >= 1] },
      { id: "holo", name: "Holográficas", need: ["Chegue ao topo da Torre da Tática", () => MC.profile.get().towers.tatica.tops >= 1] },
      { id: "neon", name: "Neon", need: ["Seja aprovado em uma prova do Curso", () => Object.values(MC.profile.get().exams).some((e) => e.pass)] },
    ],
    board: [
      { id: "azul", name: "Planilha" },
      { id: "madeira", name: "Madeira" },
      { id: "jardim", name: "Jardim" },
      { id: "obsidiana", name: "Obsidiana", need: ["Chegue ao topo da Torre Clássica", () => MC.profile.get().tower.tops >= 1] },
      { id: "feltro", name: "Mesa de feltro", need: ["Chegue ao topo da Torre da Tática", () => MC.profile.get().towers.tatica.tops >= 1] },
      { id: "cobre", name: "Cobre", need: ["Vença um desafio do mês: 15 dias de estudo", () => MC.habit.months() >= 1] },
      { id: "ameixa", name: "Ameixa", need: ["Chegue a uma sequência de 7 dias", () => MC.profile.streak() >= 7] },
    ],
    backdrop: [
      { id: "redemoinho", name: "Redemoinho" },
      { id: "mare", name: "Maré" },
      { id: "casas", name: "Casas" },
      { id: "arcada", name: "Arcada", need: ["Vença o 4º andar da Torre", () => MC.profile.get().tower.best >= 4] },
      { id: "brasas", name: "Brasas", need: ["Chegue ao topo da Torre Clássica", () => MC.profile.get().tower.tops >= 1] },
      { id: "naipes", name: "Losangos", need: ["Chegue ao topo da Torre da Tática", () => MC.profile.get().towers.tatica.tops >= 1] },
      { id: "liso", name: "Liso, sem desenho" },
    ],
    // colours of the whole site, dark ones; each is a line of css/tokens.css
    palette: [
      { id: "original", name: "Originais" },
      { id: "portatil", name: "Portátil verde", need: level(2) },
      { id: "fosforo", name: "Fósforo âmbar", need: level(5) },
      { id: "oito", name: "8 bits", need: ["Seja aprovado em três provas do Curso", () => Object.values(MC.profile.get().exams).filter((e) => e.pass).length >= 3] },
    ],
  };
  const saved = (k) => MC.profile.get().settings[k];
  const MISSIONS = [
    { key: "study", of: 3, text: "Acerte 3 exercícios do curso", go: "curso" },
    { key: "puzzles", of: 5, text: "Resolva 5 puzzles", go: "puzzles" },
    { key: "games", of: 1, text: "Jogue uma partida", go: "treino" },
    { key: "drills", of: 10, text: "Acerte 10 perguntas em Reflexos", go: "reflexos" },
  ];

  const MONTH = 15; // days of study that win the challenge of a month
  const inMonth = () => Object.keys(MC.profile.get().days).reduce((t, d) => ({ ...t, [d.slice(0, 7)]: (t[d.slice(0, 7)] || 0) + 1 }), {});

  const H = {
    // the challenge of the month is read from the calendar, so it never disagrees with it
    month: (date = new Date()) => ({ name: date.toLocaleDateString("pt-BR", { month: "long" }), now: inMonth()[date.toLocaleDateString("en-CA").slice(0, 7)] || 0, of: MONTH }),
    months: () => Object.values(inMonth()).filter((n) => n >= MONTH).length, // won so far
    GOALS: { 20: "Leve", 30: "Normal", 60: "Intensa" },
    open: (look) => !look.need || look.need[1](),
    // a look once in use stays, even if a streak ends
    free: (kind, look) => H.open(look) || saved(kind) === look.id,

    // looks opened since the last time, already marked as announced. The first time only takes note of what is open
    news() {
      const P = MC.profile, all = Object.entries(MC.LOOKS).flatMap(([kind, list]) => list.filter((x) => x.need && x.need[1]()).map((x) => ({ key: kind + ":" + x.id, name: x.name })));
      const old = P.get().freed, fresh = old ? all.filter((x) => !old.includes(x.key)) : [];
      if (!old || fresh.length) P.set("freed", [...(old || []), ...(old ? fresh : all).map((x) => x.key)]);
      return fresh.map((x) => x.name);
    },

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
