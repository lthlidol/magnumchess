"use strict";
// "Ouvir": Magno reads a topic or a lesson aloud, from recordings made by tools/voz.py. It never starts by itself, and each
// recording is only fetched when it is asked for; the service worker keeps it for the next time, with or without internet.
(function (MC) {
  const RATES = [1, 1.25, 1.5, .75];
  const R = { box: null, list: [], i: 0, audio: null, turn: 0 }; // what is being read now; turn: an older download must not start
  let have = null, rate = 0; // have: key -> hash of the text that was recorded

  const known = () => (have = have || fetch("data/magno/aulas.json").then((r) => (r.ok ? r.json() : {})).catch(() => { have = null; return {}; }));
  const label = (box, text, icon) => box.firstChild.replaceChildren(MC.icon(icon), text);
  const mark = (on) => { const p = R.list[R.i]; if (!p) return; p[1].classList.toggle("reading", on); if (!on) return; const d = p[1].closest("details"); if (d) d.open = true; p[1].scrollIntoView({ block: "nearest", behavior: MC.motion.on() ? "smooth" : "auto" }); };
  const alone = (on) => { MC.sound.duck(on); MC.magno.talk(on); };

  function stop() {
    R.turn++;
    if (R.audio) { R.audio.pause(); URL.revokeObjectURL(R.audio.src); R.audio = null; alone(false); }
    if (R.box) { mark(false); label(R.box, "Ouvir", "sound"); R.box.classList.remove("playing"); R.box = null; }
  }
  async function read(i) {
    if (R.audio) { URL.revokeObjectURL(R.audio.src); R.audio = null; }
    mark(false);
    if (i >= R.list.length) return stop();
    R.i = i;
    const id = ++R.turn, box = R.box;
    try {
      const r = await fetch(`assets/audio/aulas/${R.list[i][0]}.mp3`);
      if (!r.ok) throw new Error("HTTP " + r.status);
      const blob = await r.blob();
      if (id !== R.turn) return;
      const a = (R.audio = new Audio(URL.createObjectURL(blob)));
      a.playbackRate = RATES[rate];
      a.volume = MC.profile.get().settings.volume / 100;
      a.onended = () => { if (id === R.turn) read(i + 1); };
      mark(true);
      await a.play();
      alone(true);
    } catch (e) {
      if (id !== R.turn) return;
      stop();
      label(box, "Sem conexão para ouvir. Tentar de novo", "alert");
    }
  }
  function toggle(box, parts) {
    if (R.box !== box) { stop(); MC.sound.hush(); R.box = box; R.list = parts; box.classList.add("playing"); label(box, "Pausar", "mute"); read(0); return; }
    if (!R.audio) return; // still arriving
    if (R.audio.paused) { R.audio.play(); label(box, "Pausar", "mute"); alone(true); }
    else { R.audio.pause(); label(box, "Continuar", "sound"); alone(false); }
  }

  MC.listen = {
    stop,
    // parts: [[key, element with the text]]. The buttons only appear when all of it was recorded
    async show(box, parts) {
      stop();
      box.hidden = true;
      const turn = (box.turn = (box.turn || 0) + 1), list = await known();
      if (turn !== box.turn || !parts.every(([k]) => list[k])) return;
      const b = document.createElement("button"), speed = document.createElement("button"), tell = () => { speed.textContent = `Velocidade ${String(RATES[rate]).replace(".", ",")}×`; };
      box.replaceChildren(b, speed);
      label(box, "Ouvir", "sound");
      b.onclick = () => toggle(box, parts);
      speed.onclick = () => { rate = (rate + 1) % RATES.length; if (R.audio) R.audio.playbackRate = RATES[rate]; tell(); };
      tell();
      box.hidden = false;
    },
  };
})(window.MC);
