// Every sound of the isle is made in code with the Web Audio API: short filtered bursts and quiet
// tones for digging, placing and falling blocks, a bright chime for a sky shard, and a small jingle or
// a falling tone on the end screens. Nothing is loaded, so the game stays one offline folder.
const MASTER_GAIN = 0.2;

export function createAudio() {
  let ctx = null;
  let master = null;
  let noise = null;
  let muted = false;

  function context() {
    if (ctx) return ctx;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : MASTER_GAIN;
    master.connect(ctx.destination);
    return ctx;
  }

  /** Create or resume the context, and return it only when sound is wanted. */
  function ready() {
    const c = context();
    if (!c) return null;
    if (c.state === 'suspended') c.resume().catch(() => {});
    return muted ? null : c;
  }

  /** Start audio inside the first click, as browser autoplay rules require. */
  function unlock() {
    const c = context();
    if (c && c.state === 'suspended') c.resume().catch(() => {});
  }

  function toggleMute() {
    muted = !muted;
    if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : MASTER_GAIN, ctx.currentTime, 0.02);
    return muted;
  }

  function tone(freq, duration, { type = 'sine', gain = 0.2, from = freq, delay = 0, attack = 0.005 } = {}) {
    const c = ready();
    if (!c) return;
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t0);
    if (from !== freq) osc.frequency.exponentialRampToValueAtTime(freq, t0 + duration);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(g).connect(master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.03);
  }

  function noiseBuffer(c) {
    if (!noise) {
      noise = c.createBuffer(1, Math.floor(c.sampleRate * 0.7), c.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    }
    return noise;
  }

  function noiseBurst(duration, gain, { cutoff = 900, cutoffEnd = cutoff, delay = 0, attack = 0.004 } = {}) {
    const c = ready();
    if (!c) return;
    const t0 = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = noiseBuffer(c);
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, t0);
    if (cutoffEnd !== cutoff) filter.frequency.exponentialRampToValueAtTime(cutoffEnd, t0 + duration);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    src.connect(filter).connect(g).connect(master);
    src.start(t0, Math.random() * 0.25);
    src.stop(t0 + duration + 0.03);
  }

  /** A short, dull thock for a block giving way. */
  function dig() {
    tone(150, 0.09, { type: 'triangle', gain: 0.5, from: 190 });
    noiseBurst(0.07, 0.16, { cutoff: 900, cutoffEnd: 240 });
  }

  /** A small bright click for setting a block down. */
  function place() {
    tone(1180, 0.045, { type: 'square', gain: 0.14, from: 1500 });
    noiseBurst(0.03, 0.08, { cutoff: 3200, cutoffEnd: 1400 });
  }

  /** Three rising bell tones when a sky shard comes free. */
  function shard() {
    tone(1046.5, 0.34, { type: 'sine', gain: 0.3 });
    tone(1568, 0.4, { type: 'sine', gain: 0.22, delay: 0.06 });
    tone(2093, 0.5, { type: 'sine', gain: 0.15, delay: 0.12 });
  }

  /** A low, dusty rumble for the isle losing part of itself. */
  function rumble() {
    noiseBurst(0.55, 0.32, { cutoff: 220, cutoffEnd: 90, attack: 0.02 });
    tone(70, 0.45, { type: 'sine', gain: 0.2, from: 95, attack: 0.01 });
  }

  /** A small rising jingle for the isle holding. */
  function win() {
    const notes = [[523.25, 0], [659.25, 0.1], [783.99, 0.2], [1046.5, 0.32]];
    for (const [freq, delay] of notes) tone(freq, delay === 0.32 ? 0.6 : 0.36, { type: 'triangle', gain: 0.22, delay });
  }

  /** A falling tone for the long drop into the void. */
  function lose() {
    tone(70, 0.9, { type: 'sine', gain: 0.28, from: 420, attack: 0.01 });
    tone(52, 1.0, { type: 'triangle', gain: 0.14, from: 220, attack: 0.01, delay: 0.05 });
  }

  return {
    get muted() {
      return muted;
    },
    unlock,
    toggleMute,
    dig,
    place,
    shard,
    rumble,
    win,
    lose,
  };
}
