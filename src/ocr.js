// Lecture d'un ticket de caisse avec Tesseract (français), puis extraction des lignes et prix
let worker = null;
async function getWorker(onProgress) {
  if (worker) return worker;
  const { createWorker } = await import('tesseract.js');
  worker = await createWorker('fra', 1, { logger: m => m.status === 'recognizing text' && onProgress?.(m.progress) });
  return worker;
}

// réduit et passe l'image en niveaux de gris contrastés pour aider l'OCR
async function prepare(file) {
  const img = await createImageBitmap(file);
  const max = 1600, k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const x = c.getContext('2d'); x.drawImage(img, 0, 0, c.width, c.height);
  const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) { let g = .299 * p[i] + .587 * p[i + 1] + .114 * p[i + 2]; g = Math.max(0, Math.min(255, (g - 128) * 1.5 + 140)); p[i] = p[i + 1] = p[i + 2] = g; }
  x.putImageData(d, 0, 0);
  return c;
}

const SKIP = /(total|tva|t\.v\.a|ttc|ht\b|esp[eè]ces|carte|cb\b|rendu|monnaie|merci|ticket|caisse|sous.?total|remise|net a payer|net à payer|paiement|cash|change|nif|rc\b|art\.|tel|tél|date|heure)/i;
const PRICE = /(-?\d{1,3}(?:[ . ]\d{3})*(?:[.,]\d{2})|-?\d+(?:[.,]\d{2})?)\s*(?:da|dzd|€|eur)?\s*[a-z]?$/i;
const num = s => parseFloat(s.replace(/[  ]/g, '').replace(/\.(?=\d{3}\b)/g, '').replace(',', '.'));

export function parseReceipt(text) {
  const lines = text.split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const store = (lines.find(l => /[a-zà-ü]{3,}/i.test(l) && !PRICE.test(l)) || 'Ticket de caisse').slice(0, 40);
  let total = 0;
  const items = [];
  for (const l of lines) {
    const m = l.match(PRICE); if (!m) continue;
    const a = num(m[1]); if (!isFinite(a) || a <= 0 || a > 1e7) continue;
    let name = l.slice(0, m.index).replace(/[*#=_|:]+/g, ' ').trim();
    if (/total|net a payer|net à payer|a payer|à payer/i.test(l) && !/sous/i.test(l)) { total = Math.max(total, a); continue; }
    if (SKIP.test(l) || name.replace(/[^a-zà-ü]/gi, '').length < 2) continue;
    let q = '';
    const qm = name.match(/(\d+)\s*[xX*]\s*$/) || name.match(/^(\d+)\s*[xX*]\s+/);
    if (qm) { q = 'x' + qm[1]; name = name.replace(qm[0], ' ').trim(); }
    items.push({ n: name.slice(0, 40), q, a: Math.round(a) });
  }
  const sum = items.reduce((s, i) => s + i.a, 0);
  return { store, items, total: total || sum };
}

export async function readReceipt(file, onProgress) {
  const w = await getWorker(onProgress);
  const canvas = await prepare(file);
  const { data } = await w.recognize(canvas);
  return { ...parseReceipt(data.text), raw: data.text };
}
