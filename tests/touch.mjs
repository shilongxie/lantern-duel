// Run against a local game server. Exercise real multi-pointer input, including
// the separate two-finger and combined-button paths, without synthesizing keys.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=process.env.PLAYWRIGHT_PATH
  ? createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH)
  : await import('playwright');
(async()=>{
const browser=await chromium.launch();
try{
 const p=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
 const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.goto(process.argv[2]||'http://127.0.0.1:8789/?v=3.2.1&practice=moves',{waitUntil:'load'});
 await p.waitForSelector('#openMoves',{state:'visible'});
 const client=await p.context().newCDPSession(p);
 const fire=(type,...touchPoints)=>client.send('Input.dispatchTouchEvent',{type,touchPoints});
 const locate=async(sel,id)=>{
  const box=await p.locator(sel).boundingBox();return {id,x:box.x+box.width/2,y:box.y+box.height/2,force:1};
 };
 const stick=await locate('#stick',1);
 const keys=await Promise.all(['light','heavy','both'].map((k,i)=>locate('[data-key="'+k+'"]',i+2)));
 await p.evaluate(async()=>{
   const {Duel}=await import('./engine.js?v=3.2.1');
   const old=Duel.prototype.begin;
   window.started=[];
   Duel.prototype.begin=function(f,command){if(!f.i&&command!=='jump')window.started.push(command);return old.call(this,f,command)};
 });
 const names=[['light','heavy','pair'],['dart','spin','rush'],['retreat','high','reverse'],['rise','wheel','ascend'],['low','sweep','break'],['sky','wing','meteor'],['float','rebound','eagle'],['slide','reap','spring'],['sink','hook','coil']];
 let count=0,fail=[];
 for(const [index,[x,y]] of [[0,0],[1,0],[-1,0],[0,-1],[0,1],[1,-1],[-1,-1],[1,1],[-1,1]].entries()){
   for(const btn of [0,1,2,3]){
    await p.locator('#reset').tap();
    await p.evaluate(()=>window.started.length=0);
    const axis={...stick,x:stick.x+x*36,y:stick.y+y*36};
    const pts=x||y?[axis]:[];
    if(pts.length){await fire('touchStart',axis);await p.waitForTimeout(45)}
    await fire('touchStart',...pts,...(btn===3?keys.slice(0,2):[keys[btn]]));
    await p.waitForTimeout(22);
    await fire('touchEnd');
    await p.waitForTimeout(60);
    const log=await p.evaluate(()=>window.started);
    const exp=names[index][Math.min(btn,2)];
    if(!log.includes(exp))fail.push([index,btn,exp,log]);else count++;
   }
 }
 console.log('actual multitouch inputs matched',count,'fail',fail,'page errors',errs);
 assert.equal(count,36);
 assert.equal(errs.length,0);
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
