// Notifications et sons. Android (APK) : notifications locales programmées + son choisi.
// Web/iPhone : son + bandeau quand l'app est ouverte, notification système si autorisée.
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { LS } from './store.js';

export const SOUNDS = [
  { id: 'maison', n: 'Maison', d: 'Trois notes rondes, la signature RéSo Home' },
  { id: 'carillon', n: 'Carillon', d: 'Deux notes claires' },
  { id: 'goutte', n: 'Goutte', d: 'Court et discret' },
  { id: 'clochette', n: 'Clochette', d: 'Comme une sonnette de porte' },
  { id: 'harpe', n: 'Harpe', d: 'Petit arpège montant' },
  { id: 'pop', n: 'Pop', d: 'Une bulle, très bref' },
  { id: 'none', n: 'Vibreur seulement', d: 'Sans son' },
];
// types de notifications (interrupteurs)
export const TYPES = [
  { k: 'assign', t: 'On me confie une tâche', d: 'Tout de suite', ic: 'swap', v: '--c-deco', on: true },
  { k: 'due', t: 'Une échéance approche', d: 'La veille à 20:00', ic: 'clock', v: '--c-ent', on: true },
  { k: 'event', t: 'Un RDV commence bientôt', d: '1 h avant', ic: 'cal', v: '--c-rdv', on: true },
  { k: 'shop', t: 'La liste de courses change', d: 'Quand un article est ajouté', ic: 'cart', v: '--c-ach', on: false },
  { k: 'exp', t: 'Une dépense est ajoutée', d: 'Avec le montant', ic: 'wallet', v: '--c-ops', on: true },
];

const native = Capacitor.isNativePlatform();
export const isNative = native;
export const prefs = () => {
  const p = { sound: 'maison', on: true, dnd: true, types: {}, ...LS.get('rsh-notif', {}) };
  TYPES.forEach(t => { if (p.types[t.k] === undefined) p.types[t.k] = t.on; });
  return p;
};
const quiet = d => { const h = d.getHours(); return h >= 22 || h < 7; };
export const setPrefs = p => { LS.set('rsh-notif', { ...prefs(), ...p }); ensureChannel(); };

let audio = null;
export function play(id = prefs().sound) {
  if (id === 'none') { navigator.vibrate?.(120); return; }
  try { audio?.pause(); audio = new Audio(`sounds/${id}.wav`); audio.play().catch(() => {}); } catch {}
}

const chan = id => 'rsh-' + id;
async function ensureChannel() {
  if (!native || Capacitor.getPlatform() !== 'android') return;
  const s = prefs().sound;
  try {
    await LocalNotifications.createChannel({
      id: chan(s), name: 'RéSo Home · ' + (SOUNDS.find(x => x.id === s)?.n || s),
      importance: 4, visibility: 1, vibration: true,
      sound: s === 'none' ? undefined : s + '.wav',
    });
  } catch {}
}

export async function askPermission() {
  if (native) {
    const r = await LocalNotifications.requestPermissions();
    await ensureChannel();
    return r.display === 'granted';
  }
  if (!('Notification' in window)) return false;
  return (await Notification.requestPermission()) === 'granted';
}
export async function permission() {
  if (native) return (await LocalNotifications.checkPermissions()).display;
  return 'Notification' in window ? Notification.permission : 'unsupported';
}

let nid = 1;
// notification immédiate (changement fait par un autre membre)
export async function now(title, body, type) {
  const p = prefs(); if (!p.on || (type && !p.types[type])) return;
  if (p.dnd && quiet(new Date()) && document.hidden) return;
  if (!document.hidden) { play(); return; }
  if (native) {
    await LocalNotifications.schedule({ notifications: [{ id: 900000 + (nid++ % 99999), title, body, channelId: chan(p.sound), sound: p.sound === 'none' ? undefined : p.sound + '.wav' }] }).catch(() => {});
  } else if ('Notification' in window && Notification.permission === 'granted') {
    try { const reg = await navigator.serviceWorker?.getRegistration(); reg ? reg.showNotification(title, { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png' }) : new Notification(title, { body }); } catch {}
    play();
  }
}

// rappels programmés : tâche la veille à 20:00, RDV 1 h avant
const hash = s => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h) % 800000 + 1; };
export function reminders(tasks, events) {
  const list = [];
  const t0 = Date.now();
  const p = prefs();
  for (const t of p.types.due ? tasks : []) {
    if (t.done || !t.due) continue;
    let d, title;
    if (t.time) { d = new Date(t.due + 'T' + t.time + ':00'); title = 'C’est l’heure : ' + t.title; }
    else { d = new Date(t.due + 'T20:00:00'); d.setDate(d.getDate() - 1); title = 'Demain : ' + t.title; }
    if (d > t0) list.push({ id: hash('t' + t.id), at: d, title, body: t.desc || 'Rappel RéSo Home' });
  }
  for (const e of p.types.event ? events : []) {
    if (!e.date) continue;
    const d = new Date(e.date + 'T' + (e.time || '09:00') + ':00'); d.setHours(d.getHours() - 1);
    if (d > t0) list.push({ id: hash('e' + e.id), at: d, title: 'Dans 1 h : ' + e.title, body: e.place || 'Agenda commun' });
  }
  return list.sort((a, b) => a.at - b.at).slice(0, 60);
}

let last = '';
export async function reschedule(list) {
  const p = prefs();
  if (!native) { webList = p.on ? list : []; return; }
  const key = JSON.stringify([p, list.map(x => [x.id, +x.at, x.title])]);
  if (key === last) return; last = key;
  try {
    const pend = await LocalNotifications.getPending();
    const old = pend.notifications.filter(n => n.id < 900000);
    if (old.length) await LocalNotifications.cancel({ notifications: old.map(n => ({ id: n.id })) });
    if (!p.on || !list.length) return;
    await ensureChannel();
    await LocalNotifications.schedule({ notifications: list.map(x => ({ id: x.id, title: x.title, body: x.body, schedule: { at: x.at, allowWhileIdle: true }, channelId: chan(p.sound), sound: p.sound === 'none' ? undefined : p.sound + '.wav' })) });
  } catch {}
}

// sur le web, les rappels ne sonnent que si l'app est ouverte
let webList = [];
const fired = new Set();
setInterval(() => {
  const n = Date.now();
  for (const x of webList) if (+x.at <= n && n - x.at < 120000 && !fired.has(x.id)) { fired.add(x.id); now(x.title, x.body); if (!document.hidden) toastHook?.(x.title); }
}, 30000);
let toastHook = null;
export const onWebReminder = f => { toastHook = f; };
ensureChannel();
