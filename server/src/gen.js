/* ВРЕМЕННЫЙ endpoint генерации изображений для ассетов игры.
   Удаляется после генерации — чтобы никто не тратил баланс. */

const LIMIT_DAY = 24;
let cnt = { n: 0, resetAt: Date.now() + 86400000 };

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 8192) { reject(new Error('big')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function tryModel(key, model, prompt, size, quality) {
  const body = { model, prompt, size, n: 1 };
  if (model === 'gpt-image-1') body.quality = quality || 'medium';
  else body.response_format = 'b64_json';
  const r = await fetch('https://api.openai.com/v1/images/generations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify(body),
  });
  const data = await r.json();
  if (!r.ok) throw new Error((data.error && data.error.message) || String(r.status));
  return data.data[0].b64_json;
}

export async function handleImg(req, res, cors) {
  const json = (code, obj) => {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', ...cors });
    res.end(JSON.stringify(obj));
  };
  const key = process.env.OPENAI_API_KEY;
  if (!key) return json(503, { error: 'no key' });
  const now = Date.now();
  if (now > cnt.resetAt) cnt = { n: 0, resetAt: now + 86400000 };
  if (cnt.n >= LIMIT_DAY) return json(429, { error: 'daily limit' });
  cnt.n++;

  let payload;
  try { payload = JSON.parse(await readBody(req)); } catch { return json(400, { error: 'bad json' }); }
  const prompt = String(payload.prompt || '').slice(0, 2000);
  const size = ['1024x1024', '1536x1024', '1024x1536', '1792x1024'].includes(payload.size) ? payload.size : '1024x1024';

  try {
    let b64;
    try {
      b64 = await tryModel(key, 'gpt-image-1', prompt, size, payload.quality);
    } catch (e) {
      console.error('gpt-image-1:', e.message, '— пробуем dall-e-3');
      b64 = await tryModel(key, 'dall-e-3', prompt, size === '1536x1024' ? '1792x1024' : size);
    }
    return json(200, { b64 });
  } catch (e) {
    console.error('img:', e.message);
    return json(502, { error: e.message });
  }
}
