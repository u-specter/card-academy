/* Тарифы. Источник правды о плане — колонка plan в Supabase (клиент её менять не может);
   офлайн — подписанный сервером пропуск (см. entitlement.js).
   Демо платных игр: вошедшим считает сервер (RPC claim_demo), без аккаунта — браузер
   (осознанно: гостю без сервера честно посчитать нельзя). */
import {cloud} from './cloud.js';

export const FREE_GAMES = new Set(['durak', 'durakOnline']);
export const isPremium = () => cloud.plan === 'premium';

const DEMO_KEY = 'academyDemoV1';
const DEMO_PER_DAY = 1; // то же число зашито в supabase/schema-v3-demo.sql

let serverUsed = null; // {game: plays} за сегодня с сервера; null — ещё не загружено

function today() { return new Date().toISOString().slice(0, 10); }
function loadLocal() {
  try {
    const d = JSON.parse(localStorage.getItem(DEMO_KEY)) || {};
    if (d.date !== today() || !d.used) return { date: today(), used: {} };
    return d;
  } catch { return { date: today(), used: {} }; }
}
function noteLocal(gid) {
  const rec = loadLocal();
  rec.used[gid] = (rec.used[gid] || 0) + 1;
  try { localStorage.setItem(DEMO_KEY, JSON.stringify(rec)); } catch {}
}

/* Быстрая подсказка для UI (подписи плиток, показ пейвола). Не решает окончательно:
   для вошедшего окончательное слово за claimDemo. */
export function gateInfo(gid) {
  if (FREE_GAMES.has(gid) || isPremium()) return { ok: true, free: true };
  const used = cloud.user ? (serverUsed ? serverUsed[gid] || 0 : 0) : (loadLocal().used[gid] || 0);
  return { ok: used < DEMO_PER_DAY, used, left: Math.max(0, DEMO_PER_DAY - used) };
}

/* Засчитать демо-партию перед стартом. {ok:true} — можно играть.
   Ошибка сети у вошедшего — исключение (демо без проверки не даём). */
export async function claimDemo(gid) {
  if (FREE_GAMES.has(gid) || isPremium()) return { ok: true };
  if (!cloud.user) {
    if (!gateInfo(gid).ok) return { ok: false };
    noteLocal(gid);
    return { ok: true };
  }
  let r;
  try {
    r = await cloud.rpc('claim_demo', { p_game: gid });
  } catch (e) {
    throw new Error(e.network ? e.message : 'Не удалось проверить демо-партию — попробуй ещё раз.');
  }
  const ok = !!(r && r.ok);
  if (r && r.premium) return { ok: true };
  serverUsed = { ...(serverUsed || {}), [gid]: ok ? 1 : DEMO_PER_DAY };
  return { ok };
}

/* подтянуть с сервера, сколько демо уже сыграно сегодня (для подписей плиток) */
export async function refreshDemoStatus() {
  if (!cloud.user) { serverUsed = null; return; }
  try {
    const r = await cloud.rpc('demo_status');
    serverUsed = r && typeof r === 'object' ? r : {};
  } catch { /* не критично: окончательно решает claimDemo */ }
}

export function resetDemoStatus() { serverUsed = null; }
