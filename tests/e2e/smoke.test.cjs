const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const BASE = 'http://localhost:8644/';
const SB = 'https://qchxwswbpgjxhruwbhce.supabase.co/';
const sign = (...a) => execFileSync('node', [`${__dirname}/sign.mjs`, ...a]).toString();
let fails = 0;
const check = (n, c) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${n}`); if (!c) fails++; };

async function ctx(browser, ls) {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await c.addInitScript((ls) => { if (!sessionStorage.__i) { for (const [k, v] of Object.entries(ls)) localStorage.setItem(k, v); sessionStorage.__i = 1; } }, ls);
  await c.route(SB + '**', (r) => r.abort());
  await c.route('http://localhost:8787/**', (r) => r.abort());
  const page = await c.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE);
  await page.waitForSelector('.gametile');
  await page.waitForTimeout(300);
  return { c, page, errors };
}

(async () => {
  const browser = await chromium.launch();

  /* следующая сдача в демо не требует новой проверки */
  {
    const { c, page, errors } = await ctx(browser, {});
    await page.click('.gametile[data-arg="bura"]');
    await page.click('[data-act="setupStart"]');
    await page.waitForTimeout(300);
    const res = await page.evaluate(() => {
      const S = __academy.S;
      const match = S.game.match;
      S.game._cont = true; // как после завершённой сдачи
      S.ui.modal = { type: 'end', report: [], title: 'Сдача твоя', nextLabel: 'Следующая сдача' };
      __academy.render();
      document.querySelector('[data-act="restartGame"]').click();
      return { screen: S.screen, modal: S.ui.modal && S.ui.modal.type, same: S.game.match === match };
    });
    check('демо: «Следующая сдача» продолжает матч без пейвола', res.screen === 'game' && res.modal !== 'paywall' && res.same);
    check('демо: ошибок нет', !errors.length || console.log(errors));
    await c.close();
  }

  /* истёкшая сессия офлайн: не разлогинивает, пропуск работает */
  {
    const sess = { access_token: 't', refresh_token: 'r', expires_at: 1000, user: { id: 'u1', email: 'a@b.c' } };
    const { c, page } = await ctx(browser, { academyAuthV1: JSON.stringify(sess), academyPassV1: sign('u1') });
    await page.waitForTimeout(500);
    const r = await page.evaluate(async () => ({ auth: !!localStorage.getItem('academyAuthV1'), prem: (await import('./src/billing.js')).isPremium() }));
    check('офлайн с истёкшим токеном: сессия сохранена', r.auth);
    check('офлайн с истёкшим токеном: премиум по пропуску', r.prem);
    await c.close();
  }

  /* смоук: все 4 игры с ботами, жмём доступные действия */
  const sess = { access_token: 't', refresh_token: 'r', expires_at: 4102444800, user: { id: 'u1', email: 'a@b.c' } };
  for (const gid of ['durak', 'kozel', 'tysiacha', 'bura']) {
    const { c, page, errors } = await ctx(browser, { academyAuthV1: JSON.stringify(sess), academyPassV1: sign('u1') });
    await page.waitForTimeout(300);
    await page.click(`.gametile[data-arg="${gid}"]`);
    await page.click('[data-act="setupStart"]');
    await page.evaluate(() => { for (const e of Object.values(__academy.ENGINES)) e.botDelay = 5; });
    let ends = 0;
    for (let i = 0; i < 900; i++) {
      await page.waitForTimeout(25);
      const did = await page.evaluate(() => {
        const S = __academy.S;
        const m = S.ui.modal;
        const q = (sel) => document.querySelector(sel);
        if (m && m.type === 'end') { q('[data-act="restartGame"]').click(); return 'end'; }
        if (m && m.type === 'quiz') { (q('.qopt:not([disabled])') || q('[data-act="closeModal"]') || q('[data-act="quizSkip"]')).click(); return 'quiz'; }
        if (m && q('.sheet [data-act*=":"]:not([disabled])')) { q('.sheet [data-act*=":"]:not([disabled])').click(); return 'choice'; }
        if (m) { (q('[data-act="closeModal"]') || q('[data-act="closeModalBg"]')).click(); return 'close'; }
        const btns = [...document.querySelectorAll('#app [data-act*=":"]:not([disabled])')].filter((b) => !/hint|trackerInfo|aiAsk/.test(b.dataset.act));
        if (btns.length) { btns[Math.floor(Math.random() * btns.length)].click(); return 'act'; }
        return 'wait';
      });
      if (did === 'end') ends++;
    }
    const st = await page.evaluate(() => __academy.S.screen);
    check(`смоук ${gid}: без ошибок, экран игры, сдач завершено: ${ends}`, !errors.length && st === 'game');
    if (errors.length) console.log(errors.slice(0, 3));
    await c.close();
  }

  await browser.close();
  console.log(fails ? `\n${fails} FAIL` : '\nALL PASS');
  process.exit(fails ? 1 : 0);
})();
