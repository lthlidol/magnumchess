"use strict";
// What the player collects by playing real games: blows landed, and what the favourite piece has lived. No screen code here.
(function (MC) {
  // concept = where the Biblioteca teaches it
  const LIST = [
    { id: "garfo", name: "Garfo", text: "Uma peça ataca duas ao mesmo tempo.", concept: "garfo" },
    { id: "cravada", name: "Cravada", text: "A peça da frente não pode sair: atrás há outra que vale mais.", concept: "cravada-absoluta" },
    { id: "espeto", name: "Espeto", text: "A peça de valor sai, e a de trás cai.", concept: "espeto" },
    { id: "descoberto", name: "Ataque descoberto", text: "Uma peça sai e abre o ataque de outra.", concept: "ataque-descoberto" },
    { id: "duplo", name: "Xeque duplo", text: "Duas peças dão xeque no mesmo lance.", concept: "xeque-duplo" },
    { id: "corredor", name: "Ataque no corredor", text: "Xeque na última fileira, com o rei preso.", concept: "corredor" },
    { id: "passant", name: "En passant", text: "O peão captura de passagem.", concept: "en-passant" },
    { id: "roque", name: "Roque", text: "O rei se esconde e a torre entra no jogo.", concept: "roque" },
    { id: "promocao", name: "Promoção", text: "O peão chega ao fim e vira outra peça.", concept: "promocao" },
    { id: "cavalo", name: "Promoção a cavalo", text: "Às vezes a dama não é a melhor escolha.", concept: "promocao" },
    { id: "mate", name: "Xeque-mate", text: "O rei está em xeque e não tem saída.", concept: "xeque-mate" },
    { id: "abafado", name: "Mate abafado", text: "Um cavalo dá mate em um rei cercado pelas próprias peças.", concept: "abafado" },
  ];
  // the favourite piece changes at each of these; the names agree with "peça"
  const RANKS = [[0, "Recruta"], [60, "Veterana"], [200, "Ilustre"], [500, "Lendária"]];

  const G = {
    LIST, RANKS,
    // blows of one move: a piece given away for nothing is not a blow
    seen(before, mv) {
      const g = new Chess(before), color = mv.color, out = [];
      if (!g.move({ from: mv.from, to: mv.to, promotion: mv.promotion })) return out;
      const after = g.fen(), mate = g.in_checkmate(), map = MC.pieceMap(after);
      if (mate || !MC.hangingSquares(after).some((h) => h.color === color && MC.VALUE[map[h.square].type] >= 3)) out.push(...MC.coach.motifs(before, mv));
      const king = Object.keys(map).find((s) => map[s].type === "k" && map[s].color !== color);
      if (MC.attackers(map, king.charCodeAt(0) - 97, +king[1] - 1, color).length > 1) out.push("duplo");
      if (mv.flags.includes("e")) out.push("passant");
      if (/^O/.test(mv.san)) out.push("roque");
      if (mv.promotion) out.push("promocao");
      if (mv.promotion === "n") out.push("cavalo");
      if (mate) {
        out.push("mate");
        const near = [-1, 0, 1].flatMap((f) => [-1, 0, 1].map((r) => (MC.FILES[king.charCodeAt(0) - 97 + f] || "") + (+king[1] + r))).filter((s) => /^[a-h][1-8]$/.test(s) && s !== king);
        if (map[mv.to].type === "n" && near.every((s) => map[s] && map[s].color !== color)) out.push("abafado");
      }
      return [...new Set(out)].filter((id) => LIST.some((x) => x.id === id));
    },
    // writes them down; returns the names of the new ones
    keep(ids, fen, san) {
      const all = { ...MC.profile.get().moves }, fresh = [];
      for (const id of ids) {
        if (!all[id]) fresh.push(LIST.find((x) => x.id === id).name);
        all[id] = all[id] ? { ...all[id], n: all[id].n + 1 } : { n: 1, at: Date.now(), fen, san };
      }
      if (ids.length) MC.profile.set("moves", all);
      return fresh;
    },
    // what each kind of piece lived in a game: a move 1, a check 2, a capture 3, the mate 10
    lived: (moves, me) => moves.filter((m) => m.color === me).reduce((t, m) => ({ ...t, [m.piece]: (t[m.piece] || 0) + 1 + (m.captured ? 3 : 0) + (/#$/.test(m.san) ? 10 : /\+$/.test(m.san) ? 2 : 0) }), {}),
    rank: (xp) => RANKS.filter(([n]) => xp >= n).length - 1, // 0 to 3
    // adds a game; returns the new rank of the favourite when it rose, or ""
    grow(moves, me) {
      const { type, xp } = MC.profile.get().fav, got = G.lived(moves, me), next = { ...xp };
      for (const t in got) next[t] = (next[t] || 0) + got[t];
      MC.profile.set("fav", { type, xp: next });
      return type && G.rank(next[type] || 0) > G.rank(xp[type] || 0) ? RANKS[G.rank(next[type])][1] : "";
    },
    // class of a piece on the board, for its owner
    look(type) { const f = MC.profile.get().fav, n = f.type === type ? G.rank(f.xp[type] || 0) : 0; return n ? "fav fav-" + n : ""; },
  };
  MC.golpes = G;
})(window.MC);
