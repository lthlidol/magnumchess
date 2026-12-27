"use strict";
// Single shared Stockfish worker. window.MC.engine.analyze(fen, opts) resolves
// on bestmove. Sequential awaited calls run in order; a new call issued while
// one is running supersedes any *pending* (not yet started) request.
(function (MC) {
  const QUIET = 15000; // ms without a word from the worker, while someone waits, before the player is told
  let worker = null, ready = null, pending = null, current = null, timer = null;

  function init() {
    if (ready) return ready;
    ready = new Promise((resolve) => {
      worker = new Worker("vendor/stockfish/stockfish.js#" + new URL("vendor/stockfish/stockfish.wasm", location.href).href);
      worker.onmessage = (e) => { if (String(e.data).trim() === "uciok") resolve(); onMsg(e); };
      worker.onerror = broken;
      worker.postMessage("uci");
    });
    return ready;
  }

  // While it is down the question stays open: "Tentar de novo" asks it again, so no screen has to deal with a missing answer
  function setDown(down) {
    if (MC.engine.down === down) return;
    MC.engine.down = down;
    document.dispatchEvent(new CustomEvent("motor", { detail: down }));
  }
  function drop() { if (worker) worker.terminate(); worker = ready = null; clearTimeout(timer); }
  function broken() { drop(); if (current) setDown(true); } // with nobody waiting, the next question starts a new one
  function listen() { clearTimeout(timer); if (current) timer = setTimeout(() => setDown(true), QUIET); }

  function onMsg(e) {
    const line = String(e.data);
    setDown(false); // a slow start can still arrive
    listen();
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
      const job = current; current = null; clearTimeout(timer);
      const lines = Object.keys(job.lines).map(Number).sort((a, b) => a - b).map((i) => job.lines[i]);
      job.resolve({ bestmove: bm && bm !== "(none)" ? bm : null, lines, top: lines[0] || job.mated || null });
      pump();
    }
  }

  function pump() {
    if (current || !pending) return;
    current = pending;
    pending = null;
    run();
  }
  async function run() {
    const { req } = current;
    current.lines = {};
    listen();
    try { await init(); } catch (e) { return broken(); }
    worker.postMessage("setoption name MultiPV value " + (req.multipv || 1));
    // the option sticks between searches, so a weak bot game must not weaken later analysis
    worker.postMessage("setoption name Skill Level value " + (req.skill ?? 20));
    worker.postMessage("ucinewgame");
    worker.postMessage("position fen " + req.fen);
    // with both, it stops at what comes first
    worker.postMessage("go" + (req.depth || !req.movetime ? " depth " + (req.depth || 16) : "") + (req.movetime ? " movetime " + req.movetime : "") + (req.only ? " searchmoves " + req.only.join(" ") : ""));
  }

  MC.engine = {
    init, down: false,
    retry() { drop(); setDown(false); if (current) run(); },
    analyze(fen, opts) {
      opts = opts || {};
      return new Promise((resolve) => {
        if (pending) pending.resolve({ bestmove: null, lines: [], top: null, superseded: true });
        pending = { req: Object.assign({ fen }, opts), resolve };
        if (current) { try { worker.postMessage("stop"); } catch (e) {} }
        else pump();
      });
    },
  };
})(window.MC);
