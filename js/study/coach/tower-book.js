"use strict";
// Torre do Caderno: the floors come from the mistakes that repeat in the games of the player. Also the positions of the fantasma, and what a climb showed. No screen code here.
(function (MC) {
  const FLOORS = 6, ROUNDS = 5, LEAST = 3, COST = 50; // floors of a Torre, positions of a fight with the fantasma, fewest to have one, points that a slip costs
  const N = () => MC.notes, P = () => MC.profile.get();
  // who = opponents of the other Torres that live from this mistake, likes = what they do more here, slip = what counts, max = slips that end the fight with the boss
  const FLOOR = {
    mate: { who: ["vespa", "faisca"], likes: { xeque: 120, rei: 60 }, slip: "Cada xeque que você leva é um deslize.", now: "você levou um xeque", max: 3 },
    promocao: { who: ["broto", "casulo"], likes: { p: 50, final: 40 }, slip: "Cada peão dele que promove é um deslize.", now: "um peão dele promoveu", max: 1 },
    indefesa: { who: ["lanterna", "iris"], likes: { solta: 120 }, slip: "Cada peça solta que ele ganha é um deslize.", now: "ele ganhou uma peça solta", max: 3 },
    descoberto: { who: ["cortina", "assombro"], likes: { descoberto: 150 }, slip: "Cada xeque descoberto que você leva é um deslize.", now: "um xeque descoberto pegou você", max: 2 },
    garfo: { who: ["tridente", "cabrito"], likes: { garfo: 200 }, slip: "Cada garfo em que você cai é um deslize.", now: "você caiu em um garfo", max: 2 },
    chance: { who: ["pimenta", "queijo"], likes: { oferta: 50 }, slip: "Cada peça solta dele que você deixa passar é um deslize.", now: "ele tinha uma peça solta, e ela passou", max: 3 },
    plano: { who: ["espelho", "ancora"], likes: { calmo: 60 }, slip: "Antes do final, mover a mesma peça duas vezes seguidas, sem captura, xeque nem ataque contra ela, é um deslize.", now: "a mesma peça andou duas vezes seguidas", max: 4 },
  };
  const ORDER = ["indefesa", "garfo", "mate", "chance", "plano", "descoberto", "promocao"]; // while the Caderno says nothing: the commonest first
  const NTH = ["primeiro", "segundo", "terceiro", "quarto"];
  const usable = () => P().games.filter((g) => Number.isFinite(g.acc));

  const B = {
    FLOOR, COST, ROUNDS, LEAST,
    AIM: { id: "limpo", text: "Vença sem nenhum deslize.", holds: (moves, me, f) => !(f && f.slips) },
    name: "Torre do Caderno", theme: "Seus erros", text: "Cada andar treina um erro das suas partidas. O chefe é o que mais se repete.",
    // games still to be analysed before it opens
    missing: () => Math.max(0, N().REPEAT - usable().length),
    // the lesson of a mistake
    lesson: (tag) => (tag === "plano" ? "pior-peca" : N().KIND[tag].concept),

    // ---------- floors ----------
    // from the ground to the boss: one floor for each mistake already retired, and then the six of now, the most frequent on top
    tags() {
      const all = Object.keys(N().KIND), own = N().defects().map((d) => d.tag), last = usable().slice(0, N().WINDOW), n = (t) => last.filter((g) => g.tags[t]).length;
      const gone = all.filter((t) => P().retired[t] && !own.includes(t)), seen = ORDER.filter(n).sort((a, b) => n(b) - n(a));
      const now = [...new Set([...own, ...seen, ...ORDER])].filter((t) => !gone.includes(t)), rank = now.length ? now : ORDER;
      return [...gone, ...Array.from({ length: FLOORS }, (_, i) => rank[i % rank.length]).reverse()];
    },
    rule(tag, boss) {
      const f = FLOOR[tag];
      return { name: N().KIND[tag].name, kind: "erro", tag, concept: B.lesson(tag), max: boss ? f.max : 0, text: `${f.slip} Custa ${COST} pontos e zera o multiplicador.${boss ? ` O ${NTH[f.max - 1]} encerra a luta.` : ""}` };
    },
    // the opponents of these floors. find: id -> opponent of the other Torres
    bots(tags, find) {
      const met = {};
      return tags.map((tag, i) => {
        const f = FLOOR[tag], k = (met[tag] = (met[tag] ?? -1) + 1), b = find(f.who[k % f.who.length]), likes = { ...b.likes };
        for (const x in f.likes) likes[x] = Math.max(likes[x] || 0, f.likes[x]);
        return { ...b, likes, rule: B.rule(tag, i === tags.length - 1) };
      });
    },
    // did the last move of the player, now that it was answered, fall into the mistake? What happened, or ""
    slip(tag, start, moves, me) {
      const reply = moves[moves.length - 1], mine = moves[moves.length - 2], prev = moves[moves.length - 4];
      if (!mine || mine.color !== me) return "";
      const g = new Chess(start);
      moves.slice(0, -2).forEach((m) => g.move(m));
      const before = g.fen(), uci = (m) => m.from + m.to + (m.promotion || ""), foe = me === "w" ? "b" : "w", V = MC.VALUE;
      g.move(mine);
      const won = MC.coach.gain(g.fen(), uci(reply)), here = won && won.tag === tag;
      const hit = {
        mate: () => /[+#]/.test(reply.san),
        promocao: () => !!reply.promotion,
        // the end of an exchange is not a loose piece
        indefesa: () => here && V[reply.captured] >= 3 && !(mine.captured && mine.to === reply.to && V[mine.captured] >= V[reply.captured]),
        descoberto: () => here,
        garfo: () => here,
        chance() {
          const loose = MC.hangingSquares(before).filter((h) => h.color === foe).map((h) => h.square), can = new Chess(before).moves({ verbose: true }).some((m) => m.captured && V[m.captured] >= 3 && loose.includes(m.to));
          return can && !mine.captured && !/[+#]/.test(mine.san) && !MC.coach.gain(before, uci(mine));
        },
        plano() {
          if (!prev || prev.to !== mine.from || "kp".includes(mine.piece) || mine.captured || /[+#]/.test(mine.san) || MC.phaseOf(before, moves.length - 2) === "final") return false;
          return !MC.attackers(MC.pieceMap(before), MC.FILES.indexOf(mine.from[0]), +mine.from[1] - 1, foe).length;
        },
      }[tag]();
      return hit ? FLOOR[tag].now : "";
    },
    fall: (f) => ({ ...f, slips: (f.slips || 0) + 1, streak: 0, points: Math.max(0, f.points - COST) }),

    // ---------- the fantasma: positions of the player's own reports ----------
    // missed again first, then the kind of mistake that repeats most; what was found lately waits at the end
    ghost() {
      const all = MC.srs.mistakes().filter((m) => m.played && m.tag && N().KIND[m.tag]), srs = MC.srs.all(), n = {};
      all.forEach((m) => (n[m.tag] = (n[m.tag] || 0) + 1));
      const turn = (m) => { const s = srs[m.id]; return !s ? 1 : s.miss === s.at ? 0 : 1 + s.h; };
      return all.sort((a, b) => turn(a) - turn(b) || n[b.tag] - n[a.tag] || b.at - a.at).slice(0, ROUNDS);
    },
    // hits that decide a fight of n positions, for either side
    need: (n) => Math.ceil(n / 2),

    // ---------- what a climb showed ----------
    // c: {t, began, end}. {n: fights analysed, list: up to three of {tag, n: times, foes} or, from the Caderno, {tag, of: [games with it, games]}}
    climb(c) {
      const games = usable().filter((g) => g.mode === "torre-" + c.t && g.at >= c.began && g.at <= c.end), sum = {};
      for (const g of games) for (const t in g.tags) if (N().KIND[t]) { const s = (sum[t] = sum[t] || { tag: t, n: 0, foes: [] }); s.n += g.tags[t]; if (g.foe && !s.foes.includes(g.foe)) s.foes.unshift(g.foe); }
      const list = Object.values(sum).sort((a, b) => b.n - a.n), more = N().defects().filter((d) => !sum[d.tag]).map((d) => ({ tag: d.tag, of: [d.n, d.of] }));
      return { n: games.length, list: [...list, ...more].slice(0, 3) };
    },
  };
  MC.towerBook = B;
})(window.MC);
