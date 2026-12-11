/* Аккаунты и синхронизация прогресса (Supabase: GoTrue + PostgREST, без SDK).
   Ключи публичные; данные защищены Row Level Security на стороне Supabase. */
import {SUPABASE_URL, SUPABASE_ANON} from './config.js';
import {entitlement} from './entitlement.js';

const LS_KEY = 'academyAuthV1';
const enabled = !!(SUPABASE_URL && SUPABASE_ANON);

let session = null; // {access_token, refresh_token, expires_at, user:{id,email}}
try { session = JSON.parse(localStorage.getItem(LS_KEY)) || null; } catch { session = null; }

let syncState = 'idle'; // idle | saving | saved | error
let pushTimer = null;
let onChange = null;    // колбэк для перерисовки UI
/* Тариф из ответа Supabase за эту сессию (только в памяти — localStorage не источник правды).
   null — ещё не знаем (офлайн/не загрузили): тогда смотрим подписанный пропуск. */
let remotePlan = null;

function saveSession(s) {
  session = s;
  try {
    if (s) localStorage.setItem(LS_KEY, JSON.stringify(s));
    else localStorage.removeItem(LS_KEY);
  } catch {}
}
function setSync(v) { syncState = v; if (onChange) onChange(); }

async function authFetch(path, body) {
  let res;
  try {
    res = await fetch(`${SUPABASE_URL}/auth/v1${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON },
      body: JSON.stringify(body),
    });
  } catch {
    const err = new Error('Нет связи с сервером аккаунтов — проверь интернет');
    err.network = true;
    throw err;
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const raw = data.msg || data.error_description || data.message || 'Ошибка сервера';
    throw new Error(humanAuthError(raw));
  }
  return data;
}
function humanAuthError(raw) {
  const s = String(raw).toLowerCase();
  if (s.includes('invalid login')) return 'Неверная почта или пароль';
  if (s.includes('already registered')) return 'Эта почта уже зарегистрирована — жми «Войти»';
  if (s.includes('at least 6 characters') || s.includes('password should')) return 'Пароль — минимум 6 символов';
  if (s.includes('valid email') || s.includes('validate email')) return 'Похоже, это не почта';
  if (s.includes('not confirmed')) return 'Почта не подтверждена — открой письмо от Supabase';
  if (s.includes('rate limit')) return 'Слишком много попыток — подожди минуту';
  return raw;
}
function applyAuthData(data) {
  saveSession({
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
    user: { id: data.user.id, email: data.user.email },
  });
}

async function ensureFresh() {
  if (!session) return false;
  if (session.expires_at - 60 > Math.floor(Date.now() / 1000)) return true;
  try {
    const data = await authFetch('/token?grant_type=refresh_token', { refresh_token: session.refresh_token });
    applyAuthData(data);
    return true;
  } catch (e) {
    if (e.network) throw e; // офлайн — сессию не трогаем, иначе игрок вылетит из аккаунта
    saveSession(null);
    return false;
  }
}

async function rest(method, path, body, extraHeaders = {}) {
  if (!(await ensureFresh())) throw new Error('Сессия истекла — войди заново');
  const res = await fetch(`${SUPABASE_URL}/rest/v1${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_ANON,
      Authorization: `Bearer ${session.access_token}`,
      ...extraHeaders,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) {
    /* токен отвергнут Supabase (истёк, отозван или подделан) — сессия и пропуск недействительны */
    saveSession(null);
    remotePlan = null;
    entitlement.clear();
    if (onChange) onChange();
    throw new Error('Сессия недействительна — войди заново');
  }
  if (!res.ok) throw new Error(`Синхронизация: HTTP ${res.status}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

/* слияние локального и облачного прогресса: ничего не теряем */
function mergeProfiles(local, remote) {
  if (!remote) return local;
  const out = structuredClone(local);
  for (const pid of Object.keys(out.mastery)) {
    const r = remote.mastery && remote.mastery[pid];
    if (typeof r === 'number' && r > out.mastery[pid]) out.mastery[pid] = r;
  }
  if (remote.stats) {
    for (const gid of Object.keys(out.stats)) {
      const r = remote.stats[gid];
      if (r && (r.games || 0) > (out.stats[gid].games || 0)) out.stats[gid] = { ...out.stats[gid], ...r };
    }
  }
  return out;
}

export const cloud = {
  get enabled() { return enabled; },
  get user() { return session ? session.user : null; },
  get syncState() { return syncState; },
  setOnChange(fn) { onChange = fn; },

  async signUp(email, password) {
    const data = await authFetch('/signup', { email, password });
    if (data.access_token) { applyAuthData(data); return { needConfirm: false }; }
    return { needConfirm: true }; // включено подтверждение почты
  },
  async signIn(email, password) {
    const data = await authFetch('/token?grant_type=password', { email, password });
    applyAuthData(data);
  },
  signOut() {
    saveSession(null);
    remotePlan = null;
    entitlement.clear();
    setSync('idle');
  },

  /* при старте: поднять сохранённый пропуск (подпись проверяется) */
  async init() {
    try { localStorage.removeItem('academyPlan'); } catch {} // старый неподписанный кэш тарифа
    await entitlement.load();
    if (onChange) onChange();
  },

  get plan() {
    if (!session) return 'free';
    if (remotePlan) return remotePlan;
    return entitlement.isPremiumFor(session.user.id) ? 'premium' : 'free';
  },
  get accessToken() { return session ? session.access_token : null; },

  /* при входе: забрать облако (данные + тариф), слить с локальным */
  async pullMerge(localProfile) {
    const rows = await rest('GET', `/profiles?id=eq.${session.user.id}&select=data,plan`);
    const row = rows && rows[0];
    remotePlan = row && row.plan === 'premium' ? 'premium' : 'free';
    if (remotePlan === 'premium') {
      entitlement.refresh(session.access_token).then(() => { if (onChange) onChange(); });
    } else {
      entitlement.clear();
    }
    if (onChange) onChange();
    return mergeProfiles(localProfile, row ? row.data : null);
  },

  /* вызов SQL-функции Supabase (security definer) */
  async rpc(name, args = {}) {
    if (!enabled || !session) throw new Error('Нужен вход в аккаунт');
    return rest('POST', `/rpc/${name}`, args);
  },

  /* отложенная отправка (зовётся из saveProfile) */
  schedulePush(profile) {
    if (!enabled || !session) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => this.pushNow(profile), 2500);
  },
  async pushNow(profile) {
    if (!enabled || !session) return;
    setSync('saving');
    try {
      await rest('POST', '/profiles', [{
        id: session.user.id,
        data: profile,
        updated_at: new Date().toISOString(),
      }], { Prefer: 'resolution=merge-duplicates' });
      setSync('saved');
    } catch (e) {
      setSync('error');
    }
  },
};
