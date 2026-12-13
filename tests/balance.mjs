import test from 'node:test';
import assert from 'node:assert/strict';
import {Duel, MAX_HP} from '../engine.js';

function pair(player=0,sign=1){
  const d=new Duel({player,energy:100});
  d.think=()=>({});
  d.fighters[0].x=640;
  d.fighters[1].x=640+140*sign;
  d.step(1/60);
  return d;
}
const step=(d,k={})=>d.step(1/60,k);
function rng(seed) {
  return ()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
}

test('neutral moves reach their painted impact quickly and retain a distinct beat',()=>{
  for(const player of [0,1,2]){
    const frames=[];
    for(const key of ['light','quick','power','heavy']){
      const d=pair(player);
      let t=0;
      step(d,{[key]:true});
      while(!d.events.some(e=>e.type==='hit') && t<30){step(d);t++;}
      frames.push(t);
    }
    const [jab,kick,hook,vault]=frames;
    assert.ok(jab<=5 && kick<=6 && hook<=10 && vault<=14,frames.join(','));
    assert.ok(jab<kick && kick<hook && hook<vault);
  }
});

test('a player can block between repeated advancing light kicks, but can link kick into heavy punch',()=>{
  for(const id of [0,1,2]){
    const d=pair(id);
    const [,b]=d.fighters;
    for(let t=0;t<65;t++){
      if(b.hp<MAX_HP)d.think=()=>({right:true});
      step(d,{right:true,quick:t%9===0});
    }
    assert.ok(d.events.some(e=>e.type==='guard'&&e.i===0));
    assert.ok(MAX_HP-b.hp<=7);
    const link=pair(id);
    for(let t=0;t<44;t++)step(link,{quick:t===0,power:t===7});
    assert.deepEqual(link.events.filter(e=>e.type==='hit').map(e=>e.move),['quick','power']);
    assert.equal(link.fighters[0].hits,2);
  }
});

test('burst during a hit freeze clears queued pressure, costs exactly half a gauge and deals no damage',()=>{
  for(const sign of [-1,1]){
    const d=pair(0,sign),[a,b]=d.fighters;
    const escape={[sign===1?'left':'right']:true,power:true};
    d.contact(b,a,'light',5,1,8,.26,380,-sign);
    assert.equal(d.canEscape(a),false);
    d.contact(b,a,'light',6,1,8,.26,380,-sign);
    a.energy=49;
    assert.equal(d.canEscape(a),false);
    a.energy=100;
    assert.equal(d.canEscape(a),true);
    const hp=a.hp;
    b.queue.push({move:'light',until:1});
    for(let i=0;i<16;i++)step(d,i===0?escape:{});
    assert.equal(d.events.filter(e=>e.bonus==='escape').length,1);
    assert.equal(a.energy,50);
    assert.equal(a.hp,hp);
    assert.equal(b.hp,MAX_HP);
    assert.equal(b.hits,0);
    assert.ok((b.x-a.x)*sign>240);
  }
});
test('guarding wears down posture, perfect timing restores it and a break opens up the defender',()=>{
  const d=pair(),[a,b]=d.fighters;
  const contact=()=>d.contact(b,a,'heavy',12,2,20,.2,385,-1);
  step(d,{left:true});
  a.guard=65;
  contact();
  assert.equal(a.guard,89);
  assert.equal(d.events.at(-1).move,'parry');
  for(let i=0;i<3;i++){
    for(let n=0;n<20;n++)step(d,{left:true});
    contact();
  }
  assert.equal(d.events.at(-1).bonus,'break');
  assert.equal(a.action,'hit');
  assert.ok(a.hp<MAX_HP);
  for(let n=0;n<230;n++)step(d);
  assert.equal(a.guard,100);
});

test('interrupting startup and punishing recovery have separate on-hit cues',()=>{
  for(const [frames,bonus] of [[2,'counter'],[16,'punish']]){
    const d=pair(),[a,b]=d.fighters;
    b.x=1050;
    step(d,{power:true});
    for(let i=0;i<frames;i++)step(d);
    d.contact(b,a,'light',10,1,50,.25,386,-1);
    assert.equal(d.events.at(-1).bonus,bonus);
    assert.equal(a.hp,MAX_HP-12);
  }
});

test('a predictable attack does not lock a fresh opponent into a single fatal combo',()=>{
  for(const level of [1,2,3])for(const key of ['quick','power','light','heavy']){
    const d=new Duel({player:level-1,cpu:level%3,level,random:rng(70+level)});
    const [a,b]=d.fighters;
    let chain=0;
    for(let t=0;t<5400 && d.winner===-1;t++){
      const forward=b.x>a.x?'right':'left';
      step(d,{[forward]:true,[key]:t%9===0});
      chain=Math.max(chain,a.hits,b.hits);
    }
    assert.ok(chain<=13,'longest string '+chain);
    assert.ok(d.winner!==-1 && d.clock>6);
  }
});
