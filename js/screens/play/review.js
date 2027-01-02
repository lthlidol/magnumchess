"use strict";
(function (MC) {
  const $ = MC.$;
  let games = []; // normalized {label, pgn, whiteName, blackName, user}

  const say = (t, bad) => { $("r-status").textContent = t; $("r-status").className = bad ? "err" : ""; };

  // e.why = what the player reads. Chess.com hides its 404 from the browser (no CORS), so that one ends in the general message
  const fail = (why) => Object.assign(new Error(why), { why });
  async function get(url, opts) {
    const r = await fetch(url, { ...opts, signal: AbortSignal.timeout(20000) });
    if (r.status === 404) throw Object.assign(fail("Usuário não encontrado. Confira o nome e o site escolhido."), { user: true });
    if (r.status === 429) throw fail("O site pediu uma pausa por excesso de consultas. Tente daqui a um minuto.");
    if (!r.ok) throw fail(`O site respondeu com um erro (${r.status}). Tente daqui a pouco.`);
    return r;
  }

  // finished games of standard chess only, newest first
  async function fetchLichess(u, n) {
    const r = await get(
      `https://lichess.org/api/games/user/${encodeURIComponent(u)}?max=${n}&pgnInJson=true&clocks=true&sort=dateDesc&perfType=ultraBullet,bullet,blitz,rapid,classical,correspondence`,
      { headers: { Accept: "application/x-ndjson" } }
    );
    const text = await r.text();
    return text.trim().split("\n").filter(Boolean).map((l) => {
      const j = JSON.parse(l);
      const w = (j.players.white.user && j.players.white.user.name) || "?";
      const b = (j.players.black.user && j.players.black.user.name) || "?";
      return { label: `${w} vs ${b} (${j.speed || ""})`, pgn: j.pgn, whiteName: w, blackName: b, mode: j.speed || "", src: "lichess" };
    });
  }
  async function fetchChessCom(u, n) {
    const a = await (await get(`https://api.chess.com/pub/player/${encodeURIComponent(u)}/games/archives`)).json();
    if (!a.archives || !a.archives.length) throw Object.assign(fail("Este usuário não tem partidas públicas."), { user: true });
    const out = [];
    for (const month of a.archives.slice(-6).reverse()) { // one month at a time, until there are enough; half a year back at most
      const url = new URL(month);
      if (url.origin !== "https://api.chess.com") continue;
      out.push(...((await (await get(url.href)).json()).games || []).filter((g) => g.rules === "chess" && g.pgn).reverse());
      if (out.length >= n) break;
    }
    return out.slice(0, n).map((g) => ({
      label: `${g.white.username} vs ${g.black.username} (${g.time_class || ""})`,
      pgn: g.pgn,
      whiteName: g.white.username,
      blackName: g.black.username,
      mode: g.time_class || "", src: "chesscom",
    }));
  }
  const fetchGames = (site, u, n) => (site === "lichess" ? fetchLichess(u, n) : fetchChessCom(u, n));
  MC.publicGames = { fetch: fetchGames, why: (e) => why(e) }; // Aberturas reads the same games

  // thinking time of each half-move, from the clocks written in the game: what was left before, less what is left now, plus the increment
  MC.clockTimes = function (pgn, control) {
    const left = [...pgn.matchAll(/\[%clk (\d+):(\d+):(\d+(?:\.\d+)?)\]/g)].map((m) => (+m[1] * 3600 + +m[2] * 60 + +m[3]) * 1000), [base, inc = 0] = String(control || "").split("+").map((x) => 1000 * +x);
    return base > 0 ? left.map((ms, i) => Math.max(0, (i < 2 ? base : left[i - 2]) - ms + (i < 2 ? 0 : inc))) : [];
  };
  // a game of another site, ready for MC.examine; {why} when it cannot be used
  function open(g, user) {
    const chess = new Chess();
    if (!chess.load_pgn(g.pgn)) return { why: "Esta partida não pôde ser lida: pode ser uma variante do xadrez. Escolha outra." };
    const human = g.whiteName.toLowerCase() === user ? "w" : g.blackName.toLowerCase() === user ? "b" : null, head = chess.header();
    if (!human) return { why: "Usuário não é um dos jogadores desta partida." };
    if (head.Result === "*") return { why: "Esta partida ainda não terminou. Só analiso partidas encerradas." };
    if (head.SetUp === "1" || head.FEN) return { why: "Esta partida começou de outra posição. Escolha outra." };
    const res = { "1-0": human === "w" ? 1 : 0, "0-1": human === "b" ? 1 : 0, "1/2-1/2": .5 }[head.Result] ?? null, verbose = chess.history({ verbose: true }), clocks = MC.clockTimes(g.pgn, head.TimeControl);
    return { start: new Chess().fen(), verbose, human, res, names: { w: g.whiteName, b: g.blackName }, mode: g.mode, src: g.src, spent: verbose.map((m, i) => (m.color === human ? clocks[i] : undefined)),
      flag: res === 0 && /time/i.test(head.Termination || ""), at: Date.parse(`${(head.UTCDate || head.Date || "").replace(/\./g, "-")}T${head.UTCTime || "00:00:00"}Z`) || 0 };
  }

  // what a game was for the one who is looking: result, opening, date
  const RESULT = { 1: ["ok", "check", "Vitória"], 0.5: ["warn", "repeat", "Empate"], 0: ["err", "close", "Derrota"] };
  const FILTERS = [["all", "Todas"], ["w", "Vitórias"], ["d", "Empates"], ["l", "Derrotas"], ["marked", "Marcadas"]];
  let filter = "all";
  const facts = new Map(); // game -> what was read from its moves: reading a PGN is not free
  function about(g) {
    const key = MC.reviewPlan.gameKey(g);
    if (!facts.has(key)) {
      const d = open(g, g.user), board = new Chess();
      let opening = "";
      if (!d.why) d.verbose.slice(0, 16).forEach((m) => { board.move(m); const o = MC.openingFor(board.fen()); if (o) opening = o.name; });
      facts.set(key, d.why ? { res: null, opening: "", at: 0 } : { res: d.res, opening, at: d.at, color: d.human, foe: d.names[d.human === "w" ? "b" : "w"] });
    }
    return facts.get(key);
  }
  const fits = (g) => filter === "all" || (filter === "marked" ? MC.reviewPlan.marked(g) : about(g).res === { w: 1, d: .5, l: 0 }[filter]);
  const MODE = { bullet: "Bullet", ultraBullet: "UltraBullet", blitz: "Blitz", rapid: "Rápida", classical: "Clássica", correspondence: "Por correspondência", daily: "Diária" };

  function row(g) {
    const a = about(g), li = el("li", "game"), btn = button("item", "", () => reviewGame(g, btn)), text = el("span"), kept = MC.reviewPlan.marked(g);
    const [cls, icon, word] = RESULT[a.res] || ["", "repeat", "Sem resultado"], chip = el("span", "tag-state " + cls), had = MC.profile.get().games.find((x) => x.at === a.at && Number.isFinite(x.acc));
    chip.append(MC.icon(icon), word);
    text.append(el("b", "", a.foe ? `contra ${a.foe}` : g.label), el("small", "", [a.color && (a.color === "w" ? "de brancas" : "de pretas"), a.opening || "abertura fora do livro", a.at ? new Date(a.at).toLocaleDateString("pt-BR") : "", MODE[g.mode] || g.mode, had ? `analisada, ${had.acc}%` : ""].filter(Boolean).join(" · ")));
    btn.append(chip, text);
    const mark = button("mark" + (kept ? " on" : ""), "", () => {
      const on = MC.reviewPlan.mark(g);
      drawList();
      const again = [...$("r-list").querySelectorAll(".mark")].find((b) => b.dataset.key === MC.reviewPlan.gameKey(g));
      MC.effects.pop(again, on ? "glint" : "back");
      if (again) again.focus();
    });
    mark.dataset.key = MC.reviewPlan.gameKey(g);
    mark.setAttribute("aria-pressed", kept);
    mark.setAttribute("aria-label", `${kept ? "Tirar a marca da" : "Marcar a"} partida contra ${a.foe || g.label}`);
    mark.append(MC.icon("star"));
    li.append(btn, mark);
    return li;
  }
  function drawList(animate) {
    const marks = MC.profile.get().marks, pool = filter === "marked" ? marks : games, box = $("r-filter"), ul = $("r-list");
    box.hidden = !games.length && !marks.length;
    box.replaceChildren(...FILTERS.map(([k, name]) => {
      const n = k === "marked" ? marks.length : games.filter((g) => k === "all" || about(g).res === { w: 1, d: .5, l: 0 }[k]).length;
      const b = button("chip" + (filter === k ? " on" : ""), `${name} ${n}`, () => { filter = k; drawList(true); $("r-filter").querySelector(".on").focus(); });
      b.setAttribute("aria-pressed", filter === k);
      return b;
    }));
    const shown = pool.filter(fits);
    ul.replaceChildren(...shown.map(row));
    if (!shown.length && !box.hidden) ul.append(el("li", "note", filter === "marked" ? "Nenhuma partida marcada. Toque na estrela de uma partida." : "Nenhuma partida assim nesta busca."));
    if (animate) MC.effects.cascade(ul, 60);
  }

  async function search() {
    const u = $("r-user").value.trim();
    if (!u) { MC.fieldError($("r-user"), "Digite o nome de usuário."); $("r-user").focus(); return; }
    MC.fieldError($("r-user"));
    const site = $("r-site").value;
    MC.motion.skeleton($("r-list"), 6);
    say("Buscando partidas…");
    try {
      games = await fetchGames(site, u, 12);
      games.forEach((g) => (g.user = u.toLowerCase()));
      filter = "all";
      drawList(games.length > 0);
      say(games.length ? `${games.length} ${games.length === 1 ? "partida" : "partidas"}. Escolha uma para revisar.` : "Nenhuma partida encontrada.");
    } catch (e) {
      games = [];
      drawList();
      if (e.user) { MC.fieldError($("r-user"), e.why); say(""); return; }
      say(!navigator.onLine ? "Sem internet. A Revisão precisa de rede para buscar as partidas."
        : e.why || (e.name === "TimeoutError" ? "O site demorou demais para responder. Tente de novo." : "Não foi possível buscar as partidas. Confira o nome de usuário e a internet, ou tente daqui a pouco."), true);
    }
  }

  async function reviewGame(g, btn) {
    const d = open(g, g.user);
    if (d.why) { say(d.why, true); return; }
    X.stop = true; // two reviews at once would mix engine answers
    const bar = MC.motion.progress(btn);
    $("r-list").inert = true;
    const seen = await MC.examine(d.start, d.verbose, Math.max(80, Math.min(1000, +$("r-movetime").value || 180)), (n, of) => { bar.set(n / of); say(`Analisando ${n + 1}/${of}…`); });
    bar.end(true);
    $("r-list").inert = false;
    MC.profile.bump("gamesReviewed");
    say("Revisão concluída.");
    MC.openGuided({ ...seen, ...d, from: "revisao" });
  }

  // ---------- Raio-X: twenty games, one after the other. Each is saved as soon as it is ready, so stopping loses nothing ----------
  const X = { on: false, stop: false, ms: 70 };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const button = (cls, text, onclick) => Object.assign(el("button", cls, text), { onclick });
  const why = (e) => (!navigator.onLine ? "Sem internet. As partidas vêm do site escolhido." : e.why || "Não foi possível buscar as partidas. Confira o nome e tente daqui a pouco.");
  async function xray() {
    if (X.on) { X.stop = true; return; }
    const u = $("r-user").value.trim(), st = $("r-xstatus"), bar = $("r-xbar");
    $("r-xpop").hidden = true;
    if (!u) { MC.fieldError($("r-user"), "Digite o nome de usuário."); $("r-user").focus(); return; }
    MC.fieldError($("r-user"));
    Object.assign(X, { on: true, stop: false });
    $("r-xray").textContent = "Parar";
    st.textContent = "Buscando partidas…";
    let fresh = 0;
    try {
      const all = (await fetchGames($("r-site").value, u, 20)).map((g) => open(g, u.toLowerCase())).filter((d) => !d.why && d.at && d.verbose.length >= 10), had = new Set(MC.profile.get().games.map((g) => g.at)), todo = all.filter((d) => !had.has(d.at));
      if (!all.length) throw fail("Nenhuma partida encerrada de xadrez comum foi encontrada.");
      bar.hidden = false;
      for (const [i, d] of todo.entries()) {
        const seen = await MC.examine(d.start, d.verbose, X.ms, (n, of) => { if (X.stop) return false; bar.firstElementChild.style.setProperty("--v", (100 * (i + n / of)) / todo.length); st.textContent = `Partida ${i + 1} de ${todo.length}, posição ${n + 1} de ${of}. Pode usar outras telas.`; });
        if (!seen) break;
        MC.notes.file({ ...d, ...seen, few: 2 }); // the two worst of each game become exercises: more would bury the player
        MC.profile.bump("gamesReviewed");
        fresh++;
      }
      st.textContent = X.stop ? `Parado. ${MC.notes.times(fresh, "partida analisada", "partidas analisadas")} agora. Continue quando quiser: as prontas não se repetem.` : fresh ? "Raio-X pronto." : "As últimas partidas já estavam analisadas.";
    } catch (e) { st.textContent = why(e); }
    X.on = false;
    bar.hidden = true;
    $("r-xray").textContent = "Fazer o Raio-X";
    MC.notes.retire();
    renderXray(fresh > 0);
    MC.reviewPanels.goal(true); // new games count for the goal
    if (fresh) MC.effects.note($("r-xpop"), `Anotado no Caderno: os erros de ${MC.notes.times(fresh, "partida", "partidas")}. Ver o Caderno.`);
    renderHabits();
  }
  async function renderXray(animate = false) {
    const games = MC.profile.get().games.filter((g) => g.src === "lichess" || g.src === "chesscom").slice(0, 20), box = $("r-xout"), N = MC.notes;
    if (games.length < 3) { box.replaceChildren(); return; }
    await MC.library.load().catch(() => {});
    const x = N.xray(games), dl = el("dl", "figures"), row = (k, v) => { const d = el("div"); d.append(el("dt", "", k), el("dd", "", v)); dl.append(d); }, wdl = (g) => `${g.w} V, ${g.d} E, ${g.l} D`;
    row("Partidas", `${x.n}: ${wdl(x)}`);
    row("Precisão média", `${x.acc}%`);
    row("Erros por partida", x.bad.toFixed(1).replace(".", ","));
    x.colors.forEach((c) => row(c.k === "w" ? "De brancas" : "De pretas", `${wdl(c)}, ${c.acc}%`));
    x.modes.forEach((m) => row({ bullet: "Bullet", ultraBullet: "UltraBullet", blitz: "Blitz", rapid: "Rápida", classical: "Clássica", correspondence: "Por correspondência", daily: "Diária" }[m.k] || m.k, `${wdl(m)}, ${m.acc}%`));
    if (x.weak) row("Fase com mais erros", x.weak);
    if (x.convert.n) row("Esteve ganhando e venceu", `${x.convert.ok} de ${x.convert.n}`);
    if (x.resist.n) row("Esteve perdendo e não perdeu", `${x.resist.ok} de ${x.resist.n}`);
    if (x.fast !== null) row(`Erros jogados em menos de ${MC.FAST / 1000} s`, `${x.fast}%`);
    if (x.flags) row("Derrotas no tempo", x.flags);
    const tips = el("ul", "tips"), stage = x.stage !== null && MC.course.stages[x.stage];
    tips.append(...Object.entries(x.share).filter(([, n]) => n >= N.REPEAT).slice(0, 3).map(([t, n]) => el("li", "", `${N.KIND[t].name}: em ${n} de ${x.n} partidas. ${N.KIND[t].focus}`)));
    box.replaceChildren(dl, ...(tips.children.length ? [el("h3", "", "O que mais custa pontos"), tips] : []),
      ...(x.opens.length ? [el("h3", "", "Suas aberturas"), ...x.opens.slice(0, 4).map((o) => el("p", "note", `${o.k}: ${wdl(o)}, ${o.acc}%`))] : []),
      ...(stage ? [el("h3", "", "Matrícula"), el("p", "", `Pelos seus erros, comece pela ${stage.title}. O que já souber, resolva na prova.`), button("primary", "Ir para o Curso", () => MC.openStage(x.stage))] : []),
      button("", "Ver o Caderno do Magno", () => MC.goTo("caderno")));
    if (animate) MC.effects.cascade(box);
  }

  // ---------- a rival: only the openings of public games ----------
  // color = the rival's in these games, so the player studies the other side
  function lineRow(rival, color, o) {
    const wrap = el("div", "line-row"), b = button("item", "", () => (o.moves ? MC.openOpening(o.moves) : null)), t = el("span", "", o.name);
    b.disabled = !o.moves;
    t.append(el("small", "", `${MC.notes.times(o.n, "vez", "vezes")}, ${Math.round((100 * o.pts) / o.n)}% dos pontos para ele`));
    b.append(t);
    wrap.append(b);
    const line = { rival, name: o.name, color: color === "w" ? "b" : "w", moves: o.moves };
    if (!o.moves || !MC.reviewPlan.items(line).length) return wrap;
    const keep = button("", "", () => {
      if (!MC.reviewPlan.saveLine(line)) return;
      set(true);
      MC.effects.note($("r-lpop"), `Anotado no Caderno: a linha "${o.name}" contra ${rival}. Ver o Caderno.`);
    });
    const set = (kept) => { keep.textContent = kept ? "Guardada" : "Guardar para estudar"; keep.disabled = kept; };
    set(MC.reviewPlan.hasLine(line));
    wrap.append(keep);
    return wrap;
  }
  async function prepare() {
    const u = $("r-rival").value.trim(), box = $("r-lines");
    if (!u) { MC.fieldError($("r-rival"), "Digite o nome do rival."); return; }
    MC.fieldError($("r-rival"));
    $("r-lpop").hidden = true;
    box.replaceChildren(el("p", "note", "Buscando partidas…"));
    try {
      const all = (await fetchGames($("r-site").value, u, 50)).map((g) => open(g, u.toLowerCase())).filter((d) => !d.why);
      const rows = MC.notes.lines(all.map((d) => { const g = new Chess(); let name = "", moves = ""; d.verbose.slice(0, 16).forEach((m) => { g.move(m); const o = MC.openingFor(g.fen()); if (o) { name = o.name; moves = g.history().join(" "); } }); return { color: d.human, res: d.res, name, moves }; }));
      if (!all.length) throw fail("Nenhuma partida encerrada de xadrez comum foi encontrada.");
      box.replaceChildren(...rows.filter((r) => r.n).flatMap((r) => [el("h3", "", `De ${r.color === "w" ? "brancas" : "pretas"}, ${MC.notes.times(r.n, "partida", "partidas")}`), ...r.list.map((o) => lineRow(u, r.color, o))]),
        el("p", "note", "Toque em uma abertura para estudar no livro. \"Guardar para estudar\" leva a linha para o Caderno."));
      MC.effects.cascade(box, 60);
    } catch (e) { box.replaceChildren(el("p", "note", why(e))); }
  }

  // what repeats over the analysed games, from Partida and from here
  function renderHabits() {
    const r = MC.coach.report(MC.profile.get().games), box = $("r-habits"), li = (t) => Object.assign(document.createElement("li"), { textContent: t });
    const of = (x) => `${x.ok} de ${x.n}`, list = document.createElement("ul"), p = document.createElement("p");
    p.className = "note";
    box.replaceChildren(p);
    if (r.n < 3) { p.textContent = `Analise ${3 - r.n === 1 ? "mais uma partida" : `mais ${3 - r.n} partidas`} para ver o que se repete.`; return; }
    p.textContent = `Últimas ${r.n} partidas analisadas. Precisão média: ${r.acc}%.`;
    list.className = "tips";
    if (r.weak) list.append(li(`Fase com mais erros: ${r.weak}.`));
    if (r.tags[0]) list.append(li(`Erro mais comum: ${MC.coach.TAGS[r.tags[0][0]].toLowerCase()}, ${r.tags[0][1]} ${r.tags[0][1] === 1 ? "vez" : "vezes"}.`));
    if (r.convert.n) list.append(li(`Esteve ganhando e venceu: ${of(r.convert)}.`));
    if (r.resist.n) list.append(li(`Esteve perdendo e não perdeu: ${of(r.resist)}.`));
    if (r.punish.n) list.append(li(`O adversário errou e você aproveitou: ${of(r.punish)}.`));
    box.append(list);
  }

  // ---------- the four parts: #revisao/<tab> ----------
  const TABS = ["padroes", "partidas", "raiox", "rival"];
  let tab = "padroes";
  function showTab(name) {
    tab = name;
    $("r-tabs").querySelectorAll("a").forEach((a) => { const on = a.dataset.tab === tab; a.classList.toggle("on", on); if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    document.querySelectorAll("#tab-revisao .rpanel").forEach((p) => (p.hidden = p.dataset.panel !== tab));
    if (tab === "padroes") { MC.reviewPanels.patterns(true); renderHabits(); }
    if (tab === "partidas") drawList();
    if (tab === "raiox") { MC.reviewPanels.goal(true); renderXray(); }
  }

  MC.initReview = function () {
    const want = location.hash.split("/")[1];
    if (!MC._reviewInit) {
      MC._reviewInit = true;
      $("r-search").onclick = search;
      $("r-xray").onclick = xray;
      $("r-prepare").onclick = prepare;
      $("r-xpop").onclick = () => MC.goTo("caderno");
      $("r-lpop").onclick = () => MC.goTo("caderno");
      $("r-user").addEventListener("keydown", (e) => { if (e.key === "Enter") { MC.goTo("revisao/partidas"); search(); } });
    }
    showTab(TABS.includes(want) ? want : tab);
  };
})(window.MC);
