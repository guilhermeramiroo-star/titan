// Banco local (IndexedDB). Um registro por item: nada antigo é sobrescrito por um treino novo.
export const STORES = ['sessions', 'activities', 'weights', 'meta', 'bills', 'expenses', 'purchases'];
let db;
export function open() {
  return new Promise((ok, fail) => {
    const q = indexedDB.open('titan', 2); // v2: + Cofre (bills, expenses, purchases)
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
