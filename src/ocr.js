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

// nombres d'une ligne : « 1 234,50 », « 120.00 », « 2 », « 1,250 »
const NUMS = /\d{1,3}(?:[  .]\d{3})+(?:[.,]\d{1,3})?|\d+(?:[.,]\d{1,3})?/g;
// « 2 x 120,00 », « 2X120 », « 1,250 kg x 180 », « 3 * 45,00 »
const QTY = /(\d+(?:[.,]\d{1,3})?)\s*(kg|g|l)?\s*[xX×*]\s*(\d{1,3}(?:[ .]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)/i;
const round2 = n => Math.round(n * 100) / 100;

// Une ligne de ticket → {n, pu, q, a} (nom, prix unitaire, quantité, total)
export function parseReceipt(text) {
  const lines = text.split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const store = (lines.find(l => /[a-zà-ü]{3,}/i.test(l) && !PRICE.test(l)) || 'Ticket de caisse').slice(0, 40);
  let total = 0;
  const items = [];
  let pendingQty = null; // ligne « 2 x 120,00 » sans nom : s'applique à l'article voisin
  let pendingName = ''; // ligne avec un nom mais sans prix (le prix est sur la ligne suivante)
  for (const l of lines) {
    const letters = l.replace(/[^a-zà-ü]/gi, '').length;
    const m = l.match(PRICE);
    if (/total|net a payer|net à payer|a payer|à payer/i.test(l) && !/sous/i.test(l)) { if (m) total = Math.max(total, num(m[1])); continue; }
    if (SKIP.test(l)) continue;
    const qm = l.match(QTY);
    // ligne de quantité seule (sans nom de produit)
    const bare = l.replace(/\b(kg|g|l|x|da)\b|[xX×]/gi, '').replace(/[^a-zà-ü]/gi, '').length;
    if (qm && bare <= 1) {
      const q = num(qm[1]), pu = num(qm[3]);
      const nums = (l.slice(qm.index + qm[0].length).match(NUMS) || []).map(num);
      const a = nums.length ? nums[nums.length - 1] : q * pu;
      const last = items[items.length - 1];
      if (pendingName) { items.push({ n: pendingName.slice(0, 40), pu: round2(pu), q: round2(q), unit: qm[2] || '', a: round2(a) }); pendingName = ''; }
      else if (last && last.q === 1 && Math.abs(last.a - a) < 1) { Object.assign(last, { q, pu, a, unit: qm[2] || '' }); }
      else pendingQty = { q, pu, a, unit: qm[2] || '' };
      continue;
    }
    if (!m && letters >= 3 && !/\d{2}[\/.-]\d{2}/.test(l)) { pendingName = l.replace(/[*#=_|:]+/g, ' ').trim(); continue; }
    pendingName = '';
    if (!m || letters < 2) continue;
    const a = num(m[1]); if (!isFinite(a) || a <= 0 || a > 1e7) continue;
    let name = l.slice(0, m.index), q = 1, pu = a, unit = '';
    if (qm && qm.index < m.index) {
      q = num(qm[1]); pu = num(qm[3]); unit = qm[2] || '';
      name = (l.slice(0, qm.index) + ' ' + l.slice(qm.index + qm[0].length, m.index)).trim();
    } else {
      const lead = name.match(/^(\d+)\s+(?=[a-zà-ü])/i); // « 3 YAOURT … 135,00 »
      if (lead && +lead[1] > 1 && +lead[1] < 50) { q = +lead[1]; pu = a / q; name = name.slice(lead[0].length); }
    }
    if (pendingQty && Math.abs(pendingQty.a - a) < 1) { ({ q, pu, unit } = pendingQty); }
    pendingQty = null;
    name = name.replace(/[*#=_|:]+/g, ' ').replace(/\s+\d+([.,]\d+)?\s*$/, '').replace(/\s+/g, ' ').trim();
    if (name.replace(/[^a-zà-ü]/gi, '').length < 2) continue;
    if (!isFinite(q) || q <= 0) q = 1;
    if (!isFinite(pu) || pu <= 0) pu = a / q;
    const it = { n: name.slice(0, 40), pu: round2(pu), q: round2(q), unit, a: round2(a) };
    // « PLATEAU 12 390,00 » : 12 390 ou 12 + 390 ? on garde l'autre lecture en réserve
    const sp = m[1].match(/^(\d+)[ \u00a0](\d{3}(?:[.,]\d{1,2})?)$/);
    if (sp && q === 1) it.alt = { n: (name + ' ' + sp[1]).slice(0, 40), a: num(sp[2]) };
    items.push(it);
  }
  let sum = items.reduce((s, i) => s + i.a, 0);
  if (total) for (const it of items) {
    if (!it.alt || Math.abs(sum - total) < 1) continue;
    const ns = sum - it.a + it.alt.a;
    if (Math.abs(ns - total) < Math.abs(sum - total)) { sum = ns; it.n = it.alt.n; it.a = it.pu = it.alt.a; }
  }
  items.forEach(i => delete i.alt);
  return { store, items, total: total || sum };
}

export async function readReceipt(file, onProgress) {
  const w = await getWorker(onProgress);
  const canvas = await prepare(file);
  const { data } = await w.recognize(canvas);
  return { ...parseReceipt(data.text), raw: data.text };
}
