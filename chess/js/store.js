// Хранилище: localStorage с try/catch и запасным вариантом в памяти.
const PREFIX = 'ct1.';
const mem = {};
const KEYS = ['puz', 'open', 'games', 'act', 'settings', 'end', 'basics'];

export function load(key, def) {
  try {
    const s = localStorage.getItem(PREFIX + key);
    if (s == null) return mem[key] !== undefined ? mem[key] : structuredClone(def);
    return JSON.parse(s);
  } catch {
    return mem[key] !== undefined ? mem[key] : structuredClone(def);
  }
}

export function save(key, val) {
  mem[key] = val;
  try { localStorage.setItem(PREFIX + key, JSON.stringify(val)); return true; } catch { return false; }
}

export function today(d = new Date()) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

// Учёт активности по дням: { 'YYYY-MM-DD': {puz: n, drill: n, games: n, end: n, basics: n} }
export function bump(kind, n = 1) {
  const act = load('act', {});
  const t = today();
  act[t] = act[t] || {};
  act[t][kind] = (act[t][kind] || 0) + n;
  save('act', act);
}

export function streak() {
  const act = load('act', {});
  let s = 0;
  const d = new Date();
  // если сегодня ещё ничего не сделано — серия считается со вчера
  if (!act[today(d)]) d.setDate(d.getDate() - 1);
  while (act[today(d)]) { s++; d.setDate(d.getDate() - 1); }
  return s;
}

export function exportAll() {
  const out = { app: 'chess-trainer', version: 1, exported: new Date().toISOString(), data: {} };
  for (const k of KEYS) out.data[k] = load(k, null);
  return out;
}

export function importAll(obj) {
  if (!obj || obj.app !== 'chess-trainer' || !obj.data) throw new Error('Неверный файл');
  for (const k of KEYS) if (obj.data[k] != null) save(k, obj.data[k]);
}

export function resetAll() {
  for (const k of KEYS) { delete mem[k]; try { localStorage.removeItem(PREFIX + k); } catch {} }
}
