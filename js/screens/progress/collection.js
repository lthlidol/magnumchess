"use strict";
// Coleção: what was won by playing. Medals of the Curso, blows, favourite piece, cards and opponents of the Torre. What is missing stays a dark shape.
(function (MC) {
  const $ = MC.$, W = MC.tower, G = MC.golpes;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const many = (n, one, more) => `${n} ${n === 1 ? one : more}`, button = (cls, text, onclick) => Object.assign(el("button", cls, text), { onclick });
  const PIECES = [["n", "Cavalo"], ["b", "Bispo"], ["r", "Torre"], ["q", "Dama"], ["p", "Peão"], ["k", "Rei"]];
  // the drawing on the medal of each discipline
  const ON = { regras: "pawn", "rei-e-mate": "crown", principios: "star", "tatica-um": "target", mates: "flag", "tatica-dois": "swords", "finais-um": "steps", "aberturas-um": "book", peoes: "chart", "centro-pecas": "gem", "aberturas-dois": "repeat", combinacoes: "flame", planos: "eye", "ataque-defesa": "bolt", "finais-dois": "clock", competidor: "trophy" };

  function medals() {
    const list = MC.course.stages.flatMap((s, i) => s.courses.map((c) => ({ c, stage: i + 1, got: MC.course.passed(c) })));
    $("cl-medaln").textContent = `${list.filter((x) => x.got).length} de ${list.length}. Cada prova aprovada no Curso dá uma.`;
    $("cl-medals").replaceChildren(...list.map(({ c, stage, got }) => {
      const b = button("piece-of" + (got ? " got" : ""), "", () => MC.goTo("curso/" + c.id)), art = el("span", "medal");
      art.append(MC.badge(stage), MC.icon(ON[c.id] || "cap"));
      b.append(art, el("b", "", c.name), el("small", "", got ? "Aprovado" : "Falta a prova"));
      return b;
    }));
  }
  function blows() {
    const mine = MC.profile.get().moves;
    $("cl-blown").textContent = `${G.LIST.filter((g) => mine[g.id]).length} de ${G.LIST.length}. Entram quando você acerta numa partida de verdade.`;
    $("cl-blows").replaceChildren(...G.LIST.map((g) => {
      const m = mine[g.id], li = el("li", m ? "got" : ""), t = el("div"), row = el("div", "row");
      t.append(el("b", "", g.name), el("small", "", g.text + (m ? "" : " Ainda não.")));
      row.append(m ? button("chip", "Ver a posição", () => MC.openFenInAnalysis(m.fen)) : button("chip", "Aprender", () => MC.openConcept(g.concept)));
      if (m) t.append(el("small", "count", `${many(m.n, "vez", "vezes")}. A primeira: ${m.san}, em ${new Date(m.at).toLocaleDateString("pt-BR")}.`));
      t.append(row);
      li.append(MC.icon(m ? "check" : "lock"), t);
      return li;
    }));
  }
  function favourite() {
    const { type, xp } = MC.profile.get().fav;
    $("cl-fav").replaceChildren(...PIECES.map(([t, name]) => {
      const n = xp[t] || 0, r = G.rank(n), b = button("piece-of got" + (t === type ? " on" : ""), "", () => { MC.profile.set("fav.type", t === type ? "" : t); favourite(); $("cl-fav").querySelector(`[data-t="${t}"]`).focus(); }), sq = el("span", "sample-sq"), pc = MC.piece(t, "w"), next = G.RANKS[r + 1], m = el("span", "meter proven"), i = el("i");
      if (r) pc.classList.add("fav", "fav-" + r);
      i.style.setProperty("--v", next ? (100 * (n - G.RANKS[r][0])) / (next[0] - G.RANKS[r][0]) : 100);
      m.append(i); sq.append(pc); b.dataset.t = t; b.setAttribute("aria-pressed", t === type);
      b.append(sq, el("b", "", name), el("small", "", `${G.RANKS[r][1]}, ${n}${next ? ` de ${next[0]}` : ""} de experiência`), m);
      return b;
    }));
    $("cl-favnow").textContent = type ? `Sua peça favorita: ${PIECES.find((p) => p[0] === type)[1]}. Ela muda de visual nos seus tabuleiros de partida.` : "Escolha uma. Todas ganham experiência quando você joga, e a favorita mostra isso no tabuleiro.";
  }
  function cards() {
    const mine = MC.profile.get().cards, all = [...W.CARDS, ...W.SAINTS], tell = (c) => {
      const f = mine[c.id], box = $("cl-card");
      box.replaceChildren(el("b", "", f ? c.name : "Carta ainda não encontrada"), el("p", "", f ? c.text : `${W.KINDS[c.kind][0]}. ${c.kind === "bencao" ? "Os campeões aparecem depois do 2º andar." : "Procure nos baús e nas lojas da Torre."}`));
      if (f && c.kind === "estilo") box.append(el("p", "note", `Versões especiais: ${Object.entries(W.FOILS).map(([k, x]) => `${x.name} ${f.includes(k) ? "encontrada" : "falta"}`).join(", ")}.`));
    };
    $("cl-cardn").textContent = `${all.filter((c) => mine[c.id]).length} de ${all.length} cartas.`;
    $("cl-cards").replaceChildren(...all.map((c) => {
      const f = mine[c.id], b = button(`tcard album ${c.kind}${f ? "" : " missing"}${f && f.length ? " foil " + f[f.length - 1] : ""}`, "", () => tell(c));
      b.append(MC.cardArt(c.id)); b.setAttribute("aria-label", f ? c.name : `Carta de ${W.KINDS[c.kind][0]}, não encontrada`);
      return b;
    }));
  }
  function foes() {
    const mine = MC.profile.get().foes, met = (b) => mine[b.id] && mine[b.id].w + mine[b.id].d + mine[b.id].l, all = W.LIST.flatMap((t) => W.TOWERS[t].bots);
    const tell = (b, t) => {
      const f = mine[b.id], n = met(b), box = $("cl-foe"), told = W.story(b.id, mine), next = W.MET[told.length];
      box.replaceChildren(el("b", "", n ? b.name : "Adversário desconhecido"), el("p", "", n ? b.bio : `Mora na ${W.TOWERS[t].name}.`));
      if (!n) return;
      box.append(el("p", "", `${many(f.w, "vitória", "vitórias")} sua${f.w === 1 ? "" : "s"}, ${many(f.l, "derrota", "derrotas")}, ${many(f.d, "empate", "empates")}.${f.l && b.how ? ` Você já sabe: ${b.how}.` : ""}`), ...told.map((x) => el("p", "story", x)));
      if (next) box.append(el("p", "note", `${told.length ? "Mais" : "Vai contar"} algo depois de ${next} lutas. Vocês jogaram ${n}.`));
    };
    $("cl-foen").textContent = `${all.filter((b) => mine[b.id] && mine[b.id].w).length} vencidos, ${all.filter(met).length} conhecidos, de ${all.length}.`;
    $("cl-foes").replaceChildren(...W.LIST.flatMap((t) => {
      const row = el("div", "faces");
      row.append(...W.TOWERS[t].bots.map((b, i) => { const n = met(b), x = button("face" + (n ? "" : " missing") + (i === 5 ? " boss" : ""), "", () => tell(b, t)); x.append(MC.botFace(b.id)); if (n && mine[b.id].w) x.append(MC.icon("check")); x.setAttribute("aria-label", n ? `${b.name}${mine[b.id].w ? ", vencido" : ""}` : `${i === 5 ? "Chefe" : "Adversário"} desconhecido da ${W.TOWERS[t].name}`); return x; }));
      return [el("h3", "", W.TOWERS[t].name), row];
    }));
  }
  MC.initCollection = async function () {
    blows(); favourite(); cards(); foes();
    $("cl-stars").textContent = `Estrelas de objetivos extras: ${MC.profile.get().stats.stars}.`;
    try { await MC.library.load(); } catch (e) { $("cl-medaln").textContent = "Não foi possível carregar o Curso. Verifique a internet."; return; }
    medals();
  };
})(window.MC);
