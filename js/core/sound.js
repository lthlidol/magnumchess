"use strict";
// All sound is made here, with no audio files: Magno's murmur, short effects and the jazz of the Partida screen.
// Nothing plays before the player accepts sound and touches the page.
(function (MC) {
  const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
  const set = () => MC.profile.get().settings;
  let ctx = null, out = null, band = null, noise = null;

  function wake() {
    if (!window.AudioContext) return false;
    if (!ctx) {
      ctx = new AudioContext();
      out = ctx.createGain();
      band = ctx.createGain(); // the music, lowered while Magno speaks
      band.connect(out);
      out.connect(ctx.destination);
      const b = (noise = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate)), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    out.gain.value = (set().volume / 100) ** 2;
    if (ctx.state === "suspended" && !document.hidden) ctx.resume().catch(() => {});
    return true;
  }

  // one note: opts {type, vol, attack, dur, low (lowpass), to (bus)}
  function note(midi, at, o) {
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = o.type || "sine";
    osc.frequency.value = hz(midi);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(o.vol, at + (o.attack || .005));
    g.gain.exponentialRampToValueAtTime(.0001, at + o.dur);
    let end = osc.connect(g);
    if (o.low) { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = o.low; end = g.connect(f); }
    end.connect(o.to || out);
    osc.start(at);
    osc.stop(at + o.dur + .02);
  }
  function brush(at, vol, dur, to) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise;
    f.type = "highpass";
    f.frequency.value = 5000;
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(.0001, at + dur);
    s.connect(f).connect(g).connect(to || out);
    s.start(at, Math.random() * .2, dur + .02);
  }

  // ---------- Magno's voice: a low, slow murmur, one vowel per syllable ----------
  const VOWELS = { a: [700, 1150], e: [480, 1700], i: [300, 2050], o: [480, 850], u: [320, 750] };
  let talk = 0; // number of the current speech; a newer one silences the older
  // text -> [{v: vowel, at: seconds}] and the total length
  function syllables(text) {
    const list = [];
    let t = 0;
    for (const m of MC.plain(text).matchAll(/([aeiou])[aeiou]*|[.!?:]+|,/g)) {
      if (m[1]) { list.push({ v: m[1], at: t }); t += .17; } else t += m[0] === "," ? .16 : .34;
      if (list.length >= 36) break; // a long text is read by the eyes
    }
    return { list, end: t };
  }
  let voices = null;
  function murmur(text, done) {
    const { list, end } = syllables(text), start = ctx.currentTime + .05, id = ++talk, bus = ctx.createGain();
    murmur.bus = bus;
    bus.connect(out);
    list.forEach(({ v, at }, i) => {
      const t = start + at, osc = ctx.createOscillator(), left = list.length - i;
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(98 + 9 * Math.sin(i * 1.7) - (left < 4 ? 10 : 0), t); // sentences fall at the end
      osc.frequency.linearRampToValueAtTime(92 + 9 * Math.sin(i * 1.7) - (left < 4 ? 14 : 0), t + .15);
      VOWELS[v].forEach((f, k) => {
        const b = ctx.createBiquadFilter(), g = ctx.createGain();
        b.type = "bandpass";
        b.frequency.value = f;
        b.Q.value = 7;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(k ? .22 : .5, t + .04);
        g.gain.linearRampToValueAtTime(0, t + .16);
        osc.connect(b).connect(g).connect(bus);
      });
      osc.start(t);
      osc.stop(t + .18);
    });
    setTimeout(() => { if (talk === id) finish(done); }, (end + .1) * 1000);
  }
  function finish(done) { if (band) band.gain.setTargetAtTime(1, ctx.currentTime, .4); done(); }
  const ptVoice = () => (window.speechSynthesis ? speechSynthesis.getVoices().find((v) => /^pt/i.test(v.lang) && v.localService) : null); // local only: the text must not leave the device
  function read(text, done) {
    const u = new SpeechSynthesisUtterance(text), id = ++talk;
    u.voice = ptVoice();
    u.lang = u.voice.lang;
    u.rate = .85;
    u.pitch = .6;
    u.volume = (set().volume / 100);
    u.onend = u.onerror = () => { if (talk === id) finish(done); };
    speechSynthesis.speak(u);
  }

  // ---------- Jazz that follows the board ----------
  // Only what everyone can see on the board changes it (phase, check, pieces won or lost): the engine's opinion would be a hint.
  const CHORDS = { // notes over C3 = 48, root first
    calm: [[50, 60, 64, 65, 69], [43, 59, 64, 65, 69], [48, 59, 62, 64, 67], [45, 60, 64, 67, 71]],
    ahead: [[48, 59, 62, 64, 67], [52, 59, 62, 67, 71], [53, 60, 64, 67, 69], [43, 59, 64, 65, 69]],
    behind: [[50, 60, 62, 65, 68], [43, 59, 63, 65, 68], [48, 58, 62, 63, 67], [44, 60, 63, 67, 70]],
    check: [[47, 59, 62, 65, 68]],
  };
  // mood {phase, check, lead: pieces ahead or behind, hurry} + bar number -> what to play
  MC.jazz = function (mood, bar) {
    const kind = mood.check ? "check" : mood.lead >= 3 ? "ahead" : mood.lead <= -3 ? "behind" : "calm", list = CHORDS[kind];
    const [root, ...chord] = list[bar % list.length], next = list[(bar + 1) % list.length][0], end = mood.phase === "final";
    return {
      kind, chord, bpm: (end ? 70 : mood.phase === "abertura" ? 84 : 96) + (mood.hurry ? 14 : 0),
      bass: end ? [root, null, root + 7, null] : [root, root + 7, root + 12, next + (next > root ? -1 : 1)], // walks to the next chord
      drums: !end && mood.phase !== "abertura",
    };
  };
  let timer = null, moodOf = null, bar = 0, when = 0;
  function playBar() {
    const p = MC.jazz(moodOf(), bar), beat = 60 / p.bpm, swing = beat * .66;
    p.chord.forEach((m) => { // soft electric piano
      note(m, when, { vol: .05, dur: beat * 3, attack: .02, to: band });
      note(m + 12, when, { vol: .012, dur: beat * 1.2, to: band });
      if (p.drums) note(m, when + beat * 2 + swing, { vol: .03, dur: beat, to: band });
    });
    p.bass.forEach((m, i) => m && note(m - 12, when + i * beat, { type: "triangle", vol: .2, dur: beat * .95, attack: .01, low: 420, to: band }));
    if (p.drums) for (let i = 0; i < 4; i++) { brush(when + i * beat, i % 2 ? .05 : .02, i % 2 ? .18 : .08, band); if (i % 2) brush(when + i * beat + swing, .02, .06, band); }
    // a short phrase now and then, always from the notes of the chord
    if (Math.random() < .55) for (let i = 0; i < 3; i++) if (Math.random() < .7) note(p.chord[(Math.random() * 4) | 0] + 12, when + beat * (1 + i) + (i % 2 ? swing : 0), { type: "triangle", vol: .035, dur: beat * .9, attack: .01, low: 1800, to: band });
    when += beat * 4;
    bar++;
  }
  function tick() {
    if (document.hidden || ctx.state !== "running") return;
    if (when < ctx.currentTime) when = ctx.currentTime + .1;
    while (when < ctx.currentTime + 1.2) playBar(); // bars last 2.5 s: the change of mood is heard in the next one
  }

  const S = {
    syllables,
    canRead: () => !!ptVoice(),
    // done() runs when the voice ends, or at once when it is off
    say(text, done) {
      S.hush();
      if (!set().voice || !wake()) { done(); return; }
      band.gain.setTargetAtTime(.35, ctx.currentTime, .1);
      if (set().speech && ptVoice()) read(text, done); else murmur(text, done);
    },
    hush() {
      talk++;
      if (murmur.bus) { murmur.bus.disconnect(); murmur.bus = null; }
      if (window.speechSynthesis) speechSynthesis.cancel();
      if (band) band.gain.setTargetAtTime(1, ctx.currentTime, .4);
    },
    // name: move, take, right, wrong, win
    fx(name) {
      if (!set().voice || !wake()) return;
      const t = ctx.currentTime + .01, tune = (notes, gap, o) => notes.forEach((m, i) => note(m, t + i * gap, o));
      if (name === "move" || name === "take") { note(name === "take" ? 50 : 57, t, { type: "triangle", vol: .3, dur: .09, low: 900 }); brush(t, name === "take" ? .12 : .05, .05); }
      if (name === "right") tune([72, 76], .09, { type: "triangle", vol: .16, dur: .22 });
      if (name === "wrong") tune([55, 52], .13, { type: "triangle", vol: .16, dur: .26, low: 900 });
      if (name === "win") tune([60, 64, 67, 71, 74], .11, { type: "triangle", vol: .16, dur: .5 });
    },
    // the screen of the game says when there is music; `mood` is asked again at every bar
    music(mood) {
      moodOf = mood;
      const want = !!mood && set().music && wake();
      if (want && !timer) { when = 0; timer = setInterval(tick, 300); }
      if (!want && timer) {
        clearInterval(timer);
        timer = null;
        const old = band; // cuts what was already scheduled
        old.gain.setTargetAtTime(0, ctx.currentTime, .1);
        setTimeout(() => old.disconnect(), 600);
        band = ctx.createGain();
        band.connect(out);
      }
    },
    apply() { if (ctx) wake(); S.music(moodOf); if (!set().voice) S.hush(); },
  };
  // browsers only allow sound after a touch or a key
  ["pointerdown", "keydown"].forEach((e) => addEventListener(e, () => { if (set().voice || set().music) { wake(); S.music(moodOf); } }));
  document.addEventListener("visibilitychange", () => { if (!ctx) return; if (document.hidden) { S.hush(); ctx.suspend(); } else wake(); });
  MC.sound = S;
})(window.MC);
