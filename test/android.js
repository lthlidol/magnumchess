// node test/android.js <apk> — the app on a real Android (emulator or phone with debugging on). Needs the copy made by "tools/android.sh teste", adb and Node 22.
const assert = require("assert"), fs = require("fs"), { execFileSync } = require("child_process");
const APP = "io.github.lthlidol.magnumchess", apk = process.argv[2], pics = "build/telas";
const adb = (...a) => execFileSync("adb", a, { encoding: "utf8", maxBuffer: 1 << 26 }), sh = (c) => adb("shell", c).trim(), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, f, ms = 60000) => { for (const end = Date.now() + ms; ;) { try { const v = await f(); if (v) return v; } catch (e) { if (Date.now() > end) throw e; } assert(Date.now() < end, "não chegou: " + what); await sleep(500); } };
const shot = (n) => { fs.mkdirSync(pics, { recursive: true }); fs.writeFileSync(`${pics}/${n}.png`, execFileSync("adb", ["exec-out", "screencap", "-p"], { maxBuffer: 1 << 26 })); };
const front = () => /(?:ResumedActivity|mFocusedApp).*/.exec(sh("dumpsys activity activities"))?.[0] || "";

async function page() { // talks to the page inside the app
  const pid = await until("o processo", () => sh(`pidof ${APP}`));
  adb("forward", "tcp:9333", `localabstract:webview_devtools_remote_${pid}`);
  const t = await until("a página", async () => (await (await fetch("http://127.0.0.1:9333/json")).json()).find((x) => x.type === "page" && x.url.includes("androidplatform")));
  const ws = new WebSocket(t.webSocketDebuggerUrl), wait = {}, bad = [];
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) wait[m.id](m); else if (m.method === "Runtime.exceptionThrown") bad.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); };
  let n = 0;
  const call = (method, params = {}) => new Promise((r) => { wait[++n] = r; ws.send(JSON.stringify({ id: n, method, params })); });
  await call("Runtime.enable");
  const run = async (code) => { const { result: r } = await call("Runtime.evaluate", { expression: code, awaitPromise: true, returnByValue: true }); assert(!r.exceptionDetails, r.exceptionDetails?.exception?.description); return r.result.value; };
  await until("a tela", () => run("!!(window.MC && MC.update && document.querySelector('.section.on'))"));
  return { run, bad, close: () => ws.close() };
}
const start = () => sh(`am start -W -n ${APP}/.MainActivity`);

(async () => {
  // without internet since the first time it opens
  sh("svc wifi disable; svc data disable");
  adb("install", "-r", apk);
  start();
  let p = await page();
  const info = await p.run("({ v: MC.VERSION, app: MC.inApp, w: innerWidth, h: innerHeight, over: document.documentElement.scrollWidth - innerWidth, chrome: navigator.userAgent.match(/Chrome\\/(\\d+)/)[1] })");
  console.log(info);
  assert(info.app && info.over <= 0);
  await sleep(4000); shot("1-abertura");
  const missing = await p.run(`(async () => { const sums = ${/^const SUMS = (.*);$/m.exec(fs.readFileSync("sw.js", "utf8"))[1]}, out = []; for (const f in sums) { const r = await fetch(f); if (!r.ok) out.push(f); } return out; })()`);
  assert.deepEqual(missing, [], "arquivo fora do aplicativo");
  const best = await p.run("MC.engine.analyze('6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1', { depth: 8 }).then((r) => r.bestmove)");
  assert.equal(best, "a1a8", "o motor não achou o mate");

  // the back button goes one screen back, and never closes what is open
  await p.run("MC.profile.set('intro', { at: 1, exp: 'basico' }), MC.profile.bump('puzzlesSolved', 7), MC.goTo('inicio'), MC.goTo('puzzles'), MC.goTo('treino')");
  await sleep(1500); shot("2-partida");
  sh("input keyevent 4");
  await until("voltar uma tela", () => p.run("location.hash === '#puzzles'"), 8000).catch(async (e) => { console.error(await p.run("[location.hash, history.length, document.hasFocus()].join()")); throw e; });

  // the backup asks where to go; giving up is told
  await p.run("MC.goTo('configuracoes'); document.getElementById('bk-export').click()");
  await until("a tela de salvar do Android", () => !front().includes(APP), 20000);
  await sleep(1500); shot("3-salvar");
  sh("input keyevent 4");
  await until("o aviso", () => p.run("document.getElementById('bk-status').textContent === 'O backup não foi salvo.'"), 15000);

  // lying down: nothing is lost
  sh("settings put system accelerometer_rotation 0; settings put system user_rotation 1");
  await until("deitar", () => p.run("innerWidth > innerHeight"), 15000);
  assert.equal(await p.run("location.hash"), "#configuracoes");
  await p.run("MC.goTo('treino')"); await sleep(1500); shot("4-deitado");
  sh("settings put system user_rotation 0");

  // a game shared by another app opens in Análise, with the app open and closed; a text that is no game is told
  const share = (text) => sh(`am start -W -a android.intent.action.SEND -t text/plain -n ${APP}/.MainActivity --es android.intent.extra.TEXT '${text}'`);
  const moves = () => p.run("location.hash + ' ' + document.querySelectorAll('#a-sheet button').length");
  share("1. d4 d5 2. c4 e6 3. Nc3");
  await until("a partida compartilhada", async () => (await moves()) === "#analise 5", 15000);
  await sleep(1500); shot("5-partida-recebida");
  share("bom dia");
  await until("o aviso de que não é partida", () => p.run("document.getElementById('a-pgnIn').getAttribute('aria-invalid') === 'true'"), 15000);
  p.close(); sh(`am force-stop ${APP}`);
  share("1. e4 c5"); p = await page();
  await until("a partida com o aplicativo fechado", async () => (await moves()) === "#analise 2", 20000);
  // the system knows that the app opens a .pgn file
  assert(sh("cmd package query-activities --brief -a android.intent.action.VIEW -d content://x/partida.pgn -t application/x-chess-pgn").includes(APP), "fora da lista de quem abre .pgn");
  assert(sh("cmd package query-activities --brief -a android.intent.action.VIEW -d content://x/partida.pgn -t application/octet-stream").includes(APP), "arquivo .pgn sem tipo");

  // closed by the system and opened again; then another copy installed over it: the progress stays
  await sleep(6000); // Chromium writes localStorage a few seconds later
  assert.deepEqual(p.bad, [], "erro na página"); p.close();
  sh(`am force-stop ${APP}`); start(); p = await page();
  assert.equal(await p.run("MC.profile.get().stats.puzzlesSolved"), 7, "progresso perdido ao fechar"); p.close();
  adb("install", "-r", apk); start(); p = await page();
  assert.equal(await p.run("MC.profile.get().stats.puzzlesSolved"), 7, "progresso perdido ao atualizar");

  // with internet: the games of the two sites
  sh("svc wifi enable; svc data enable");
  for (const url of ["https://lichess.org/api/puzzle/next", "https://api.chess.com/pub/player/hikaru"]) console.log(url, await until("rede", () => p.run(`fetch('${url}').then((r) => r.status)`), 40000).catch((e) => "sem resposta: " + e.message));
  assert.deepEqual(p.bad, [], "erro na página");
  console.log("ok: o aplicativo abre, joga, volta, salva e guarda o progresso");
  process.exit();
})().catch((e) => { try { shot("falha"); console.error(front(), sh("dumpsys window | grep mCurrentFocus"), (sh("uiautomator dump /sdcard/t.xml >/dev/null; cat /sdcard/t.xml").match(/(?:text|content-desc)="[^"]+"/g) || []).slice(0, 25), adb("logcat", "-d", "-s", "AndroidRuntime", "ActivityTaskManager", "WindowManager")); } catch (x) {} console.error(e); process.exit(1); });
