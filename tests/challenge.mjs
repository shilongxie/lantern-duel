// BROWSER=webkit node tests/challenge.mjs [url] [screenshot-directory]
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';

const {PLAYWRIGHT_PATH,BROWSER='chromium'}=process.env;
const playwright=PLAYWRIGHT_PATH?createRequire(import.meta.url)(PLAYWRIGHT_PATH):await import('playwright');
const url=new URL(process.argv[2]||'http://127.0.0.1:8789/?v=3.4');
url.searchParams.delete('practice');
const shots=process.argv[3]||process.env.SHOT_DIR;
if(shots)await mkdir(shots,{recursive:true});
const browser=await playwright[BROWSER].launch();
try {
  const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const tap=sel=>page.locator(sel).tap();
  const text=async sel=>(await page.locator(sel).innerText()).replace(/\s+/g,' ').trim();
  const show=sel=>page.locator(sel).waitFor({state:'visible'});
  const capture=name=>shots&&page.screenshot({path:join(shots,BROWSER+'-'+name+'.png')});
  page.setDefaultTimeout(60000);
  await page.goto(url.href,{waitUntil:'load',timeout:90000});
  assert.match(await text('#level'),/高手/);
  await tap('#level');
  assert.match(await text('#level'),/宗师/);
  await tap('#level');
  assert.match(await text('#level'),/新手/);
  await page.reload({waitUntil:'load',timeout:90000});
  assert.match(await text('#level'),/新手/);

  // Capture the actual starting values, before either fighter can make a move.
  const full=await page.evaluate(async()=>{
    const {Duel,MAX_HP}=await import('./engine.js?v=3.4');
    const step=Duel.prototype.step;
    window.rounds=[];
    Duel.prototype.step=function(...args){
      if(window.match!==this){
        window.match=this;
        const [a,b]=this.fighters;
        window.rounds.push([a.id,b.id,a.hp,b.hp,a.energy,b.energy,this.ai.level]);
      }
      return step.apply(this,args);
    };
    return MAX_HP;
  });
  let count=0;
  async function round(rival,hp,energy,level) {
    await page.waitForFunction(n=>window.rounds.length>=n,++count,{timeout:12000});
    assert.deepEqual(await page.evaluate(()=>window.rounds.at(-1)),[0,rival,hp,full,energy,0,level]);
  }
  // Only set remaining HP. The engine must award the KO and the UI must
  // handle the transition, carry-over, difficulty and persistence itself.
  async function finish(playerHP,lose=false) {
    await page.evaluate(([hp,lost])=>{
      const [a,b]=window.match.fighters;
      a.hp=lost?0:hp;
      if(!lost)b.hp=0;
    },[playerHP,lose]);
  }

  await tap('#survive');
  await show('#arena');
  await round(1,full,0,1);
  await finish(full-90);
  await show('#sheet.recover');
  assert.match(await text('#heading'),/1 连胜/);
  await capture('recover');
  await tap('#heal');
  await round(2,full-30,0,1);
  await finish(full-30);
  await tap('#refill');
  await round(0,full-30,100,2);
  await finish(full-30);
  await show('#sheet.recover');
  assert.match(await text('#heading'),/3 连胜/);
  await tap('#heal');
  await round(1,full,100,2);
  await finish(0,true);
  await show('#sheet.end');
  assert.match(await text('#heading'),/守擂结束/);
  assert.match(await text('#paper'),/3 连胜.*纪录 3 胜/);
  await capture('record');
  await tap('#again');
  await round(1,full,0,1);
  await finish(0,true);
  await show('#sheet.end');
  assert.match(await text('#paper'),/0 连胜.*纪录 3 胜/);
  assert.equal(await page.evaluate(()=>localStorage.getItem('lantern.record.1')),'3');
  await tap('#home');

  await tap('#play');
  await round(1,full,0,1);
  await finish(full-60);
  await round(2,full-36,0,1);
  await finish(full-36);
  await round(0,full-12,0,2);
  await finish(full-12);
  await show('#sheet.end');
  assert.equal(await text('#heading'),'夺魁');
  await tap('#home');

  await tap('#train');
  await tap('#pauseBtn');
  await show('#sheet.paused');
  await capture('pause');
  await tap('#dummy');
  assert.match(await text('#p1 .tag'),/陪练/);
  await page.waitForFunction(()=>window.match.practice&&window.match.fighters[1].move!=='',null,{timeout:12000});
  assert.deepEqual(errors,[]);
  console.log(BROWSER,url.href,'难度保存、守擂补给和纪录、再战、接力回血和陪练出招通过');
} finally {
  await browser.close();
}
