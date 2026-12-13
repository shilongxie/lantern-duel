// node tests/touch.mjs [url] — Chromium CDP dispatches independent touch IDs.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';

const {chromium}=process.env.PLAYWRIGHT_PATH
  ? createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH)
  : await import('playwright');
const url=new URL(process.argv[2]||'http://127.0.0.1:8789/?v=3.3');
url.searchParams.set('practice','moves');
const buttons=['light','quick','power','heavy'];
// Number-pad directions as seen by the player on the left (5 is neutral).
const directions={
  5:['light','quick','power','heavy'],
  6:['dart','stepKick','rush','spin'],
  4:['retreat','checkKick','reverse','high'],
  8:['rise','knee','ascend','wheel'],
  2:['low','ankle','break','sweep'],
  9:['sky','leapKick','meteor','wing'],
  7:['float','fadeKick','eagle','rebound'],
  3:['slide','glideKick','spring','reap'],
  1:['sink','lowHook','coil','hook']
};

const browser=await chromium.launch();
try {
  const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(60000);
  await page.goto(url.href,{waitUntil:'load',timeout:90000});
  await page.locator('#openMoves').waitFor({state:'visible'});
  const client=await page.context().newCDPSession(page);
  const fire=(type,...touchPoints)=>client.send('Input.dispatchTouchEvent',{type,touchPoints});
  const locate=async(selector,id)=>{
    const box=await page.locator(selector).boundingBox();
    assert.ok(box,selector+' is not visible');
    return {id,x:box.x+box.width/2,y:box.y+box.height/2,force:1};
  };
  const stick=await locate('#stick',1);
  const keys=await Promise.all(buttons.map((k,i)=>locate('[data-key="'+k+'"]',i+2)));
  await page.evaluate(async()=>{
    const {Duel}=await import('./engine.js?v=3.3');
    const {begin,read}=Duel.prototype;
    window.started=[];
    Duel.prototype.begin=function(f,move){
      if (!f.i && move!=='jump') window.started.push(move);
      return begin.call(this,f,move);
    };
    Duel.prototype.read=function(f,k){
      if (!f.i) window.axis=5+(k.right?1:k.left?-1:0)+(k.down?-3:k.up?3:0);
      return read.call(this,f,k);
    };
  });

  async function gesture(path,indices,expected) {
    await page.locator('#reset').tap();
    await page.evaluate(()=>{window.started.length=0;window.axis=null;});
    // A single contact follows every point of the roll, even through center.
    // The second thumb presses the button before the stick is released.
    let axis;
    if (path!=='5') for (const d of path) {
      const x=(d-1)%3-1,y=1-Math.floor((d-1)/3);
      const radius=x&&y?27:38;
      const point={...stick,x:stick.x+x*radius,y:stick.y+y*radius};
      await fire(axis?'touchMove':'touchStart',point);
      axis=point;
      await page.waitForFunction(n=>window.axis===n,Number(d),{timeout:3000});
    }
    await fire('touchStart',...(axis?[axis]:[]),...indices.map(i=>keys[i]));
    await page.waitForTimeout(26);
    await fire('touchEnd');
    await page.waitForFunction(()=>window.started.length>0,null,{timeout:3000});
    const label=path+' + '+indices.map(i=>buttons[i]).join(' + ');
    assert.deepEqual(await page.evaluate(()=>window.started),[expected],label);
  }

  for (const [dir,moves] of Object.entries(directions))
    for (const [i,move] of moves.entries()) await gesture(dir,[i],move);
  for (const i of [0,2]) {
    await gesture('236',[i],'fire');
    await gesture('214',[i],'rise');
    await gesture('2365236',[i],'super');
  }
  for (const i of [1,3]) {
    await gesture('236',[i],'unique');
    await gesture('214',[i],'spin');
  }
  await gesture('5',[0,1],'pair');
  assert.deepEqual(errors,[]);
  console.log('Chromium',url.href,'36 组方向与四键、10 组连续摇杆搓招、双指轻拳轻脚合击通过');
} finally {
  await browser.close();
}
