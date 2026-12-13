import test from 'node:test';
import assert from 'node:assert/strict';
import { Duel, MAX_HP } from '../engine.js';
import { boots, kick } from '../kicks.js';
import { Controls } from '../controls.js';

function tick(d, frames = 1, keys = {}) {
  for (let i = 0; i < frames; i++) d.step(1 / 60, keys);
}
function roll(code,button='light',face=1){
  const motion=[...code].map(d=>d==='2'?{down:true}:{[(d==='6')===(face===1)?'right':'left']:true});
  return {...motion.at(-1),motion,[button]:true};
}
function spar(opts = {}) {
  const d = new Duel(opts);
  d.think = () => ({});
  return d;
}
const hitEvents = d => d.events.filter(e => e.type === 'hit');

test('letting go of forward just after a kick tap preserves a single directional input',()=>{
  for(const stick of [false,true]){
    const input=Object.assign(Object.create(Controls.prototype),{
      buttons:[],pulses:new Set(),axis:{},held:new Map()
    });
    if(stick)input.axis.right=true;
    else input.press('ArrowRight','right');
    const d=spar();
    tick(d,1,input.sample());
    input.press(2,'heavy');
    input.drop(2);
    if(stick)input.axis={};
    else input.drop('ArrowRight');
    tick(d,1,input.sample());
    assert.equal(d.fighters[0].move,'spin');
    assert.deepEqual(input.sample(),{});
  }
});

test('a press attacks once, rapid taps buffer a three-punch chain for every style', () => {
  for (const player of [0, 1, 2]) {
    const d = spar({ player });
    const [a, b] = d.fighters;
    b.x = a.x + 145;
    for (let i = 0; i < 3; i++) {
      tick(d, 1, { light: true });
      tick(d, 10);
    }
    assert.equal(hitEvents(d).length, 3);
    assert.equal(a.combo, 3);
    assert.equal(a.hits, 3);
    assert.ok(MAX_HP-b.hp >= 16 && MAX_HP-b.hp <= 23);
    tick(d, 72);
    assert.equal(a.hits, 0);
    b.x = a.x + 140;
    tick(d, 64, { light: true });
    assert.equal(hitEvents(d).length, 4);
  }
});

test('inputs are facing-relative, allow diagonal rolls and expire when entered slowly', () => {
  const moves = [
    ['26', 'fire'], ['24', 'rise'], ['626', 'rise'], ['2626', 'super']
  ];
  for (const face of [1, -1]) {
    for (const [sequence, expected] of moves) {
      const d = spar({ energy: 100 });
      if (face < 0) d.fighters[0].x = 1130;
      tick(d);
      const forward = face === 1 ? 'right' : 'left';
      const back = face === 1 ? 'left' : 'right';
      for (const n of sequence) {
        const key = n === '2' ? 'down' : n === '6' ? forward : back;
        tick(d, 3, { [key]: true });
      }
      tick(d, 1, { light: true });
      assert.equal(d.fighters[0].move, expected, sequence);
    }
  }
  const d = spar();
  tick(d, 2, { down: true });
  tick(d, 2, { down: true, right: true });
  tick(d, 1, { right: true, light: true });
  assert.equal(d.fighters[0].move, 'fire');
  tick(d, 65);
  tick(d, 2, { down: true });
  tick(d, 28);
  tick(d, 1, { right: true, light: true });
  assert.equal(d.fighters[0].move, 'dart');
});

test('ground, aerial, directional and movement actions resolve and return to idle', () => {
  for (const k of [{up:true,light:true}, roll('24')]) {
    const d = spar();
    const [a, b] = d.fighters;
    b.x = a.x + 120;
    tick(d, 1, k);
    assert.equal(a.move, 'rise');
    tick(d, 25);
    assert.equal(b.action, 'hit');
    assert.ok(a.y < 530 && b.y < 530);
    tick(d, 70);
    assert.equal(a.y, 530);
  }
  const d = spar();
  const [a] = d.fighters;
  tick(d, 2, {right:true});
  tick(d, 2);
  tick(d, 1, {right:true});
  assert.equal(a.action, 'dash');
  tick(d, 15);
  tick(d, 9, {up:true,right:true});
  assert.ok(a.y < 530 && a.x > 556);
  tick(d, 1, { heavy:true });
  assert.equal(a.action, 'heavy');
  tick(d, 52);
  assert.equal(a.y, 530);
  assert.equal(a.action, 'idle');
});

test('projectiles differ by style and cancel each other on collision', () => {
  for (const player of [0, 1, 2]) {
    const d = spar({player});
    tick(d, 1, roll('26'));
    tick(d, 19);
    assert.ok(d.shots.length > 0);
    assert.equal(d.shots[0].id, player);
    assert.equal(d.shots[0].i, 0);
    tick(d, 75);
    assert.equal(hitEvents(d).length, player === 0 ? 2 : 1);
    assert.equal(d.shots.length, 0);
  }
  const d = spar({ player: 1, cpu: 1 });
  d.think = () => roll('26','light',-1);
  tick(d, 75, roll('26'));
  assert.ok(d.events.some(e => e.move === 'clash'));
  assert.equal(hitEvents(d).length, 0);
});

test('charging fills the gauge and the burst spends it once for multiple hits', () => {
  for (const player of [0,1,2]) {
    const d = spar({player});
    const [a, b] = d.fighters;
    tick(d, 1, roll('2626','power'));
    assert.equal(d.events.at(-1).type, 'empty');
    tick(d, 181, {heavy:true,down:true});
    assert.equal(a.action, 'charge');
    assert.equal(a.energy, 100);
    tick(d);
    tick(d, 1, roll('2626','power'));
    assert.equal(a.energy, 0);
    tick(d, 110);
    assert.equal(b.hp, MAX_HP-34);
    assert.equal(hitEvents(d).length, [5,3,2][player]);
    assert.equal(d.events.filter(e => e.type === 'super').length, 1);
  }
});

test('walking back blocks, a last-moment block parries and a jump clears a low wave', () => {
  for (const parry of [false, true]) {
    const d = spar();
    d.fighters[1].x = 535;
    d.think = () => ({heavy:true});
    if (parry) tick(d, 10);
    tick(d, 17, {left:true});
    assert.equal(d.fighters[0].hp, MAX_HP);
    const e = d.events.find(e => e.type === 'guard');
    assert.equal(e.move, parry ? 'parry' : 'heavy');
    if (parry) assert.equal(d.fighters[1].action, 'hit');
  }
  const d = spar();
  d.think = () => roll('26','light',-1);
  tick(d, 20);
  tick(d, 60, {up:true});
  assert.equal(hitEvents(d).length, 0);
});

test('practice keeps meter full, heals the dummy, never ends and does not tick the clock', () => {
  const d = new Duel({ practice:true });
  for (let i = 0; i < 1010; i++) tick(d, 1, i%18===0?roll('2626'):{});
  assert.ok(hitEvents(d).length > 18);
  assert.equal(d.winner, -1);
  assert.equal(d.time, 60);
  assert.ok(d.fighters.every(f => f.energy === 100 && f.hp > 0));
  tick(d, 225);
  assert.equal(d.fighters[1].hp, MAX_HP);
});

test('time and knockout resolve once, then poses settle without further damage', () => {
  for (const hp of [50,MAX_HP]) {
    const d = spar({hp});
    tick(d, 3600);
    assert.equal(d.time, 0);
    assert.equal(d.winner, hp === MAX_HP ? 0 : 1);
  }
  const d = spar();
  d.fighters[1].hp = 1;
  tick(d, 145, roll('26'));
  assert.equal(d.winner, 0);
  assert.equal(d.events.filter(e => e.type === 'ko').length, 1);
  assert.deepEqual(d.fighters.map(f => [f.action,f.p]), [['win',1],['ko',1]]);
});

test('seeded arcade matches finish, keep legal positions and leave no shots', () => {
  for (let seed = 1; seed <= 27; seed++) {
    let state = seed * 9932;
    const random = () => ((state = state * 16807 % 2147483647) / 2147483647);
    const d = new Duel({player:seed%3,cpu:Math.floor(seed/3)%3,level:Math.ceil(seed/9),random});
    let k = {};
    for (let i = 0; i < 6000 && d.winner < 0; i++) {
      if (i % 11 === 0) k = { light:random()<.3, heavy:random()<.24, up:random()<.1,
        left:random()<.22, right:random()<.43, quick:random()<.23, power:random()<.1,down:random()<.19 };
      tick(d, 1, k);
      for (const f of d.fighters) {
        assert.ok(f.y <= 530 && f.y > 0 && f.x >= 78 && f.x <= 1202);
        assert.ok(f.hp >= 0 && f.hp <= MAX_HP && f.energy >= 0 && f.energy <= 100);
      }
    }
    assert.ok(d.winner === 0 || d.winner === 1);
    assert.equal(d.shots.length, 0);
  }
});

test('both kick strengths after a quarter circle trigger a facing-relative rush with three impacts', () => {
  for (const mirrored of [true, false]) {
    for (const attack of ['quick','heavy']) {
      const d = spar({ player:0 });
      const [a,b] = d.fighters;
      a.x = mirrored ? 800 : 450;
      b.x = a.x + (mirrored ? -295 : 295);
      const start = a.x;
      const forward = mirrored ? 'left' : 'right';
      tick(d, 2);
      tick(d, 3, {down:true});
      tick(d, 1, { [forward]:true, [attack]:true });
      assert.equal(a.move, 'unique');
      assert.equal(a.action, 'special');
      tick(d, 58);
      assert.ok(Math.abs(a.x - start) > 135);
      assert.equal(hitEvents(d).length, 3);
      assert.ok(d.events.some(e => e.type === 'skill' && e.move === 'unique'));
    }
  }
});

test('counter catches a timed kick, recovers on a miss, and cannot catch projectiles', () => {
  for (const challenge of ['heavy','idle','fire']) {
    const d = spar({player:1,cpu:2});
    const [a,b] = d.fighters;
    b.x = a.x + 152;
    d.think = () => challenge==='fire'?roll('26','light',-1):{ [challenge]:true };
    tick(d, 1, roll('26','heavy'));
    tick(d, 24);
    assert.equal(a.counter, challenge === 'heavy');
    tick(d, 60);
    assert.equal(a.action, 'idle');
    assert.equal(a.hp < MAX_HP, challenge === 'fire');
    assert.equal(b.hp < MAX_HP, challenge === 'heavy');
    if (challenge === 'heavy') assert.equal(hitEvents(d).length, 1);
  }
});

test('ground shock hits once and can be avoided by jumping or keeping distance', () => {
  for (const [distance, jump, hits] of [[294,false,1],[294,true,0],[310,false,0]]) {
    const d = spar({player:2});
    const [a,b] = d.fighters;
    b.x = a.x + distance;
    d.think = () => ({up:jump});
    tick(d, 1, roll('26','heavy'));
    tick(d, 65);
    assert.equal(d.events.filter(e => e.type === 'stomp').length, 1);
    assert.equal(hitEvents(d).length, hits);
  }
});

test('buffered three punches and a kick launch a six-hit pursuit on either side, including the corner', () => {
  for (const player of [0,1,2]) for (const sign of [1,-1]) {
    for (const delay of [3,6,11,15]) for (const corner of [true,false]) {
      const d = spar({player});
      const [a,b] = d.fighters;
      b.x = corner ? (sign>0 ? 1202 : 78) : 640;
      a.x = b.x - 140*sign;
      tick(d);
      let maxHits=0, airborne=false;
      for (let n=0;n<145;n++) {
        tick(d,1,{light:n===0||n===delay||n===delay*2,heavy:n===delay*3});
        maxHits=Math.max(maxHits,a.hits);
        if (a.move==='chase'&&a.y<420&&b.y<440) airborne=true;
      }
      assert.deepEqual(hitEvents(d).map(e=>e.move), ['light','light','light','chase','chase','chase']);
      assert.equal(maxHits,6);
      assert.ok(airborne && a.y===530 && b.y===530);
      assert.equal(d.events.filter(e=>e.move==='slam').length,1);
      assert.ok(MAX_HP-b.hp<=40 && MAX_HP-b.hp>=25);
    }
  }
});

test('a rising strike can launch a pursuit only on an unguarded hit', () => {
  for (const player of [0,1,2]) for (const result of ['hit','guard','miss']) {
    const d=spar({player});
    const [a,b]=d.fighters;
    b.x=a.x+(result==='miss'?430:142);
    if(result==='guard')d.think=()=>({right:true});
    tick(d,1,roll('24'));
    tick(d,11);
    tick(d,1,{down:true,heavy:true});
    tick(d,102);
    assert.equal(d.events.some(e=>e.move==='chase'),result==='hit');
    assert.equal(hitEvents(d).length,result==='hit'?4:0);
    assert.equal(a.action,'idle');
  }
});

test('extra punch taps during the launcher do not swallow the pursuit kick',()=>{
  for(const gap of [4,10])for(const player of [0,1,2]){
    const d=spar({player});
    d.fighters[1].x=d.fighters[0].x+140;
    for(let n=0;n<110;n++)tick(d,1,{light:n<4*gap&&n%gap===0,heavy:n===4*gap});
    assert.deepEqual(hitEvents(d).map(e=>e.move),['light','light','light','chase','chase','chase']);
  }
});

test('forward kick advances and strikes twice, neutral kick only once, air skill descends', () => {
  for (const player of [0,1,2]) for (const face of [1,-1]) {
    for(const move of ['heavy','spin','dive']){
      const d=spar({player});
      const [a,b]=d.fighters;
      a.x=620;b.x=620+face*(move==='spin'?246:136);
      tick(d);
      if(move==='dive'){
        tick(d,1,{up:true});
        tick(d,17);
        tick(d,1,{down:true,power:true});
      }else tick(d,1,{heavy:true,[face===1?'right':'left']:move==='spin'});
      assert.equal(a.move,move);
      tick(d,80);
      assert.deepEqual(hitEvents(d).map(e=>e.move),move==='spin'?['spin','spin']:[move]);
      if(move==='spin')assert.ok((a.x-620)*face>100);
      assert.ok(a.action==='idle'&&a.y===530);
    }
  }
});

test('one tick of light hit stop accepts buffered attacks without advancing either fighter',()=>{
  const d=spar(),[a,b]=d.fighters;
  b.x=a.x+138;
  tick(d,1,{light:true});
  for(let n=0;n<15&&!d.freeze;n++)tick(d);
  assert.ok(d.freeze>0&&d.freeze<=1/60);
  const time=d.clock, pos=[a.x,a.p,b.x,b.p];
  tick(d,1,{light:true});
  assert.equal(d.clock,time);
  assert.deepEqual([a.x,a.p,b.x,b.p],pos);
  assert.equal(d.freeze,0);
  tick(d,19);
  assert.equal(hitEvents(d).length,2);
});

test('grounded back kicks stay planted while neutral and forward kicks lift above the floor',()=>{
  for(const player of [0,1,2])for(const sign of [-1,1])for(const input of ['neutral','forward','back']){
    const d=spar({player}),[a,b]=d.fighters;
    a.x=640;b.x=640+sign*171;
    tick(d);
    const plant=[],contacts=[];
    const dir=input==='forward'?sign:input==='back'?-sign:0;
    for(let n=0;n<85;n++){
      tick(d,1,{heavy:!n,right:dir===1&&!n,left:dir===-1&&!n});
      if(a.move&&a.p>.32&&a.p<.66&&input==='back')plant.push(a.x);
      for(const e of d.events.splice(0))if(e.type==='hit'){
        const boot = input==='back'?'high':contacts.length?'turn':'vault';
        assert.ok(Math.abs((e.x-a.x)*sign-boots[player][boot+'X'])<12);
        assert.ok(Math.abs(a.y-e.y-boots[player][boot])<=4);
        contacts.push(a.y);
      }
    }
    assert.equal(contacts.length,input==='forward'?2:1);
    if(input==='back'){
      assert.ok(plant.length>=5);
      assert.equal(Math.max(...plant),Math.min(...plant));
      assert.equal(contacts[0],530);
    }else{
      assert.ok(Math.abs(530-contacts[0]-boots[player].peak)<6);
      if(input==='forward')assert.ok(contacts[1]>=476&&contacts[1]<477);
    }
    assert.equal(a.y,530);
  }
});

test('a single down-forward diagonal cannot switch the kick to a hand technique',()=>{
  for(const player of [0,1,2])for(const gap of [0,1,4,7]){
    const d=spar({player});
    tick(d,gap,{down:true,right:true});
    tick(d,1,{down:true,right:true,heavy:true});
    assert.equal(d.fighters[0].move,'reap');
  }
});

test('a second single tap chains into the sweep even when entered during the first leap',()=>{
  for(const player of [0,1,2])for(const gap of [8,12,16,21,25,27]){
    const d=spar({player}),[a,b]=d.fighters;
    b.x=a.x+140;
    let max=0;
    for(let n=0;n<100;n++){
      tick(d,1,{heavy:n===0||n===gap});
      max=Math.max(max,a.hits);
    }
    assert.deepEqual(hitEvents(d).map(e=>e.move),['heavy','spin']);
    assert.equal(max,2);
    assert.equal(a.action,'idle');
  }
});

test('the jumping opener can catch a jumping target but cannot hit an opponent ducking under it',()=>{
  for(const player of [0,1,2])for(const jump of [true,false]){
    const d=spar({player});
    d.fighters[1].x=d.fighters[0].x+140;
    d.think=()=>jump?{up:true}:{down:true};
    tick(d,1,{right:true,heavy:true});
    tick(d,17);
    assert.equal(hitEvents(d).length,jump?1:0);
    tick(d,48);
    if(!jump)assert.equal(hitEvents(d).length,0);
  }
});

test('a kick buffered just before landing uses the grounded animation without sliding',()=>{
  for(const player of [0,1,2])for(let when=41;when<53;when++){
    const d=spar({player});
    d.fighters[1].x=1150;
    let sawKick=false;
    for(let n=0;n<100;n++){
      tick(d,1,{up:n===0,right:n<when,heavy:n===when});
      const a=d.fighters[0];
      if(a.action!=='heavy')continue;
      assert.ok(!a.wasAir && a.vault);
      if(!sawKick||a.p<=kick.takeoff||a.p>=kick.touchdown)assert.equal(a.y,530);
      else assert.ok(a.y<530);
      sawKick=true;
    }
    assert.ok(sawKick);
  }
});

test('a confirmed vault kick links to the turning finish or rising strike without replaying the opener',()=>{
  for(const player of [0,1,2])for(const spin of [true,false]){
    const d=spar({player}),[a,b]=d.fighters;
    b.x=a.x+140;
    let max=0;
    for(let n=0;n<88;n++){
      tick(d,1,n===0?{heavy:true}:n===15?spin?{heavy:true,right:true}:roll('24'):{});
      max=Math.max(max,a.hits);
    }
    assert.deepEqual(hitEvents(d).map(e=>e.move),['heavy',spin?'spin':'rise']);
    assert.equal(max,2);
  }
});

test('retired shortcuts cannot attack even with a full gauge',()=>{
  for(const key of ['skill','super','both']){
    const d=spar({energy:100});
    tick(d,32,{[key]:true});
    const [a]=d.fighters;
    assert.equal(a.action,'idle');
    assert.equal(a.energy,100);
    assert.equal(d.shots.length,0);
    assert.equal(a.queue.length,0);
  }
});

test('light and heavy strikes have distinct neutral timing and impact for all three fighters',()=>{
  for(const player of [0,1,2]){
    const results={};
    for(const key of ['light','quick','power','heavy']){
      const d=spar({player});
      const [a,b]=d.fighters;
      b.x=a.x+140;
      tick(d,1,{[key]:true});
      assert.equal(a.move,key);
      const duration=a.duration;
      tick(d,60);
      assert.equal(hitEvents(d).length,1);
      results[key]={duration,damage:MAX_HP-b.hp};
    }
    const {light,quick,power,heavy}=results;
    assert.equal(new Set(Object.values(results).map(r=>r.duration)).size,4);
    assert.ok(light.duration<power.duration && quick.duration<heavy.duration);
    assert.ok(light.damage<power.damage && quick.damage<heavy.damage);
  }
});

test('a double roll can be captured in a single frame but two diagonal taps cannot spend meter',()=>{
  for(const face of [1,-1])for(const punch of ['light','power']){
    for(const valid of [true,false]){
      const d=spar({energy:100});
      const [a,b]=d.fighters;
      a.x=640;b.x=640+200*face;
      tick(d);
      const dir={down:true,[face===1?'right':'left']:true};
      if(!valid){tick(d,1,dir);tick(d);}
      tick(d,1,valid?roll('2626',punch,face):{...dir,[punch]:true});
      assert.equal(a.move,valid?'super':punch==='light'?'slide':'spring');
      assert.equal(a.energy,valid?0:100);
    }
  }
});
