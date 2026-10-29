// Írógép hang Web Audio-val, fájl nélkül. Az AudioContext csak az első gépeléskor indul.
const KEY = "ductus-sound";
let ctx: AudioContext | null = null;

export function soundOn() {
  try { return localStorage.getItem(KEY) !== "0"; } catch { return true; }
}
export function setSound(on: boolean) {
  try { localStorage.setItem(KEY, on ? "1" : "0"); } catch {}
}

function ac() {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function noise(c: AudioContext, t: number, freq: number, dur: number, gain: number, q = 1.5) {
  const len = Math.ceil(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const src = c.createBufferSource();
  src.buffer = buf;
  const bp = c.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = freq;
  bp.Q.value = q;
  const g = c.createGain();
  g.gain.value = gain;
  src.connect(bp).connect(g).connect(c.destination);
  src.start(t);
}

function thunk(c: AudioContext, t: number, f0: number, f1: number, dur: number, gain: number) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = "sine";
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function bell(c: AudioContext, t: number) {
  for (const [f, gv] of [[2093, 0.12], [4186, 0.05]] as const) {
    const o = c.createOscillator(), g = c.createGain();
    o.type = "sine";
    o.frequency.value = f;
    g.gain.setValueAtTime(gv, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + 1.25);
  }
}

/** Egy billentyű hangja a lenyomott gomb szerint. */
export function playKey(key: string) {
  if (!soundOn()) return;
  try {
    const c = ac(), t = c.currentTime, j = 1 + (Math.random() - 0.5) * 0.3;
    if (key === "Enter") {
      bell(c, t);
      for (let i = 0; i < 6; i++) noise(c, t + 0.05 + i * 0.045, 2200 * j, 0.03, 0.18);
      thunk(c, t + 0.33, 140, 55, 0.09, 0.5);
    } else if (key === " ") {
      noise(c, t, 700 * j, 0.04, 0.35);
      thunk(c, t, 90, 50, 0.08, 0.45);
    } else if (key === "Backspace") {
      noise(c, t, 1800 * j, 0.03, 0.18);
    } else if (key.length === 1) {
      noise(c, t, 2600 * j, 0.035, 0.4);
      thunk(c, t, 150 * j, 60, 0.07, 0.4);
    }
  } catch {}
}
