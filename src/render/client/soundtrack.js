/* soundtrack.js: an original backing track for the recap. The score is composed from the person's own card timings
   (a hit lands on every card change) and a seed from their counts, then synthesised in the page with Web Audio.
   No samples, no recordings and no network: the music is this file, under this repository's licence, so a video
   people post carries no third-party rights. */
const Soundtrack = (() => {
  const SR = 48000;

  /** FNV-1a: a stable 32-bit seed from any string. */
  function hash(str) {
    let x = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) { x ^= str.charCodeAt(i); x = Math.imul(x, 0x01000193) >>> 0; }
    return x >>> 0;
  }
  /** mulberry32: a small deterministic PRNG, so the same recap always gets the same song. */
  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // Roots as MIDI notes (A2 to E3) and pop progressions as semitone offsets from the root, with chord quality.
  const ROOTS = [45, 46, 47, 48, 49, 50, 51, 52];
  const PROGS = [
    [[0, "M"], [7, "M"], [9, "m"], [5, "M"]],
    [[9, "m"], [5, "M"], [0, "M"], [7, "M"]],
    [[0, "M"], [9, "m"], [5, "M"], [7, "M"]],
    [[0, "M"], [5, "M"], [9, "m"], [7, "M"]],
  ];
  const ARPS = [[0, 1, 2, 3], [0, 2, 1, 3], [0, 1, 2, 1], [3, 2, 1, 0]];
  const triad = (root, q) => [root, root + (q === "m" ? 3 : 4), root + 7];

  /**
   * The whole song as plain note events, no audio involved (so it can be tested without a browser).
   * cuts: seconds at which each card after the first starts. total: length in seconds. seed: from hash().
   * Returns { bpm, root, prog, notes: [{ p: part, t, d, m: midi, v: velocity }], total }.
   */
  function score(cuts, total, seed) {
    const r = rng(seed);
    const bpm = 100 + 2 * Math.floor(r() * 12);
    const root = ROOTS[Math.floor(r() * ROOTS.length)];
    const prog = PROGS[Math.floor(r() * PROGS.length)];
    const arp = ARPS[Math.floor(r() * ARPS.length)];
    const beat = 60 / bpm, bar = beat * 4, s16 = beat / 4;
    const notes = [];
    const add = (p, t, d, m, v) => { if (t >= 0 && t < total) notes.push({ p, t: +t.toFixed(4), d: +Math.min(d, total - t).toFixed(4), m, v }); };
    // Drums come in after the first bar and drop out for the last one, so it opens and closes on the chords.
    const drumsFrom = Math.min(bar, total / 4), drumsTo = Math.max(drumsFrom, total - bar);
    const bars = Math.ceil(total / bar);
    for (let b = 0; b < bars; b++) {
      const t0 = b * bar;
      const [off, q] = prog[b % prog.length];
      const chord = triad(root + off, q);
      add("pad", t0, bar, chord[0] + 12, 0.5); add("pad", t0, bar, chord[1] + 12, 0.45); add("pad", t0, bar, chord[2] + 12, 0.45);
      for (let e = 0; e < 8; e++) add("bass", t0 + e * beat / 2, beat / 2 * 0.9, root + off - 12 + (e % 4 === 3 ? 12 : 0), e % 2 ? 0.7 : 0.9);
      const tones = [...chord, chord[0] + 12].map((n) => n + 24);
      for (let s = 0; s < 16; s++) add("arp", t0 + s * s16, s16 * 0.9, tones[arp[s % 4]] + (s >= 8 && b % 2 ? 12 : 0), s % 4 === 0 ? 0.9 : 0.6);
      for (let k = 0; k < 4; k++) {
        const t = t0 + k * beat;
        if (t < drumsFrom || t >= drumsTo) continue;
        add("kick", t, 0.4, 0, 1);
        if (k % 2) add("snare", t, 0.25, 0, 0.8);
        add("hat", t + beat / 2, 0.06, 0, 0.5);
        if (r() < 0.35) add("hat", t + beat * 0.75, 0.05, 0, 0.3);
      }
    }
    // Every card change gets a lift into it and a crash on it, so the cuts feel cut to the music.
    for (const c of cuts) {
      if (c <= 0.2 || c >= total - 0.2) continue;
      add("riser", Math.max(0, c - beat * 2), Math.min(beat * 2, c), 0, 0.6);
      add("crash", c, 1.6, 0, 0.7);
      add("kick", c, 0.4, 0, 1);
    }
    add("pad", Math.max(0, total - bar), bar, root + 24, 0.4);
    notes.sort((a, b) => a.t - b.t || (a.p < b.p ? -1 : 1));
    return { bpm, root, prog: prog.map(([o, q]) => `${o}${q}`), notes, total };
  }

  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

  /** Synthesise a score to a stereo AudioBuffer. Browser only (OfflineAudioContext). */
  async function render(sc) {
    const len = Math.max(1, Math.ceil(sc.total * SR));
    const ctx = new OfflineAudioContext(2, len, SR);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0, 0);
    master.gain.linearRampToValueAtTime(0.8, Math.min(0.3, sc.total / 4));
    master.gain.setValueAtTime(0.8, Math.max(0.3, sc.total - 1.5));
    master.gain.linearRampToValueAtTime(0, sc.total);
    master.connect(comp); comp.connect(ctx.destination);
    // A short feedback delay gives the arp some space without a reverb impulse.
    const delay = ctx.createDelay(1), fb = ctx.createGain(), wet = ctx.createGain();
    delay.delayTime.value = (60 / sc.bpm) * 0.75; fb.gain.value = 0.3; wet.gain.value = 0.25;
    delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(master);
    const noise = ctx.createBuffer(1, SR, SR);
    { const d = noise.getChannelData(0), r = rng(7); for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1; }
    const pan = (x) => { const p = ctx.createStereoPanner(); p.pan.value = x; p.connect(master); return p; };
    const out = { pad: pan(0), bass: pan(0), arp: pan(0.2), drums: pan(0), hat: pan(-0.25), fx: pan(0) };
    out.arp.connect(delay);
    const env = (g, t, d, peak, a = 0.005, rel = 0.05) => {
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a);
      g.gain.setValueAtTime(peak, Math.max(t + a, t + d - rel)); g.gain.linearRampToValueAtTime(0, t + d);
    };
    const noiseSrc = (t, d) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.start(t, 0); s.stop(t + d + 0.05); return s; };
    for (const n of sc.notes) {
      const { t, d, v } = n;
      if (n.p === "pad") {
        const g = ctx.createGain(), f = ctx.createBiquadFilter();
        f.type = "lowpass"; f.frequency.value = 1400; f.Q.value = 0.5;
        env(g, t, d, 0.05 * v, Math.min(0.4, d / 3), Math.min(0.5, d / 3));
        for (const det of [-7, 7]) { const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = hz(n.m); o.detune.value = det; o.connect(f); o.start(t); o.stop(t + d + 0.05); }
        f.connect(g); g.connect(out.pad);
      } else if (n.p === "bass") {
        const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
        o.type = "sawtooth"; o.frequency.value = hz(n.m);
        f.type = "lowpass"; f.Q.value = 6; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(180, t + d);
        env(g, t, d, 0.22 * v, 0.004, 0.03);
        o.connect(f); f.connect(g); g.connect(out.bass); o.start(t); o.stop(t + d + 0.02);
      } else if (n.p === "arp") {
        const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
        o.type = "square"; o.frequency.value = hz(n.m);
        f.type = "lowpass"; f.frequency.setValueAtTime(3200, t); f.frequency.exponentialRampToValueAtTime(600, t + d);
        g.gain.setValueAtTime(0.045 * v, t); g.gain.exponentialRampToValueAtTime(0.0005, t + d);
        o.connect(f); f.connect(g); g.connect(out.arp); o.start(t); o.stop(t + d + 0.02);
      } else if (n.p === "kick") {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
        g.gain.setValueAtTime(0.9 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
        o.connect(g); g.connect(out.drums); o.start(t); o.stop(t + d + 0.02);
      } else if (n.p === "snare" || n.p === "hat") {
        const s = noiseSrc(t, d), g = ctx.createGain(), f = ctx.createBiquadFilter();
        f.type = n.p === "hat" ? "highpass" : "bandpass"; f.frequency.value = n.p === "hat" ? 7000 : 1800; f.Q.value = n.p === "hat" ? 0.7 : 0.9;
        g.gain.setValueAtTime((n.p === "hat" ? 0.18 : 0.45) * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
        s.connect(f); f.connect(g); g.connect(n.p === "hat" ? out.hat : out.drums);
      } else if (n.p === "riser") {
        const s = noiseSrc(t, d), g = ctx.createGain(), f = ctx.createBiquadFilter();
        f.type = "bandpass"; f.Q.value = 2; f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(6000, t + d);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12 * v, t + d); g.gain.linearRampToValueAtTime(0, t + d + 0.02);
        s.connect(f); f.connect(g); g.connect(out.fx);
      } else if (n.p === "crash") {
        const s = noiseSrc(t, d), g = ctx.createGain(), f = ctx.createBiquadFilter();
        f.type = "highpass"; f.frequency.value = 3500;
        g.gain.setValueAtTime(0.14 * v, t); g.gain.setTargetAtTime(0, t + 0.02, d / 6);
        s.connect(f); f.connect(g); g.connect(out.fx);
      }
    }
    return await ctx.startRendering();
  }

  /** One rendered track per (seed, timings), kept so play, preview and export share it. */
  const cache = new Map();
  function track(durationsMs, seed) {
    const key = seed + ":" + durationsMs.join(",");
    if (!cache.has(key)) {
      const cuts = []; let acc = 0;
      for (const ms of durationsMs) { cuts.push(acc / 1000); acc += ms; }
      const p = render(score(cuts, acc / 1000, seed));
      p.catch(() => cache.delete(key));
      if (cache.size > 6) cache.delete(cache.keys().next().value);
      cache.set(key, p);
    }
    return cache.get(key);
  }

  /** Live playback that follows a card player: call sync(playing, seconds) whenever it moves; small drift is left alone. */
  function follower() {
    let ctx = null, src = null, startedAt = 0, buf = null, want = null;
    const stop = () => { if (src) { try { src.stop(); } catch (err) { console.warn("soundtrack stop", err); } src.disconnect(); src = null; } };
    return {
      setTrack(b) { if (b !== buf) { stop(); buf = b; if (want) this.sync(want.playing, want.at); } },
      sync(playing, at) {
        want = { playing, at };
        if (!playing || !buf) { stop(); return; }
        ctx ??= new AudioContext({ sampleRate: SR });
        if (ctx.state === "suspended") ctx.resume().catch((err) => console.warn("soundtrack resume", err));
        if (src && Math.abs(ctx.currentTime - startedAt - at) < 0.15) return;
        stop();
        if (at >= buf.duration) return;
        src = ctx.createBufferSource(); src.buffer = buf; src.connect(ctx.destination);
        src.start(0, Math.max(0, at)); startedAt = ctx.currentTime - Math.max(0, at);
      },
      stop() { want = null; stop(); },
    };
  }

  const available = () => typeof OfflineAudioContext !== "undefined" && typeof AudioContext !== "undefined";
  return { score, render, track, follower, hash, available, SR };
})();
