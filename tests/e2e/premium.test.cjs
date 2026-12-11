// E2E: обход премиума закрыт. Supabase и игровой сервер подменяются через page.route.
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');

const BASE = 'http://localhost:8644/';
const SB = 'https://qchxwswbpgjxhruwbhce.supabase.co/';
const SP = __dirname;
const sign = (...a) => execFileSync('node', [`${SP}/sign.mjs`, ...a]).toString();
const SESSION = { access_token: 'tok', refresh_token: 'r', expires_at: 4102444800, user: { id: 'u1', email: 't@t.t' } };

let fails = 0;
const check = (name, cond) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}`); if (!cond) fails++; };

async function ctx(browser, { ls = {}, supa = null, server = null } = {}) {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await c.addInitScript((ls) => { if (!sessionStorage.__init) { for (const [k, v] of Object.entries(ls)) localStorage.setItem(k, v); sessionStorage.__init = 1; } }, ls);
  const calls = [];
  await c.route(SB + '**', (r) => { calls.push(r.request().url().replace(SB, '')); return supa ? supa(r) : r.abort(); });
  await c.route('http://localhost:8787/**', (r) => { calls.push(r.request().url()); return server ? server(r) : r.abort(); });
  const page = await c.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE);
  await page.waitForSelector('.gametile');
  await page.waitForTimeout(400);
  return { c, page, calls, errors };
}
const tag = (page, gid) => page.locator(`.gametile[data-arg="${gid}"] .tl-tag`).textContent().catch(() => null);
const premium = (page) => page.evaluate(async () => (await import('./src/billing.js')).isPremium());
async function openAndStart(page, gid) {
  await page.click(`.gametile[data-arg="${gid}"]`);
  await page.waitForTimeout(150);
  if (await page.locator('[data-act="setupStart"]').count()) {
    await page.click('[data-act="setupStart"]');
    await page.waitForTimeout(500);
  }
  return page.evaluate(() => ({ screen: __academy.S.screen, modal: __academy.S.ui.modal && __academy.S.ui.modal.type, sheet: (document.querySelector('.sheet') || {}).innerText || '' }));
}
const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

(async () => {
  const browser = await chromium.launch();

  /* 1. гость: подделанный academyPlan не даёт премиум, демо 1 раз, рестарт тоже упирается в пейвол */
  {
    const { c, page, errors } = await ctx(browser, { ls: { academyPlan: 'premium' } });
    check('гость: подделка academyPlan=premium не даёт премиум', !(await premium(page)));
    check('гость: плитка козла — «демо 1/день»', (await tag(page, 'kozel')) === 'демо 1/день');
    const r1 = await openAndStart(page, 'kozel');
    check('гость: первая демо-партия запускается', r1.screen === 'game');
    // «Новая партия» через шестерёнку = новый матч → пейвол (раньше проходило без проверки)
    await page.click('[data-act="openSettings"]');
    await page.click('[data-act="setupStart"]');
    await page.waitForTimeout(300);
    const st = await page.evaluate(() => __academy.S.ui.modal && __academy.S.ui.modal.type);
    check('гость: новый матч через ⚙ после демо → пейвол', st === 'paywall');
    check('пейвол отрисован (модалка восстановлена)', (await page.locator('.sheet').innerText()).includes('Премиум'));
    await page.evaluate(() => { __academy.S.ui.modal = null; __academy.S.screen = 'hub'; __academy.render(); });
    const r2 = await openAndStart(page, 'kozel');
    check('гость: повторный вход в козла → пейвол', r2.modal === 'paywall' && r2.screen !== 'game');
    check('гость: ошибок JS нет', errors.length === 0 || console.log(errors));
    await c.close();
  }

  /* 2. вошедший free: демо считает сервер, подделка localStorage не помогает */
  {
    let claims = 0;
    const supa = (r) => {
      const u = r.request().url();
      if (u.includes('/rest/v1/profiles') && r.request().method() === 'GET') return json(r, [{ data: {}, plan: 'free' }]);
      if (u.includes('/rest/v1/profiles')) return r.fulfill({ status: 201, body: '' });
      if (u.includes('/rpc/demo_status')) return json(r, {});
      if (u.includes('/rpc/claim_demo')) { claims++; return json(r, { ok: claims === 1 }); }
      return r.abort();
    };
    const { c, page, errors } = await ctx(browser, { ls: { academyAuthV1: JSON.stringify(SESSION), academyPlan: 'premium', academyDemoV1: '{}' }, supa });
    check('free: не премиум несмотря на academyPlan', !(await premium(page)));
    check('free: старый ключ academyPlan удалён', (await page.evaluate(() => localStorage.getItem('academyPlan'))) === null);
    const r1 = await openAndStart(page, 'bura');
    check('free: демо одобрено сервером → партия', r1.screen === 'game' && claims === 1);
    await page.evaluate(() => { __academy.S.screen = 'hub'; __academy.S.game = null; __academy.render(); });
    await page.evaluate(() => localStorage.removeItem('academyDemoV1'));
    const r2 = await openAndStart(page, 'bura');
    check('free: очистка localStorage не даёт второе демо', r2.modal === 'paywall' && r2.screen !== 'game');
    check('free: ошибок JS нет', errors.length === 0 || console.log(errors));
    await c.close();
  }

  /* 3. вошедший premium онлайн: всё открыто без claim, сервер выдаёт пропуск */
  {
    const pass = sign('u1');
    const supa = (r) => {
      const u = r.request().url();
      if (u.includes('/rest/v1/profiles') && r.request().method() === 'GET') return json(r, [{ data: {}, plan: 'premium' }]);
      if (u.includes('/rest/v1/profiles')) return r.fulfill({ status: 201, body: '' });
      if (u.includes('/rpc/')) return json(r, {});
      return r.abort();
    };
    const server = (r) => r.request().url().endsWith('/entitlement') ? json(r, { plan: 'premium', pass }) : r.abort();
    const { c, page, calls, errors } = await ctx(browser, { ls: { academyAuthV1: JSON.stringify(SESSION) }, supa, server });
    await page.waitForTimeout(500);
    check('premium: isPremium', await premium(page));
    check('premium: тегов на плитках нет', (await tag(page, 'tysiacha')) === null);
    const r1 = await openAndStart(page, 'tysiacha');
    check('premium: тысяча стартует без claim_demo', r1.screen === 'game' && !calls.some((u) => u.includes('claim_demo')));
    check('premium: пропуск сохранён', (await page.evaluate(() => localStorage.getItem('academyPassV1'))) === pass);
    check('premium: ошибок JS нет', errors.length === 0 || console.log(errors));
    await c.close();
  }

  /* 4. офлайн: валидный пропуск = премиум; подделки — нет */
  const offline = async (name, passStr, expectPremium) => {
    const { c, page, errors } = await ctx(browser, { ls: { academyAuthV1: JSON.stringify(SESSION), academyPassV1: passStr } });
    await page.waitForTimeout(300);
    check(`офлайн: ${name}`, (await premium(page)) === expectPremium);
    if (expectPremium) {
      const r = await openAndStart(page, 'kozel');
      check('офлайн: козёл с пропуском запускается', r.screen === 'game');
      check('офлайн: сессия не сброшена', (await page.evaluate(() => !!localStorage.getItem('academyAuthV1'))));
    } else {
      const r = await openAndStart(page, 'kozel');
      check(`офлайн: ${name} → партия не стартует`, r.screen !== 'game');
    }
    if (errors.length) { console.log(errors); fails++; }
    await c.close();
  };
  const good = sign('u1');
  const [b, s] = good.split('.');
  const forgedBody = Buffer.from(JSON.stringify({ v: 1, sub: 'u1', plan: 'premium', iat: 1, exp: 4102444800 })).toString('base64url');
  await offline('валидный пропуск → премиум', good, true);
  await offline('пропуск с переписанным payload', `${forgedBody}.${s}`, false);
  await offline('пропуск чужого аккаунта', sign('someone-else'), false);
  await offline('истёкший пропуск', sign('u1', 'premium', '-400000', '259200'), false);
  await offline('мусор вместо пропуска', 'premium', false);

  /* 5. восстановленные модалки входа и ИИ */
  {
    const { c, page } = await ctx(browser);
    await page.click('[data-act="tab"][data-arg="profile"]');
    await page.click('[data-act="authOpen"]');
    check('модалка входа отрисована', await page.locator('#authEmail').count() === 1);
    await c.close();
  }

  await browser.close();
  console.log(fails ? `\n${fails} FAIL` : '\nALL PASS');
  process.exit(fails ? 1 : 0);
})();
