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

  // one note: opts {type, vol, attack, dur, low (lowpass), wob (pitch wobble, in cents, like a worn tape), to (bus)}
  function note(midi, at, o) {
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = o.type || "sine";
    osc.frequency.value = hz(midi);
    if (o.wob) { osc.detune.setValueAtTime(-o.wob, at); osc.detune.linearRampToValueAtTime(o.wob, at + o.dur * .4); osc.detune.linearRampToValueAtTime(-o.wob, at + o.dur); }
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
  // Four grooves of the same family, in D minor: a short hook that comes back, a bass off the beat, and layers that enter and leave every
  // 4 bars, so that the loop is easy to remember and slow to tire. All composed here.
  // chords: notes over C3 = 48, root first
  const CHORDS = {
    // Partida: only what everyone can see on the board changes it (phase, check, pieces won or lost). The engine's opinion would be a hint
    calm: [[50, 57, 60, 64, 65], [46, 57, 58, 62, 65], [43, 58, 62, 65, 69], [45, 55, 61, 64, 67]],
    ahead: [[53, 57, 60, 64, 67], [48, 55, 60, 62, 64], [46, 57, 58, 62, 65], [48, 58, 60, 64, 67]],
    behind: [[50, 57, 60, 62, 65], [51, 55, 58, 62, 65], [43, 58, 62, 64, 69], [45, 55, 58, 61, 64]],
    check: [[45, 55, 58, 61, 64]],
    estudar: [[48, 55, 60, 62, 64], [53, 57, 60, 64, 67], [50, 57, 60, 64, 65], [43, 58, 62, 65, 69]],
    praticar: [[43, 58, 62, 65, 69], [48, 58, 62, 64, 69], [53, 57, 60, 64, 67], [50, 57, 60, 64, 65]],
    torre: [[50, 57, 62, 65], [50, 58, 62, 65], [51, 58, 63, 67], [45, 57, 61, 64]],
    torreCheck: [[44, 56, 59, 62, 65]],
  };
  // gain: measured so that every song is heard as loud as Praticar (BS.1770). 16 steps a bar. bass: distance from the root; hook: 4 bars of [step, note]
  const _ = null, SONGS = {
    // lazy and sly: the bass answers the hook
    jogar: { bpm: 84, gain: .95, swing: .3, bass: [0, _, _, 0, _, _, 7, _, 10, _, 12, _, _, 7, _, _],
      hook: [[[0, 69], [3, 72], [6, 69], [10, 67], [12, 65]], [[2, 67], [4, 69], [7, 65], [10, 62]], [[0, 69], [3, 72], [6, 74], [10, 72], [12, 69]], [[2, 67], [4, 65], [7, 67], [11, 64]]] },
    // half asleep, for reading: no drums and a hook of three notes
    estudar: { bpm: 66, gain: 2.1, swing: .2, bass: [0, _, _, _, _, _, 7, _, _, _, _, _, _, _, _, _],
      hook: [[[4, 72], [7, 69], [10, 67]], [], [[4, 72], [7, 69], [10, 74]], []] },
    // light feet: stabs off the beat
    praticar: { bpm: 98, gain: 1, swing: .24, bass: [0, _, 0, _, _, 12, _, _, 7, _, _, 10, _, 12, _, 7],
      hook: [[[2, 74], [3, 72], [6, 69], [8, 70]], [[2, 74], [3, 72], [6, 69], [8, 67]], [[2, 72], [3, 69], [6, 67], [8, 69], [11, 72]], [[4, 65], [6, 67], [8, 69]]] },
    // the climb: the same steps over and over, and a half tone of menace in the third bar
    torre: { bpm: 108, gain: 1, swing: 0, bass: [0, _, 0, 12, _, 0, _, 0, 0, _, 0, 12, _, 10, 7, _],
      hook: [[[0, 74], [3, 77], [6, 74], [8, 81], [11, 79], [14, 77]], [[0, 74], [3, 77], [6, 74], [8, 70], [11, 72]], [[0, 75], [3, 79], [6, 75], [8, 82], [11, 79], [14, 75]], [[0, 73], [4, 76], [8, 81], [12, 79]]] },
  };
  // mood {song, phase, check, lead: pieces ahead or behind, hurry, floor 0-7} + bar number -> what to play
  MC.jazz = function (mood, bar) {
    const song = mood.song || "jogar", s = SONGS[song], end = song === "jogar" && mood.phase === "final", early = song === "jogar" && mood.phase === "abertura";
    const kind = song === "jogar" ? (mood.check ? "check" : mood.lead >= 3 ? "ahead" : mood.lead <= -3 ? "behind" : "calm") : song === "torre" && mood.check ? "torreCheck" : song, list = CHORDS[kind];
    const [root, ...chord] = list[bar % list.length], part = (bar >> 2) % 4; // 0 groove, 1 hook, 2 hook and answer, 3 almost nothing: the ear rests
    const checked = kind === "check" || kind === "torreCheck";
    return {
      song, kind, chord, root, part, swing: s.swing, gain: s.gain * (end ? 1.45 : 1),
      bpm: s.bpm + (end ? -14 : 0) + (song === "torre" ? 4 * (mood.floor || 0) : 0) + (mood.hurry ? 14 : 0),
      bass: s.bass.map((d, i) => (d === null || (end && i % 8) ? null : root + d)),
      hook: checked || part === 0 || part === 3 ? [] : s.hook[bar % 4], // in check the tune stops: only the pulse stays
      drums: song !== "estudar" && !end && !(part === 3 && song !== "torre") && !(early && part === 0),
    };
  };
  let timer = null, moodOf = null, playing = "", bar = 0, when = 0, bus = null; // bus: the bar being written, at the volume of its song
  function kick(at) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(130, at);
    o.frequency.exponentialRampToValueAtTime(42, at + .11);
    g.gain.setValueAtTime(.24, at);
    g.gain.exponentialRampToValueAtTime(.0001, at + .16);
    o.connect(g).connect(bus);
    o.start(at);
    o.stop(at + .18);
  }
  // One bar, in steps of a sixteenth. Every song has the same instruments; what changes is how each one plays
  const PLAY = {
    jogar(p, t, n) {
      p.chord.forEach((m, i) => { n(m, 0, { vol: .042, dur: t(13), attack: .03 + i * .015, wob: 9 }); if (p.drums) n(m, t(10), { vol: .022, dur: t(3) }); });
      if (p.drums) { [0, 7, 10].forEach((i) => kick(when + t(i))); [4, 12].forEach((i) => brush(when + t(i), .1, .16, bus)); for (let i = 0; i < 16; i += 2) brush(when + t(i), i % 4 ? .035 : .018, .045, bus); brush(when + t(15), .02, .03, bus); }
      p.hook.forEach(([i, m]) => n(m, t(i), { type: "triangle", vol: .075, dur: t(3.4), attack: .012, low: 1900, wob: 14 }));
      if (p.part === 2) p.hook.forEach(([i, m]) => n(m + 12, t(i + 2), { vol: .014, dur: t(4) })); // an echo
    },
    estudar(p, t, n) {
      [0, 3, 6, 8, 11, 14].forEach((i, k) => n(p.chord[[0, 2, 1, 3, 2, 1][k]] + (p.part === 2 && k === 3 ? 12 : 0), t(i), { vol: .036, dur: t(7), attack: .03, wob: 7 }));
      p.hook.forEach(([i, m]) => n(m, t(i), { type: "triangle", vol: .035, dur: t(6), attack: .05, low: 1300, wob: 10 }));
    },
    praticar(p, t, n) {
      [2, 5, 10, 13].forEach((i, k) => p.chord.forEach((m) => n(m, t(i), { type: "triangle", vol: k % 2 ? .022 : .032, dur: t(1.5), low: 1500 })));
      if (p.drums) { [0, 6, 8].forEach((i) => kick(when + t(i))); [4, 12].forEach((i) => brush(when + t(i), .09, .11, bus)); for (let i = 0; i < 16; i++) brush(when + t(i), i % 4 === 2 ? .035 : .012, .03, bus); }
      p.hook.forEach(([i, m]) => n(m, t(i), { type: "square", vol: .026, dur: t(1.8), low: 1700, wob: 8 }));
    },
    torre(p, t, n) {
      p.chord.forEach((m) => n(m, 0, { type: "sawtooth", vol: .012, dur: t(16), attack: .08, low: 700, wob: 12 }));
      if (p.part) for (let i = 0; i < 16; i += 2) n(p.chord[[0, 1, 2, 3, 2, 1, 3, 2][i / 2] % p.chord.length] + 12, t(i), { type: "square", vol: .013, dur: t(1.2), low: 2200 });
      for (let i = 0; i < 16; i += 4) { kick(when + t(i)); if (p.part !== 3) brush(when + t(i + 2), .035, .05, bus); }
      if (p.part !== 3) [4, 12].forEach((i) => brush(when + t(i), .11, .13, bus));
      p.hook.forEach(([i, m]) => n(m, t(i), { type: "square", vol: .03, dur: t(2.6), low: 2100, wob: 10 }));
    },
  };
  function playBar() {
    const p = MC.jazz(moodOf(), bar);
    bus = ctx.createGain();
    bus.gain.value = p.gain;
    bus.connect(band);
    const step = 15 / p.bpm, n = (m, at, o) => note(m, when + at, { ...o, to: bus });
    const t = (i) => (i + (i % 2 === 1 ? p.swing : 0)) * step; // steps to seconds; the odd ones come late
    p.bass.forEach((m, i) => m && n(m - 12, t(i), { type: "triangle", vol: p.song === "estudar" ? .13 : .21, dur: step * (p.song === "torre" ? 1.6 : 2.6), attack: .008, low: 520 }));
    PLAY[p.song](p, t, n);
    when += step * 16;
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
    no: [[45, 40], .06, { type: "square", vol: .06, dur: .06, low: 900 }], // a move that is not allowed
    pick: [[69], 0, { type: "triangle", vol: .07, dur: .05 }],
    plan: [[57, 64], .05, { type: "triangle", vol: .09, dur: .08 }],
    unlock: [[57, 64, 69, 73, 76, 81, 85, 88], .07, { type: "square", vol: .055, dur: .45, low: 3200 }],
    low: [[88, 88], .16, { type: "square", vol: .05, dur: .08, low: 3000 }],
    step: [[64, 71], .06, { type: "triangle", vol: .1, dur: .12 }],
    promo: [[67, 72, 76, 79, 84], .06, { type: "square", vol: .05, dur: .16, low: 2800 }],
    threat: [[63, 62], .09, { type: "triangle", vol: .15, dur: .14, low: 1400 }],
    check: [[81, 76, 81], .08, { type: "square", vol: .06, dur: .12, low: 2600 }],
    mate: [[69, 65, 62, 57], .13, { type: "square", vol: .07, dur: .4, low: 1800 }],
    right: [[72, 76], .09, { type: "triangle", vol: .16, dur: .22 }],
    wrong: [[55, 52], .13, { type: "triangle", vol: .16, dur: .26, low: 900 }],
    win: [ // the jingles have two voices, and last two seconds
      [[72, 72, 72, 76, _, 74, 76, 79, _, _, 76, 79, 84], .13, { type: "square", vol: .055, dur: .24, low: 3000 }],
      [[48, _, 55, 48, _, 53, _, 55, _, _, 55, _, 48], .13, { type: "triangle", vol: .2, dur: .3 }]],
    level: [
      [[69, 73, 76, 81, _, 78, _, 76, _, 81, 85, 88], .13, { type: "square", vol: .05, dur: .22, low: 3200 }],
      [[45, _, 52, _, 50, _, 52, _, _, 45, _, 45], .13, { type: "triangle", vol: .2, dur: .28 }]],
    passed: [
      [[67, _, 67, 72, _, _, 71, 72, 74, 76, _, _, 79, _], .13, { type: "square", vol: .055, dur: .26, low: 2800 }],
      [[48, _, _, 52, _, _, 43, _, _, 48, _, _, 48, _], .13, { type: "triangle", vol: .2, dur: .34 }]],
    cursor: [[76], 0, { type: "square", vol: .022, dur: .04, low: 2400 }],
    ok: [[72, 79], .05, { type: "square", vol: .03, dur: .07, low: 2600 }],
    back: [[71, 64], .05, { type: "square", vol: .028, dur: .07, low: 2000 }],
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
    glint: [[93, 105, 100], .06, { type: "triangle", vol: .05, dur: .4 }],
    card: [[76, 83], .07, { type: "square", vol: .06, dur: .2, low: 3000 }],
    great: [[72, 76, 79, 84], .05, { type: "square", vol: .05, dur: .14, low: 3000 }], // brilhante, ótimo, melhor
    good: [[69, 76], .06, { type: "triangle", vol: .12, dur: .16 }], // excelente, bom
    slip: [[64, 58], .08, { type: "triangle", vol: .12, dur: .18, low: 900 }], // imprecisão, chance perdida
    miss: [[55, 50, 46], .1, { type: "square", vol: .07, dur: .2, low: 700 }], // erro
    blunder: [[36, 30], .14, { type: "sawtooth", vol: .2, dur: .5, low: 500 }], // capivarada: a peça cai
    note: [[81, 88], .07, { type: "triangle", vol: .1, dur: .18 }], // algo foi anotado
  };

  let played = 0; // when the last effect started
  let press = null; // what the shows play goes through here: many sounds at once, never too loud
  const S = {
    syllables,
    // for the shows of Magno (shows.js), which write their own sounds: a bus for each show. null = the player wants silence, or did not touch the page yet
    desk() {
      if (!set().voice || (navigator.userActivation && !navigator.userActivation.hasBeenActive) || !wake()) return null;
      if (!press) { press = ctx.createDynamicsCompressor(); press.threshold.value = -18; press.ratio.value = 16; press.attack.value = .001; press.connect(out); }
      return { ctx, noise, bus() { const g = ctx.createGain(); g.connect(press); return g; } };
    },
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
    // the music makes room for a recording played by js/screens/learn/listen.js
    duck(on) { if (band) band.gain.setTargetAtTime(on ? .25 : 1, ctx.currentTime, .3); },
    // a sound for each choice, as in the menus of old games. Only where the touch had no sound of its own
    keys() {
      const soon = (name) => { const before = played; setTimeout(() => { if (played === before) S.fx(name); }); };
      addEventListener("click", (e) => {
        const b = e.target.closest && e.target.closest("button, a[href], summary, input[type=checkbox]");
        if (b && !b.disabled) soon(b.matches("#mg-close, #li-close, #gu-close") ? "back" : b.matches(".primary, .title button") ? "ok" : "cursor");
      }, true);
      addEventListener("keydown", (e) => { if (e.key === "Escape") soon("back"); });
    },
    // `later`: seconds from now
    fx(name, later = 0) {
      if (!set().voice || (navigator.userActivation && !navigator.userActivation.hasBeenActive) || !wake()) return;
      const t = ctx.currentTime + .01 + later, tune = ([notes, gap, o]) => notes.forEach((m, i) => m && note(m, t + i * gap, o)), art = TUNES[name];
      played = performance.now();
      if (art) (Array.isArray(art[0][0]) ? art : [art]).forEach(tune);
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
