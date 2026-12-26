"use strict";
// Problems of mate in 1 or 2: is the position possible, does it have a solution, and only one? No screen code here.
(function (MC) {
  const mates = (g) => g.moves().filter((s) => s.endsWith("#"));
  const C = {
    // what is wrong with the position; "" when it can be a problem
    legal(fen) {
      const g = new Chess();
      if (!g.load(fen)) return "Falta um rei de cada cor, ou há peão na primeira ou na última fileira.";
      const f = fen.split(" "), kings = [f[0].replace(/[^K]/g, ""), f[0].replace(/[^k]/g, "")];
      if (kings.some((k) => k.length !== 1)) return "A posição precisa de um rei de cada cor.";
      f[1] = f[1] === "w" ? "b" : "w"; f[3] = "-";
      const o = new Chess(f.join(" "));
      if (o.in_check()) return "O lado que joga já poderia capturar o rei.";
      return g.game_over() ? "A partida já terminou nesta posição." : "";
    },
    // {mate: 1, 2 or 0 when there is none, keys: first moves that work, replies: answers to the first key}
    solve(fen, max = 2) {
      const g = new Chess(fen), one = mates(g);
      if (one.length || max < 2) return { mate: one.length ? 1 : 0, keys: one, replies: 0 };
      const keys = []; let replies = 0;
      for (const san of g.moves()) {
        g.move(san);
        const all = g.moves();
        const ok = all.length > 0 && !g.in_draw() && all.every((r) => { g.move(r); const m = g.moves().some((s) => s.endsWith("#")); g.undo(); return m; });
        g.undo();
        if (ok) { if (!keys.length) replies = all.length; keys.push(san); }
      }
      return { mate: keys.length ? 2 : 0, keys, replies };
    },
    // the opinion of a judge, in one sentence
    verdict(r) {
      if (!r.mate) return "Não há mate em até 2 lances. Aproxime uma peça ou tire uma casa de fuga do rei.";
      if (r.keys.length > 1) return `Mate em ${r.mate}, mas com ${r.keys.length} soluções (${r.keys.slice(0, 4).join(", ")}). Um bom problema tem só uma: ponha uma peça que estrague as outras.`;
      return `Problema correto: mate em ${r.mate} com solução única.${r.mate === 2 && /[+x]/.test(r.keys[0]) ? " Para ficar mais bonito, procure uma chave sem xeque nem captura." : ""}`;
    },
  };
  MC.compose = C;
})(window.MC);
