const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const BASE = process.env.BASE || 'http://localhost:8644/';
const SB = 'https://qchxwswbpgjxhruwbhce.supabase.co/';
const sign = (...a) => execFileSync('node', [`${__dirname}/sign.mjs`, ...a]).toString();
let fails = 0;
const check = (n, c) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${n}`); if (!c) fails++; };
const premium = (page) => page.evaluate(async () => (await import('./src/billing.js')).isPremium());

(async () => {
  const browser = await chromium.launch();

  /* подделанная сессия (чужой user.id) + чужой валидный пропуск: Supabase отвечает 401 */
  {
    const c = await browser.newContext({ serviceWorkers: 'block' });
    const sess = { access_token: 'forged', refresh_token: 'r', expires_at: 4102444800, user: { id: 'victim', email: 'x@y.z' } };
    await c.addInitScript(([s, p]) => { if (!sessionStorage.i) { localStorage.setItem('academyAuthV1', s); localStorage.setItem('academyPassV1', p); sessionStorage.i = 1; } },
      [JSON.stringify(sess), sign('victim')]);
    await c.route(SB + '**', (r) => r.fulfill({ status: 401, contentType: 'application/json', body: '{"message":"JWT invalid"}' }));
    await c.route('http://localhost:8787/**', (r) => r.abort());
    const page = await c.newPage();
    await page.goto(BASE);
    await page.waitForSelector('.gametile');
    await page.waitForTimeout(800);
    check('подделанная сессия + чужой пропуск онлайн → не премиум', !(await premium(page)));
    const ls = await page.evaluate(() => ({ a: localStorage.getItem('academyAuthV1'), p: localStorage.getItem('academyPassV1') }));
    check('после 401 сессия и пропуск удалены', ls.a === null && ls.p === null);
    await c.close();
  }

  /* SW: подложенный в кэш ответ Supabase с plan=premium офлайн не срабатывает */
  {
    const c = await browser.newContext();
    const sess = { access_token: 't', refresh_token: 'r', expires_at: 4102444800, user: { id: 'u1', email: 'a@b.c' } };
    await c.addInitScript((s) => { if (!localStorage.getItem('academyAuthV1')) localStorage.setItem('academyAuthV1', s); }, JSON.stringify(sess));
    const page = await c.newPage();
    await page.goto(BASE);
    await page.waitForSelector('.gametile');
    const cacheName = await page.evaluate(async () => {
      await navigator.serviceWorker.register('sw.js');
      await navigator.serviceWorker.ready;
      return (await caches.keys())[0];
    });
    await page.reload();
    await page.waitForSelector('.gametile');
    check('SW управляет страницей', await page.evaluate(() => !!navigator.serviceWorker.controller));
    await page.evaluate(async ([name, url]) => {
      const cache = await caches.open(name);
      await cache.put(url, new Response('[{"data":{},"plan":"premium"}]', { headers: { 'content-type': 'application/json' } }));
    }, [cacheName, SB + 'rest/v1/profiles?id=eq.u1&select=data,plan']);
    await c.setOffline(true);
    await page.reload();
    await page.waitForSelector('.gametile');
    await page.waitForTimeout(800);
    check(`офлайн + подложенный в кэш (${cacheName}) тариф → не премиум`, !(await premium(page)));
    await c.close();
  }

  await browser.close();
  console.log(fails ? `\n${fails} FAIL` : '\nALL PASS');
  process.exit(fails ? 1 : 0);
})();
