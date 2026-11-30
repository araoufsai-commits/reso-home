// Génère les sons de notification (WAV mono 16 bits) dans public/sounds
import { writeFileSync, mkdirSync } from 'node:fs';
const SR = 44100;
const out = new URL('../public/sounds/', import.meta.url);
mkdirSync(out, { recursive: true });

function wav(samples) {
  const n = samples.length, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(SR, 24);
  b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  let peak = 0; for (const s of samples) peak = Math.max(peak, Math.abs(s));
  const g = peak ? 0.8 / peak : 1;
  samples.forEach((s, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s * g)) * 32767), 44 + i * 2));
  return b;
}
const buf = sec => new Float64Array(Math.round(sec * SR));
// note « cloche » : partiels inharmoniques à décroissance exponentielle
function bell(a, t0, f, dur, parts = [[1, 1], [2.76, .35], [5.4, .15]], decay = 4) {
  const s = Math.round(t0 * SR);
  for (let i = 0; i < dur * SR && s + i < a.length; i++) {
    const t = i / SR, att = Math.min(1, t / 0.004);
    let v = 0; for (const [m, g] of parts) v += g * Math.sin(2 * Math.PI * f * m * t) * Math.exp(-decay * m * t);
    a[s + i] += v * att;
  }
}
function soft(a, t0, f, dur) {
  const s = Math.round(t0 * SR);
  for (let i = 0; i < dur * SR && s + i < a.length; i++) {
    const t = i / SR, env = Math.min(1, t / 0.03) * Math.exp(-3.2 * t);
    a[s + i] += env * (Math.sin(2 * Math.PI * f * t) + 0.25 * Math.sin(4 * Math.PI * f * t));
  }
}
const S = {
  carillon() { const a = buf(1.4); bell(a, 0, 1318.5, 1.4); bell(a, 0.18, 1046.5, 1.2); return a; },
  clochette() { const a = buf(1.0); bell(a, 0, 2093, 1, undefined, 6); bell(a, 0.12, 2637, .9, undefined, 6); return a; },
  harpe() { const a = buf(1.5); [523.3, 659.3, 784, 1046.5].forEach((f, i) => bell(a, i * 0.08, f, 1.2, [[1, 1], [2, .25], [3, .1]], 3)); return a; },
  goutte() {
    const a = buf(0.45);
    let ph = 0; for (let i = 0; i < a.length; i++) { const t = i / SR, f = 500 + 1400 * (t / 0.45) ** 0.5; ph += 2 * Math.PI * f / SR; a[i] = Math.sin(ph) * Math.min(1, t / 0.005) * Math.exp(-9 * t); }
    return a;
  },
  pop() {
    const a = buf(0.25);
    let ph = 0; for (let i = 0; i < a.length; i++) { const t = i / SR, f = 900 * Math.exp(-14 * t) + 300; ph += 2 * Math.PI * f / SR; a[i] = Math.sin(ph) * Math.exp(-22 * t); }
    return a;
  },
  maison() { const a = buf(1.4); soft(a, 0, 784, 1.2); soft(a, 0.12, 987.8, 1.2); soft(a, 0.24, 1174.7, 1.1); return a; },
};
for (const [k, f] of Object.entries(S)) { writeFileSync(new URL(k + '.wav', out), wav(f())); console.log('ok', k); }
