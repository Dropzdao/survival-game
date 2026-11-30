// Ember Isle — audio.js
// All sound and music, synthesized live with WebAudio: no audio files, no
// network. Short blips for actions, and a slow generative melody over a
// soft wind bed that shifts from day to night.

export function createAudio() {
  let ctx = null;
  let master = null;
  let musicGain = null;
  let started = false;
  let melodyTimer = null;
  let windSource = null;

  const pentatonic = [0, 3, 5, 7, 10, 12, 15];
  const baseFreq = 220; // A3
  let step = 0;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      musicGain = ctx.createGain();
      musicGain.gain.value = 0.16;
      musicGain.connect(master);
      // Wind bed: looped filtered noise, quieter by day.
      const len = ctx.sampleRate * 3;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      windSource = ctx.createBufferSource();
      windSource.buffer = buf;
      windSource.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      const windGain = ctx.createGain();
      windGain.gain.value = 0.05;
      windSource.connect(filter);
      filter.connect(windGain);
      windGain.connect(master);
      windSource.start();
    } catch {
      return false;
    }
    return true;
  }

  function tone(freq, dur, type, vol, when = 0, slideTo = null) {
    if (!ctx) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  function noiseBurst(dur, vol, freq) {
    if (!ctx) return;
    const t = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(t);
  }

  function pluck() {
    if (!ctx) return;
    const scale = pentatonic[Math.floor(Math.random() * pentatonic.length)];
    const f = baseFreq * Math.pow(2, scale / 12);
    tone(f, 1.6, 'sine', 0.5);
    tone(f * 2, 0.9, 'triangle', 0.12);
    step++;
  }

  return {
    // Call from the first user gesture (start button / key press).
    start() {
      if (started) return;
      if (!ensure()) return;
      started = true;
      if (ctx.state === 'suspended') ctx.resume();
      melodyTimer = window.setInterval(pluck, 1400);
    },
    setNight(isNight) {
      if (musicGain) musicGain.gain.linearRampToValueAtTime(isNight ? 0.22 : 0.12, ctx.currentTime + 2);
    },
    chop() { noiseBurst(0.09, 0.5, 900); tone(140, 0.08, 'square', 0.18, 0, 70); },
    mine() { noiseBurst(0.06, 0.4, 2400); tone(320, 0.05, 'square', 0.12, 0, 180); },
    pick() { tone(660, 0.12, 'sine', 0.25, 0, 990); },
    hit() { noiseBurst(0.08, 0.5, 1400); tone(200, 0.1, 'sawtooth', 0.2, 0, 90); },
    bite() { tone(110, 0.25, 'sawtooth', 0.35, 0, 55); noiseBurst(0.15, 0.3, 500); },
    growl() { tone(70, 0.9, 'sawtooth', 0.22, 0, 48); },
    eat() { tone(520, 0.09, 'sine', 0.25); tone(700, 0.12, 'sine', 0.22, 0.09); },
    cook() { noiseBurst(0.3, 0.25, 3000); tone(880, 0.15, 'sine', 0.2, 0.05); },
    craft() { tone(523, 0.12, 'triangle', 0.3); tone(784, 0.18, 'triangle', 0.3, 0.1); },
    build() { noiseBurst(0.15, 0.4, 700); tone(330, 0.12, 'triangle', 0.25, 0.05); tone(494, 0.2, 'triangle', 0.25, 0.14); },
    hurt() { tone(160, 0.2, 'sawtooth', 0.3, 0, 80); },
    dawn() { tone(392, 0.3, 'sine', 0.25); tone(523, 0.4, 'sine', 0.25, 0.15); tone(659, 0.5, 'sine', 0.22, 0.3); },
    dusk() { tone(330, 0.35, 'sine', 0.25); tone(262, 0.5, 'sine', 0.22, 0.18); },
    thunder() { noiseBurst(1.4, 0.5, 140); },
    gameOver() { tone(392, 0.4, 'triangle', 0.3); tone(311, 0.5, 'triangle', 0.3, 0.35); tone(233, 0.9, 'triangle', 0.3, 0.7); },
  };
}
