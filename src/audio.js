// Tiny synthesized sound effects via WebAudio (no asset files needed).
let ctx = null;
let enabled = true;
export function setSound(on) { enabled = on; }

function ac() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function blip(freq, dur = 0.06, type = 'square', vol = 0.05, slide = 0) {
  if (!enabled) return;
  const c = ac();
  if (!c) return;
  const t = c.currentTime;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const sfx = {
  tap: () => blip(520 + Math.random() * 120, 0.05, 'square', 0.035),
  crit: () => { blip(880, 0.08, 'square', 0.05); setTimeout(() => blip(1320, 0.1, 'square', 0.04), 50); },
  buy: () => blip(660, 0.08, 'triangle', 0.07, 300),
  deny: () => blip(160, 0.12, 'sawtooth', 0.04, -40),
  golden: () => [784, 988, 1175, 1568].forEach((f, i) => setTimeout(() => blip(f, 0.09, 'triangle', 0.06), i * 60)),
  achievement: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => blip(f, 0.12, 'sine', 0.08), i * 90)),
  alarm: () => { blip(440, 0.15, 'sawtooth', 0.05); setTimeout(() => blip(330, 0.2, 'sawtooth', 0.05), 160); },
  job: () => blip(990, 0.12, 'sine', 0.07, 200),
  prestige: () => [262, 330, 392, 523, 659, 784, 1047].forEach((f, i) => setTimeout(() => blip(f, 0.18, 'triangle', 0.07), i * 80)),
};
