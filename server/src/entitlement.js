/* Офлайн-пропуск премиума: подписанное сервером подтверждение тарифа.
   Клиент хранит его и проверяет подпись встроенным публичным ключом, поэтому
   подделать тариф правкой localStorage нельзя, а премиум работает и без сети.

   Ключ: env ENTITLEMENT_KEY — закрытый ключ ECDSA P-256, PKCS#8 DER в base64.
   Публичная половина вписана в docs/src/config.js (ENTITLEMENT_PUBKEY).
   Формат пропуска: base64url(JSON payload) + '.' + base64url(подпись P1363). */
import crypto from 'node:crypto';
import { resolvePlan, bearer } from './supabase.js';

const TTL_SEC = 3 * 24 * 60 * 60; // пропуск живёт 3 дня, онлайн обновляется при каждом запуске

let signingKey = null;
function key() {
  if (signingKey) return signingKey;
  const b64 = process.env.ENTITLEMENT_KEY;
  if (!b64) return null;
  try {
    signingKey = crypto.createPrivateKey({ key: Buffer.from(b64.trim(), 'base64'), format: 'der', type: 'pkcs8' });
  } catch (e) {
    console.error('ENTITLEMENT_KEY: не удалось прочитать ключ —', e.message);
    return null;
  }
  return signingKey;
}

const b64url = (buf) => Buffer.from(buf).toString('base64url');

export function signPass(payload, privateKey) {
  const body = b64url(JSON.stringify(payload));
  const sig = crypto.sign('sha256', Buffer.from(body), { key: privateKey, dsaEncoding: 'ieee-p1363' });
  return `${body}.${b64url(sig)}`;
}

export async function handleEntitlement(req, res, cors) {
  const json = (code, obj) => {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors });
    res.end(JSON.stringify(obj));
  };
  const pk = key();
  if (!pk) return json(503, { error: 'Пропуск не настроен на сервере.' });

  const who = await resolvePlan(bearer(req));
  if (!who.ok) return json(502, { error: 'Не удалось проверить тариф — попробуй позже.' });
  if (!who.userId) return json(401, { error: 'Нужен вход в аккаунт.' });
  if (who.plan !== 'premium') return json(200, { plan: who.plan });

  const iat = Math.floor(Date.now() / 1000);
  const pass = signPass({ v: 1, sub: who.userId, plan: 'premium', iat, exp: iat + TTL_SEC }, pk);
  return json(200, { plan: 'premium', pass });
}
