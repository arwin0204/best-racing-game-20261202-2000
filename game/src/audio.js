// All sound is synthesized with WebAudio: no audio files, no network.
// An engine hum that follows speed, tyre noise while drifting, and
// beeps for the lights, the lap and the finish. Silent until the first
// key or click, as browsers require.
const MASTER_VOLUME = 0.5;

export function createAudio() {
  const audio = {
    ctx: null,
    master: null,
    engineOsc: null,
    engineOsc2: null,
    engineGain: null,
    skidGain: null,
    muted: false,
    unlocked: false,
  };

  function ensure() {
    if (audio.ctx) return true;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return false;
      audio.ctx = new Ctx();
      audio.master = audio.ctx.createGain();
      audio.master.gain.value = audio.muted ? 0 : MASTER_VOLUME;
      audio.master.connect(audio.ctx.destination);
      // Engine: two detuned saws through a low-pass filter.
      audio.engineOsc = audio.ctx.createOscillator();
      audio.engineOsc.type = 'sawtooth';
      audio.engineOsc2 = audio.ctx.createOscillator();
      audio.engineOsc2.type = 'square';
      const filter = audio.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      audio.engineGain = audio.ctx.createGain();
      audio.engineGain.gain.value = 0;
      audio.engineOsc.connect(filter);
      audio.engineOsc2.connect(filter);
      filter.connect(audio.engineGain);
      audio.engineGain.connect(audio.master);
      audio.engineOsc.start();
      audio.engineOsc2.start();
      // Skid: looped noise through a band-pass filter.
      const len = audio.ctx.sampleRate;
      const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = audio.ctx.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;
      const bp = audio.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1100;
      bp.Q.value = 0.8;
      audio.skidGain = audio.ctx.createGain();
      audio.skidGain.gain.value = 0;
      noise.connect(bp);
      bp.connect(audio.skidGain);
      audio.skidGain.connect(audio.master);
      noise.start();
      audio.unlocked = true;
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type, vol, when = 0) {
    if (!ensure() || audio.muted) return;
    const t0 = audio.ctx.currentTime + when;
    const osc = audio.ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const g = audio.ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(audio.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  return {
    /** Call from any key or click so the browser lets sound start. */
    unlock() {
      if (ensure() && audio.ctx.state === 'suspended') audio.ctx.resume();
    },
    /** Continuous engine + skid levels, called every frame while racing. */
    engine(speed01, throttle, drifting, racing) {
      if (!ensure()) return;
      const t = audio.ctx.currentTime;
      const target = racing ? 0.05 + 0.09 * speed01 + (throttle ? 0.02 : 0) : 0;
      audio.engineGain.gain.setTargetAtTime(audio.muted ? 0 : target, t, 0.08);
      const freq = 55 + speed01 * 165 + (throttle ? 12 : 0);
      audio.engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
      audio.engineOsc2.frequency.setTargetAtTime(freq * 1.5 + 3, t, 0.06);
      audio.skidGain.gain.setTargetAtTime(drifting && racing && !audio.muted ? 0.11 : 0, t, 0.05);
    },
    /** Countdown light beep; n is 1, 2 or 3. */
    beep(n) {
      tone(440 + n * 60, 0.14, 'sine', 0.22);
    },
    /** The green light: a higher, longer beep. */
    go() {
      tone(880, 0.35, 'sine', 0.26);
    },
    /** Crossing the line: two quick notes. */
    lap() {
      tone(660, 0.12, 'triangle', 0.22);
      tone(990, 0.22, 'triangle', 0.22, 0.11);
    },
    /** The chequered flag: a short rising fanfare. */
    finish() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, 'triangle', 0.24, i * 0.13));
    },
    toggleMute() {
      audio.muted = !audio.muted;
      if (audio.master) audio.master.gain.value = audio.muted ? 0 : MASTER_VOLUME;
      return audio.muted;
    },
    get mutedNow() {
      return audio.muted;
    },
  };
}
