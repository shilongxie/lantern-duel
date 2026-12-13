import test from 'node:test';
import assert from 'node:assert/strict';
import {Duel} from '../engine.js';
import {frameFor} from '../cels.js';
import {atlases} from '../frames.js';
import {readFileSync} from 'node:fs';

test('each hero has a complete WebP atlas with isolated, in-bounds cels',()=>{
  assert.equal(atlases.length,3);
  for(const {url,frames} of atlases){
    const data=readFileSync(new URL('../'+url,import.meta.url));
    assert.equal(data.toString('ascii',8,16),'WEBPVP8X');
    const width=data.readUIntLE(24,3)+1,height=data.readUIntLE(27,3)+1;
    assert.equal(frames.length,84);
    for(const [i,[x,y,w,h,dx,dy]] of frames.entries()){
      assert.ok(x>=0&&y>=0&&x+w<=width&&y+h<=height);
      assert.ok(w>40&&h>40&&w<400&&h<320);
      assert.ok(dx<0&&dx+w>0&&Math.abs(dy+h)<=35,'foot anchor '+i);
      for(const [a,b,c,d] of frames.slice(0,i))assert.ok(x+w<a||a+c<x||y+h<b||b+d<y);
    }
  }
});

test('strike poses coincide with the engine’s first impact, including hit stop',()=>{
  for(let player=0;player<3;player++){
    for(const [buttons,expect] of [[{light:true},18],[{heavy:true},30],[{skill:true},34],
       [{down:true,skill:true},38],[{super:true},46],[{right:true,skill:true},[65,70,69][player]]]){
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
    for(const action of ['walk','idle','dash','jump','fall','guard','charge','parry','crouch','light','heavy','special','hit','ko','win']){
      for(const move of action==='special'?['super','fire','rise','unique']:['']){
        for(let v=0;v<6;v++)for(let n=0;n<=60;n++){
          const f={id,action,move,combo:1+v%3,counter:v>2,p:n/60,wasAir:v>2,duration:.4,
            keys:{down:v===1},vx:v%2?-330:330};
          const frame=frameFor(f);
          assert.ok(Number.isInteger(frame)&&atlases[id].frames[frame]);
          used.add(frame);
        }
      }
    }
  }
  assert.deepEqual(Array.from(used).sort((a,b)=>a-b),Array.from({length:84},(_,i)=>i));
});
