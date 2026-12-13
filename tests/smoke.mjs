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
  const later=await timer.innerText();
  const direct=new URL(url);
  direct.searchParams.set('practice','kicks');
  // Check which art the live canvas actually draws, not just the input state.
  await page.addInitScript(()=>{
    const draw=CanvasRenderingContext2D.prototype.drawImage;
    window.painted=[];
    CanvasRenderingContext2D.prototype.drawImage=function(img,...args){
      if(this.canvas.id==='world'&&img.src?.includes('-vault-')){
        window.painted.push([img.src.split('/').pop().split('-')[0],...args.slice(0,2)]);
      }
      return draw.call(this,img,...args);
    };
  });
  await page.goto(direct.href,{waitUntil:'load',timeout:60000});
  await visible('#arena');
  await visible('#kickLab');
  assert.match(await page.locator('#timer span').innerText(),/练招 3.2/);
  await tap('#openMoves');
  assert.equal(await page.locator('.directions tbody tr').count(),9);
  await tap('#switchGuide');
  await visible('.moves');
  await tap('#dismiss');
  await tap('#slow');
  await page.waitForTimeout(180);
  for(const [i,name] of ['feiling','canglan','jingxue'].entries()){
    if(i>0)await tap('#swap');
    await page.evaluate(()=>window.painted.length=0);
    await tap('[data-key="heavy"]');
    const rect=await page.evaluate(async i=>{
      const {vaultAtlases}=await import('./vault-frames.js?v=3.2');
      return vaultAtlases[i].frames[i===0?12:8];
    },i);
    await page.waitForFunction(([id,x,y])=>window.painted.some(([n,a,b])=>n===id&&a===x&&b===y),
      [name,rect[0],rect[1]],{timeout:4500});
    await capture(name);
    await page.waitForTimeout(720);
    assert.ok(await page.evaluate(()=>new Set(window.painted.map(row=>row.join(','))).size>=8));
    check();
  }
  await tap('#slow');
  await tap('#swap');
  await page.keyboard.down('ArrowRight');
  await tap('[data-key="heavy"]');
  await page.keyboard.up('ArrowRight');
  await page.waitForTimeout(560);
  await capture('turn');
  await tap('#reset');
  await visible('#kickLab');
  await tap('#pauseBtn');
  await tap('#helpOpt');
  await capture('guide');
  check();
  console.log(BROWSER, url, '触屏追击、超必杀、接力倒计时、腿法直达、回旋踢及重置通过', start, '→', later);
} catch (error) {
  await capture('failed').catch(() => {});
  if (errors.length) console.error(errors);
  throw error;
} finally {
  await browser.close();
}
