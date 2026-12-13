// node tests/smoke.mjs [url] [screenshot-directory]
// Optional: BROWSER=webkit, PLAYWRIGHT_PATH=/absolute/path/to/playwright
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const { PLAYWRIGHT_PATH, BROWSER = 'chromium' } = process.env;
const url = process.argv[2] || 'http://127.0.0.1:8789/';
const shots = process.argv[3] || process.env.SHOT_DIR;
const playwright = PLAYWRIGHT_PATH
  ? createRequire(import.meta.url)(PLAYWRIGHT_PATH)
  : await import('playwright');
assert.ok(['chromium', 'webkit'].includes(BROWSER), 'Use chromium or webkit');
if (shots) await mkdir(shots, { recursive: true });

const browser = await playwright[BROWSER].launch({ headless: true });
const errors = [];
let page;
const tap = selector => page.locator(selector).tap();
const visible = selector => page.locator(selector).waitFor({ state: 'visible' });
const capture = async name => {
  if (shots && page) await page.screenshot({ path: join(shots, BROWSER + '-' + name + '.png') });
};
const check = () => assert.deepEqual(errors, [], 'Unexpected page errors or broken resources');

try {
  page = await browser.newPage({
    viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true
  });
  page.on('pageerror', error => errors.push(error.stack || error.message));
  page.on('response', res => {
    if (res.status() >= 400) errors.push(res.status() + ' ' + res.url());
  });
  page.on('requestfailed', req => errors.push(req.failure()?.errorText + ' ' + req.url()));

  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await visible('#cards button:nth-child(2)');
  await tap('#cards button:nth-child(2)');
  await capture('lobby');
  await tap('#train');
  await visible('#arena');
  await visible('[data-key="super"]');
  await page.waitForTimeout(2000);
  assert.match(await page.locator('#p0').innerText(), /沧澜/);
  await visible('#lesson');
  for(const key of ['light','light','light','heavy']){
    await tap('[data-key="'+key+'"]');
    if(key==='light')await page.waitForTimeout(104);
  }
  await page.locator('#lesson').waitFor({state:'hidden',timeout:2500});
  await page.waitForTimeout(290);
  await capture('pursuit');
  await page.waitForTimeout(740);
  await tap('[data-key="super"]');
  await page.waitForTimeout(500);
  check();
  await capture('training');

  await tap('#pauseBtn');
  await tap('#home');
  await visible('#lobby');
  await tap('#play');
  await visible('#arena');
  await visible('#timer b');
  await page.waitForTimeout(2000);
  const timer = page.locator('#timer b');
  const start = (await timer.innerText()).trim();
  assert.match(start, /^\d{1,2}$/);
  assert.ok(Number(start) > 0 && Number(start) <= 60);
  await page.waitForFunction(initial => {
    const text = document.querySelector('#timer b')?.textContent.trim();
    return /^\d+$/.test(text) && Number(text) < initial;
  }, Number(start), { timeout: 12000 });
  await capture('relay');
  check();
  console.log(BROWSER, url, '触屏三拳追击、超必杀、暂停返回、接力倒计时通过', start, '→', await timer.innerText());
} catch (error) {
  await capture('failed').catch(() => {});
  if (errors.length) console.error(errors);
  throw error;
} finally {
  await browser.close();
}
