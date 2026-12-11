/* Офлайн-пропуск премиума. Сервер подписывает {sub, plan, iat, exp} своим
   закрытым ключом; здесь подпись проверяется встроенным публичным ключом.
   Поэтому правка localStorage не даёт премиум: без подписи сервера пропуск невалиден. */
import {SERVER_URL, ENTITLEMENT_PUBKEY} from './config.js';

const LS_KEY = 'academyPassV1';
const CLOCK_SKEW_SEC = 5 * 60;
const PASS_URL = SERVER_URL ? SERVER_URL.replace(/^ws/, 'http') + '/entitlement' : '';

let verified = null; // проверенный payload: {sub, plan, iat, exp}
let pubKey = null;

function fromB64url(s) {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
}

async function getKey() {
  if (!pubKey) {
    pubKey = await crypto.subtle.importKey('jwk', ENTITLEMENT_PUBKEY,
      {name: 'ECDSA', namedCurve: 'P-256'}, false, ['verify']);
  }
  return pubKey;
}

/* Проверить строку пропуска; вернуть payload или null. */
async function verifyPass(pass) {
  if (typeof pass !== 'string' || !crypto.subtle) return null;
  const parts = pass.split('.');
  if (parts.length !== 2) return null;
  try {
    const ok = await crypto.subtle.verify({name: 'ECDSA', hash: 'SHA-256'}, await getKey(),
      fromB64url(parts[1]), new TextEncoder().encode(parts[0]));
    if (!ok) return null;
    const p = JSON.parse(new TextDecoder().decode(fromB64url(parts[0])));
    if (p.v !== 1 || typeof p.sub !== 'string' || typeof p.exp !== 'number' || typeof p.iat !== 'number') return null;
    return p;
  } catch {
    return null;
  }
}

function store(pass) {
  try {
    if (pass) localStorage.setItem(LS_KEY, pass);
    else localStorage.removeItem(LS_KEY);
  } catch {}
}

export const entitlement = {
  /* при старте: поднять сохранённый пропуск (только если подпись верна) */
  async load() {
    let pass = null;
    try { pass = localStorage.getItem(LS_KEY); } catch {}
    verified = pass ? await verifyPass(pass) : null;
    if (pass && !verified) store(null);
  },

  /* онлайн: запросить свежий пропуск у сервера. Ошибки сети не трогают старый пропуск. */
  async refresh(accessToken) {
    if (!PASS_URL || !accessToken) return;
    let res;
    try {
      res = await fetch(PASS_URL, {method: 'POST', headers: {Authorization: `Bearer ${accessToken}`}});
    } catch {
      return; // сервер спит или нет сети — живём на сохранённом пропуске
    }
    if (res.status === 401) { this.clear(); return; }
    if (!res.ok) return;
    const data = await res.json().catch(() => ({}));
    if (data.plan !== 'premium') { this.clear(); return; }
    const p = await verifyPass(data.pass);
    if (p) { verified = p; store(data.pass); }
  },

  clear() { verified = null; store(null); },

  /* действует ли премиум-пропуск для этого пользователя прямо сейчас */
  isPremiumFor(userId) {
    if (!verified || !userId || verified.sub !== userId || verified.plan !== 'premium') return false;
    const now = Date.now() / 1000;
    if (now < verified.iat - CLOCK_SKEW_SEC) return false; // часы отмотаны назад
    return now < verified.exp;
  },
};
