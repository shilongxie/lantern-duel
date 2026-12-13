// node tests/smoke.mjs [url] [screenshot-directory]
// Optional: BROWSER=webkit, PLAYWRIGHT_PATH=/absolute/path/to/playwright
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const { PLAYWRIGHT_PATH, BROWSER = 'chromium' } = process.env;
const url = new URL(process.argv[2] || 'http://127.0.0.1:8789/?v=3.3');
url.searchParams.delete('practice');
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
const pad = { light:'轻拳', quick:'轻脚', power:'重拳', heavy:'重脚' };

// Observe what actually starts in the running game. All inputs still come
// through the browser and normal game loop, including energy checks.
async function observeMoves() {
  await page.evaluate(async () => {
    const {Duel} = await import('./engine.js?v=3.3');
    const {begin,read} = Duel.prototype;
    window.started = [];
    Duel.prototype.begin = function(f,move) {
      if (!f.i) window.started.push(move);
      return begin.call(this,f,move);
    };
    Duel.prototype.read = function(f,k) {
      if (!f.i) {
        window.axis = k.down ? '2' : k.right ? '6' : k.left ? '4' : '';
        if (k.light || k.power) window.meterAtPunch = f.energy;
      }
      return read.call(this,f,k);
    };
  });
}

async function keyboardMove(motion, key) {
  const arrows = {2:'ArrowDown',4:'ArrowLeft',6:'ArrowRight'};
  await page.evaluate(() => { window.started.length=0; window.meterAtPunch=null; });
  let held;
  for (const dir of motion) {
    if (held) await page.keyboard.up(held);
    held = arrows[dir];
    await page.keyboard.down(held);
    await page.waitForFunction(d => window.axis===d,dir,{timeout:3000});
  }
  await page.keyboard.press('Key'+key);
  if (held) await page.keyboard.up(held);
}

async function checkKeys() {
  const cases = [
    ['', 'J','light'], ['', 'K','quick'], ['', 'U','power'], ['', 'I','heavy'],
    ['26','J','fire'], ['26','U','fire'], ['24','J','rise'], ['24','U','rise'],
    ['26','K','unique'], ['26','I','unique'], ['24','K','spin'], ['24','I','spin'],
    ['2626','J','super'], ['2626','U','super']
  ];
  for (const [motion,key,expected] of cases) {
    await tap('#reset');
    await keyboardMove(motion,key);
    await page.waitForFunction(() => window.started.length>0,null,{timeout:3000});
    assert.deepEqual(await page.evaluate(() => window.started), [expected], motion+'+'+key);
    if (expected==='super') assert.equal(await page.evaluate(() => window.meterAtPunch),100);
  }
}

try {
  page = await browser.newPage({
    viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true
  });
  page.on('pageerror', error => errors.push(error.stack || error.message));
  page.on('response', res => {
    if (res.status() >= 400) errors.push(res.status() + ' ' + res.url());
  });
  page.on('requestfailed', req => errors.push(req.failure()?.errorText + ' ' + req.url()));

  page.setDefaultTimeout(60000);
  await page.goto(url.href, { waitUntil: 'load', timeout: 90000 });
  await visible('#cards button:nth-child(2)');
  await tap('#cards button:nth-child(2)');
  await capture('lobby');
  await tap('#train');
  await visible('#arena');
  await observeMoves();
  assert.equal(await page.locator('#pad [data-key]').count(),4);
  for (const [key,label] of Object.entries(pad)) {
    const selector = '[data-key="'+key+'"]';
    await visible(selector);
    assert.equal(await page.locator(selector).innerText(),label);
  }
  await page.keyboard.press('KeyL');
  await page.waitForTimeout(180);
  assert.deepEqual(await page.evaluate(() => window.started), []);
  assert.match(await page.locator('#p0').innerText(), /沧澜/);
  await visible('#lesson');
  for(const key of ['light','light','light','heavy']){
    await tap('[data-key="'+key+'"]');
    if(key==='light')await page.waitForTimeout(104);
  }
  await page.locator('#lesson').waitFor({state:'hidden',timeout:5000});
  assert.deepEqual(await page.evaluate(() => window.started), ['light','light','light','chase']);
  await page.waitForTimeout(290);
  await capture('pursuit');
  await page.waitForTimeout(740);
  await checkKeys();
  await page.waitForTimeout(500);
  check();
  await capture('training');

  await tap('#pauseBtn');
  await tap('#home');
  await visible('#lobby');
  await tap('#play');
  await visible('#arena');
  await visible('#timer b');
  // A real match starts without full energy. Repeat the exact same command.
  await page.locator('#message b',{hasText:'开战'}).waitFor({timeout:10000});
  await keyboardMove('2626','J');
  await page.waitForFunction(() => window.meterAtPunch!==null,null,{timeout:3000});
  assert.ok(await page.evaluate(() => window.meterAtPunch<100));
  await page.locator('#toast.show',{hasText:'气力不足'}).waitFor({timeout:3000});
  assert.deepEqual(await page.evaluate(() => window.started), []);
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
  direct.searchParams.set('practice','moves');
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
  await page.goto(direct.href,{waitUntil:'load',timeout:90000});
  await visible('#arena');
  await visible('#kickLab');
  assert.match(await page.locator('#timer span').innerText(),/练招 3\.3/);
  await tap('#openMoves');
  assert.equal(await page.locator('.directions tbody tr').count(),9);
  assert.equal(await page.locator('.directions tbody td').count(),36);
  assert.deepEqual(await page.locator('.directions thead kbd').allTextContents(),['J','K','U','I']);
  await tap('#switchGuide');
  await visible('.moves');
  const recipes=await page.locator('.moves span').allTextContents();
  for (const recipe of ['↓→＋拳','↓←＋拳','↓→＋脚','↓←＋脚','满气↓→↓→＋拳'])
    assert.ok(recipes.some(text=>text.replace(/\s/g,'')===recipe),'Missing '+recipe);
  await capture('commands');
  await tap('#dismiss');
  await tap('#slow');
  await page.waitForTimeout(180);
  for(const [i,name] of ['feiling','canglan','jingxue'].entries()){
    if(i>0)await tap('#swap');
    await page.evaluate(()=>window.painted.length=0);
    await tap('[data-key="heavy"]');
    const rect=await page.evaluate(async i=>{
      const {vaultAtlases}=await import('./vault-frames.js?v=3.3');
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
  console.log(BROWSER, url.href, '四键、追击、10 组键盘搓招、绝招气量、接力倒计时、出招表和三人重脚通过', start, '→', later);
} catch (error) {
  await capture('failed').catch(() => {});
  if (errors.length) console.error(errors);
  throw error;
} finally {
  await browser.close();
}
