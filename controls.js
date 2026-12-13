const bindings = {
  ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down',
  ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',
  KeyJ:'light',KeyK:'heavy',KeyL:'both',KeyU:'skill',KeyI:'super'
};
const limit = (v,a,b) => Math.max(a,Math.min(b,v));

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
    const drag=e=>{
      if(this.pointer!==e.pointerId)return;
      const {portrait,scale}=view();
      const r=stick.getBoundingClientRect();
      const dx=(e.clientX-r.left-r.width*.5)/scale,dy=(e.clientY-r.top-r.height*.5)/scale;
      const x=portrait?dy:dx,y=portrait?-dx:dy;
      const size=Math.hypot(x,y),ratio=Math.min(1,66/(size||1));
      knob.style.transform='translate('+x*ratio+'px,'+y*ratio+'px)';
      const cut=Math.max(18,size*.39);
      const next={left:x < -cut,right:x > cut,up:y < -Math.max(30,size*.53),down:y > cut};
      for(const k in next)if(next[k]&&!this.axis[k])this.pulses.add(k);
      this.axis=next;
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
    this.buttons.forEach(b=>b.classList.toggle('held',keys.has(b.dataset.key)));
  }
  press(code,k){
    // A thumb can leave the stick in the same refresh as the attack tap.
    // Preserve the directions held at press time until the next step.
    if(['light','heavy','both','skill','super'].includes(k)){
      const held=new Set(this.held.values());
      for(const dir of ['left','right','down','up'])
        if(this.axis[dir]||held.has(dir))this.pulses.add(dir);
    }
    this.held.set(code,k);this.pulses.add(k);this.showKeys();
  }
  drop(code){ if(this.held.delete(code))this.showKeys(); }
  clear(){this.held.clear();this.pulses.clear();this.releaseStick();this.showKeys();}
  sample(){
    const keys={...this.axis};
    for(const k of this.held.values())keys[k]=true;
    // Never drop a short tap that began and ended in the same simulation step.
    for(const k of this.pulses)keys[k]=true;
    this.pulses.clear();
    return keys;
  }
}
