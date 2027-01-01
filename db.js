// Banco local (IndexedDB). Um registro por item: nada antigo é sobrescrito por um treino novo.
export const STORES = ['sessions', 'activities', 'weights', 'meta', 'bills', 'expenses', 'purchases', 'income', 'savings', 'deposits', 'tasks'];
let db;
const DB_VERSION = 3; // v3: + renda extra, metas/depósitos, obrigações

// Perfis: cada perfil é um banco IndexedDB separado (sem conta, só neste aparelho).
// Quem usa o mesmo iPhone (ex.: outra pessoa da casa) pode ter o próprio perfil, com dados independentes.
const slug = n => (n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z0-9]+/g) || ['perfil']).join('-');
const ls = { get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
export function profiles() { try { return JSON.parse(ls.get('titan_profiles', '["Guilherme"]')); } catch { return ['Guilherme']; } }
export function activeProfile() { return ls.get('titan_active_profile', profiles()[0] || 'Guilherme'); }
export function addProfile(name) {
  name = name.trim(); if (!name) return profiles();
  const list = profiles();
  if (!list.some(p => p.toLowerCase() === name.toLowerCase())) { list.push(name); ls.set('titan_profiles', JSON.stringify(list)); }
  return list;
}
export function switchProfile(name) { ls.set('titan_active_profile', name); }
// O primeiro perfil sempre usa o banco "titan" original (sem prefixo), para quem já usava o
// app antes dos perfis continuar vendo os próprios dados sem precisar de nenhuma migração.
const dbName = profile => profile === profiles()[0] ? 'titan' : 'titan_' + slug(profile);

export function open() {
  return new Promise((ok, fail) => {
    const q = indexedDB.open(dbName(activeProfile()), DB_VERSION);
    q.onupgradeneeded = () => STORES.forEach(s => { if (!q.result.objectStoreNames.contains(s)) q.result.createObjectStore(s, { keyPath: 'id' }); });
    q.onsuccess = () => { db = q.result; ok(); };
    q.onerror = () => fail(q.error);
  });
}
function run(stores, mode, fn) {
  return new Promise((ok, fail) => {
    const t = db.transaction(stores, mode);
    const r = fn(t);
    t.oncomplete = () => ok(r && r.result);
    t.onerror = t.onabort = () => fail(t.error);
  });
}
export const all = s => run(s, 'readonly', t => t.objectStore(s).getAll());
export const put = (s, v) => run(s, 'readwrite', t => { t.objectStore(s).put({ ...v, updated: Date.now() }); });
export const del = (s, id) => run(s, 'readwrite', t => { t.objectStore(s).delete(id); });

export async function exportData() {
  const out = { app: 'TITAN', version: 1, exportedAt: new Date().toISOString() };
  for (const s of STORES) out[s] = await all(s);
  return out;
}
// Mescla por id (sem duplicar); em conflito vence o registro mais recente. Não apaga nada.
export async function importData(data) {
  if (data?.app !== 'TITAN' || !STORES.every(s => Array.isArray(data[s]))) throw new Error('Arquivo não é um backup do TITAN.');
  const valid = {
    sessions: v => /^\d{4}-\d\d-\d\d$/.test(v.date) && typeof v.exId === 'string' && Array.isArray(v.sets),
    activities: v => /^\d{4}-\d\d-\d\d$/.test(v.date) && typeof v.type === 'string',
    weights: v => Number.isFinite(v.kg),
    meta: () => true,
    bills: v => Number.isFinite(v.amount) && /^\d{4}-\d\d-\d\d$/.test(v.due),
    expenses: v => Number.isFinite(v.amount) && /^\d{4}-\d\d-\d\d$/.test(v.date),
    purchases: v => Number.isFinite(v.price) && typeof v.name === 'string',
    income: v => Number.isFinite(v.amount) && /^\d{4}-\d\d-\d\d$/.test(v.date),
    savings: v => Number.isFinite(v.target) && typeof v.name === 'string',
    deposits: v => Number.isFinite(v.amount) && typeof v.savingsId === 'string',
    tasks: v => typeof v.name === 'string' && typeof v.priority === 'string',
  };
  for (const s of STORES) if (!data[s].every(v => v && typeof v.id === 'string' && valid[s](v))) throw new Error('Backup com dados inválidos.');
  const have = {};
  for (const s of STORES) have[s] = new Map((await all(s)).map(v => [v.id, v.updated || 0]));
  let n = 0;
  await run(STORES, 'readwrite', t => {
    for (const s of STORES) for (const v of data[s])
      if (!have[s].has(v.id) || (v.updated || 0) > have[s].get(v.id)) { t.objectStore(s).put(v); n++; }
  });
  return n;
}
