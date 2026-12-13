const bindings = {
  ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down',
  ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',
  KeyJ:'light',KeyK:'quick',KeyU:'power',KeyI:'heavy'
};
const directions=['left','right','up','down'];
// Standard gamepads label the four face buttons A, B, X, Y in index order.
const attacks=['quick','heavy','light','power'];
const limit = (v,a,b) => Math.max(a,Math.min(b,v));

function readPad(){
  let pads;
  try{pads=globalThis.navigator?.getGamepads?.();}
  catch{return {};} // A frame can deny gamepad access via Permissions Policy.
  const pad=pads?.find(p=>p&&p.connected!==false&&(!p.mapping||p.mapping==='standard'));
  if(!pad)return {};
  const keys={};
  const pressed=i=>{
    const b=pad.buttons[i];
    return typeof b==='number'?b>.5:b?.pressed||b?.value>.5;
  };
  for(let i=0;i<4;i++)if(pressed(i))keys[attacks[i]]=true;
  // Give the digital pad priority, so stick drift cannot change a D-pad roll.
  const x=Number(!!pressed(15))-Number(!!pressed(14));
  const y=Number(!!pressed(13))-Number(!!pressed(12));
  const [ax=0,ay=0]=pad.axes||[];
  const size=Math.hypot(ax,ay),cut=size*.39;
  if(x||y){
    if(x)keys[x<0?'left':'right']=true;
    if(y)keys[y<0?'up':'down']=true;
  }else if(size>.35){
    if(Math.abs(ax)>cut)keys[ax<0?'left':'right']=true;
    if(Math.abs(ay)>cut)keys[ay<0?'up':'down']=true;
  }
  return keys;
}

export function layout(stage, canvas) {
  const w=innerWidth, h=innerHeight;
  const portrait=w<h, width=Math.max(w,h), height=Math.min(w,h);
  const scale=Math.min(width/1280,height/720);
  const span=limit(Math.round(width/scale),1280,1740);
  const res=limit(scale*devicePixelRatio,1,1.75);
  stage.style.width=span+'px';
  stage.style.transform='translate(-50%,-50%) rotate('+(portrait?90:0)+'deg) scale('+scale+')';
  stage.style.setProperty('--inset', (span>1440 ? 76 : 42)+'px');
  canvas.width=Math.round(span*res);
  canvas.height=Math.round(720*res);
  canvas.getContext('2d').setTransform(canvas.width/span,0,0,canvas.height/720,0,0);
  return {span,scale,portrait};
}

export class Controls {
  constructor(view, isLive) {
    this.held=new Map();
    this.pulses=new Set();
    this.motion=[];
    this.pad={};
    this.buttons=[...document.querySelectorAll('[data-key]')];
    const keyEvent=e=>{
      const key=bindings[e.code];
      if(!key || !isLive())return;
      e.preventDefault();
      if(e.repeat)return;
      if(e.type==='keydown')this.press(e.code,key);
      else this.drop(e.code);
    };
    window.addEventListener('keydown',keyEvent);
    window.addEventListener('keyup',keyEvent);
    for(const button of this.buttons){
      button.onpointerdown=e=>{
        if(!isLive())return;
        e.preventDefault();
        button.setPointerCapture(e.pointerId);
        this.press(e.pointerId,button.dataset.key);
      };
      button.onlostpointercapture=button.onpointerup=button.onpointercancel=e=>this.drop(e.pointerId);
    }

    const stick=document.querySelector('#stick'), knob=stick.querySelector('b');
    this.knob=knob;
    const drag=e=>{
      if(this.pointer!==e.pointerId)return;
      const {portrait,scale}=view();
      const r=stick.getBoundingClientRect();
      const move=point=>{
        const dx=(point.clientX-r.left-r.width*.5)/scale,dy=(point.clientY-r.top-r.height*.5)/scale;
        const x=portrait?dy:dx,y=portrait?-dx:dy;
        const size=Math.hypot(x,y),cut=Math.max(18,size*.39);
        this.axis={left:x < -cut,right:x > cut,up:y < -Math.max(30,size*.53),down:y > cut};
        this.record();
        return {x,y,size};
      };
      for(const point of e.getCoalescedEvents?.()||[])move(point);
      const {x,y,size}=move(e);
      const ratio=Math.min(1,66/(size||1));
      knob.style.transform='translate('+x*ratio+'px,'+y*ratio+'px)';
    };
    this.releaseStick=()=>{ this.pointer=null;this.axis={};knob.style.transform=''; };
    this.releaseStick();
    stick.onpointerdown=e=>{
      if(this.pointer!==null||!isLive())return;
      e.preventDefault();this.pointer=e.pointerId;
      stick.setPointerCapture(e.pointerId);drag(e);
    };
    stick.onpointermove=drag;
    stick.onlostpointercapture=stick.onpointerup=stick.onpointercancel=e=>{
      if(e.pointerId===this.pointer)this.releaseStick();
    };
  }
  showKeys(){
    const keys=new Set(this.held.values());
    this.buttons.forEach(b=>b.classList.toggle('held',keys.has(b.dataset.key)||!!this.pad?.[b.dataset.key]));
  }
  localDirections(){
    const state={};
    for(const dir of directions)if(this.axis[dir])state[dir]=true;
    for(const key of this.held.values())if(directions.includes(key))state[key]=true;
    return state;
  }
  record(){
    const state=this.localDirections();
    const motion=this.motion??=[];
    if(!directions.some(dir=>state[dir]))return;
    const last=motion.at(-1);
    if(last&&directions.every(dir=>last[dir]===state[dir]))return;
    // Bound history even if a browser coalesces many moves during a long frame.
    if(motion.length===12)motion.shift();
    motion.push(state);
  }
  press(code,k){
    if(!attacks.includes(k)&&!directions.includes(k))return;
    this.held.set(code,k);
    this.record();
    if(attacks.includes(k)){
      // Save both the ordered roll and its final direction at the instant
      // of the attack. Releasing the stick before the next tick is harmless.
      this.atAttack=this.motion.slice();
      this.pulses.add(k);
      this.showKeys();
    }
  }
  drop(code){
    const key=this.held.get(code);
    if(!this.held.delete(code))return;
    if(directions.includes(key))this.record();
    else this.showKeys();
  }
  clear(){
    this.held.clear();this.pulses.clear();this.releaseStick();
    this.motion=[];this.atAttack=null;
    this.padLock=new Set(attacks.filter(k=>this.pad?.[k]||this.padLock?.has(k)));
    this.pad={};this.showKeys();
  }
  sample(){
    // Poll every tick. Never put pad keys in held, so an unplug immediately
    // clears them without releasing a keyboard key or another pointer.
    const pad=readPad();
    if(this.padLock)for(const key of this.padLock){
      if(!pad[key])this.padLock.delete(key);
      else delete pad[key];
    }
    const changed=attacks.some(k=>pad[k]!==this.pad?.[k]);
    if(this.knob && this.pointer===null && directions.some(k=>pad[k]!==this.pad[k])){
      const dx=(pad.right?1:0)-(pad.left?1:0),dy=(pad.down?1:0)-(pad.up?1:0);
      const r=dx&&dy?46:65;
      this.knob.style.transform=dx||dy?'translate('+dx*r+'px,'+dy*r+'px)':'';
    }
    this.pad=pad;
    if(changed)this.showKeys();
    const motion=this.atAttack||this.motion||[];
    const local=motion.at(-1)??(this.atAttack?{}:this.localDirections());
    const keys=directions.some(k=>local[k])?{...local}:{...pad};
    if(motion.length>1)keys.motion=motion;
    for(const k of attacks)if(pad[k])keys[k]=true;
    for(const k of this.held.values())if(attacks.includes(k))keys[k]=true;
    // Never drop a short tap that began and ended in the same simulation step.
    for(const k of this.pulses)keys[k]=true;
    this.pulses.clear();this.motion=[];this.atAttack=null;
    return keys;
  }
}
