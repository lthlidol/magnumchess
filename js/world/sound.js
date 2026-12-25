"use strict";
// Magno's voice (recorded tips, murmur for the rest), and effects and one song for each area, both made here with no audio files.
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

  // ---------- Music: one song for each area ----------
  // chords: notes over C3 = 48, root first
  const CHORDS = {
    // Partida: only what everyone can see on the board changes it (phase, check, pieces won or lost). The engine's opinion would be a hint
    calm: [[50, 60, 64, 65, 69], [43, 59, 64, 65, 69], [48, 59, 62, 64, 67], [45, 60, 64, 67, 71]],
    ahead: [[48, 59, 62, 64, 67], [52, 59, 62, 67, 71], [53, 60, 64, 67, 69], [43, 59, 64, 65, 69]],
    behind: [[50, 60, 62, 65, 68], [43, 59, 63, 65, 68], [48, 58, 62, 63, 67], [44, 60, 63, 67, 70]],
    check: [[47, 59, 62, 65, 68]],
    // Estudar: slow and open, made to be forgotten
    estudar: [[48, 60, 64, 67, 71], [45, 60, 64, 67, 71], [53, 60, 64, 65, 69], [52, 59, 62, 67, 71]],
    // Praticar: short and light, bossa pulse
    praticar: [[53, 60, 64, 67, 69], [50, 60, 65, 67, 69], [55, 59, 62, 65, 69], [48, 59, 62, 64, 67]],
    // Torre: minor and driving
    torre: [[45, 57, 60, 64, 69], [41, 57, 60, 65, 69], [43, 55, 59, 62, 67], [40, 56, 59, 64, 68]],
    torreCheck: [[44, 56, 59, 62, 65]],
  };
  // mood {song, phase, check, lead: pieces ahead or behind, hurry, floor 0-7} + bar number -> what to play
  MC.jazz = function (mood, bar) {
    const song = mood.song || "jogar", tower = song === "torre";
    const kind = song === "jogar" ? (mood.check ? "check" : mood.lead >= 3 ? "ahead" : mood.lead <= -3 ? "behind" : "calm") : tower && mood.check ? "torreCheck" : song, list = CHORDS[kind];
    const [root, ...chord] = list[bar % list.length], next = list[(bar + 1) % list.length][0], end = mood.phase === "final";
    const p = { song, kind, chord, root };
    if (tower) return { ...p, bpm: 116 + 5 * (mood.floor || 0) + (mood.hurry ? 14 : 0), bass: [root, root, root + 12, root, root, root + 7, root + 12, root + 7], drums: true };
    if (song === "estudar") return { ...p, bpm: 58, bass: [root, null, null, null], drums: false };
    if (song === "praticar") return { ...p, bpm: 88, bass: [root, null, root + 7, root + 7], drums: true };
    return {
      ...p, bpm: (end ? 70 : mood.phase === "abertura" ? 84 : 96) + (mood.hurry ? 14 : 0),
      bass: end ? [root, null, root + 7, null] : [root, root + 7, root + 12, next + (next > root ? -1 : 1)], // walks to the next chord
      drums: !end && mood.phase !== "abertura",
    };
  };
  let timer = null, moodOf = null, playing = "", bar = 0, when = 0;
  function kick(at) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(130, at);
    o.frequency.exponentialRampToValueAtTime(42, at + .11);
    g.gain.setValueAtTime(.24, at);
    g.gain.exponentialRampToValueAtTime(.0001, at + .16);
    o.connect(g).connect(band);
    o.start(at);
    o.stop(at + .18);
  }
  const maybe = (p) => Math.random() < p, any = (a) => a[(Math.random() * a.length) | 0];
  const PLAY = {
    jogar(p, beat, n) {
      const swing = beat * .66;
      p.chord.forEach((m) => { // soft electric piano
        n(m, 0, { vol: .05, dur: beat * 3, attack: .02 });
        n(m + 12, 0, { vol: .012, dur: beat * 1.2 });
        if (p.drums) n(m, beat * 2 + swing, { vol: .03, dur: beat });
      });
      p.bass.forEach((m, i) => m && n(m - 12, i * beat, { type: "triangle", vol: .2, dur: beat * .95, attack: .01, low: 420 }));
      if (p.drums) for (let i = 0; i < 4; i++) { brush(when + i * beat, i % 2 ? .05 : .02, i % 2 ? .18 : .08, band); if (i % 2) brush(when + i * beat + swing, .02, .06, band); }
      // a short phrase now and then, always from the notes of the chord
      if (maybe(.55)) for (let i = 0; i < 3; i++) if (maybe(.7)) n(any(p.chord) + 12, beat * (1 + i) + (i % 2 ? swing : 0), { type: "triangle", vol: .035, dur: beat * .9, attack: .01, low: 1800 });
    },
    estudar(p, beat, n) {
      p.chord.forEach((m, i) => n(m, i * .09, { vol: .04, dur: beat * 4.2, attack: .5 })); // rolled, like a slow hand
      n(p.root - 12, 0, { type: "triangle", vol: .12, dur: beat * 3.6, attack: .08, low: 300 });
      if (maybe(.45)) n(any(p.chord) + 12, beat * any([1, 2, 2.5, 3]), { vol: .03, dur: beat * 2, attack: .04 });
    },
    praticar(p, beat, n) {
      [0, 1.5, 2.5, 3].forEach((b, k) => p.chord.forEach((m, i) => i !== k && n(m, b * beat, { vol: .035, dur: beat * .5 })));
      p.bass.forEach((m, i) => m && n(m - 12, i * beat, { type: "triangle", vol: .16, dur: beat * .9, attack: .01, low: 420 }));
      for (let i = 0; i < 8; i++) brush(when + i * beat / 2, i % 2 ? .012 : .022, .04, band);
      if (maybe(.4)) [0, .5, 1].forEach((b) => n(any(p.chord) + 12, beat * (1 + b), { type: "triangle", vol: .03, dur: beat * .45, low: 2200 }));
    },
    torre(p, beat, n) {
      p.bass.forEach((m, i) => n(m - 12, i * beat / 2, { type: "sawtooth", vol: .08, dur: beat * .42, low: 480 }));
      for (let i = 0; i < 16; i++) n(p.chord[[0, 1, 2, 3, 2, 1, 3, 2][i % 8]] + (i > 11 ? 12 : 0), i * beat / 4, { type: "square", vol: .022, dur: beat * .22, low: 2600 });
      for (let i = 0; i < 4; i++) { kick(when + i * beat); brush(when + (i + .5) * beat, .03, .05, band); if (i % 2) brush(when + i * beat, .11, .14, band); }
      if (maybe(.5)) [0, .75, 1.5, 2, 3].forEach((b) => maybe(.75) && n(any(p.chord) + 12, b * beat, { type: "square", vol: .03, dur: beat * .5, low: 1900 }));
    },
  };
  function playBar() {
    const p = MC.jazz(moodOf(), bar), beat = 60 / p.bpm;
    PLAY[p.song](p, beat, (m, at, o) => note(m, when + at, { ...o, to: band }));
    when += beat * 4;
    bar++;
  }
  function tick() {
    if (document.hidden || ctx.state !== "running") return;
    if (when < ctx.currentTime) when = ctx.currentTime + .1;
    while (when < ctx.currentTime + 1.2) playBar(); // a change of mood is heard in the next bar
  }

  // ---------- Recorded lines of Magno, when they exist (made by tools/voz.py) ----------
  let takes = {}, tape = null;
  fetch("data/magno/vozes.json").then((r) => r.json()).then((t) => (takes = t)).catch(() => {});
  function playTake(file, text, done) {
    const id = ++talk;
    tape = new Audio(file);
    tape.volume = set().volume / 100;
    tape.onended = () => { if (talk === id) finish(done); };
    tape.onerror = () => { if (talk === id) murmur(text, done); };
    tape.play().catch(() => { if (talk === id) murmur(text, done); });
  }

  // short melodies: [notes, seconds between them, voice]; the effects made of noise are in fx()
  const TUNES = {
    pick: [[69], 0, { type: "triangle", vol: .07, dur: .05 }],
    step: [[64, 71], .06, { type: "triangle", vol: .1, dur: .12 }],
    promo: [[67, 72, 76, 79, 84], .06, { type: "square", vol: .05, dur: .16, low: 2800 }],
    threat: [[63, 62], .09, { type: "triangle", vol: .15, dur: .14, low: 1400 }],
    check: [[81, 76, 81], .08, { type: "square", vol: .06, dur: .12, low: 2600 }],
    mate: [[69, 65, 62, 57], .13, { type: "square", vol: .07, dur: .4, low: 1800 }],
    right: [[72, 76], .09, { type: "triangle", vol: .16, dur: .22 }],
    wrong: [[55, 52], .13, { type: "triangle", vol: .16, dur: .26, low: 900 }],
    win: [[60, 64, 67, 71, 74], .11, { type: "triangle", vol: .16, dur: .5 }],
    draw: [[62, 62, 57], .17, { type: "triangle", vol: .14, dur: .32 }],
    lose: [[60, 57, 53, 48], .2, { type: "triangle", vol: .15, dur: .5, low: 1200 }],
    begin: [[57, 64, 69], .1, { type: "triangle", vol: .13, dur: .3 }],
    done: [[64, 69, 73, 76], .09, { type: "triangle", vol: .15, dur: .4 }],
    stage: [[45, 52, 57, 64], .12, { type: "square", vol: .06, dur: .4, low: 2000 }],
    stageEnd: [[57, 61, 64, 69, 64, 69, 73, 76], .12, { type: "square", vol: .06, dur: .4, low: 2600 }],
    magnoIn: [[57, 62], .07, { type: "triangle", vol: .07, dur: .14 }],
    magnoOut: [[62, 57], .07, { type: "triangle", vol: .06, dur: .12 }],
    combo: [[69, 72, 76, 81], .05, { type: "square", vol: .06, dur: .12, low: 3000 }],
    fall: [[57, 53, 50, 45, 41], .16, { type: "sawtooth", vol: .1, dur: .4, low: 700 }],
    climb: [[45, 52, 57, 60, 64, 69], .08, { type: "square", vol: .07, dur: .16, low: 2400 }],
    card: [[76, 83], .07, { type: "square", vol: .06, dur: .2, low: 3000 }],
  };

  const S = {
    syllables,
    canRead: () => !!ptVoice(),
    // done() runs when the voice ends, or at once when it is off
    say(text, done) {
      S.hush();
      if (!set().voice || !wake()) { done(); return; }
      band.gain.setTargetAtTime(.35, ctx.currentTime, .1);
      if (takes[text]) playTake(takes[text], text, done); else if (set().speech && ptVoice()) read(text, done); else murmur(text, done);
    },
    hush() {
      talk++;
      if (murmur.bus) { murmur.bus.disconnect(); murmur.bus = null; }
      if (tape) { tape.pause(); tape = null; }
      if (window.speechSynthesis) speechSynthesis.cancel();
      if (band) band.gain.setTargetAtTime(1, ctx.currentTime, .4);
    },
    // `later`: seconds from now
    fx(name, later = 0) {
      if (!set().voice || (navigator.userActivation && !navigator.userActivation.hasBeenActive) || !wake()) return;
      const t = ctx.currentTime + .01 + later, tune = ([notes, gap, o]) => notes.forEach((m, i) => note(m, t + i * gap, o));
      if (TUNES[name]) tune(TUNES[name]);
      if (name === "move" || name === "take" || name === "castle") { note(name === "take" ? 50 : 57, t, { type: "triangle", vol: .3, dur: .09, low: 900 }); brush(t, name === "take" ? .12 : .05, .05); }
      if (name === "take") { note(38, t, { type: "square", vol: .12, dur: .12, low: 500 }); [74, 69, 65].forEach((m, i) => note(m, t + .03 + i * .035, { type: "square", vol: .035, dur: .06, low: 2600 })); } // the piece breaks
      if (name === "castle") note(52, t + .12, { type: "triangle", vol: .3, dur: .1, low: 900 });
      if (name === "mate") { note(29, t, { type: "sawtooth", vol: .2, dur: .8, low: 420 }); brush(t + .5, .25, .3); note(33, t + .5, { type: "square", vol: .16, dur: .2, low: 500 }); } // and the king hits the floor
      if (name === "stage" || name === "stageEnd") { note(33, t, { type: "sawtooth", vol: .14, dur: .9, low: 500 }); brush(t, .18, .3); }
      if (name === "magnoIn" || name === "magnoOut") note(name === "magnoIn" ? 38 : 33, t, { type: "triangle", vol: .22, dur: .16, low: 600 }); // stone on stone
      if (name === "fight") { [38, 45, 50, 57].forEach((m) => note(m, t, { type: "sawtooth", vol: .1, dur: 1.4, low: 700 })); brush(t, .25, .5); } // a gong
      if (name === "hit") { note(34, t, { type: "square", vol: .22, dur: .14, low: 500 }); brush(t, .28, .09); }
      if (name === "ko") { note(29, t, { type: "sawtooth", vol: .25, dur: .9, low: 420 }); brush(t, .35, .45); [57, 64, 69, 76, 81].forEach((m, i) => note(m, t + .45 + i * .09, { type: "square", vol: .07, dur: .5, low: 2600 })); }
    },
    // `mood` is asked again at every bar; `song` names the music, and another one starts at once
    music(mood, song = mood ? playing : "") {
      if (timer && song !== playing) { const m = moodOf; moodOf = null; S.music(null, playing); moodOf = m; }
      if (song !== playing) bar = 0;
      moodOf = mood;
      playing = song;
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
