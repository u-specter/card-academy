/* ИИ-тренер: прокси к OpenAI. Ключ живёт только здесь (env OPENAI_API_KEY).
   Лимиты по тарифу: free — 3/день, premium — 30/день и модель поумнее. */

const SUPABASE_URL = 'https://qchxwswbpgjxhruwbhce.supabase.co';
const SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFjaHh3c3dicGdqeGhydXdiaGNlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODUzNDA0MTYsImV4cCI6MjEwMDkxNjQxNn0.DXZ1JTN9t89M_BGDtTKt8qnznj96U0EXaReo5xEy9lc';

const MODEL_FREE = 'gpt-4o-mini';
const MODEL_PREMIUM = 'gpt-4o';
const LIMIT_FREE_DAY = 3;
const LIMIT_PREMIUM_DAY = 30;
const LIMIT_GLOBAL_DAY = 600;
const MAX_BODY = 12 * 1024;
const DAY = 24 * 60 * 60 * 1000;

let globalCnt = { n: 0, resetAt: Date.now() + DAY };
const useCnt = new Map();   // ключ: user:<id> | ip:<addr>
const planCache = new Map(); // token -> {plan, userId, until}

function takeQuota(key, limit) {
  const now = Date.now();
  if (now > globalCnt.resetAt) globalCnt = { n: 0, resetAt: now + DAY };
  if (globalCnt.n >= LIMIT_GLOBAL_DAY) return 'Дневной лимит ИИ-тренера исчерпан для всех — возвращайся завтра.';
  let rec = useCnt.get(key);
  if (!rec || now > rec.resetAt) { rec = { n: 0, resetAt: now + DAY }; useCnt.set(key, rec); }
  if (rec.n >= limit)
    return limit < LIMIT_PREMIUM_DAY
      ? `Бесплатный лимит ИИ-советов (${limit} в день) исчерпан. Премиум даёт ${LIMIT_PREMIUM_DAY} и модель поумнее.`
      : 'Дневной лимит ИИ-советов исчерпан — счётчик обнулится завтра.';
  rec.n++; globalCnt.n++;
  if (useCnt.size > 10000) useCnt.clear();
  return null;
}

/* кто это и какой у него план (по Supabase-токену) */
async function resolvePlan(token) {
  if (!token) return { plan: 'anon', userId: null };
  const now = Date.now();
  const hit = planCache.get(token);
  if (hit && now < hit.until) return hit;
  try {
    const uRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${token}` },
    });
    if (!uRes.ok) return { plan: 'anon', userId: null };
    const user = await uRes.json();
    const pRes = await fetch(`${SUPABASE_URL}/rest/v1/profiles?id=eq.${user.id}&select=plan`, {
      headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${token}` },
    });
    const rows = pRes.ok ? await pRes.json() : [];
    const rec = {
      plan: rows[0] && rows[0].plan === 'premium' ? 'premium' : 'free',
      userId: user.id,
      until: now + 10 * 60 * 1000,
    };
    planCache.set(token, rec);
    if (planCache.size > 5000) planCache.clear();
    return rec;
  } catch {
    return { plan: 'anon', userId: null };
  }
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new Error('too big')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const SYSTEM_ASK = `Ты — тренер приложения «Карточная академия» по русским карточным играм (дурак подкидной/переводной, козёл, тысяча, бура). Игрок сейчас в партии против бота и задаёт вопрос. Тебе дан точный JSON-контекст партии.
Правила ответа:
- отвечай по-русски, кратко (до 120 слов), дружески, на «ты»;
- называй конкретные карты ТОЛЬКО из контекста, ничего не выдумывай;
- карты соперника неизвестны, кроме списка knownOpp (игрок их видел);
- объясняй через принципы академии: слив мусора, экономия козырей, минимальный отбой, счёт карт, пары, слабая масть, перевод, цена взятия, темп, эндшпиль;
- если просят прямой совет по ходу — дай конкретный ход и одну причину.`;

const SYSTEM_REVIEW = `Ты — тренер приложения «Карточная академия». Партия окончена, тебе дан JSON: игра, результат, статистика решений по принципам (good — верные, warn — ошибки), итоги квизов.
Сделай разбор по-русски, на «ты», до 160 слов, строго по данным:
1) назови 2–3 главные слабости (принципы с наибольшим warn) и по одному предложению — почему это дорого стоит в этой игре;
2) отметь 1 сильную сторону (принцип с good);
3) дай 1 конкретную тренировочную задачу на следующую партию.
Без воды и общих фраз, без выдумывания того, чего нет в данных.`;

export async function handleAI(req, res, cors) {
  const json = (code, obj) => {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', ...cors });
    res.end(JSON.stringify(obj));
  };
  const key = process.env.OPENAI_API_KEY;
  if (!key) return json(503, { error: 'ИИ-тренер не настроен на сервере.' });

  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  const who = await resolvePlan(token);

  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '?').split(',')[0].trim();
  const quotaKey = who.userId ? `user:${who.userId}` : `ip:${ip}`;
  const limit = who.plan === 'premium' ? LIMIT_PREMIUM_DAY : LIMIT_FREE_DAY;
  const limited = takeQuota(quotaKey, limit);
  if (limited) return json(429, { error: limited, upsell: who.plan !== 'premium' });

  let payload;
  try { payload = JSON.parse(await readBody(req)); } catch { return json(400, { error: 'Некорректный запрос.' }); }

  const kind = payload.kind === 'review' ? 'review' : 'ask';
  const context = payload.context || {};
  const question = String(payload.question || '').slice(0, 300);

  const messages = kind === 'ask'
    ? [
        { role: 'system', content: SYSTEM_ASK },
        { role: 'user', content: `Контекст партии:\n${JSON.stringify(context)}\n\nВопрос игрока: ${question || 'Подскажи лучший ход и объясни почему.'}` },
      ]
    : [
        { role: 'system', content: SYSTEM_REVIEW },
        { role: 'user', content: `Данные партии:\n${JSON.stringify(context)}` },
      ];

  try {
    const r = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: who.plan === 'premium' ? MODEL_PREMIUM : MODEL_FREE,
        messages,
        max_tokens: 420,
        temperature: 0.5,
      }),
    });
    const data = await r.json();
    if (!r.ok) {
      console.error('openai:', (data.error && data.error.message) || r.status);
      return json(502, { error: 'ИИ-тренер сейчас недоступен, попробуй позже.' });
    }
    const text = data.choices && data.choices[0] && data.choices[0].message.content;
    return json(200, { text: text || 'Тренер задумался и промолчал — спроси ещё раз.' });
  } catch (e) {
    console.error('openai fetch:', e.message);
    return json(502, { error: 'ИИ-тренер недоступен — проблема с сетью на сервере.' });
  }
}
