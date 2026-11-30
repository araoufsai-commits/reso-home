import '@fontsource/nunito/600.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import './style.css';
import './extra.css';
import * as db from './store.js';
import { LS } from './store.js';
import * as N from './notify.js';
import { ico } from './icons.js';

/* ---------- constantes ---------- */
const CAT = { ent: { n: 'Entretien', v: '--c-ent', ic: 'wrench' }, deco: { n: 'Déco', v: '--c-deco', ic: 'sofa' }, ach: { n: 'Achats', v: '--c-ach', ic: 'bag' }, rdv: { n: 'RDV famille', v: '--c-rdv', ic: 'cal' }, ops: { n: 'Ops', v: '--c-ops', ic: 'file' } };
const EC = { alim: { n: 'Courses', v: '--c-ach', ic: 'cart' }, ent: { n: 'Entretien', v: '--c-ent', ic: 'wrench' }, deco: { n: 'Déco', v: '--c-deco', ic: 'sofa' }, ops: { n: 'Factures', v: '--c-ops', ic: 'file' } };
const MCOL = ['#1E2A4A', '#5B6B8C', '#D1263B', '#21877A', '#9B4DCA', '#C9690F', '#2F7FD8'];
const REC = [['', 'Non'], ['1d', 'Tous les jours'], ['soir', 'Chaque soir'], ['1w', 'Chaque semaine'], ['2w', 'Toutes les 2 semaines'], ['1m', 'Chaque mois'], ['3m', 'Tous les 3 mois'], ['1y', 'Chaque année']];
const RELS = ['Partenaire', 'Enfant', 'Parent', 'Grand-parent', 'Frère ou sœur', 'Autre'];
const AISLES = ['Frais', 'Fruits et légumes', 'Épicerie', 'Maison', 'Boissons', 'Autre'];
const OFTEN0 = ['Pain', 'Lait', 'Œufs', 'Eau', 'Café', 'Pommes de terre', 'Papier toilette'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

/* ---------- utilitaires ---------- */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const da = n => Math.round(n).toLocaleString('fr-FR').replace(/ | /g, ' ') + ' DA';
const pad = n => String(n).padStart(2, '0');
const fnum = n => String(Math.round((+n || 0) * 100) / 100).replace('.', ',');
const pnum = v => parseFloat(String(v).replace(/\s/g, '').replace(',', '.')) || 0;
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => iso(new Date());
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const diff = s => Math.round((parse(s) - parse(today())) / 864e5);
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const dayLabel = s => { const k = diff(s), d = parse(s); if (k === 0) return "Aujourd'hui"; if (k === 1) return 'Demain'; if (k === -1) return 'Hier'; return cap(JOURS[d.getDay()]) + ' ' + d.getDate() + (d.getMonth() !== new Date().getMonth() ? ' ' + MOIS[d.getMonth()].slice(0, 4) + '.' : ''); };
const dueTxt = s => { const k = diff(s); return k < -1 ? 'Il y a ' + (-k) + ' j' : dayLabel(s); };
const ago = t => { const m = Math.round((Date.now() - t) / 6e4); if (m < 1) return "à l'instant"; if (m < 60) return 'il y a ' + m + ' min'; const h = Math.round(m / 60); if (h < 24) return 'il y a ' + h + ' h'; const d = new Date(t); return d.getDate() + ' ' + MOIS[d.getMonth()].slice(0, 4) + '., ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
const nextSat = () => { const d = new Date(); d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7 || 7)); return iso(d); };
function advance(s, r) {
  if (r === 'soir') r = '1d';
  const d = parse(s), n = parseInt(r), u = r.slice(-1);
  if (u === 'd') { d.setDate(d.getDate() + n); return iso(d); }
  if (u === 'w') d.setDate(d.getDate() + 7 * n);
  else { const day = d.getDate(); d.setDate(1); if (u === 'm') d.setMonth(d.getMonth() + n); else d.setFullYear(d.getFullYear() + n); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); }
  return iso(d);
}
const UNITS = [['pièce', 'Pièce'], ['kg', 'kg'], ['g', 'g'], ['L', 'L']];
const qtyTxt = s => { if (typeof s.qty === 'string') return esc(s.qty); if (!s.qty) return ''; const q = fnum(s.qty); return s.unit === 'pièce' || !s.unit ? (s.qty > 1 ? 'x' + q : '') : q + ' ' + s.unit; };
const qtyBox = (q, u) => `<div class="fl">Quantité</div><div class="qbox"><button type="button" class="qb" data-qd="-1" aria-label="Moins">−</button><input class="big qin" id="sq" inputmode="decimal" value="${fnum(q)}" aria-label="Quantité"><button type="button" class="qb" data-qd="1" aria-label="Plus">+</button><div class="pick" style="margin:0;padding:0">${UNITS.map(([v, l]) => chip('unit', v, l, u === v)).join('')}</div></div>`;
function bindQty(b) { b.querySelectorAll('[data-qd]').forEach(x => x.onclick = () => { const i = b.querySelector('#sq'); const step = /kg|L/.test(b.querySelector('[data-g=unit].on')?.dataset.v || '') ? 0.5 : 1; i.value = fnum(Math.max(step, pnum(i.value) + step * +x.dataset.qd)); }); }
const recTxt = r => (REC.find(x => x[0] === r) || ['', ''])[1];

/* ---------- état d'affichage ---------- */
const S = { tab: 'today', scope: 'me', cat: null, month: 0, from: 'today' };
let meId = LS.get('rsh-me', null);
let night = LS.get('rsh-night', false);
let hint = LS.get('rsh-hint', true);
let pushes = LS.get('rsh-pushes', []);
let unread = LS.get('rsh-unread', 0);

/* ---------- données ---------- */
const members = () => db.all('member').sort((a, b) => (a.at || 0) - (b.at || 0));
const mem = id => db.get(id) || { name: '?', color: '#888' };
const me = () => db.get(meId);
const isCouple = m => m && (m.rel === 'Partenaire' || m.admin);
const seesAll = () => { const m = me(); return !m || isCouple(m) || m.access === 'all'; };
const seesExp = () => isCouple(me());
const others = () => members().filter(m => m.id !== meId);
const tasks = () => db.all('task');
const events = () => db.all('event');
const shop = () => db.all('shop').sort((a, b) => (b.at || 0) - (a.at || 0));
const exps = () => db.all('exp').sort((a, b) => b.date.localeCompare(a.date) || (b.at || 0) - (a.at || 0));
const conf = () => db.get('conf') || { budget: 60000 };
const often = () => (db.get('often')?.list) || OFTEN0;

function save(kind, obj) { return db.put(kind, { ...obj, by: meId, at: obj.at || Date.now(), mod: Date.now() }); }
function feed(act, what) { db.put('feed', { by: meId, act, what, at: Date.now() }); }

const visible = who => seesAll() || who === meId || who === 'all';
const inScope = who => {
  if (!visible(who)) return false;
  if (S.scope === 'all') return true;
  if (S.scope === 'me') return who === meId || who === 'all';
  return who === S.scope || who === 'all';
};

/* ---------- rendu des briques ---------- */
const av = (id, sm) => { const m = id === 'all' ? null : mem(id); return m ? `<span class="av${sm ? ' sm' : ''}" style="background:${m.color}" title="${esc(m.name)}" aria-label="${esc(m.name)}">${esc(m.name[0] || '?').toUpperCase()}</span>` : ''; };
const avAll = sm => `<span style="display:flex">${members().slice(0, 4).map(m => av(m.id, sm)).join('')}</span>`;
const chip = (g, v, l, on) => `<button type="button" class="chip${on ? ' on' : ''}" data-g="${g}" data-v="${esc(v)}">${l}</button>`;
const dot = v => `<span style="width:9px;height:9px;border-radius:50%;background:var(${v})"></span>`;

const row = t => {
  const nx = others()[0];
  return `<div class="row${t.done ? ' done' : ''}" data-id="${t.id}">
 <div class="bgL">${ico('check')} Terminé</div><div class="bgR">${nx ? 'Confier' : ''} ${ico('swap')}</div>
 <div class="face"><button class="chk" data-tog="${t.id}" aria-label="${t.done ? 'Remettre à faire' : 'Terminer'} : ${esc(t.title)}"><span>${t.done ? ico('check', 16) : ''}</span></button>
 <button class="tb" data-open="${t.id}"><span class="tt">${esc(t.title)}</span>${t.desc ? `<span class="dsc">${esc(t.desc)}</span>` : ''}<span class="meta">${t.time ? `<span style="display:inline-flex;gap:3px;align-items:center;font-weight:800">${ico('clock', 13)}${esc(t.time)}</span>` : ''}<span class="tag" style="color:var(${CAT[t.cat]?.v || '--c-ent'})"><i style="background:var(${CAT[t.cat]?.v || '--c-ent'})"></i>${CAT[t.cat]?.n || ''}</span>${t.due && diff(t.due) < 0 && !t.done ? `<span class="lt" style="display:inline-flex;gap:3px;align-items:center">${ico('clock', 13)}En retard · ${dueTxt(t.due)}</span>` : t.due && diff(t.due) > 1 ? `<span>${dueTxt(t.due)}</span>` : ''}${t.rec ? `<span style="display:inline-flex;gap:3px;align-items:center">${ico('rep', 13)}${esc(recTxt(t.rec))}</span>` : ''}</span></button>
 ${S.scope !== 'me' || t.who !== meId ? av(t.who, 1) : ''}</div></div>`;
};
const evt = e => `<button class="evt" data-ev="${e.id}" style="border-left-color:var(${CAT[e.cat]?.v || '--c-rdv'});width:100%;text-align:left"><span class="h">${esc(e.time || '')}</span><span class="tb"><span class="tt">${esc(e.title)}</span>${e.place ? `<span class="meta">${ico('pin', 13)} ${esc(e.place)}</span>` : ''}</span>${e.who === 'all' ? avAll(1) : av(e.who, 1)}</button>`;

/* ---------- écrans ---------- */
const V = {
  today() {
    const t0 = today();
    const ts = tasks().filter(t => inScope(t.who));
    const late = ts.filter(t => t.due && t.due < t0 && !t.done);
    const tod = ts.filter(t => (t.due === t0) || (t.done && t.doneDay === t0 && t.due && t.due < t0));
    const wk = ts.filter(t => !t.done && t.due && t.due > t0 && diff(t.due) <= 7).sort((a, b) => a.due.localeCompare(b.due));
    const later = ts.filter(t => !t.done && (!t.due || diff(t.due) > 7)).sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
    const tonight = events().filter(e => e.date === t0 && inScope(e.who)).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
    const due = [...late, ...tod], dn = due.filter(t => t.done).length;
    const bar = members().map(m => `<span style="width:${due.filter(t => t.done && t.who === m.id).length / Math.max(due.length, 1) * 100}%;background:${m.color}"></span>`).join('');
    const empty = !tasks().length && !events().length;
    return `<div class="prog"><span class="bar">${bar}</span><span>${dn} sur ${due.length} faites</span></div>
  ${hint && tasks().length ? `<div class="hint">${ico('hand', 20)}<span>Glisse une tâche à droite pour la terminer, à gauche pour la confier.</span><button data-hint>OK</button></div>` : ''}
  ${empty ? `<div class="empty" style="padding-top:40px">${ico('home', 40)}<p style="font-weight:800;color:var(--ink);margin:10px 0 4px">Bienvenue dans RéSo Home</p>Appuie sur le <b>+</b> en bas pour ajouter une première tâche, une course ou un RDV.</div>` : ''}
  ${late.length ? `<div class="grp late">En retard <em>${late.length}</em></div><div class="list">${late.map(row).join('')}</div>` : ''}
  ${tonight.length ? `<div class="grp">Aujourd'hui à l'agenda</div><div class="list">${tonight.map(evt).join('')}</div>` : ''}
  ${empty ? '' : `<div class="grp">Aujourd'hui <em>${tod.filter(t => !t.done).length}</em></div>
  ${tod.length ? `<div class="list">${[...tod.filter(t => !t.done), ...tod.filter(t => t.done)].map(row).join('')}</div>` : "<div class=\"empty\">Rien pour aujourd'hui.</div>"}`}
  ${wk.length ? `<div class="grp">Cette semaine <em>${wk.length}</em></div><div class="list">${wk.map(row).join('')}</div>` : ''}
  ${later.length ? `<div class="grp">Plus tard <em>${later.length}</em></div><div class="list">${later.map(row).join('')}</div>` : ''}`;
  },
  shop() {
    const all = shop(), todo = all.filter(s => !s.done), dn = all.filter(s => s.done), rs = [...new Set(todo.map(s => s.aisle || 'Autre'))];
    const it = s => `<div class="item${s.done ? ' done' : ''}"><button class="chk" data-sh="${s.id}" aria-label="${s.done ? 'Remettre' : 'Cocher'} ${esc(s.name)}"><span>${s.done ? ico('check', 16) : ''}</span></button><button class="ib" data-shed="${s.id}"><span class="nm">${esc(s.name)}</span>${qtyTxt(s) || s.desc ? `<span class="sub">${[qtyTxt(s), esc(s.desc || '')].filter(Boolean).join(' · ')}</span>` : ''}</button>${av(s.by, 1)}</div>`;
    return `${seesExp() ? `<button class="scanb" data-scan><span class="ic">${ico('camera')}</span><span class="tb" style="min-height:0"><span class="tt">Scanner un ticket de caisse</span><span class="meta">Coche les articles et crée la dépense</span></span></button>` : ''}
  <form class="qadd" id="qadd"><input id="qi" type="text" placeholder="Ajouter un article" aria-label="Ajouter un article" autocomplete="off" enterkeyhint="done"><button aria-label="Ajouter">${ico('plus')}</button></form>
  <div class="pick">${often().filter(o => !todo.some(s => s.name.toLowerCase() === o.toLowerCase())).map(o => `<button class="chip" data-often="${esc(o)}">${ico('plus', 16)}${esc(o)}</button>`).join('')}</div>
  ${!all.length ? '<div class="empty">La liste est vide. Ajoute un article, tout le foyer le voit.</div>' : ''}
  ${rs.map(r => `<div class="ray">${esc(r)}</div>${todo.filter(s => (s.aisle || 'Autre') === r).map(it).join('')}`).join('')}
  ${dn.length ? `<div class="ray">Dans le panier (${dn.length})</div>${dn.map(it).join('')}<button class="btn ghost" data-clear>Vider le panier</button>` : ''}`;
  },
  cal() {
    const sw = `<div class="vsw"><button class="${S.calView !== 'month' ? 'on' : ''}" data-cv="list">${ico('rep', 16)}Liste</button><button class="${S.calView === 'month' ? 'on' : ''}" data-cv="month">${ico('cal', 16)}Calendrier du mois</button></div>`;
    if (S.calView === 'month') return sw + month();
    const t0 = today(), out = [sw];
    const evs = events().filter(e => e.date >= t0 && inScope(e.who));
    for (let d = 0; d < 14; d++) {
      const day = addDays(t0, d);
      const e = evs.filter(x => x.date === day).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
      const t = d > 0 ? tasks().filter(x => x.due === day && !x.done && inScope(x.who)) : [];
      if (e.length || t.length) out.push(`<div class="grp">${dayLabel(day)}${d > 1 ? ' ' + MOIS[parse(day).getMonth()] : ''}</div><div class="list">${e.map(evt).join('')}${t.map(row).join('')}</div>`);
    }
    const far = evs.filter(e => diff(e.date) >= 14).sort((a, b) => a.date.localeCompare(b.date));
    if (far.length) out.push(`<div class="grp">Plus tard</div><div class="list">${far.map(e => evt({ ...e, time: parse(e.date).getDate() + '/' + (parse(e.date).getMonth() + 1) })).join('')}</div>`);
    return out.length > 1 ? out.join('') : sw + '<div class="empty">Rien de prévu sur les deux prochaines semaines.<br>Ajoute un RDV avec le +.</div>';
  },
  home() {
    const vis = tasks().filter(t => visible(t.who));
    const cnt = k => vis.filter(t => t.cat === k && !t.done).length, late = k => vis.filter(t => t.cat === k && !t.done && t.due && diff(t.due) < 0).length;
    const wk = addDays(today(), -7), done = m => tasks().filter(t => t.done && t.who === m.id && (t.doneDay || '') >= wk).length;
    const ms = members(), tot = ms.reduce((a, m) => a + done(m), 0);
    const h = db.getHouse(), fd = db.all('feed').sort((a, b) => b.at - a.at).slice(0, 25);
    return `<div class="grp" style="margin-top:6px">Famille <em>${ms.length}</em></div>
  <div class="mems">${ms.map(m => `<button class="mem" data-mem="${m.id}" style="width:100%;text-align:left">${av(m.id)}<span class="tb" style="min-height:0"><span class="tt">${esc(m.name)}${m.id === meId ? ' (moi)' : ''}</span><span class="meta">${m.admin ? 'Administrateur' : esc(m.rel || '')}${!m.admin ? ' · ' + (isCouple(m) || m.access === 'all' ? 'toute la maison' : 'ses tâches seulement') : ''}${m.claimed ? '' : ' · invitation en attente'}</span></span></button>`).join('')}
  ${isCouple(me()) ? `<button class="addm" data-addmem>${ico('userplus', 22)}<span>Ajouter un membre de la famille</span></button>` : ''}</div>
  ${h?.code ? `<div class="code" style="margin-top:8px"><span><span class="meta">Code du foyer</span><br><b>${esc(h.code)}</b></span><button class="chip" data-share>${ico('share', 16)}Partager</button></div>` : ''}
  <div class="grp">Par catégorie</div><div class="cats">${Object.entries(CAT).map(([k, c]) => `<button class="cat" data-cat="${k}"><span class="ic" style="background:var(${c.v})">${ico(c.ic)}</span><span class="tt">${c.n}</span><span class="n">${cnt(k)}${late(k) ? `<small class="lt">${late(k)} en retard</small>` : '<small>à faire</small>'}</span></button>`).join('')}</div>
  <div class="grp">7 derniers jours</div>
  <div class="prog"><span class="bar" style="height:12px">${ms.map(m => `<span style="width:${tot ? done(m) / tot * 100 : 100 / ms.length}%;background:${m.color}"></span>`).join('')}</span></div>
  <div class="meta" style="justify-content:space-between;font-size:14px">${ms.map(m => `<span>${esc(m.name)} · ${done(m)} tâche${done(m) > 1 ? 's' : ''}</span>`).join('')}</div>
  <div class="grp">Réglages</div>
  <div class="set">
   <button class="sw2" data-tab="notif"><span class="ic" style="background:var(--pri)">${ico('bell', 20)}</span><span class="tb" style="min-height:0"><span class="tt" style="font-size:15px">Notifications et son</span><span class="meta">${esc(N.SOUNDS.find(s => s.id === N.prefs().sound)?.n || '')}</span></span></button>
   <button class="sw2" role="switch" aria-checked="${night}" data-mode><span class="ic" style="background:var(--navy)">${ico('moon', 20)}</span><span class="tb" style="min-height:0"><span class="tt" style="font-size:15px">Mode nuit</span><span class="meta">Mémorisé sur cet appareil</span></span><span class="tg"></span></button>
   ${db.authState.session ? `<button class="sw2" data-account><span class="ic" style="background:var(--c-deco)">${ico('userplus', 20)}</span><span class="tb" style="min-height:0"><span class="tt" style="font-size:15px">Mon compte</span><span class="meta">${esc(acctEmail())}</span></span></button>` : ''}
   <button class="sw2" data-sync><span class="ic" style="background:var(--c-ops)">${ico('cloud', 20)}</span><span class="tb" style="min-height:0"><span class="tt" style="font-size:15px">Synchronisation</span><span class="meta">${syncTxt()}</span></span></button>
  </div>
  <div class="grp">Activité</div>${fd.length ? fd.map(f => `<div class="fi">${av(f.by)}<div><p><b>${esc(mem(f.by).name)}</b> ${esc(f.act)} <b>${esc(f.what)}</b></p><small>${ago(f.at)}</small></div></div>`).join('') : '<div class="empty">Rien pour le moment.</div>'}
  <p class="sample">RéSo Home · version ${__APP_VERSION__}</p>`;
  },
  cat() {
    const wk = addDays(today(), -7);
    const l = tasks().filter(t => t.cat === S.cat && inScope(t.who) && (!t.done || (t.doneDay || '') >= wk));
    return `<button class="back" data-tab="home" style="margin:6px 0 4px">${ico('back', 18)}Maison</button><div class="list" style="margin-top:10px">${l.length ? [...l.filter(t => !t.done).sort((a, b) => (a.due || '9').localeCompare(b.due || '9')), ...l.filter(t => t.done)].map(row).join('') : '<div class="empty">Rien dans cette catégorie.</div>'}</div>`;
  },
  exp() {
    if (!seesExp()) return '<div class="empty">Les dépenses sont réservées au couple.</div>';
    const d0 = new Date(); d0.setDate(1); d0.setMonth(d0.getMonth() + S.month);
    const pre = `${d0.getFullYear()}-${pad(d0.getMonth() + 1)}`;
    const all = exps(), list = all.filter(e => e.date.startsWith(pre));
    const real = list.filter(e => e.cat !== 'settle'), tot = real.reduce((a, e) => a + e.amount, 0);
    const couple = members().filter(isCouple);
    // soldes sur tout l'historique : chacun doit sa part égale de chaque dépense
    const bal = {}; couple.forEach(m => bal[m.id] = 0);
    for (const e of all) {
      if (!(e.payer in bal)) continue;
      if (e.cat === 'settle') { bal[e.payer] += e.amount; if (e.to in bal) bal[e.to] -= e.amount; continue; }
      bal[e.payer] += e.amount; couple.forEach(m => bal[m.id] -= e.amount / couple.length);
    }
    const debt = []; const pos = couple.filter(m => bal[m.id] > 0.5).map(m => [m.id, bal[m.id]]), neg = couple.filter(m => bal[m.id] < -0.5).map(m => [m.id, -bal[m.id]]);
    while (pos.length && neg.length) { const a = Math.min(pos[0][1], neg[0][1]); debt.push({ from: neg[0][0], to: pos[0][0], a }); pos[0][1] -= a; neg[0][1] -= a; if (pos[0][1] < .5) pos.shift(); if (neg[0][1] < .5) neg.shift(); }
    const byc = Object.keys(EC).map(k => [k, real.filter(e => e.cat === k).reduce((a, e) => a + e.amount, 0)]).sort((a, b) => b[1] - a[1]), mx = byc[0][1] || 1;
    const nd = new Date(d0.getFullYear(), d0.getMonth() + 1, 0).getDate();
    const wk = [[1, 7], [8, 14], [15, 21], [22, 28], [29, nd]].filter(w => w[0] <= nd).map(w => [w[0] + '–' + w[1], real.filter(e => { const n = +e.date.slice(8); return n >= w[0] && n <= w[1]; }).reduce((a, e) => a + e.amount, 0)]);
    const wm = Math.max(...wk.map(w => w[1]), 1), cw = S.month === 0 ? Math.min(wk.length - 1, Math.floor((new Date().getDate() - 1) / 7)) : -1;
    const budget = conf().budget, left = budget - tot;
    const paid = m => real.filter(e => e.payer === m.id).reduce((a, e) => a + e.amount, 0);
    const name = id => id === meId ? 'Tu' : mem(id).name;
    return `<button class="back" data-tab="shop">${ico('back', 18)}Courses</button>
  <div class="tot" style="margin-top:12px"><div style="display:flex;justify-content:space-between;align-items:center"><button data-month="-1" aria-label="Mois précédent" style="color:#fff;padding:4px 8px">${ico('back', 18)}</button><div style="font-size:14px;opacity:.9">Dépensé en ${MOIS[d0.getMonth()]}${d0.getFullYear() !== new Date().getFullYear() ? ' ' + d0.getFullYear() : ''}</div><button data-month="1" aria-label="Mois suivant" style="color:#fff;padding:4px 8px;transform:scaleX(-1);${S.month >= 0 ? 'visibility:hidden' : ''}">${ico('back', 18)}</button></div>
  <div class="big2">${da(tot).replace(' DA', '')} <small>DA</small></div>
  <div class="bud"><span style="width:${Math.min(100, tot / Math.max(budget, 1) * 100)}%"></span></div>
  <div class="mt"><button data-budget style="color:#fff;text-decoration:underline dotted">Budget ${da(budget)}</button><span>${left >= 0 ? 'Reste ' + da(left) : 'Dépassé de ' + da(-left)}</span></div></div>
  <div class="grp">Par semaine</div>
  <div class="wk">${wk.map((w, i) => `<div class="${i === cw ? 'on' : ''}"><b>${w[1] ? (w[1] >= 1000 ? Math.round(w[1] / 1000) + ' k' : w[1]) : ''}</b><i style="height:${Math.max(4, w[1] / wm * 70)}px"></i>${w[0]}</div>`).join('')}</div>
  <div class="grp">Par catégorie</div>
  ${byc.map(([k, v]) => `<div class="cr"><span style="display:flex;gap:8px;align-items:center"><i style="width:9px;height:9px;border-radius:50%;background:var(${EC[k].v})"></i>${EC[k].n}</span><span class="tr"><span style="width:${v / mx * 100}%;background:var(${EC[k].v})"></span></span><b>${da(v)}</b></div>`).join('')}
  <div class="grp">Qui a payé</div>
  <div class="who2">${couple.map(m => `<div>${av(m.id)}<span><b>${da(paid(m))}</b><small>${esc(m.name)}</small></span></div>`).join('')}</div>
  ${couple.length > 1 ? `<div class="bal">${ico('swap')}<span class="tb"><span class="tt">${debt.length ? debt.map(x => x.from === meId ? `Tu dois ${da(x.a)} à ${esc(mem(x.to).name)}` : x.to === meId ? `${esc(mem(x.from).name)} te doit ${da(x.a)}` : `${esc(name(x.from))} doit ${da(x.a)} à ${esc(name(x.to))}`).join('<br>') : 'Vous êtes à égalité'}</span><span class="meta">Partage ${couple.length === 2 ? '50 / 50' : 'à parts égales'}, tous mois confondus</span></span>${debt.length ? '<button class="chip" data-settle>Équilibrer</button>' : ''}</div>` : ''}
  <div class="grp">Dépenses du mois</div>
  ${list.length ? list.map(e => e.cat === 'settle'
      ? `<button class="ex" data-exp="${e.id}" style="width:100%;text-align:left"><span class="ic" style="background:var(--mut)">${ico('swap', 20)}</span><span class="tb" style="min-height:0"><span class="tt" style="font-size:15px">Remboursement</span><span class="meta">${parse(e.date).getDate()} ${MOIS[parse(e.date).getMonth()].slice(0, 4)}. · ${esc(mem(e.payer).name)} → ${esc(mem(e.to).name)}</span></span><span class="am">${da(e.amount)}</span></button>`
      : `<button class="ex" data-exp="${e.id}" style="width:100%;text-align:left"><span class="ic" style="background:var(${EC[e.cat]?.v || '--c-ach'})">${ico(EC[e.cat]?.ic || 'cart', 20)}</span><span class="tb" style="min-height:0"><span class="tt" style="font-size:15px">${esc(e.title)}</span><span class="meta">${parse(e.date).getDate()} ${MOIS[parse(e.date).getMonth()].slice(0, 4)}. · payé par ${esc(mem(e.payer).name)}</span></span><span class="am">${da(e.amount)}</span></button>`).join('') : '<div class="empty">Aucune dépense ce mois-ci.</div>'}
  <button class="btn" data-scan>${ico('camera', 20)} Scanner un ticket</button><button class="btn ghost" data-addexp>Saisir à la main</button>`;
  },
  notif() {
    const p = N.prefs();
    return `<button class="back" data-tab="${S.from || 'home'}">${ico('back', 18)}Retour</button>
  <div id="perm"></div>
  <div class="grp">Me prévenir quand</div>
  <div class="set">${N.TYPES.map(n => `<button class="sw2" role="switch" aria-checked="${!!p.types[n.k]}" data-nt="${n.k}"><span class="ic" style="background:var(${n.v})">${ico(n.ic, 20)}</span><span class="tb" style="min-height:0"><span class="tt" style="font-size:15px">${n.t}</span><span class="meta">${n.d}</span></span><span class="tg"></span></button>`).join('')}</div>
  <div class="grp">Son de notification</div>
  <div class="set">${N.SOUNDS.map(x => `<div class="snd${x.id === p.sound ? ' on' : ''}"><button class="pick2" data-snd="${x.id}" role="radio" aria-checked="${x.id === p.sound}"><span class="rad"></span><span class="tb" style="min-height:0"><span class="tt" style="font-size:15px">${x.n}</span><span class="meta">${x.d}</span></span></button>${x.id !== 'none' ? `<button class="play" data-play="${x.id}" aria-label="Écouter ${x.n}">${ico('playi', 18)}</button>` : ''}</div>`).join('')}</div>
  <button class="btn" data-testpush>${ico('bell', 20)} Tester une notification</button>
  <div class="grp">Ne pas déranger</div>
  <div class="set"><button class="sw2" role="switch" aria-checked="${p.dnd}" data-dnd><span class="ic" style="background:var(--navy)">${ico('moon', 20)}</span><span class="tb" style="min-height:0"><span class="tt" style="font-size:15px">La nuit, de 22:00 à 07:00</span><span class="meta">Pas de notification la nuit</span></span><span class="tg"></span></button></div>
  ${!N.isNative ? '<p class="meta" style="margin:10px 2px">Sur iPhone, les rappels programmés sonnent quand l’app est ouverte. Les notifications en arrière-plan sont disponibles dans l’app Android.</p>' : ''}
  <div class="grp">Récentes</div>
  ${pushes.length ? pushes.slice(0, 30).map(x => `<div class="fi">${x.p ? av(x.p) : ''}<div><p>${esc(x.t)}</p><small>${ago(x.at)}</small></div></div>`).join('') : '<div class="empty">Aucune notification pour l’instant.</div>'}`;
  },
};
const syncTxt = () => { const h = db.getHouse(); if (!h || h.local) return 'Seulement sur cet appareil'; return db.status.online ? 'Connectée · temps réel' : db.status.error ? 'Hors ligne, réessai automatique' : 'Connexion…'; };

function month() {
  const d0 = new Date(); d0.setDate(1); d0.setMonth(d0.getMonth() + (S.calM || 0));
  const y = d0.getFullYear(), mo = d0.getMonth(), nd = new Date(y, mo + 1, 0).getDate(), lead = (d0.getDay() + 6) % 7;
  const evs = events().filter(e => inScope(e.who)), ts = tasks().filter(t => !t.done && t.due && inScope(t.who));
  const sel = S.calDay && S.calDay.startsWith(`${y}-${pad(mo + 1)}`) ? S.calDay : (S.calM ? `${y}-${pad(mo + 1)}-01` : today());
  let cells = '';
  for (let i = 0; i < lead; i++) cells += '<span></span>';
  for (let k = 1; k <= nd; k++) {
    const day = `${y}-${pad(mo + 1)}-${pad(k)}`, e = evs.filter(x => x.date === day), t = ts.filter(x => x.due === day);
    const dots = e.slice(0, 3).map(x => `<i style="background:var(${CAT[x.cat]?.v || '--c-rdv'})"></i>`).join('') + (t.length ? '<i class="tdot"></i>' : '');
    cells += `<button class="cd${day === today() ? ' td' : ''}${day === sel ? ' sel' : ''}${day < today() ? ' past' : ''}" data-cday="${day}" aria-label="${k} ${MOIS[mo]}${e.length ? ', ' + e.length + ' RDV' : ''}${t.length ? ', ' + t.length + ' tâche' + (t.length > 1 ? 's' : '') : ''}"><b>${k}</b><span class="dots">${dots}</span></button>`;
  }
  const de = evs.filter(x => x.date === sel).sort((a, b) => (a.time || '').localeCompare(b.time || '')), dt = ts.filter(x => x.due === sel);
  const nE = evs.filter(x => x.date.startsWith(`${y}-${pad(mo + 1)}`)).length, nT = ts.filter(x => x.due.startsWith(`${y}-${pad(mo + 1)}`)).length;
  return `<div class="mcal"><div class="mh"><button data-cm="-1" aria-label="Mois précédent">${ico('back', 20)}</button><b>${cap(MOIS[mo])} ${y}</b><button data-cm="1" aria-label="Mois suivant" style="transform:scaleX(-1)">${ico('back', 20)}</button></div>
  <p class="meta" style="justify-content:center;margin:0 0 6px">${nE} RDV · ${nT} tâche${nT > 1 ? 's' : ''} ce mois-ci</p>
  <div class="mg">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(x => `<span class="wd">${x}</span>`).join('')}${cells}</div></div>
  <div class="grp">${dayLabel(sel)} ${parse(sel).getDate()} ${MOIS[parse(sel).getMonth()]}</div>
  ${de.length || dt.length ? `<div class="list">${de.map(evt).join('')}${dt.map(row).join('')}</div>` : '<div class="empty">Rien ce jour-là. Appuie sur + pour ajouter un RDV.</div>'}`;
}

/* ---------- rendu principal ---------- */
const app = $('app'), scr = $('scr');
const applyNight = () => { app.classList.toggle('night', night); document.documentElement.dataset.theme = night ? 'dark' : 'light'; document.querySelector('meta[name=theme-color]')?.setAttribute('content', night ? '#121521' : '#F5F6FA'); };
applyNight();
const NAV = [['today', "Aujourd'hui", 'sun'], ['shop', 'Courses', 'cart'], null, ['cal', 'Agenda', 'cal'], ['home', 'Maison', 'home']];

function title() {
  const d = new Date();
  switch (S.tab) {
    case 'today': return ["Aujourd'hui", cap(JOURS[d.getDay()]) + ' ' + d.getDate() + ' ' + MOIS[d.getMonth()]];
    case 'shop': { const n = shop().filter(s => !s.done).length; return ['Courses', n + ' à acheter' + (others().length ? ' · partagé' : '')]; }
    case 'cal': return ['Agenda', 'Les deux prochaines semaines'];
    case 'home': return ['Maison', 'Famille, catégories et activité'];
    case 'cat': return [CAT[S.cat].n, ''];
    case 'exp': return ['Dépenses', 'Courses, maison et factures'];
    case 'notif': return ['Notifications', 'Ce qui te prévient, et comment'];
  }
  return ['', ''];
}
function render(keep) {
  if (db.authEnabled() && !db.authState.session) return onboarding();
  if (!meId || !me()) return onboarding();
  const y = scr.scrollTop;
  const [h, sub] = title();
  const d0 = new Date(), pre = `${d0.getFullYear()}-${pad(d0.getMonth() + 1)}`;
  const tot = exps().filter(e => e.date.startsWith(pre) && e.cat !== 'settle').reduce((a, e) => a + e.amount, 0);
  const modeBtn = `<button class="mode" data-mode aria-pressed="${night}" aria-label="${night ? 'Désactiver le mode nuit' : 'Activer le mode nuit'}">${ico(night ? 'sun' : 'moon', 20)}</button>`;
  const bellBtn = `<button class="mode bellb" data-bell aria-label="Notifications">${ico('bell', 20)}${unread ? `<em>${unread}</em>` : ''}</button>`;
  $('head').innerHTML = `<h2>${h}<small>${esc(sub)}</small></h2>` + modeBtn + bellBtn + (S.tab === 'shop' && seesExp() ? `<button class="wal" data-tab="exp" aria-label="Voir les dépenses du mois">${ico('wallet', 20)}${tot >= 1000 ? Math.round(tot / 1000) + ' k' : tot} DA</button>` : `<button data-tab="home" style="display:flex" aria-label="Membres de la famille">${avAll()}</button>`);
  const showScope = !['shop', 'exp', 'notif'].includes(S.tab) && seesAll() && others().length > 0;
  const sc = $('scope'); sc.hidden = !showScope;
  const opts = [['me', 'Moi'], ['all', others().length > 1 ? 'Tous' : 'Nous'], ...others().map(m => [m.id, m.name])];
  sc.classList.toggle('many', opts.length > 3);
  sc.innerHTML = opts.map(([k, n]) => `<button class="${S.scope === k ? 'on' : ''}" data-scope="${k}" aria-pressed="${S.scope === k}">${esc(n)}</button>`).join('');
  scr.innerHTML = V[S.tab]();
  scr.scrollTop = keep ? y : 0;
  const left = shop().filter(s => !s.done).length, act = S.tab === 'cat' || S.tab === 'notif' ? 'home' : S.tab === 'exp' ? 'shop' : S.tab;
  $('nav').innerHTML = NAV.map(n => n ? `<button class="${act === n[0] ? 'on' : ''}" data-tab="${n[0]}">${ico(n[2], 24)}${n[0] === 'shop' && left ? `<em>${left}</em>` : ''}${n[1]}</button>` : `<button class="add" id="add" aria-label="Ajouter une tâche, une course ou un RDV">${ico('plus', 30)}</button>`).join('');
  $('nav').hidden = false;
  const f = $('qadd'); if (f) f.onsubmit = e => { e.preventDefault(); addShop($('qi').value, true); };
  if (S.tab === 'notif') permBox();
}
let rt = null;
db.onChange(() => { clearTimeout(rt); rt = setTimeout(() => { if (!document.querySelector('.sheet-bg,.cam,.ob') && !document.activeElement?.matches('input')) render(1); remind(); }, 60); });

/* ---------- toasts, feuilles ---------- */
let tt;
function toast(m, undo, lab) {
  app.querySelectorAll('.toast').forEach(x => x.remove()); clearTimeout(tt);
  const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status');
  t.innerHTML = `<span></span>${undo ? '<button>' + (lab || 'Annuler') + '</button>' : ''}`; t.firstChild.textContent = m;
  if (undo) t.querySelector('button').onclick = () => { t.remove(); undo(); render(1); };
  app.appendChild(t); tt = setTimeout(() => t.remove(), 4000);
}
function sheet(html) {
  app.querySelectorAll('.toast').forEach(x => x.remove());
  const b = document.createElement('div'); b.className = 'sheet-bg'; b.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  b.addEventListener('click', e => { if (e.target === b || e.target.closest('[data-close]')) { b.remove(); render(1); } });
  app.appendChild(b); return b;
}
const close = b => { b.remove(); render(1); };
function pick(b, sel, cb) { b.querySelector(sel)?.addEventListener('click', e => { const x = e.target.closest('[data-g]'); if (!x) return; cb(x.dataset.g, x.dataset.v, x); x.parentNode.querySelectorAll('.chip').forEach(y => y.classList.toggle('on', y === x)); }); }

/* ---------- actions ---------- */
function complete(t) {
  const was = { ...t }; let nx = null;
  if (!t.done) {
    save('task', { ...t, done: true, doneDay: today() });
    feed('a terminé', t.title);
    if (t.rec) nx = save('task', { title: t.title, desc: t.desc || '', time: t.time || '', cat: t.cat, who: t.who, rec: t.rec, due: advance(t.due || today(), t.rec), done: false });
    toast('Terminé · ' + t.title + (nx ? ' · prochaine fois ' + dueTxt(nx.due).toLowerCase() : ''), () => { db.put('task', was); if (nx) db.del(nx.id); });
  } else {
    save('task', { ...t, done: false, doneDay: null }); toast('Remis à faire', () => db.put('task', was));
  }
}
function hand(t, to) {
  const os = members().filter(m => m.id !== t.who);
  if (!os.length) return toast('Ajoute un membre dans Maison pour confier des tâches');
  if (!to && os.length > 1) return handPick(t);
  to = to || os[0].id;
  const was = { ...t }; save('task', { ...t, who: to }); feed('a confié à ' + mem(to).name, t.title);
  toast('Confié à ' + mem(to).name, () => db.put('task', was));
}
function handPick(t) {
  const b = sheet(`<h3>Confier « ${esc(t.title)} »</h3><div class="mems">${members().filter(m => m.id !== t.who).map(m => `<button class="mem" data-to="${m.id}" style="width:100%;text-align:left">${av(m.id)}<span class="tt">${esc(m.name)}</span></button>`).join('')}</div><button class="btn ghost" data-close>Annuler</button>`);
  b.querySelector('.mems').onclick = e => { const x = e.target.closest('[data-to]'); if (!x) return; b.remove(); hand(t, x.dataset.to); };
}
function addShop(v, keepFocus, extra = {}) {
  v = v.trim(); if (!v) return;
  const m = v.match(/^(.*?)\s+(?:x\s?(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s?(kg|g|l|L)?)$/);
  const name = cap(m ? m[1] : v);
  let qty = extra.qty || 1, unit = extra.unit || 'pièce';
  if (m && !extra.unit) { qty = pnum(m[2] || m[3]) || 1; unit = m[4] ? (m[4].toLowerCase() === 'l' ? 'L' : m[4].toLowerCase()) : 'pièce'; }
  const ex = shop().find(s => !s.done && s.name.toLowerCase() === name.toLowerCase());
  if (ex) { toast(name + ' est déjà sur la liste'); return; }
  const n = save('shop', { name, qty, unit, desc: extra.desc || '', aisle: extra.aisle || guessAisle(name), done: false });
  render(1); toast(name + ' ajouté' + (others().length ? ', le foyer le voit' : ''), () => db.del(n.id));
  if (keepFocus) $('qi')?.focus();
}
function guessAisle(n) {
  const s = n.toLowerCase();
  if (/lait|yaourt|beurre|fromage|œuf|oeuf|crème|creme|viande|poulet|jambon|poisson|lben|raïb/.test(s)) return 'Frais';
  if (/tomate|pomme|banane|orange|salade|oignon|carotte|courgette|citron|fruit|légume|legume|ail|poivron|patate/.test(s)) return 'Fruits et légumes';
  if (/eau|jus|soda|coca|limonade|boisson/.test(s)) return 'Boissons';
  if (/savon|lessive|vaisselle|papier|sac|ampoule|éponge|eponge|javel|shampo|dentifrice|nettoy/.test(s)) return 'Maison';
  return 'Épicerie';
}
function detail(t) {
  const os = members().filter(m => m.id !== t.who);
  const b = sheet(`<h3>${esc(t.title)}</h3><dl class="dl"><dt>Catégorie</dt><dd><span class="tag" style="color:var(${CAT[t.cat]?.v})"><i style="background:var(${CAT[t.cat]?.v})"></i>${CAT[t.cat]?.n}</span></dd>
  <dt>Qui</dt><dd style="display:flex;gap:8px;align-items:center">${av(t.who, 1)}${esc(mem(t.who).name)}</dd><dt>Quand</dt><dd>${t.due ? dueTxt(t.due) : 'Sans date'}</dd>${t.time ? `<dt>Heure</dt><dd>${esc(t.time)}</dd>` : ''}<dt>Répéter</dt><dd>${esc(recTxt(t.rec) || 'Non')}</dd><dt>Rappel</dt><dd>${!t.due ? '—' : t.time ? 'À ' + esc(t.time) : 'La veille à 20:00'}</dd>${t.desc ? `<dt>Description</dt><dd style="white-space:pre-wrap">${esc(t.desc)}</dd>` : ''}<dt>Créée par</dt><dd>${esc(mem(t.by).name)}</dd></dl>
  <div class="acts">${os.length ? `<button class="btn ghost" data-a="swap">Confier${os.length === 1 ? ' à ' + esc(os[0].name) : ''}</button>` : ''}<button class="btn ghost" data-a="later">Demain</button><button class="btn ghost" data-a="edit">${ico('edit', 18)} Modifier</button><button class="btn ghost" data-a="del">${ico('trash', 18)} Supprimer</button></div>
  <button class="btn" data-a="done">${t.done ? 'Remettre à faire' : 'Terminer'}</button>`);
  b.querySelector('.sheet').addEventListener('click', e => {
    const a = e.target.closest('[data-a]'); if (!a) return; b.remove();
    const k = a.dataset.a, was = { ...t };
    if (k === 'done') complete(t);
    else if (k === 'swap') hand(t);
    else if (k === 'edit') quickAdd('task', t);
    else if (k === 'del') { db.del(t.id); toast('Tâche supprimée', () => db.put('task', was)); }
    else { save('task', { ...t, due: addDays(t.due && t.due > today() ? t.due : today(), 1) }); toast('Reporté à demain', () => db.put('task', was)); }
  });
}
function evDetail(e) {
  const b = sheet(`<h3>${esc(e.title)}</h3><dl class="dl"><dt>Quand</dt><dd>${dayLabel(e.date)} ${parse(e.date).getDate()} ${MOIS[parse(e.date).getMonth()]} · ${esc(e.time || '')}</dd><dt>Qui</dt><dd>${e.who === 'all' ? 'Nous' : esc(mem(e.who).name)}</dd>${e.place ? `<dt>Où</dt><dd>${esc(e.place)}</dd>` : ''}<dt>Rappel</dt><dd>1 h avant</dd></dl>
  <div class="acts"><button class="btn ghost" data-a="edit">${ico('edit', 18)} Modifier</button><button class="btn ghost" data-a="del">${ico('trash', 18)} Supprimer</button></div><button class="btn" data-close>Fermer</button>`);
  b.querySelector('.acts').onclick = x => { const a = x.target.closest('[data-a]'); if (!a) return; b.remove(); if (a.dataset.a === 'edit') quickAdd('ev', e); else { db.del(e.id); toast('RDV supprimé', () => db.put('event', e)); } };
}

function quickAdd(kind = 'task', edit = null, day = null) {
  let cat = edit?.cat || 'ent', who = edit?.who || meId, due = edit?.due ?? today(), rec = edit?.rec || '', time = edit?.time || '', place = edit?.place || '', aisle = '', desc = edit?.desc || '', qty = 1, unit = 'pièce';
  if (kind === 'ev' && !edit) { who = 'all'; cat = 'rdv'; }
  if (day && !edit) due = day;
  const kinds = [['task', 'Tâche', 'check'], ['shop', 'Course', 'cart'], ['ev', 'RDV', 'cal']];
  const b = sheet(`${edit ? `<h3>Modifier</h3>` : `<div class="kind" id="kind">${kinds.map(([k, l, i]) => `<button type="button" data-k="${k}" class="${k === kind ? 'on' : ''}">${ico(i, 18)}${l}</button>`).join('')}</div>`}
  <form id="qf"><input class="big" id="qt" type="text" value="${esc(edit?.title || '')}" placeholder="Ex. détartrer la bouilloire" aria-label="Quoi ?" autocomplete="off" enterkeyhint="done">
  <div id="opts"></div><button class="btn" id="ok" ${edit ? '' : 'disabled'}>${edit ? 'Enregistrer' : 'Ajouter'}</button></form>`);
  const o = b.querySelector('#opts');
  const dates = () => { const ds = [[today(), "Aujourd'hui"], [addDays(today(), 1), 'Demain'], [nextSat(), 'Ce week-end'], [addDays(today(), 7), 'Semaine pro.']]; if (kind === 'task') ds.push(['', 'Sans date']); const custom = due && !ds.some(x => x[0] === due); return ds.map(([v, l]) => chip('d', v, l, due === v)).join('') + `<label class="chip${custom ? ' on' : ''}" style="position:relative">${ico('cal', 16)}<span id="dl">${custom ? dayLabel(due) + ' ' + parse(due).getDate() + '/' + (parse(due).getMonth() + 1) : 'Autre date'}</span><input type="date" id="dd" style="position:absolute;inset:0;opacity:0" value="${due || ''}"></label>`; };
  const opts = () => {
    if (kind === 'shop') {
      o.innerHTML = `<div class="fl">Souvent acheté</div><div class="pick">${often().map(x => chip('often', x, esc(x))).join('')}</div>${qtyBox(qty, unit)}<div class="fl">Description (facultatif)</div><input class="big" style="border-width:1px" id="sds" placeholder="Ex. marque, bio, taille…"><div class="fl">Rayon</div><div class="pick">${['', ...AISLES].map(a => chip('aisle', a, a || 'Auto', aisle === a)).join('')}</div>`; return;
    }
    const whoOpts = members().filter(m => visible(m.id) || seesAll()).map(m => chip('who', m.id, m.id === meId ? 'Moi' : esc(m.name), who === m.id)).join('') + (kind === 'ev' ? chip('who', 'all', 'Nous', who === 'all') : '');
    o.innerHTML = (kind === 'task' ? `<div class="fl">Catégorie</div><div class="pick">${Object.entries(CAT).map(([k, c]) => chip('cat', k, dot(c.v) + c.n, k === cat)).join('')}</div>` : '') +
      (seesAll() ? `<div class="fl">Qui</div><div class="pick">${whoOpts}</div>` : '') +
      `<div class="fl">Quand</div><div class="pick" id="dp">${dates()}</div>` +
      (kind === 'ev' ? `<div class="fl">Heure et lieu</div><div style="display:flex;gap:8px"><input class="big" style="border-width:1px;width:130px;flex:none" type="time" id="tm" value="${esc(time)}" aria-label="Heure"><input class="big" style="border-width:1px" type="text" id="pl" value="${esc(place)}" placeholder="Lieu (facultatif)" aria-label="Lieu"></div><div class="fl">Catégorie</div><div class="pick">${Object.entries(CAT).map(([k, c]) => chip('cat', k, dot(c.v) + c.n, k === cat)).join('')}</div>` : '') +
      (kind === 'task' ? `<div class="fl">Répéter</div><div class="pick">${REC.map(([v, l]) => chip('rec', v, l, rec === v)).join('')}</div>
      <div class="fl">Heure précise (facultatif)</div><div style="display:flex;gap:8px;align-items:center"><input class="big" style="border-width:1px;width:150px;flex:none" type="time" id="ttm" value="${esc(time)}" aria-label="Heure"><button type="button" class="chip" id="ttx">Sans heure</button></div>
      <div class="fl">Description (facultatif)</div><textarea class="big txa" id="tds" rows="2" placeholder="Détails, matériel, numéro à appeler…">${esc(desc)}</textarea>` : '');
    b.querySelector('#ttx')?.addEventListener('click', () => { time = ''; b.querySelector('#ttm').value = ''; });
    b.querySelector('#ttm')?.addEventListener('change', e => time = e.target.value);
    b.querySelector('#dd')?.addEventListener('change', e => { due = e.target.value; b.querySelector('#dp').innerHTML = dates(); bindDate(); });
  };
  const bindDate = () => b.querySelector('#dd')?.addEventListener('change', e => { due = e.target.value; b.querySelector('#dp').innerHTML = dates(); bindDate(); });
  opts();
  const inp = b.querySelector('#qt'), ok = b.querySelector('#ok');
  inp.oninput = () => ok.disabled = !inp.value.trim();
  bindQty(b);
  b.querySelector('#kind')?.addEventListener('click', e => { const k = e.target.closest('[data-k]'); if (!k) return; kind = k.dataset.k; if (kind === 'ev') { who = 'all'; cat = 'rdv'; if (!due) due = today(); } else if (who === 'all') who = meId; b.querySelectorAll('#kind button').forEach(x => x.classList.toggle('on', x === k)); inp.placeholder = kind === 'shop' ? 'Ex. lait, pain…' : kind === 'ev' ? 'Ex. vaccin du chat 14:00' : 'Ex. détartrer la bouilloire'; opts(); inp.focus(); bindQty(b); });
  o.addEventListener('click', e => {
    const c = e.target.closest('[data-g]'); if (!c) return; const g = c.dataset.g, v = c.dataset.v;
    if (g === 'often') { inp.value = v; ok.disabled = false; return; }
    if (g === 'cat') cat = v; if (g === 'who') who = v; if (g === 'd') { due = v; b.querySelector('#dp').innerHTML = dates(); bindDate(); return; } if (g === 'rec') { rec = v; if (v === 'soir' && !time) { time = '20:00'; const tm = b.querySelector('#ttm'); if (tm) tm.value = time; } } if (g === 'aisle') aisle = v; if (g === 'unit') unit = v;
    c.parentNode.querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === c));
  });
  b.querySelector('#qf').onsubmit = e => {
    e.preventDefault(); let t = inp.value.trim(); if (!t) return;
    if (kind === 'shop') { const q = pnum(b.querySelector('#sq')?.value) || 1; b.remove(); S.tab = 'shop'; addShop(t, false, { qty: q, unit, desc: b.querySelector('#sds')?.value.trim() || '', aisle }); return; }
    if (kind === 'ev') {
      time = b.querySelector('#tm').value; place = b.querySelector('#pl').value.trim();
      const m = !time && t.match(/(\d{1,2})\s*[:h]\s*(\d{2})?/); if (m) { time = pad(Math.min(23, +m[1])) + ':' + (m[2] || '00'); t = t.replace(m[0], ' ').replace(/\s+(à|a)\s*$/, '').replace(/\s+/g, ' ').trim(); }
      const n = save('event', { ...(edit || {}), title: cap(t), date: due || today(), time: time || '12:00', who, place, cat });
      if (!edit) feed('a ajouté le RDV', n.title);
      b.remove(); S.tab = 'cal'; render(); toast(edit ? 'RDV modifié' : "RDV ajouté à l'agenda commun"); return;
    }
    time = b.querySelector('#ttm')?.value || ''; desc = b.querySelector('#tds')?.value.trim() || '';
    const n = save('task', { ...(edit || {}), title: cap(t), desc, time, cat, who, due: due || (rec ? today() : null), rec, done: edit?.done || false });
    if (!edit) feed('a créé', n.title);
    b.remove(); S.tab = edit && S.tab === 'cat' ? 'cat' : 'today'; if (!inScope(n.who)) S.scope = 'all'; render();
    toast(edit ? 'Tâche modifiée' : n.who !== meId ? mem(n.who).name + ' a reçu la tâche' : 'Tâche ajoutée', edit ? null : () => db.del(n.id));
  };
  setTimeout(() => !edit && inp.focus(), 80);
}

function shopEdit(s0) {
  let unit = typeof s0.qty === 'string' ? 'pièce' : s0.unit || 'pièce', aisle = s0.aisle || '';
  const q0 = typeof s0.qty === 'string' ? (pnum(s0.qty.replace(/[^\d.,]/g, '')) || 1) : s0.qty || 1;
  const b = sheet(`<h3>Article</h3><form id="sef"><input class="big" style="border-width:1px" id="sen" value="${esc(s0.name)}" aria-label="Nom">${qtyBox(q0, unit)}
  <div class="fl">Description</div><input class="big" style="border-width:1px" id="sed" value="${esc(s0.desc || '')}" placeholder="Ex. marque, bio, taille…">
  <div class="fl">Rayon</div><div class="pick" id="sea">${AISLES.map(a => chip('aisle', a, a, aisle === a)).join('')}</div>
  <button class="btn">Enregistrer</button><button type="button" class="btn ghost" id="sedel">${ico('trash', 18)} Retirer de la liste</button><button type="button" class="btn ghost" data-close>Annuler</button></form>`);
  bindQty(b);
  pick(b, '#sef', (g, v) => { if (g === 'unit') unit = v; else aisle = v; });
  b.querySelector('#sedel').onclick = () => { b.remove(); db.del(s0.id); toast(s0.name + ' retiré', () => db.put('shop', s0)); };
  b.querySelector('#sef').onsubmit = e => { e.preventDefault(); save('shop', { ...s0, name: cap(b.querySelector('#sen').value.trim() || s0.name), qty: pnum(b.querySelector('#sq').value) || 1, unit, desc: b.querySelector('#sed').value.trim(), aisle, at: s0.at }); close(b); };
}

/* ---------- dépenses ---------- */
function addExp(pre = {}) {
  let c = pre.cat || 'alim', p = pre.payer || meId;
  const couple = members().filter(isCouple);
  const b = sheet(`<h3>${pre.id ? 'Modifier la dépense' : 'Nouvelle dépense'}</h3><form id="ef"><div class="amt"><input id="ea" type="text" inputmode="numeric" placeholder="0" aria-label="Montant en dinars" value="${pre.amount ? String(pre.amount).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : ''}"><span>DA</span></div>
  <div class="fl">Quoi</div><input class="big" style="border-width:1px" id="et" type="text" value="${esc(pre.title || '')}" placeholder="Ex. courses de la semaine" aria-label="Quoi">
  <div class="fl">Catégorie</div><div class="pick" id="ec">${Object.entries(EC).map(([k, x]) => chip('c', k, dot(x.v) + x.n, k === c)).join('')}</div>
  <div class="fl">Payé par</div><div class="pick" id="ep">${couple.map(m => chip('p', m.id, m.id === meId ? 'Moi' : esc(m.name), p === m.id)).join('')}</div>
  <div class="fl">Date</div><input class="big" style="border-width:1px" id="edt" type="date" value="${pre.date || today()}">
  ${pre.items?.length ? `<div class="fl">Détail du ticket</div><div class="tk"><div class="tkr tkh"><span>Produit</span><span>Prix unit.</span><span>Qté</span><span>Total</span></div>${pre.items.map(it => Array.isArray(it) ? { n: it[0], pu: it[1], q: 1, a: it[1] } : it).map(it => `<div class="tkr"><span>${esc(it.n)}</span><span>${da(it.pu)}</span><span>${fnum(it.q)}${it.unit ? ' ' + esc(it.unit) : ''}</span><b>${da(it.a)}</b></div>`).join('')}</div>` : ''}
  <button class="btn" id="eok" ${pre.amount ? '' : 'disabled'}>Enregistrer</button>${pre.id ? `<button type="button" class="btn ghost" id="edel">${ico('trash', 18)} Supprimer</button>` : ''}<button type="button" class="btn ghost" data-close>Annuler</button></form>`);
  const a = b.querySelector('#ea'), ok = b.querySelector('#eok');
  a.oninput = () => { a.value = a.value.replace(/[^0-9]/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, ' '); ok.disabled = !a.value; };
  pick(b, '#ef', (g, v) => { if (g === 'c') c = v; else p = v; });
  b.querySelector('#edel')?.addEventListener('click', () => { b.remove(); db.del(pre.id); toast('Dépense supprimée', () => db.put('exp', pre)); });
  b.querySelector('#ef').onsubmit = e => {
    e.preventDefault(); const n = +a.value.replace(/\s/g, ''); if (!n) return;
    const x = save('exp', { ...pre, title: b.querySelector('#et').value.trim() || EC[c].n, cat: c, payer: p, amount: n, date: b.querySelector('#edt').value || today() });
    if (!pre.id) feed('a ajouté une dépense', x.title + ' · ' + da(n));
    b.remove(); S.tab = 'exp'; render(); toast(da(n) + (pre.id ? ' enregistré' : ' ajouté aux dépenses'), pre.id ? null : () => db.del(x.id));
  };
  if (!pre.amount) setTimeout(() => a.focus(), 80);
}
function editBudget() {
  const b = sheet(`<h3>Budget du mois</h3><form id="bf"><div class="amt"><input id="ba" type="text" inputmode="numeric" value="${String(conf().budget).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}" aria-label="Budget en dinars"><span>DA</span></div><button class="btn">Enregistrer</button><button type="button" class="btn ghost" data-close>Annuler</button></form>`);
  const a = b.querySelector('#ba'); a.oninput = () => a.value = a.value.replace(/[^0-9]/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  b.querySelector('#bf').onsubmit = e => { e.preventDefault(); db.put('conf', { id: 'conf', ...conf(), budget: +a.value.replace(/\s/g, '') || 0 }); close(b); };
}
function settle() {
  const couple = members().filter(isCouple), all = exps();
  const bal = {}; couple.forEach(m => bal[m.id] = 0);
  for (const e of all) { if (!(e.payer in bal)) continue; if (e.cat === 'settle') { bal[e.payer] += e.amount; if (e.to in bal) bal[e.to] -= e.amount; continue; } bal[e.payer] += e.amount; couple.forEach(m => bal[m.id] -= e.amount / couple.length); }
  const pos = couple.filter(m => bal[m.id] > .5).map(m => [m.id, bal[m.id]]), neg = couple.filter(m => bal[m.id] < -.5).map(m => [m.id, -bal[m.id]]);
  const made = [];
  while (pos.length && neg.length) { const a = Math.round(Math.min(pos[0][1], neg[0][1])); made.push(save('exp', { cat: 'settle', title: 'Remboursement', payer: neg[0][0], to: pos[0][0], amount: a, date: today() })); pos[0][1] -= a; neg[0][1] -= a; if (pos[0][1] < .5) pos.shift(); if (neg[0][1] < .5) neg.shift(); }
  feed('a équilibré les comptes', made.map(x => da(x.amount)).join(', '));
  toast('Remboursement noté, vous êtes à égalité', () => made.forEach(x => db.del(x.id)));
}

/* ---------- scan de ticket ---------- */
const norm = t => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/œ/g, 'oe');
const match = n => shop().find(s => !s.done && norm(n).includes(norm(s.name).split(' ')[0]) && norm(s.name).split(' ')[0].length > 2);
function scan() {
  app.querySelectorAll('.toast,.sheet-bg').forEach(x => x.remove());
  const c = document.createElement('div'); c.className = 'cam'; c.setAttribute('role', 'dialog'); c.setAttribute('aria-label', 'Scanner un ticket');
  c.innerHTML = `<div class="tb2"><button data-x aria-label="Fermer">${ico('x')}</button><span style="font-weight:800">Ticket de caisse</span><span style="width:44px"></span></div>
  <div class="vf" id="vf"><div style="text-align:center;padding:20px;opacity:.85">${ico('camera', 48)}<p>Prends le ticket bien à plat,<br>en entier et bien éclairé.</p></div>
  <span class="cn c1"></span><span class="cn c2"></span><span class="cn c3"></span><span class="cn c4"></span></div>
  <div class="msg" id="cmsg">La lecture se fait sur ton téléphone</div>
  <div class="shut"><label>${ico('image', 26)}Galerie<input type="file" accept="image/*" id="gal"></label><label class="sh" aria-label="Prendre la photo"><i></i><input type="file" accept="image/*" capture="environment" id="cap"></label><button class="gh" data-manual>${ico('edit', 24)}À la main</button></div>`;
  app.appendChild(c);
  c.querySelector('[data-x]').onclick = () => c.remove();
  c.querySelector('[data-manual]').onclick = () => { c.remove(); addExp({ cat: 'alim' }); };
  const go = async f => {
    if (!f) return;
    const v = c.querySelector('#vf'), im = new Image(); im.src = URL.createObjectURL(f); im.alt = ''; v.querySelector('div')?.remove(); v.prepend(im);
    v.insertAdjacentHTML('beforeend', '<span class="sweep"></span>'); c.querySelector('.shut').style.visibility = 'hidden';
    const msg = c.querySelector('#cmsg'); msg.textContent = 'Lecture du ticket…';
    try {
      const { readReceipt } = await import('./ocr.js');
      const r = await readReceipt(f, p => msg.textContent = 'Lecture du ticket… ' + Math.round(p * 100) + ' %');
      c.remove();
      if (!r.items.length && !r.total) { toast("Je n'ai pas réussi à lire ce ticket, saisis-le à la main"); addExp({ cat: 'alim' }); return; }
      review(r);
    } catch (e) { c.remove(); toast('Lecture impossible (connexion ?) · saisie à la main'); addExp({ cat: 'alim' }); }
  };
  c.querySelector('#gal').onchange = e => go(e.target.files[0]);
  c.querySelector('#cap').onchange = e => go(e.target.files[0]);
}
function review(R) {
  const L = R.items.map(l => ({ ...l, on: true, m: match(l.n) }));
  let p = meId, tick = true, cat = 'alim';
  const couple = members().filter(isCouple);
  const b = sheet(`<h3>Vérifie le ticket</h3><div class="store"><span class="ic" style="width:40px;height:40px;border-radius:12px;background:var(--c-ach);color:#fff;display:grid;place-items:center;flex:none">${ico('cart', 20)}</span><input class="big" style="border-width:1px;height:44px;font-size:16px" id="rs" value="${esc(R.store)}" aria-label="Magasin"></div>
  <p class="meta" style="margin:4px 2px 0">${L.length} article${L.length > 1 ? 's' : ''} lu${L.length > 1 ? 's' : ''}. Touche un prix ou une quantité pour corriger, le total se recalcule. Décoche une ligne mal lue.</p>
  <div id="rls"></div>
  <div class="rtot"><span>Total</span><b id="rt"></b></div>
  ${R.total && Math.abs(R.total - R.items.reduce((a, i) => a + i.a, 0)) > 1 ? `<button type="button" class="chip" id="usetot" style="width:100%;justify-content:center">Utiliser le total imprimé : ${da(R.total)}</button>` : ''}
  <div class="fl">Catégorie</div><div class="pick" id="rc">${Object.entries(EC).map(([k, x]) => chip('c', k, dot(x.v) + x.n, k === cat)).join('')}</div>
  <div class="fl">Payé par</div><div class="pick" id="rp">${couple.map(m => chip('p', m.id, m.id === meId ? 'Moi' : esc(m.name), m.id === p)).join('')}</div>
  <button type="button" class="chip on" id="rtick" style="margin-top:12px;width:100%;justify-content:center">${ico('check', 18)} Cocher les articles trouvés dans la liste</button>
  <button class="btn" id="rok">Valider le ticket</button><button type="button" class="btn ghost" data-close>Annuler</button>`);
  let forced = 0;
  const sum = () => forced || L.filter(l => l.on).reduce((a, l) => a + (+l.a || 0), 0);
  const draw = () => {
    b.querySelector('#rls').innerHTML = `<div class="rlh"><span></span><span>Produit</span><span>Prix unit.</span><span>Qté</span><span>Total</span></div>` + L.map((l, i) => `<div class="rl2${l.on ? '' : ' off'}"><button class="chk" data-i="${i}" aria-label="${l.on ? 'Retirer' : 'Garder'} ${esc(l.n)}"><span style="${l.on ? 'background:var(--pri);border-color:var(--pri);color:var(--onpri)' : ''}">${l.on ? ico('check', 16) : ''}</span></button><span class="rn"><input class="nmi" data-f="n" data-k="${i}" value="${esc(l.n)}" aria-label="Nom du produit">${l.m ? `<span class="ok">${ico('check', 13)}Sur la liste</span>` : ''}</span><input class="pin" data-f="pu" data-k="${i}" inputmode="decimal" value="${fnum(l.pu)}" aria-label="Prix unitaire de ${esc(l.n)}"><span class="qx"><input class="pin" data-f="q" data-k="${i}" inputmode="decimal" value="${fnum(l.q)}" aria-label="Quantité de ${esc(l.n)}">${l.unit ? `<small>${esc(l.unit)}</small>` : ''}</span><b class="lt2" id="lt${i}">${da(l.a)}</b></div>`).join('') + `<button type="button" class="chip" id="addl" style="margin-top:8px">${ico('plus', 16)}Ajouter une ligne</button>`;
    b.querySelector('#rt').textContent = da(sum());
  };
  draw();
  b.querySelector('#rls').addEventListener('click', e => { const x = e.target.closest('[data-i]'); if (!x) return; L[x.dataset.i].on = !L[x.dataset.i].on; forced = 0; draw(); });
  b.querySelector('#rls').addEventListener('input', e => {
    const x = e.target.closest('[data-f]'); if (!x) return; const l = L[x.dataset.k], f = x.dataset.f;
    if (f === 'n') { l.n = x.value; return; }
    l[f] = pnum(x.value); l.a = Math.round((l.pu || 0) * (l.q || 0) * 100) / 100; forced = 0;
    b.querySelector('#lt' + x.dataset.k).textContent = da(l.a); b.querySelector('#rt').textContent = da(sum());
  });
  b.querySelector('#rls').addEventListener('click', e => { if (e.target.closest('#addl')) { L.push({ n: '', pu: 0, q: 1, a: 0, on: true }); draw(); b.querySelector(`[data-f=n][data-k="${L.length - 1}"]`)?.focus(); } });
  b.querySelector('#usetot')?.addEventListener('click', e => { forced = R.total; e.currentTarget.classList.add('on'); b.querySelector('#rt').textContent = da(sum()); });
  pick(b, '#rc', (g, v) => cat = v); pick(b, '#rp', (g, v) => p = v);
  b.querySelector('#rtick').onclick = e => { tick = !tick; e.currentTarget.classList.toggle('on', tick); };
  b.querySelector('#rok').onclick = () => {
    const tot = sum(); if (!tot) { close(b); return; }
    let n = 0; if (tick) L.filter(l => l.on && l.m).forEach(l => { const s = db.get(l.m.id); if (s && !s.done) { save('shop', { ...s, done: true }); n++; } });
    const st = b.querySelector('#rs').value.trim() || 'Ticket de caisse';
    save('exp', { title: st, cat, payer: p, amount: Math.round(tot), date: today(), items: L.filter(l => l.on && (l.n || l.a)).map(l => ({ n: l.n.trim(), pu: l.pu, q: l.q, unit: l.unit || '', a: l.a })) });
    feed('a scanné un ticket', st + ' · ' + da(tot));
    b.remove(); S.tab = 'exp'; render(); toast('Ticket ajouté · ' + da(tot) + (n ? ' · ' + n + ' article' + (n > 1 ? 's' : '') + ' coché' + (n > 1 ? 's' : '') : ''));
  };
}

/* ---------- membres ---------- */
function addMember() {
  let rel = members().some(m => m.rel === 'Partenaire' && !m.admin) ? 'Enfant' : 'Partenaire', access = 'mine';
  const b = sheet(`<h3>Ajouter un membre</h3><form id="mf"><label class="fl" for="mn">Prénom</label><input class="big" style="border-width:1px" id="mn" type="text" placeholder="Ex. Yasmine" autocomplete="off">
  <div class="fl">Lien</div><div class="pick" id="mr">${RELS.map(v => chip('rel', v, v, v === rel)).join('')}</div>
  <div id="acc"></div>
  <button class="btn" id="mok" disabled>Créer l'invitation</button><button type="button" class="btn ghost" data-close>Annuler</button></form>`);
  const accBox = () => { b.querySelector('#acc').innerHTML = rel === 'Partenaire' ? '<p class="meta" style="margin:10px 2px 0">Le ou la partenaire voit toute la maison et partage les dépenses avec toi.</p>' : `<div class="fl">Ce qu'il ou elle peut voir</div><div class="pick">${chip('acc', 'mine', 'Ses tâches seulement', access === 'mine')}${chip('acc', 'all', 'Toute la maison', access === 'all')}</div><p class="meta" style="margin:10px 2px 0">Les dépenses restent visibles seulement par le couple.</p>`; };
  accBox();
  const n = b.querySelector('#mn'), ok = b.querySelector('#mok'); n.oninput = () => ok.disabled = !n.value.trim();
  b.querySelector('#mf').addEventListener('click', e => { const x = e.target.closest('[data-g]'); if (!x) return; if (x.dataset.g === 'rel') { rel = x.dataset.v; accBox(); } else access = x.dataset.v; x.parentNode.querySelectorAll('.chip').forEach(y => y.classList.toggle('on', y === x)); });
  b.querySelector('#mf').onsubmit = e => {
    e.preventDefault(); const nm = cap(n.value.trim()); if (!nm) return;
    const m = db.put('member', { name: nm, rel, access: rel === 'Partenaire' ? 'all' : access, color: MCOL[members().length % MCOL.length], at: Date.now(), claimed: false, by: meId });
    feed('a invité', nm);
    invite(m, b);
  };
  setTimeout(() => n.focus(), 80);
}
function invite(m, b) {
  const h = db.getHouse();
  const inner = h?.code
    ? `<h3>Invitation prête pour ${esc(m.name)}</h3><p style="margin:0;color:var(--mut)">${esc(m.name)} installe RéSo Home, choisit « J'ai un code d'invitation » et entre ce code, puis se choisit dans la liste.</p>
    <div class="code"><b>${esc(h.code)}</b><button class="chip" data-copy>${ico('copy', 16)}Copier</button></div>
    <button class="btn" data-sharecode>${ico('share', 18)} Envoyer l'invitation</button><button class="btn ghost" data-close>Terminé</button>`
    : `<h3>${esc(m.name)} est ajouté·e</h3><p style="margin:0;color:var(--mut)">Tu peux déjà lui confier des tâches. Pour que ${esc(m.name)} ait l'app sur son téléphone, active la synchronisation dans Maison &gt; Réglages.</p><button class="btn" data-close>Terminé</button>`;
  if (!b) b = sheet('');
  b.querySelector('.sheet').innerHTML = `<div class="grab"></div>${inner}`;
  b.querySelector('[data-copy]')?.addEventListener('click', () => copy(h.code));
  b.querySelector('[data-sharecode]')?.addEventListener('click', () => shareCode(m.name));
}
async function copy(t) { try { await navigator.clipboard.writeText(t); toast('Code copié'); } catch { toast(t); } }
async function shareCode(name) {
  const h = db.getHouse(); const url = import.meta.env.VITE_PUBLIC_URL || '';
  const text = `${name ? name + ', r' : 'R'}ejoins notre maison sur RéSo Home ! Code d'invitation : ${h.code}${url ? '\nApp : ' + url : ''}`;
  if (navigator.share) { try { await navigator.share({ title: 'RéSo Home', text }); return; } catch { } }
  copy(text);
}
function memberSheet(m) {
  const mine = m.id === meId, canEdit = isCouple(me()) && !m.admin;
  const b = sheet(`<div style="display:flex;gap:12px;align-items:center;margin-bottom:12px">${av(m.id)}<h3 style="margin:0">${esc(m.name)}${mine ? ' (moi)' : ''}</h3></div>
  <dl class="dl"><dt>Lien</dt><dd>${m.admin ? 'Administrateur' : esc(m.rel)}</dd><dt>Voit</dt><dd>${isCouple(m) || m.access === 'all' ? 'Toute la maison' : 'Ses tâches seulement'}</dd><dt>Dépenses</dt><dd>${isCouple(m) ? 'Oui' : 'Non'}</dd><dt>App</dt><dd>${m.claimed ? 'Installée' : 'Invitation en attente'}</dd></dl>
  ${!m.claimed && db.getHouse()?.code ? '<button class="btn ghost" data-inv>Revoir le code d’invitation</button>' : ''}
  ${canEdit && !mine ? `<button class="btn ghost" data-rm>${ico('trash', 18)} Retirer du foyer</button>` : ''}
  ${mine ? `<button class="btn ghost" data-leave>${ico('out', 18)} Déconnecter cet appareil</button>` : ''}
  <button class="btn" data-close>Fermer</button>`);
  b.querySelector('[data-inv]')?.addEventListener('click', () => invite(m, b));
  b.querySelector('[data-rm]')?.addEventListener('click', () => { b.remove(); db.del(m.id); toast(m.name + ' retiré·e du foyer', () => db.put('member', m)); });
  b.querySelector('[data-leave]')?.addEventListener('click', () => {
    b.querySelector('.sheet').innerHTML = `<div class="grab"></div><h3>Déconnecter cet appareil ?</h3><p style="color:var(--mut);margin:0">Les données restent sur le serveur pour les autres membres. Tu pourras revenir avec le code du foyer${db.getHouse()?.code ? ' <b>' + esc(db.getHouse().code) + '</b>' : ''}.${db.getHouse()?.local ? ' <b>Attention : sans synchronisation, les données de cet appareil seront perdues.</b>' : ''}</p><button class="btn" id="yes">Déconnecter</button><button class="btn ghost" data-close>Annuler</button>`;
    b.querySelector('#yes').onclick = async () => { b.remove(); await db.signOut(); meId = null; LS.del('rsh-me'); LS.del('rsh-linked'); db.leaveHouse(); render(); };
  });
}
function syncSheet() {
  const h = db.getHouse(), c = db.config();
  const b = sheet(`<h3>Synchronisation</h3>
  <dl class="dl"><dt>État</dt><dd>${syncTxt()}</dd>${h?.code ? `<dt>Code foyer</dt><dd>${esc(h.code)}</dd>` : ''}${db.status.lastSync ? `<dt>Dernière</dt><dd>${ago(db.status.lastSync)}</dd>` : ''}</dl>
  ${db.status.error ? `<p class="meta">${esc(db.status.error)}</p>` : ''}
  ${(!h || h.local) && c.url ? `<button class="btn" id="up">${ico('cloud', 18)} Activer la synchro pour ce foyer</button>` : ''}
  <details style="margin-top:14px"><summary class="meta" style="cursor:pointer">Serveur (avancé)</summary>
  <div class="fl">URL Supabase</div><input class="big" style="border-width:1px;font-size:14px" id="su" value="${esc(c.url)}">
  <div class="fl">Clé publique</div><input class="big" style="border-width:1px;font-size:14px" id="sk" value="${esc(c.key)}">
  <button class="btn ghost" id="ss">Enregistrer le serveur</button></details>
  <button class="btn" data-close>Fermer</button>`);
  b.querySelector('#up')?.addEventListener('click', async () => { try { await db.createHouse(); toast('Synchro activée · code ' + db.getHouse().code); close(b); } catch (e) { toast('Échec : ' + e.message); } });
  b.querySelector('#ss').onclick = () => { db.setConfig(b.querySelector('#su').value, b.querySelector('#sk').value); toast('Serveur enregistré'); close(b); };
  db.sync().then(() => { const d = b.querySelector('.dl dd'); if (d) d.textContent = syncTxt(); });
}

/* ---------- notifications ---------- */
function pushIn(by, text, type) {
  if (type && !N.prefs().types[type]) return;
  pushes.unshift({ p: by, t: text, at: Date.now() }); pushes = pushes.slice(0, 50); LS.set('rsh-pushes', pushes);
  if (S.tab !== 'notif') { unread++; LS.set('rsh-unread', unread); }
  N.now('RéSo Home', text, type);
  if (!document.hidden) {
    app.querySelectorAll('.push').forEach(x => x.remove());
    const b = document.createElement('button'); b.className = 'push';
    b.innerHTML = `<span class="logo"><b style="display:inline;font-size:12px">R</b>SH</span><span class="tb" style="min-height:0"><b>RéSo Home <small>· maintenant</small></b><p></p></span>`; b.querySelector('p').textContent = text;
    b.onclick = () => { b.remove(); openNotif(); };
    app.appendChild(b); setTimeout(() => b.remove(), 4500);
  }
}
function openNotif() { unread = 0; LS.set('rsh-unread', 0); if (S.tab !== 'notif') S.from = S.tab; S.tab = 'notif'; render(); }
db.onRemote(changes => {
  for (const { prev, rec } of changes) {
    const d = rec.data; if (rec.deleted || !d.by || d.by === meId) continue;
    const who = mem(d.by).name;
    if (rec.kind === 'task') {
      if (d.who === meId && (!prev || prev.data.who !== meId) && !d.done) pushIn(d.by, `${who} t'a confié : ${d.title}`, 'assign');
    } else if (rec.kind === 'shop' && !prev) pushIn(d.by, `${who} a ajouté ${d.name} aux courses`, 'shop');
    else if (rec.kind === 'exp' && !prev && seesExp() && d.cat !== 'settle') pushIn(d.by, `${who} a ajouté une dépense : ${d.title} · ${da(d.amount)}`, 'exp');
    else if (rec.kind === 'event' && !prev && visible(d.who)) pushIn(d.by, `${who} a ajouté le RDV ${d.title} (${dayLabel(d.date).toLowerCase()})`, 'event');
  }
});
function remind() {
  if (!meId) return;
  N.reschedule(N.reminders(tasks().filter(t => t.who === meId), events().filter(e => e.who === meId || e.who === 'all')));
}
N.onWebReminder(t => pushIn(null, t));
async function permBox() {
  const el = $('perm'); if (!el) return;
  const p = await N.permission();
  if (p === 'granted' || p === 'unsupported') { el.innerHTML = ''; return; }
  el.innerHTML = `<div class="hint">${ico('bell', 20)}<span>${p === 'denied' ? 'Les notifications sont bloquées. Autorise-les dans les réglages du téléphone.' : 'Autorise les notifications pour être prévenu·e.'}</span>${p !== 'denied' ? '<button data-perm>Autoriser</button>' : ''}</div>`;
}

/* ---------- accueil / connexion ---------- */
const LOGO = '<div class="logo" aria-hidden="true" style="width:84px;height:84px;font-size:26px;border-radius:26px;margin:0 auto 16px"><b>R</b>SH<i class="dt"></i></div>';
const acctName = () => db.authState.session?.user?.user_metadata?.name || '';
const acctEmail = () => db.authState.session?.user?.email || '';
const field = (id, label, type, ph, ac) => `<label class="fl" for="${id}" style="text-align:left">${label}</label><input class="big" style="border-width:1px" id="${id}" type="${type}" placeholder="${ph}" autocomplete="${ac}"${type === 'email' ? ' inputmode="email" autocapitalize="off"' : ''}>`;
const eye = id => `<button type="button" class="chip" data-eye="${id}" style="margin-top:6px">Afficher le mot de passe</button>`;
function onboarding(step) {
  $('head').innerHTML = ''; $('scope').hidden = true; $('nav').hidden = true;
  const logged = !!db.authState.session, h = db.getHouse(), auth = db.authEnabled();
  if (!step) step = auth && !logged ? (meId && h ? 'secure' : 'start') : h ? 'who' : 'house';
  const views = {
    start: () => `<div class="ob">${LOGO}<h1>RéSo Home</h1><p class="meta" style="justify-content:center;font-size:16px">La maison, à deux, et avec la famille.</p>
      <button class="btn" data-ob="login">Se connecter</button><button class="btn ghost" data-ob="signup">Créer un compte</button></div>`,
    secure: () => `<div class="ob">${LOGO}<h2>Protège ta maison</h2><p class="meta" style="justify-content:center">Crée ton compte avec ton e-mail et un mot de passe. Tu pourras te reconnecter sur un autre téléphone sans rien perdre.</p>
      <button class="btn" data-ob="signup">Créer mon compte</button><button class="btn ghost" data-ob="login">J'ai déjà un compte</button></div>`,
    signup: () => `<div class="ob">${LOGO}<h2>Créer un compte</h2><form id="obsu">${meId && me() ? '' : field('obn', 'Prénom', 'text', 'Ex. Raouf', 'given-name')}${field('obe', 'E-mail', 'email', 'toi@exemple.com', 'email')}${field('obp', 'Mot de passe (6 caractères minimum)', 'password', '••••••', 'new-password')}${eye('obp')}
      <button class="btn" id="obok">Créer mon compte</button><button type="button" class="btn ghost" data-ob="${meId && me() ? 'secure' : 'start'}">Retour</button></form><p class="meta obm" id="obm"></p></div>`,
    login: () => `<div class="ob">${LOGO}<h2>Se connecter</h2><form id="obli">${field('obe', 'E-mail', 'email', 'toi@exemple.com', 'email')}${field('obp', 'Mot de passe', 'password', '••••••', 'current-password')}${eye('obp')}
      <button class="btn" id="obok">Se connecter</button><button type="button" class="btn ghost" data-ob="forgot">Mot de passe oublié ?</button><button type="button" class="btn ghost" data-ob="${meId && me() ? 'secure' : 'start'}">Retour</button></form><p class="meta obm" id="obm"></p></div>`,
    forgot: () => `<div class="ob">${LOGO}<h2>Mot de passe oublié</h2><p class="meta" style="justify-content:center">Tu vas recevoir un lien par e-mail pour choisir un nouveau mot de passe.</p><form id="obfg">${field('obe', 'E-mail', 'email', 'toi@exemple.com', 'email')}<button class="btn" id="obok">Envoyer le lien</button><button type="button" class="btn ghost" data-ob="login">Retour</button></form><p class="meta obm" id="obm"></p></div>`,
    confirm: () => `<div class="ob">${LOGO}<h2>Vérifie ta boîte mail</h2><p class="meta" style="justify-content:center">Nous avons envoyé un lien de confirmation à <b>${esc(LS.get('rsh-pending-email', ''))}</b>. Clique dessus (regarde aussi dans les spams), puis reviens ici pour te connecter.</p><button class="btn" data-ob="login">J'ai confirmé, me connecter</button><button class="btn ghost" id="obrs2">Renvoyer l’e-mail</button><button class="btn ghost" data-ob="start">Retour</button><p class="meta obm" id="obm"></p></div>`,
    house: () => `<div class="ob">${LOGO}<h2>Bonjour ${esc(acctName() || '')} !</h2><p class="meta" style="justify-content:center">${esc(acctEmail())}</p>
      <button class="btn" data-ob="create">Créer notre maison</button><button class="btn ghost" data-ob="join">J'ai un code d'invitation</button>${auth ? '<button class="btn ghost" data-ob="logout">Se déconnecter</button>' : ''}</div>`,
    create: () => `<div class="ob">${LOGO}<h2>Ton prénom</h2><form id="obf"><input class="big" id="obn" placeholder="Ex. Raouf" autocomplete="given-name" value="${esc(acctName())}"><button class="btn" id="obok">Créer la maison</button><button type="button" class="btn ghost" data-ob="house">Retour</button></form><p class="meta obm" id="obm"></p></div>`,
    join: () => `<div class="ob">${LOGO}<h2>Code d'invitation</h2><form id="obj"><input class="big" id="obc" placeholder="Ex. K7PM2QXA" autocapitalize="characters" autocomplete="off" style="text-align:center;letter-spacing:.1em;font-weight:800"><button class="btn" id="objok" disabled>Rejoindre</button><button type="button" class="btn ghost" data-ob="house">Retour</button></form><p class="meta obm" id="obm"></p></div>`,
    who: () => { const ms = members(); return `<div class="ob">${LOGO}<h2>Qui es-tu ?</h2><div class="mems">${ms.map(m => `<button class="mem" data-me="${m.id}" style="width:100%;text-align:left">${av(m.id)}<span class="tb" style="min-height:0"><span class="tt">${esc(m.name)}</span><span class="meta">${esc(m.admin ? 'Administrateur' : m.rel)}${m.claimed ? ' · déjà connecté·e' : ''}</span></span></button>`).join('')}</div>${ms.length ? '' : '<p class="meta">Chargement…</p>'}<button class="btn ghost" data-ob="newme">Je ne suis pas dans la liste</button><button class="btn ghost" data-ob="leave">Ce n'est pas la bonne maison</button></div>`; },
    newme: () => `<div class="ob">${LOGO}<h2>Ton prénom</h2><form id="obnm"><input class="big" id="obn2" placeholder="Ex. Yasmine" autocomplete="given-name" value="${esc(acctName())}"><button class="btn">Rejoindre la maison</button><button type="button" class="btn ghost" data-ob="who">Retour</button></form></div>`,
  };
  scr.innerHTML = views[step]();
  const msg = t => { const m = $('obm'); if (m) m.textContent = t; };
  const busy = (on, t) => { const b = $('obok'); if (b) b.disabled = on; if (t !== undefined) msg(t); };
  const val = id => ($(id)?.value || '').trim();
  scr.querySelector('input')?.focus();
  // créer un compte
  $('obsu')?.addEventListener('submit', async e => {
    e.preventDefault(); const name = cap(val('obn') || me()?.name || ''), email = val('obe'), pw = $('obp').value;
    if (!email || !pw || (!name && !me())) return msg('Remplis tous les champs.');
    busy(true, 'Création du compte…');
    try {
      const r = await db.signUp(email, pw, name);
      if (!r.session) { LS.set('rsh-pending-email', email); return onboarding('confirm'); }
      await afterLogin();
    } catch (err) { busy(false, err.message); }
  });
  // se connecter
  $('obli')?.addEventListener('submit', async e => {
    e.preventDefault(); busy(true, 'Connexion…');
    try { await db.signIn(val('obe'), $('obp').value); await afterLogin(); } catch (err) {
      busy(false, err.message);
      if (/pas encore confirmé/.test(err.message) && !$('obrs')) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'btn ghost'; b.id = 'obrs'; b.textContent = 'Renvoyer l’e-mail de confirmation';
        b.onclick = () => resend(val('obe'), b); $('obm').after(b);
      }
    }
  });
  async function resend(email, b) {
    if (!email) return msg('Écris ton e-mail.');
    b.disabled = true; msg('Envoi…');
    try { await db.resendConfirm(email); LS.set('rsh-pending-email', email); msg('E-mail renvoyé à ' + email + '. Regarde aussi dans les spams.'); }
    catch (err) { msg(err.message); } finally { setTimeout(() => { b.disabled = false; }, 30000); }
  }
  $('obrs2')?.addEventListener('click', e => resend(LS.get('rsh-pending-email', ''), e.currentTarget));
  // mot de passe oublié
  $('obfg')?.addEventListener('submit', async e => {
    e.preventDefault(); if (!val('obe')) return; busy(true, 'Envoi…');
    try { await db.resetPassword(val('obe')); busy(false, 'Lien envoyé ! Ouvre l’e-mail et suis le lien.'); } catch (err) { busy(false, err.message); }
  });
  // créer la maison
  $('obf')?.addEventListener('submit', async e => {
    e.preventDefault(); const name = val('obn'); if (!name) return; busy(true, 'Création…');
    await db.createHouse();
    const m = db.put('member', { name: cap(name), rel: 'Partenaire', admin: true, access: 'all', color: MCOL[0], at: Date.now(), claimed: true });
    db.put('member', { ...m, by: m.id }); meId = m.id; LS.set('rsh-me', meId);
    db.put('conf', { id: 'conf', budget: 60000 });
    feed('a créé la maison', 'RéSo Home');
    await link();
    S.tab = 'today'; render(); setTimeout(() => { toast('Maison créée. Invite ta ou ton partenaire depuis Maison.'); }, 300);
  });
  $('obnm')?.addEventListener('submit', e => { e.preventDefault(); const v = val('obn2'); if (!v) return; const m = db.put('member', { name: cap(v), rel: 'Autre', access: 'mine', color: MCOL[members().length % MCOL.length], at: Date.now(), claimed: false }); claim(m.id); });
  const c = $('obc');
  if (c) { c.oninput = () => { c.value = c.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); $('objok').disabled = c.value.length < 6; }; $('obj').onsubmit = async e => {
    e.preventDefault(); $('objok').disabled = true; msg('Recherche de la maison…');
    try { await db.joinHouse(c.value); onboarding('who'); } catch (err) { msg(err.message === 'Code inconnu' ? 'Code inconnu, vérifie-le.' : 'Connexion impossible : ' + err.message); $('objok').disabled = false; }
  }; }
}
// après connexion : retrouver la maison liée au compte, ou lier la maison de cet appareil
async function afterLogin() {
  if (meId && me() && db.getHouse() && !db.getHouse().local) { await link(); S.tab = 'today'; render(); toast('Compte créé, ta maison est protégée'); return; }
  let h = null; try { h = await db.myHouse(); } catch { }
  if (h && h.id) {
    await db.adoptHouse(h);
    if (h.member && db.get(h.member)) { meId = h.member; LS.set('rsh-me', meId); S.tab = 'today'; render(); toast('Bon retour ' + (me()?.name || '') + ' !'); return; }
    return onboarding('who');
  }
  onboarding('house');
}
async function link() { try { await db.linkAccount(meId); LS.set('rsh-linked', db.authState.session?.user?.id || ''); } catch (e) { console.warn('liaison compte', e); } }
function claim(id) {
  const m = db.get(id); if (!m) return;
  meId = id; LS.set('rsh-me', id); save('member', { ...m, claimed: true, at: m.at, email: acctEmail() || m.email });
  feed('a rejoint la maison', '');
  link();
  S.tab = 'today'; S.scope = 'me'; render(); toast('Bienvenue ' + m.name + ' !');
  setTimeout(() => N.askPermission(), 1500);
}
function accountSheet() {
  const b = sheet(`<h3>Mon compte</h3><dl class="dl"><dt>E-mail</dt><dd>${esc(acctEmail())}</dd><dt>Maison</dt><dd>${esc(db.getHouse()?.code || '')}</dd></dl>
  <form id="pwf"><div class="fl">Nouveau mot de passe</div><input class="big" style="border-width:1px" id="npw" type="password" autocomplete="new-password" placeholder="6 caractères minimum"><button class="btn ghost" id="pwok">Changer le mot de passe</button></form>
  <button class="btn ghost" id="lo">${ico('out', 18)} Se déconnecter</button><button class="btn" data-close>Fermer</button>`);
  b.querySelector('#pwf').onsubmit = async e => { e.preventDefault(); const v = b.querySelector('#npw').value; if (v.length < 6) return toast('6 caractères minimum'); try { await db.updatePassword(v); toast('Mot de passe changé'); close(b); } catch (err) { toast(err.message); } };
  b.querySelector('#lo').onclick = () => {
    b.querySelector('.sheet').innerHTML = `<div class="grab"></div><h3>Se déconnecter ?</h3><p style="color:var(--mut);margin:0">Tes données restent sur le serveur. Reconnecte-toi avec ton e-mail et ton mot de passe pour les retrouver.</p><button class="btn" id="yes">Se déconnecter</button><button class="btn ghost" data-close>Annuler</button>`;
    b.querySelector('#yes').onclick = async () => { b.remove(); await db.signOut(); meId = null; LS.del('rsh-me'); LS.del('rsh-linked'); db.leaveHouse(); render(); };
  };
}
function recoverySheet() {
  const b = sheet(`<h3>Nouveau mot de passe</h3><form id="rpf"><input class="big" style="border-width:1px" id="rpw" type="password" autocomplete="new-password" placeholder="6 caractères minimum"><button class="btn">Enregistrer</button></form>`);
  b.querySelector('#rpf').onsubmit = async e => { e.preventDefault(); const v = b.querySelector('#rpw').value; if (v.length < 6) return toast('6 caractères minimum'); try { await db.updatePassword(v); b.remove(); toast('Mot de passe changé'); afterLogin(); } catch (err) { toast(err.message); } };
}
db.onAuth(ev => { if (ev === 'PASSWORD_RECOVERY') setTimeout(recoverySheet, 300); });

/* ---------- gestes ---------- */
let sw = null;
scr.addEventListener('pointerdown', e => { const r = e.target.closest('.row'); if (!r) return; sw = { r, f: r.querySelector('.face'), x: e.clientX, y: e.clientY, dx: 0, on: false }; });
scr.addEventListener('pointermove', e => {
  if (!sw) return; const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
  if (!sw.on) { if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { sw = null; return; } if (Math.abs(dx) > 10) { sw.on = true; sw.f.classList.add('drag'); sw.r.setPointerCapture?.(e.pointerId); } }
  if (sw.on) { sw.dx = dx; sw.f.style.transform = `translateX(${dx}px)`; sw.r.querySelector('.bgL').style.opacity = dx > 0 ? 1 : 0; sw.r.querySelector('.bgR').style.opacity = dx < 0 ? 1 : 0; }
});
const end = () => {
  if (!sw) return; const { f, dx, on, r } = sw; sw = null; if (!on) return; f.classList.remove('drag');
  r.dataset.swiped = 1; setTimeout(() => delete r.dataset.swiped, 50);
  const t = db.get(r.dataset.id);
  if (dx > 90) { f.style.transform = 'translateX(100%)'; setTimeout(() => complete(t), 160); }
  else if (dx < -90) { f.style.transform = 'translateX(-100%)'; setTimeout(() => { hand(t); render(1); }, 160); }
  else { f.style.transform = ''; r.querySelectorAll('.bgL,.bgR').forEach(x => x.style.opacity = 0); }
};
scr.addEventListener('pointerup', end); scr.addEventListener('pointercancel', end);

/* ---------- clics ---------- */
app.addEventListener('click', e => {
  const g = k => e.target.closest('[' + k + ']'); let x;
  if (e.target.closest('[data-swiped]')) return;
  if (x = g('data-ob')) { const s = x.dataset.ob; if (s === 'leave') { db.leaveHouse(); onboarding('house'); } else if (s === 'logout') { db.signOut().then(() => onboarding('start')); } else onboarding(s); return; }
  if (x = g('data-eye')) { const i = $(x.dataset.eye); i.type = i.type === 'password' ? 'text' : 'password'; x.textContent = i.type === 'password' ? 'Afficher le mot de passe' : 'Masquer le mot de passe'; return; }
  if (g('data-account')) { accountSheet(); return; }
  if (x = g('data-me')) { claim(x.dataset.me); return; }
  if (g('data-mode')) { night = !night; LS.set('rsh-night', night); applyNight(); render(1); toast(night ? 'Mode nuit activé' : 'Mode jour activé'); return; }
  if (g('data-hint')) { hint = false; LS.set('rsh-hint', false); render(1); return; }
  if (g('data-bell')) { openNotif(); return; }
  if (x = g('data-tog')) { complete(db.get(x.dataset.tog)); return; }
  if (x = g('data-open')) { detail(db.get(x.dataset.open)); return; }
  if (x = g('data-ev')) { evDetail(db.get(x.dataset.ev)); return; }
  if (e.target.closest('#add')) { quickAdd(S.tab === 'shop' ? 'shop' : S.tab === 'cal' ? 'ev' : 'task', null, S.tab === 'cal' && S.calView === 'month' ? S.calDay || null : null); return; }
  if (x = g('data-tab')) { if (x.dataset.tab === 'notif') S.from = S.tab; S.tab = x.dataset.tab; S.month = 0; render(); return; }
  if (x = g('data-scope')) { S.scope = x.dataset.scope; render(1); return; }
  if (x = g('data-cat')) { S.cat = x.dataset.cat; S.tab = 'cat'; render(); return; }
  if (x = g('data-often')) { addShop(x.dataset.often); return; }
  if (x = g('data-cv')) { S.calView = x.dataset.cv; render(1); return; }
  if (x = g('data-cm')) { S.calM = (S.calM || 0) + +x.dataset.cm; S.calDay = null; render(1); return; }
  if (x = g('data-cday')) { S.calDay = x.dataset.cday; render(1); return; }
  if (x = g('data-shed')) { shopEdit(db.get(x.dataset.shed)); return; }
  if (x = g('data-sh')) { const s = db.get(x.dataset.sh); save('shop', { ...s, done: !s.done, at: s.at }); return; }
  if (g('data-clear')) {
    const dn = shop().filter(s => s.done); dn.forEach(s => db.del(s.id));
    const ol = often(); db.put('often', { id: 'often', list: [...new Set([...dn.map(s => s.name), ...ol])].slice(0, 10) });
    toast('Panier vidé · ' + dn.length + ' article' + (dn.length > 1 ? 's' : ''), seesExp() ? () => addExp({ cat: 'alim', title: 'Courses du ' + parse(today()).getDate() + ' ' + MOIS[new Date().getMonth()] }) : null, 'Ajouter la dépense'); return;
  }
  if (g('data-addexp')) { addExp(); return; }
  if (x = g('data-exp')) { const ex = db.get(x.dataset.exp); if (ex.cat === 'settle') { db.del(ex.id); toast('Remboursement annulé', () => db.put('exp', ex)); } else addExp(ex); return; }
  if (g('data-scan')) { scan(); return; }
  if (g('data-settle')) { settle(); return; }
  if (g('data-budget')) { editBudget(); return; }
  if (x = g('data-month')) { S.month = Math.min(0, S.month + +x.dataset.month); render(1); return; }
  if (g('data-addmem')) { addMember(); return; }
  if (x = g('data-mem')) { memberSheet(db.get(x.dataset.mem)); return; }
  if (g('data-share')) { shareCode(''); return; }
  if (g('data-sync')) { syncSheet(); return; }
  if (x = g('data-nt')) { const p = N.prefs(); p.types[x.dataset.nt] = !p.types[x.dataset.nt]; N.setPrefs({ types: p.types }); render(1); remind(); return; }
  if (g('data-dnd')) { N.setPrefs({ dnd: !N.prefs().dnd }); render(1); return; }
  if (x = g('data-snd')) { N.setPrefs({ sound: x.dataset.snd }); render(1); N.play(x.dataset.snd); toast('Son choisi : ' + N.SOUNDS.find(s => s.id === x.dataset.snd).n); remind(); return; }
  if (x = g('data-play')) { N.play(x.dataset.play); app.querySelectorAll('.play').forEach(p => p.classList.toggle('on', p === x)); setTimeout(() => x.classList.remove('on'), 900); return; }
  if (g('data-testpush')) { const o = others()[0]; pushIn(o?.id || meId, (o ? o.name + " t'a confié : " : 'Test : ') + 'Arroser les plantes'); return; }
  if (g('data-perm')) { N.askPermission().then(() => render(1)); return; }
});

/* ---------- démarrage ---------- */
(async () => {
  await db.initAuth().catch(() => { });
  if (db.authState.session && meId && db.getHouse() && !db.getHouse().local && LS.get('rsh-linked', '') !== db.authState.session.user.id) link();
  render();
  db.connect();
  remind();
})();
setInterval(() => { if (meId && S.tab === 'today' && !document.querySelector('.sheet-bg')) render(1); }, 5 * 60000); // passage de minuit
const sp = $('splash'); const hide = () => { sp.classList.add('out'); setTimeout(() => sp.remove(), 400); }; sp.onclick = hide; setTimeout(hide, 900);
if ('serviceWorker' in navigator && !N.isNative && import.meta.env.PROD) navigator.serviceWorker.register('sw.js').catch(() => { });
if (N.isNative) import('@capacitor/status-bar').then(({ StatusBar, Style }) => { const f = () => { StatusBar.setStyle({ style: night ? Style.Dark : Style.Light }).catch(() => { }); StatusBar.setBackgroundColor({ color: night ? '#121521' : '#F5F6FA' }).catch(() => { }); }; f(); app.addEventListener('click', () => setTimeout(f, 50)); }).catch(() => { });
if (import.meta.env.DEV) window.__rsh = { review, addExp };
