import test from 'node:test';
import assert from 'node:assert/strict';
import { Controls } from '../controls.js';
import { Duel } from '../engine.js';

function setup(t) {
  const listeners = {};
  const held = new Set();
  const buttons = ['light','quick','power','heavy'].map(key => ({
    dataset: {key}, setPointerCapture() {},
    classList: {toggle(_, on) { if (on) held.add(key); else held.delete(key); }}
  }));
  const stick = {
    querySelector: () => ({style:{}}), setPointerCapture() {},
    getBoundingClientRect: () => ({left:-100,top:-100,width:200,height:200})
  };
  const pad = {
    connected: true, mapping:'standard', axes:[0,0],
    buttons: Array.from({length:17}, () => ({pressed:false,value:0}))
  };
  const navigator = {getGamepads: () => [null,pad,null]};
  const mocks = {
    window: {addEventListener(type, fn) {listeners[type]=fn;}},
    document: {querySelectorAll: () => buttons, querySelector: () => stick},
    navigator
  };
  for (const [key,value] of Object.entries(mocks)) {
    const descriptor=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(() => {
      if (descriptor) Object.defineProperty(globalThis,key,descriptor);
      else delete globalThis[key];
    });
  }
  const input = new Controls(() => ({scale:1,portrait:false}), () => true);
  const key = (code, type='keydown', repeat=false) =>
    listeners[type]({code,type,repeat,preventDefault(){}});
  return {input,pad,navigator,held,key,stick,buttons};
}

test('X/A/Y/B and J/K/U/I use the same four buttons, with one edge per hold', t => {
  const {input,pad,held,key}=setup(t);
  for (const [index,code,name] of [
    [2,'KeyJ','light'], [0,'KeyK','quick'], [3,'KeyU','power'], [1,'KeyI','heavy']
  ]) {
    pad.buttons[index].pressed=true;
    let previous={}, edges=0;
    for (let frame=0;frame<120;frame++) {
      const next=input.sample();
      assert.deepEqual(next,{[name]:true});
      if (next[name]&&!previous[name]) edges++;
      previous=next;
    }
    assert.equal(edges,1);
    assert.deepEqual([...held],[name]);
    pad.buttons[index].pressed=false;
    assert.deepEqual(input.sample(),{});
    assert.equal(held.size,0);
    key(code);
    key(code,'keyup');
    assert.deepEqual(input.sample(),{[name]:true});
    key(code,'keydown',true);
    assert.deepEqual(input.sample(),{});
  }
  key('KeyL');
  assert.deepEqual(input.sample(),{});
});

test('left stick dead zone, cardinal movement, diagonals and digital pad priority', t => {
  const {input,pad}=setup(t);
  pad.axes=[.14,-.17];
  assert.deepEqual(input.sample(),{});
  for (const [x,y,keys] of [
    [.95,.21,{right:true}], [-.91,-.2,{left:true}],
    [-.8,.74,{left:true,down:true}], [.68,-.69,{right:true,up:true}],
    [0,1,{down:true}], [0,-1,{up:true}]
  ]) {
    pad.axes=[x,y];
    for(let i=0;i<6;i++)assert.deepEqual(input.sample(),keys);
  }
  pad.buttons[13].pressed=pad.buttons[15].pressed=true;
  assert.deepEqual(input.sample(),{down:true,right:true});
  pad.buttons[13].pressed=pad.buttons[15].pressed=false;
  pad.buttons[12].pressed=pad.buttons[14].pressed=pad.buttons[1].pressed=true;
  assert.deepEqual(input.sample(),{up:true,left:true,heavy:true});
});

test('disconnect and denied access release only pad inputs, keyboard and touch still work', t => {
  const {input,pad,navigator,key,buttons,held}=setup(t);
  pad.axes=[.95,0];
  pad.buttons[3].pressed=true;
  key('KeyK');
  assert.deepEqual(input.sample(),{right:true,power:true,quick:true});
  pad.connected=false;
  assert.deepEqual(input.sample(),{quick:true});
  assert.deepEqual([...held],['quick']);
  pad.connected=true;
  key('KeyK','keyup');
  assert.deepEqual(input.sample(),{right:true,power:true});
  navigator.getGamepads=()=>[null];
  assert.deepEqual(input.sample(),{});
  navigator.getGamepads=()=>{throw new Error('denied');};
  buttons[0].onpointerdown({pointerId:5,preventDefault(){}});
  assert.deepEqual(input.sample(),{light:true});
  buttons[0].onlostpointercapture({pointerId:5});
  delete navigator.getGamepads;
  assert.deepEqual(input.sample(),{});
});

test('clear requires held pad attacks to be released before triggering again', t => {
  const {input,pad}=setup(t);
  pad.buttons[1].pressed=true;
  assert.deepEqual(input.sample(),{heavy:true});
  input.clear();
  input.clear();
  assert.deepEqual(input.sample(),{});
  pad.buttons[1].pressed=false;
  assert.deepEqual(input.sample(),{});
  pad.buttons[1].pressed=true;
  assert.deepEqual(input.sample(),{heavy:true});
});

test('a fast coalesced quarter-circle survives stick and button release within a frame', t => {
  const {input,stick,buttons}=setup(t);
  const point=(x,y)=>({pointerId:3,clientX:x,clientY:y,preventDefault(){}});
  stick.onpointerdown(point(0,64));
  stick.onpointermove({...point(65,0),getCoalescedEvents:()=>[point(43,42),point(65,0)]});
  buttons[0].onpointerdown({pointerId:4,preventDefault(){}});
  stick.onpointermove(point(-65,0));
  stick.onpointerup(point(0,0));
  buttons[0].onpointerup({pointerId:4});
  const keys=input.sample();
  assert.deepEqual(keys,{
    right:true,light:true,motion:[{down:true},{down:true,right:true},{right:true}]
  });
  const duel=new Duel({practice:true});
  duel.step(1/60,keys);
  assert.equal(duel.fighters[0].move,'fire');
  assert.deepEqual(input.sample(),{});
});

test('gamepad quarter-circles reach combat and held attacks never auto-repeat', t => {
  const {input,pad}=setup(t);
  for (const [sign,button,move] of [
    [1,2,'fire'],[-1,3,'rise'],[1,0,'unique'],[-1,1,'spin']
  ]) {
    const duel=new Duel({practice:true});
    const moves=[];
    const begin=duel.begin.bind(duel);
    duel.begin=(f,action)=>{moves.push(action);return begin(f,action);};
    const tick=()=>duel.step(1/60,input.sample());
    pad.axes=[0,1]; tick();
    pad.axes=[.7*sign,.7]; tick();
    pad.axes=[sign,0];
    pad.buttons[button].pressed=true;
    tick();
    pad.axes=[0,0];
    for (let i=0;i<100;i++) tick();
    assert.deepEqual(moves,[move]);
    pad.buttons[button].pressed=false;
    tick();
  }
});

test('single diagonal remains one input and rapid keyboard motions retain direction order', t => {
  const {input,stick,key}=setup(t);
  stick.onpointerdown({pointerId:2,clientX:45,clientY:45,preventDefault(){}});
  key('KeyI');
  stick.onpointerup({pointerId:2});
  key('KeyI','keyup');
  assert.deepEqual(input.sample(),{right:true,down:true,heavy:true});
  key('KeyS');
  key('KeyA');
  key('KeyS','keyup');
  key('KeyU');
  key('KeyA','keyup');
  key('KeyU','keyup');
  assert.deepEqual(input.sample(),{
    left:true,power:true,motion:[{down:true},{down:true,left:true},{left:true}]
  });
  assert.deepEqual(input.sample(),{});
});
