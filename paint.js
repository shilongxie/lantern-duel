import {drawFighter} from './fighters.js?v=3.4';
import {Effects} from './effects.js?v=3.4';
const tones=['#ff6840','#43f9ec','#cf9bff'];
const verdicts={counter:'截击',punish:'反击',break:'破防',parry:'招架',escape:'震退'};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const motes=Array.from({length:84},(_,i)=>({
  seed:Math.random(),offset:Math.random(),rate:8+Math.random()*32,
  s:Math.random()*2.5+.8,leaf:i%5===1
}));

function drift(c,t,w,scene){
  c.save();
  for(const m of motes){
    const y=m.leaf?(m.offset*780+t*m.rate*1.5)%780-60:720-((m.offset*720+t*m.rate)%720);
    if(m.leaf&&y>528)continue;
    const x=(m.seed*(w+160)+t*m.rate+Math.sin(t+m.seed*17)*28)%(w+160)-80;
    c.globalAlpha=.52+.36*Math.sin(m.seed*45+t*2);
    if(!m.leaf){
      c.fillStyle=scene===2?'#fffef0':'#ffdf93';
      c.beginPath();c.arc(x,y,m.s*.72,0,Math.PI*2);c.fill();
    }else{
      c.save();c.translate(x,y);c.rotate(m.offset*15+t*1.4);
      c.scale(1,Math.sin(t*2+m.seed*24));c.fillStyle=scene===2?'#f45872':'#d63b19';
      c.beginPath();c.moveTo(-m.s*3,0);c.quadraticCurveTo(0,-m.s*3,m.s*3,0);
      c.quadraticCurveTo(0,m.s*2,-m.s*3,0);c.fill();c.restore();
    }
  }
  c.restore();
}
function shadow(c,f){
  const s=1-(530-f.y)/345;
  c.save();c.translate(f.x,531);c.scale(118*s,16*s);
  const shade=c.createRadialGradient(0,0,0,0,0,1);
  shade.addColorStop(0,'#070615cf');shade.addColorStop(.5,'#0d06168c');shade.addColorStop(1,'#1e071600');
  c.fillStyle=shade;c.fillRect(-1,-1,2,2);c.restore();
}
function actor(c,f,t){
  c.save();c.translate(f.x,f.y);c.scale(f.face,1);
  drawFighter(c,{...f,vx:f.face*f.vx,p:f.action==='idle'?((t*.98+f.id*.27)%1):f.p});
  c.restore();
}
function caption(c,x,y,words,size,side,color='#ffe4a9'){
  c.save();c.translate(x,y);c.rotate(side===0?-.06:.06);
  c.textAlign=side===0?'left':'right';c.font=size+'px Brush, serif';c.lineJoin='round';
  c.lineWidth=6;c.strokeStyle='#2b121c';c.strokeText(words,0,0);
  c.fillStyle=color;c.fillText(words,0,0);c.restore();
}
export class Painter {
  constructor(canvas) {
    this.ctx=canvas.getContext('2d');this.time=0;this.reset();
  }
  reset(){
    this.fx=new Effects();this.recoil=null;this.zoom=1;this.x=640;this.moves=[null,null];
    this.verdicts=[null,null];
    this.shade=0;this.lift=0;this.previous=new WeakMap();
  }
  // Smooth the path of each sprite on displays that refresh between simulation
  // steps. Pose changes and hit stop stay locked to the combat timeline.
  capture(duel){
    for(const list of [duel.fighters,duel.shots])for(const actor of list){
      let pos=this.previous.get(actor);
      if(!pos)this.previous.set(actor,pos={});
      pos.x=actor.x;pos.y=actor.y;
    }
  }
  interpolate(actor,alpha){
    const pos=this.previous.get(actor);
    if(!pos||(pos.x===actor.x&&pos.y===actor.y))return actor;
    return {...actor,x:pos.x+(actor.x-pos.x)*alpha,y:pos.y+(actor.y-pos.y)*alpha};
  }
  emit(e,duel,characters){
    this.fx.emit(e,duel);
    const i=e.i, f=duel.fighters[i],ch=characters[f.id];
    const parry=e.type==='guard'&&e.move==='parry';
    if(e.type==='hit'||e.type==='guard'||e.type==='ko'||e.move==='slam'){
      // Pin both actors to their contact positions on the very first frame.
      for(const actor of duel.fighters)this.previous.delete(actor);
      const face=Math.sign(e.x-f.x)||f.face;
      if(e.move!=='time'&&(e.type!=='guard'||parry)){
        const force=e.type==='ko'?6:e.bonus?4.8:e.move==='super'?2:e.power===1?1.5:3.8;
        this.recoil={force,face,age:0,life:force>4?.17:.117};
      }
      const word=verdicts[e.bonus||(parry?'parry':'')];
      if(word){
        const owner=parry?1-i:i;
        const y=Math.min(e.y-65,duel.fighters[1-i].y-241);
        this.verdicts[owner]={word,x:e.x+face*70,y,age:0,parry};
      }
    }
    if(e.type==='super')this.shade=.36;
    if(e.type==='skill'||e.type==='super')this.moves[i]={title:ch[e.move],life:.8,ult:e.type==='super'};
  }
  draw(dt,w,duel,scene,alpha=1){
    const c=this.ctx;
    c.clearRect(0,0,w,720);
    this.time+=dt;
    const t=this.time;
    drift(c,t,w,scene);
    if(!duel)return;
    duel={fighters:duel.fighters.map(f=>this.interpolate(f,alpha)),
      shots:duel.shots.map(s=>this.interpolate(s,alpha)),winner:duel.winner};
    const [a,b]=duel.fighters;
    this.shade=Math.max(0,this.shade-dt);
    if(this.shade>0){
      c.fillStyle='rgba(19,6,25,'+this.shade*1.72+')';c.fillRect(0,0,w,720);
    }
    // Ease the camera in for close exchanges, leaving room for aerial attacks.
    const gap=Math.abs(a.x-b.x), height=530-Math.min(a.y,b.y);
    const close=clamp((405-gap)/220,0,1)*clamp((190-height)/140,0,1);
    const goal=clamp(1.25-gap/4200-height/1350,1,1.2)+.115*close;
    this.zoom+=(goal-this.zoom)*(1-Math.exp(-dt*6));
    const elevation=530-Math.min(a.y,b.y);
    this.lift+=(clamp((elevation-48)*.49,0,96)-this.lift)*(1-Math.exp(-dt*12));
    // Track corner pressure before either fighter slides under a thumb.
    // Keep the camera still inside the safe area, then follow both actors.
    const mid=(a.x+b.x)/2;
    const room=Math.max(0,(w/2-431)/this.zoom-gap/2);
    this.x+=(clamp(640,mid-room,mid+room)-this.x)*(1-Math.exp(-dt*9));
    const slack=Math.max(0,(w/2-94)/this.zoom-gap/2);
    this.x=clamp(this.x,mid-slack,mid+slack);
    // A single directional jolt and a shorter rebound. No continuous jitter.
    let dx=0,dy=0;
    if(this.recoil){
      const r=this.recoil,u=r.age/r.life;
      const impulse=r.force*(1-u)*(1-u);
      dx=r.face*impulse*Math.cos(u*Math.PI*2);
      dy=-impulse*.55;
      r.age+=dt;
      if(r.age>=r.life)this.recoil=null;
    }
    c.save();
    c.translate(w/2+dx,541+this.lift+dy);
    c.scale(this.zoom,this.zoom);c.translate(-this.x,-530);
    shadow(c,a);shadow(c,b);
    this.fx.behind(c,duel,t);
    const front=a.action==='hit'||b.action==='special'||b.action==='heavy';
    for(const f of front?[a,b]:[b,a]){
      actor(c,f,t);
    }
    this.fx.front(c,duel,t);
    this.fx.update(dt);
    if(b.alt&&duel.winner===-1){
      // Keep the player's identity obvious on a mirror match, even after a crossover.
      c.save();c.translate(a.x,Math.max(130,a.y-266+Math.sin(t*4)*4));
      c.beginPath();c.moveTo(-11,-9);c.lineTo(11,-9);c.lineTo(0,4);c.closePath();
      c.fillStyle='#ffe6a1';c.strokeStyle='#381911';c.lineWidth=2;c.fill();c.stroke();
      c.restore();
    }
    c.restore();
    for(const tag of this.verdicts){
      if(!tag||tag.age>=.50)continue;
      const u=tag.age/.50;
      const x=clamp(w/2+(tag.x-this.x)*this.zoom,56,w-56);
      const y=clamp(541+this.lift+(tag.y-530)*this.zoom-40*Math.sqrt(u),174,462);
      c.globalAlpha=clamp((1-u)*3,0,1);
      caption(c,x-39,y,tag.word,37+6*Math.max(0,1-u*6),0,tag.parry?'#9ffcff':'#ffda83');
      c.globalAlpha=1;
      tag.age+=dt;
    }
    for(const f of duel.fighters){
      const i=f.i,mark=this.moves[i],x=w/2+(i?500:-500);
      if(mark?.life>0){
        mark.life-=dt;
        c.globalAlpha=clamp(mark.life*6,0,1);
        caption(c,x,189,mark.title,mark.ult?47:36,i,mark.ult?'#ffe383':'#fff1cd');
        c.globalAlpha=1;
      }
      if(f.hits>1&&duel.winner===-1)caption(c,x,257,f.hits+' 连击',52,i,tones[f.id]);
    }
  }
}
