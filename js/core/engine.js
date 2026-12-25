"use strict";
// Single shared Stockfish worker. window.MC.engine.analyze(fen, opts) resolves
// on bestmove. Sequential awaited calls run in order; a new call issued while
// one is running supersedes any *pending* (not yet started) request.
(function (MC) {
  let worker = null, ready = null, busy = false, pending = null, current = null;

  function init() {
    if (ready) return ready;
    const wasm = new URL("vendor/stockfish/stockfish.wasm", location.href).href;
    worker = new Worker("vendor/stockfish/stockfish.js#" + wasm);
    worker.onmessage = onMsg;
    ready = new Promise((resolve) => {
      const r = (e) => {
        if (String(e.data).trim() === "uciok") {
          worker.removeEventListener("message", r);
          resolve();
        }
      };
      worker.addEventListener("message", r);
      worker.postMessage("uci");
    });
    return ready;
  }

  function onMsg(e) {
    const line = String(e.data);
    if (!current) return;
    if (line.startsWith("info")) {
      // checkmated position: Stockfish reports "mate 0" with no pv
      if (/\bscore mate 0\b/.test(line)) current.mated = { mate: 0 };
      const pv = /\bpv ([a-h][1-8][a-h][1-8][qrbn]?)/.exec(line);
      if (!pv) return;
      const mpv = /\bmultipv (\d+)/.exec(line);
      const mate = /\bscore mate (-?\d+)/.exec(line);
      const cp = /\bscore cp (-?\d+)/.exec(line);
      current.lines[mpv ? +mpv[1] : 1] = {
        multipv: mpv ? +mpv[1] : 1,
        move: pv[1],
        mate: mate ? +mate[1] : undefined,
        cp: cp ? +cp[1] : undefined,
      };
    } else if (line.startsWith("bestmove")) {
      const bm = line.split(/\s+/)[1];
      const job = current; current = null; busy = false;
      const lines = Object.keys(job.lines).map(Number).sort((a, b) => a - b).map((i) => job.lines[i]);
      job.resolve({ bestmove: bm && bm !== "(none)" ? bm : null, lines, top: lines[0] || job.mated || null });
      pump();
    }
  }

  async function pump() {
    if (busy || !pending) return;
    const { req, resolve } = pending;
    pending = null;
    busy = true;
    await init();
    current = { lines: {}, resolve };
    worker.postMessage("setoption name MultiPV value " + (req.multipv || 1));
    // the option sticks between searches, so a weak bot game must not weaken later analysis
    worker.postMessage("setoption name Skill Level value " + (req.skill ?? 20));
    worker.postMessage("ucinewgame");
    worker.postMessage("position fen " + req.fen);
    worker.postMessage("go " + (req.movetime ? "movetime " + req.movetime : "depth " + (req.depth || 16)));
  }

  MC.engine = {
    init,
    analyze(fen, opts) {
      opts = opts || {};
      return new Promise((resolve) => {
        if (pending) pending.resolve({ bestmove: null, lines: [], top: null, superseded: true });
        pending = { req: Object.assign({ fen }, opts), resolve };
        if (busy) { try { worker.postMessage("stop"); } catch (e) {} }
        else pump();
      });
    },
  };
})(window.MC);
