import test from 'node:test';
import assert from 'node:assert/strict';
import {Duel} from '../engine.js';
import {frameFor, MOTION_START, MOTION_COUNT} from '../cels.js';
import {atlases} from '../frames.js';
import {motionAtlases} from '../motion-frames.js';
import {readFileSync} from 'node:fs';

test('each hero has a complete WebP atlas with isolated, in-bounds cels',()=>{
  assert.equal(atlases.length,3);
  assert.equal(motionAtlases.length,3);
  for(const [idx,{url,frames}] of [...atlases,...motionAtlases].entries()){
    const data=readFileSync(new URL('../'+url,import.meta.url));
    assert.equal(data.toString('ascii',8,16),'WEBPVP8X');
    const width=data.readUIntLE(24,3)+1,height=data.readUIntLE(27,3)+1;
    const motion=idx>=3;
    assert.equal(frames.length,motion?MOTION_COUNT:MOTION_START);
    for(const [i,[x,y,w,h,dx,dy]] of frames.entries()){
      assert.ok(x>=0&&y>=0&&x+w<=width&&y+h<=height);
      assert.ok(w>40&&h>40&&w<400&&h<320);
      const air=motion&&((i>=34&&i<=37)||(i>=51&&i<=54)||(i>=56&&i<=61)||i>=96);
      assert.ok(dx<0&&dx+w>0&&Math.abs(dy+h)<=(air?85:35),'foot anchor '+url+' '+i);
      for(const [a,b,c,d] of frames.slice(0,i))assert.ok(x+w<a||a+c<x||y+h<b||b+d<y);
    }
  }
});

test('strike poses coincide with the engine’s first impact, including hit stop',()=>{
  for(let player=0;player<3;player++){
    for(const [buttons,expect] of [[{light:true},87],[{heavy:true},player===2?107:108],[{skill:true},151],
       [{down:true,skill:true},135],[{super:true},160],[{right:true,skill:true},[65,70,69][player]]]){
      const duel=new Duel({player,cpu:2,energy:100});
      const [a,b]=duel.fighters;
      b.x=a.x+123;
      const counter=player===1&&buttons.right;
      duel.think=()=>counter?{heavy:true}:{};
      let impact=false;
      for(let frame=0;frame<95;frame++){
        const before=frameFor(a), frozen=duel.freeze>0;
        duel.step(1/60,frame===0?buttons:{});
        if(frozen)assert.equal(frameFor(a),before);
        if(!impact&&duel.events.some(e=>e.type==='hit'&&e.i===0)){
          assert.equal(frameFor(a),expect,'hero '+player+' move '+a.move);
          impact=true;
        }
      }
      assert.ok(impact,'missing hit '+player+' '+JSON.stringify(buttons));
    }
  }
});

test('aerial attacks, defensive actions, reversals, endings and movement have dedicated frames',()=>{
  const used=new Set();
  for(const id of [0,1,2]){
    for(const action of ['walk','idle','dash','jump','fall','land','guard','charge','parry','crouch','light','heavy','special','hit','ko','win']){
      for(const move of action==='special'?['super','fire','rise','unique','spin','chase','dive']:['']){
        for(let v=0;v<6;v++)for(let n=0;n<=60;n++){
          const f={id,action,move,combo:1+v%3,counter:v>2,p:n/60,wasAir:v>2,duration:.4,
            keys:{down:v===1},vx:v%2?-330:330};
          const frame=frameFor(f);
          assert.ok(Number.isInteger(frame)&&(frame<MOTION_START?atlases[id].frames[frame]:
            motionAtlases[id].frames[frame-MOTION_START]));
          used.add(frame);
        }
      }
    }
  }
  for(let i=0;i<MOTION_COUNT;i++)assert.ok(used.has(MOTION_START+i),'unused motion frame '+i);
  for(const i of [0,4,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,76,77,78,79,80,81,82,83])
    assert.ok(used.has(i),'missing base pose '+i);
});

test('each contact in a pursuit and spinning kick has its own painted impact cel',()=>{
  for(const player of [0,1,2])for(const spin of [false,true]){
    const d=new Duel({player,practice:true});
    const [a,b]=d.fighters;
    b.x=a.x+140;
    const impacts=[],shown=new Set();
    for(let n=0;n<120;n++){
      d.step(1/60,spin?{right:n===0,heavy:n===0}:{light:[0,10,20].includes(n),heavy:n===30});
      if(a.move)shown.add(frameFor(a));
      if(d.events.splice(0).some(e=>e.type==='hit'))impacts.push(frameFor(a));
    }
    assert.deepEqual(impacts,spin?[player===2?107:108,172]:[87,91,96,82,188,144]);
    assert.ok(shown.size>=(spin?29:35));
  }
});

test('each high kick and aerial kick uses a full sixteen poses in a 60 Hz pass',()=>{
  for(const id of [0,1,2])for(const wasAir of [true,false]){
    const d=new Duel({player:id,practice:true});
    const [a,b]=d.fighters;
    b.x=1100;
    if(wasAir)for(let i=0;i<10;i++)d.step(1/60,{up:!i});
    const frames=new Set();
    for(let i=0;i<44;i++){
      d.step(1/60,{heavy:!i});
      if(a.move==='heavy')frames.add(frameFor(a));
    }
    assert.deepEqual([...frames],Array.from({length:16},(_,i)=>(wasAir?180:100)+i));
  }
});

test('an air smash on a standing opponent plays the recoil and fall before the ground pose',()=>{
  const d=new Duel({practice:true,player:2});
  const [a,b]=d.fighters;
  b.x=a.x+180;
  const shown=[];
  for(let n=0;n<75;n++){
    d.step(1/60,{up:n===0,skill:n===22});
    if(b.action==='hit'&&shown.at(-1)!==frameFor(b))shown.push(frameFor(b));
  }
  assert.deepEqual(shown,[56,57,60,61,62,58,59]);
});
