/* Тарифы. Источник правды о плане — колонка plan в Supabase (клиент её менять не может).
   Здесь: проверка премиума и дневное демо для платных игр. Платёжный провайдер
   подключится на этапе Play Market — ему достаточно менять plan в базе. */
import {cloud} from './cloud.js';

export const FREE_GAMES = new Set(['durak', 'durakOnline']);
export const isPremium = () => cloud.plan === 'premium';

const DEMO_KEY = 'academyDemoV1';
const DEMO_PER_DAY = 1;

function today() { return new Date().toISOString().slice(0, 10); }
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(DEMO_KEY)) || {};
    if (d.date !== today()) return { date: today(), used: {} };
    return d;
  } catch { return { date: today(), used: {} }; }
}

/* можно ли открыть игру; used — сколько демо-партий сыграно сегодня */
export function gateInfo(gid) {
  if (FREE_GAMES.has(gid) || isPremium()) return { ok: true, free: true };
  const rec = load();
  const used = rec.used[gid] || 0;
  return { ok: used < DEMO_PER_DAY, used, left: Math.max(0, DEMO_PER_DAY - used) };
}
export function noteDemoPlay(gid) {
  if (FREE_GAMES.has(gid) || isPremium()) return;
  const rec = load();
  rec.used[gid] = (rec.used[gid] || 0) + 1;
  try { localStorage.setItem(DEMO_KEY, JSON.stringify(rec)); } catch {}
}
