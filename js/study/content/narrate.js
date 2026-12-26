"use strict";
// What a move does, in plain Portuguese: used in every example, so that no move goes by without a reason. No screen code here.
(function (MC) {
  const NAME = { p: "o peão", n: "o cavalo", b: "o bispo", r: "a torre", q: "a dama", k: "o rei" }, WORTH = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 99 };
  const HOME = { n: ["b", "g"], b: ["c", "f"] }, CENTER = ["d4", "e4", "d5", "e5"];
  const cap = (t) => t[0].toUpperCase() + t.slice(1);
  const list = (a) => new Intl.ListFormat("pt-BR").format(a);
  // captures the piece on a square could make if it moved again
  function targets(after, sq) {
    const f = after.fen().split(" "), g = new Chess();
    f[1] = f[1] === "w" ? "b" : "w";
    f[3] = "-";
    if (!g.load(f.join(" "))) return [];
    return g.moves({ square: sq, verbose: true }).filter((m) => m.captured && m.captured !== "k");
  }
  // can the side to move take back on a square?
  const defended = (after, m) => { const g = new Chess(after.fen().replace(/ [wb] (\S+) \S+/, (_, c) => ` ${m.color} ${c} -`)); const x = g.move({ from: m.from, to: m.to, promotion: "q" }); return !!x && g.moves({ verbose: true }).some((y) => y.to === m.to); };

  // g = position before the move
  MC.tellMove = function (g, san) {
    const after = new Chess(g.fen()), m = after.move(san);
    if (!m) return "";
    const out = [], end = after.in_checkmate() ? "É xeque-mate." : after.in_check() ? "Dá xeque." : "";
    if (m.flags.includes("k") || m.flags.includes("q")) out.push(`Roque ${m.flags.includes("k") ? "curto" : "longo"}: o rei sai do centro e a torre entra no jogo.`);
    else {
      const who = cap(NAME[m.piece]);
      let t = m.captured ? `${who} captura ${NAME[m.captured]} ${m.flags.includes("e") ? "ao passar por" : "em"} ${m.to}` : `${who} vai para ${m.to}`;
      if (m.promotion) t += ` e vira ${{ q: "dama", r: "torre", b: "bispo", n: "cavalo" }[m.promotion]}`;
      out.push(t + ".");
      const first = m.color === "w" ? "1" : "8";
      if (!m.captured && !end) {
        if (m.piece === "p" && CENTER.includes(m.to)) out.push("Ocupa o centro.");
        else if (HOME[m.piece] && m.from[1] === first && HOME[m.piece].includes(m.from[0]) && m.to[1] !== first) out.push("Mais uma peça em jogo.");
      }
    }
    if (end) out.push(end);
    if (!after.in_checkmate()) {
      const hit = targets(after, m.to).filter((x) => WORTH[x.captured] > WORTH[m.piece] || !defended(after, x));
      const seen = [...new Map(hit.map((x) => [x.to, `${NAME[x.captured]} em ${x.to}`])).values()];
      if (seen.length) out.push(`${end ? "Também ataca" : "Ataca"} ${list(seen)}.`);
    }
    return out.join(" ");
  };
})(window.MC);
