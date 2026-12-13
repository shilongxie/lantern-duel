import test from 'node:test';
import assert from 'node:assert/strict';
import {Duel,MAX_HP} from '../engine.js';
import {directionalMove, directionRows, forms} from '../forms.js';
import {frameFor, DIRECTION_START, DIRECTION_COUNT} from '../cels.js';

const button=[{light:true},{quick:true},{power:true},{heavy:true}];
const step=(d,k={})=>d.step(1/60,k);
function attempt(player,sign,x,y,k,gap=0,lead=0){
  const d=new Duel({practice:true,player});
  const [a,b]=d.fighters;
  a.x=620;b.x=a.x+140*sign;
  step(d);
  const dir={left:x*sign<0,right:x*sign>0,up:y<0,down:y>0};
  for(let i=0;i<lead;i++)step(d,dir);
  for(let i=0;i<gap;i++)step(d,{...dir,[k]:true});
  step(d,{...dir,...(gap?{light:true,quick:true}:k)});
  const name=a.pursue?'ascend':a.move==='heavy'&&!a.vault?'high':a.move;
  const track=new Set(),hits=[];
  let combo=0;
  for(let n=0;n<125;n++){
    track.add(frameFor(a));
    combo=Math.max(combo,a.hits);
    for(const e of d.events.splice(0))if(e.type==='hit')hits.push(e.move);
    step(d);
  }
  assert.equal(a.action,'idle',name);
  assert.equal(a.y,530);
  assert.equal(b.y,530);
  return {name,track,hits,combo};
}

test('every button and direction works for all heroes from either side at practice distance',()=>{
  assert.equal(directionRows.length,9);
  for(let player=0;player<3;player++)for(const sign of [-1,1]){
    const commands=new Set(),frames=new Set();
    for(const x of [-1,0,1])for(const y of [-1,0,1])for(let k=0;k<4;k++){
      const exp=directionalMove(x,y,k);
      const {name,track,hits,combo}=attempt(player,sign,x,y,button[k]);
      assert.equal(name,exp);
      commands.add(name);
      assert.ok(hits.length>0,'missed '+name);
      if(k===2&&(x||y)){
        assert.equal(hits.length,name==='ascend'?4:forms[name].parts.length,name);
        assert.equal(combo,hits.length,name+' does not link');
      }
      for(const n of track)frames.add(n);
    }
    assert.equal(commands.size,36);
    for(let i=0;i<DIRECTION_COUNT;i++)assert.ok(frames.has(DIRECTION_START+i),'missing drawing '+i);
  }
});
test('light punch and light kick still chain whether simultaneous or four frames apart',()=>{
  for(const x of [-1,0,1])for(const y of [-1,0,1]){
    const expected=attempt(0,1,x,y,{light:true,quick:true});
    assert.equal(expected.name,x||y?directionalMove(x,y,2):'pair');
    for(const gap of [0,1,2,4])for(const first of ['light','quick']){
      const act=attempt(0,1,x,y,gap?first:{light:true,quick:true},gap);
      assert.equal(act.name,expected.name);
      assert.deepEqual(act.hits,expected.hits,expected.name+' '+first+' '+gap);
    }
  }
});
test('rolling up before pressing heavy punch still launches and pursues',()=>{
  for(const n of [2,6,10,14])for(const i of [0,1,2]){
    const act=attempt(i,1,0,-1,button[2],0,n);
    assert.deepEqual(act.hits,['rise','chase','chase','chase']);
  }
});
test('a sweep only hits near the floor and the crouching punch ducks a high kick',()=>{
  const d=new Duel({player:0,cpu:1});
  const [a,b]=d.fighters;
  b.x=a.x+147;
  d.think=()=>({up:true});
  step(d,{down:true,heavy:true});
  for(let n=0;n<45;n++)step(d);
  assert.equal(b.hp,MAX_HP);
  const duck=new Duel({player:1,cpu:0});
  duck.fighters[1].x=duck.fighters[0].x+180;
  duck.think=()=>({right:true,heavy:true});
  step(duck,{down:true,light:true});
  for(let n=0;n<45;n++)step(duck);
  assert.equal(duck.fighters[0].hp,MAX_HP);
});

test('interrupting a scripted ascent cannot throw the character offscreen',()=>{
  for(const input of [{heavy:true},{right:true,up:true,power:true},{up:true,heavy:true}]){
    const d=new Duel({practice:true});
    const [a,b]=d.fighters;
    step(d,input);
    for(let n=0;n<20&&a.vy>=-800;n++)step(d);
    assert.ok(a.vy<-800);
    d.contact(b,a,'light',5,1,80,.32,a.y-100,-1);
    for(let n=0;n<90;n++){
      step(d);
      assert.ok(a.y>=300&&a.y<=530,'overshot vertical bounds');
    }
    assert.equal(a.y,530);
  }
});
