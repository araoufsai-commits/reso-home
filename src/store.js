// Données locales + synchronisation Supabase (dernier écrit gagne)
import { createClient } from '@supabase/supabase-js';

const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};
export { LS };

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

let db = LS.get('rsh-db', { recs: {}, pending: {}, seq: 0 });
let house = LS.get('rsh-house', null); // {id, code, local?}
const listeners = new Set();
const remoteListeners = new Set();
let sb = null, channel = null, syncing = false, again = false;
export const status = { online: false, configured: false, lastSync: 0, error: '' };

function save() { LS.set('rsh-db', db); }
function emit() { listeners.forEach(f => f()); }
export const onChange = f => listeners.add(f);
export const onRemote = f => remoteListeners.add(f);

export function config() {
  const c = LS.get('rsh-cfg', null);
  return {
    url: (c && c.url) || import.meta.env.VITE_SUPABASE_URL || '',
    key: (c && c.key) || import.meta.env.VITE_SUPABASE_ANON_KEY || '',
  };
}
export function setConfig(url, key) {
  LS.set('rsh-cfg', url ? { url: url.trim(), key: key.trim() } : null);
  sb = null; connect();
}

function client() {
  if (sb) return sb;
  const { url, key } = config();
  status.configured = !!(url && key);
  if (!status.configured) return null;
  sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return sb;
}

export const getHouse = () => house;
export const all = kind => Object.values(db.recs).filter(r => r.kind === kind && !r.deleted).map(r => ({ id: r.id, ...r.data }));
export const get = id => { const r = db.recs[id]; return r && !r.deleted ? { id: r.id, ...r.data } : null; };

export function put(kind, obj) {
  const { id = uid(), ...data } = obj;
  const r = { id, kind, data, deleted: false, updated_at: Date.now() };
  db.recs[id] = r; db.pending[id] = r; save(); emit(); schedule();
  return { id, ...data };
}
export function del(id) {
  const r = db.recs[id]; if (!r) return;
  const n = { ...r, deleted: true, updated_at: Date.now() };
  db.recs[id] = n; db.pending[id] = n; save(); emit(); schedule();
}

let t = null;
function schedule() { clearTimeout(t); t = setTimeout(sync, 400); }

export async function sync() {
  const c = client();
  if (!c || !house || house.local) return;
  if (syncing) { again = true; return; }
  syncing = true;
  try {
    const rows = Object.values(db.pending);
    if (rows.length) {
      const { error } = await c.rpc('rsh_push', { p_house: house.id, p_rows: rows });
      if (error) throw error;
      rows.forEach(r => { if (db.pending[r.id] === r) delete db.pending[r.id]; });
      save();
      channel?.send({ type: 'broadcast', event: 'changed', payload: {} });
    }
    const { data, error } = await c.rpc('rsh_pull', { p_house: house.id, p_since: db.seq });
    if (error) throw error;
    const changed = [];
    for (const r of data || []) {
      db.seq = Math.max(db.seq, r.seq);
      const cur = db.recs[r.id];
      if (db.pending[r.id]) continue;
      if (!cur || cur.updated_at <= r.updated_at) {
        const isNew = !cur || JSON.stringify(cur.data) !== JSON.stringify(r.data) || cur.deleted !== r.deleted;
        db.recs[r.id] = { id: r.id, kind: r.kind, data: r.data, deleted: r.deleted, updated_at: r.updated_at };
        if (isNew) changed.push({ prev: cur, rec: db.recs[r.id] });
      }
    }
    save();
    status.online = true; status.error = ''; status.lastSync = Date.now();
    if (changed.length) { emit(); remoteListeners.forEach(f => f(changed)); }
  } catch (e) {
    status.online = false; status.error = e.message || String(e);
  } finally {
    syncing = false;
    if (again) { again = false; schedule(); }
  }
}

export function connect() {
  const c = client();
  if (channel) { try { channel.unsubscribe(); } catch {} channel = null; }
  if (!c || !house || house.local) return;
  channel = c.channel('rsh-' + house.id, { config: { broadcast: { self: false } } })
    .on('broadcast', { event: 'changed' }, () => sync())
    .subscribe();
  sync();
}

export async function createHouse() {
  const c = client();
  let ok = false;
  if (c) {
    try {
      const { data, error } = await c.rpc('rsh_create_house');
      if (error) throw error;
      house = { id: data.id, code: data.code }; ok = true;
    } catch (e) { status.error = e.message || String(e); }
  }
  if (!ok) {
    house = { id: uid(), code: '', local: true };
  }
  LS.set('rsh-house', house);
  db.seq = 0; save();
  // les données déjà créées en local partent vers le serveur
  Object.values(db.recs).forEach(r => { db.pending[r.id] = r; });
  connect();
  return house;
}

export async function joinHouse(code) {
  const c = client();
  if (!c) throw new Error('Synchronisation non configurée sur cet appareil');
  const { data, error } = await c.rpc('rsh_join', { p_code: code });
  if (error) throw error;
  if (!data) throw new Error('Code inconnu');
  house = { id: data, code: code.trim().toUpperCase() };
  LS.set('rsh-house', house);
  db = { recs: {}, pending: {}, seq: 0 }; save();
  connect();
  await sync();
  return house;
}

export function leaveHouse() {
  house = null; db = { recs: {}, pending: {}, seq: 0 };
  LS.del('rsh-house'); LS.del('rsh-me'); save();
  connect(); emit();
}

// relance régulière (si le temps réel rate un message)
setInterval(() => { if (!document.hidden) sync(); }, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
window.addEventListener('online', () => sync());
