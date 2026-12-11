/* Supabase: кто пользователь и какой у него тариф (по его access-токену).
   Ключ anon публичный; доступ к строке профиля ограничен RLS (только своя). */

export const SUPABASE_URL = 'https://qchxwswbpgjxhruwbhce.supabase.co';
export const SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFjaHh3c3dicGdqeGhydXdiaGNlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODUzNDA0MTYsImV4cCI6MjEwMDkxNjQxNn0.DXZ1JTN9t89M_BGDtTKt8qnznj96U0EXaReo5xEy9lc';

const PLAN_CACHE_MS = 10 * 60 * 1000;
const PLAN_CACHE_MAX = 5000;
const planCache = new Map(); // token -> {ok, plan, userId, until}

/* Возвращает {ok, plan, userId}:
   ok=false — Supabase недоступен (ответ неизвестен, не путать с «аноним»);
   plan='anon' — токена нет или он недействителен. */
export async function resolvePlan(token) {
  if (!token) return { ok: true, plan: 'anon', userId: null };
  const now = Date.now();
  const hit = planCache.get(token);
  if (hit && now < hit.until) return hit;
  try {
    const headers = { apikey: SUPABASE_ANON, Authorization: `Bearer ${token}` };
    const uRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers });
    if (uRes.status === 401 || uRes.status === 403) return { ok: true, plan: 'anon', userId: null };
    if (!uRes.ok) return { ok: false, plan: 'anon', userId: null };
    const user = await uRes.json();
    const pRes = await fetch(`${SUPABASE_URL}/rest/v1/profiles?id=eq.${user.id}&select=plan`, { headers });
    if (!pRes.ok) return { ok: false, plan: 'anon', userId: null };
    const rows = await pRes.json();
    const rec = {
      ok: true,
      plan: rows[0] && rows[0].plan === 'premium' ? 'premium' : 'free',
      userId: user.id,
      until: now + PLAN_CACHE_MS,
    };
    planCache.set(token, rec);
    if (planCache.size > PLAN_CACHE_MAX) planCache.clear();
    return rec;
  } catch {
    return { ok: false, plan: 'anon', userId: null };
  }
}

export function bearer(req) {
  const auth = req.headers.authorization || '';
  return auth.startsWith('Bearer ') ? auth.slice(7) : null;
}
