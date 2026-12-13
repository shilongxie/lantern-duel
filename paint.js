import {drawFighter} from './fighters.js';
import {Effects} from './effects.js';
const tones=['#ff6840','#43f9ec','#cf9bff'];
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
function actor(c,f,t,echo=false){
  c.save();c.translate(f.x,f.y);c.scale(f.face,1);
  if(echo)c.globalAlpha=.19;
  drawFighter(c,{...f,vx:f.face*f.vx},t);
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
    this.fx=new Effects();this.shake=0;this.zoom=1;this.x=640;this.moves=[null,null];
    this.echo=[];this.shade=0;
  }
  emit(e,duel,characters){
    this.fx.emit(e,duel);
    if(e.type==='hit'||e.type==='ko')this.shake=Math.max(this.shake,e.power*2.5);
    const i=e.i, ch=characters[duel.fighters[i].id];
    if(e.type==='super')this.shade=.36;
    if(e.type==='skill'||e.type==='super')this.moves[i]={title:ch[e.move],life:.8,ult:e.type==='super'};
    if(e.type==='guard'&&e.move==='parry')this.moves[1-i]={title:'精准招架',life:.72};
  }
  draw(dt,w,duel,scene){
    const c=this.ctx;
    c.clearRect(0,0,w,720);
    this.time+=dt;
    const t=this.time;
    drift(c,t,w,scene);
    if(!duel)return;
    const [a,b]=duel.fighters;
    this.fx.update(dt);
    this.shake=Math.max(0,this.shake-dt*37);
    this.shade=Math.max(0,this.shade-dt);
    if(this.shade>0){
      c.fillStyle='rgba(19,6,25,'+this.shade*1.72+')';c.fillRect(0,0,w,720);
    }
    // Ease the camera in for close exchanges, leaving room for aerial attacks.
    const goal=clamp(1.25-(Math.abs(a.x-b.x)/4200)-(530-Math.min(a.y,b.y))/1350,1,1.2);
    this.zoom+=(goal-this.zoom)*(1-Math.exp(-dt*6));
    const edge=640/this.zoom;
    this.x+=(clamp((a.x+b.x)/2,edge,1280-edge)-this.x)*(1-Math.exp(-dt*8));
    c.save();
    c.translate(w/2+this.shake*Math.sin(t*153),541+this.shake*.6*Math.cos(t*121));
    c.scale(this.zoom,this.zoom);c.translate(-this.x,-530);
    shadow(c,a);shadow(c,b);
    this.fx.behind(c,duel,t);
    for(const ghost of this.echo){
      ghost.life-=dt;
      if(ghost.life>0)actor(c,ghost.f,ghost.t,true);
    }
    this.echo=this.echo.filter(g=>g.life>0);
    const front=a.action==='hit'||b.action==='special'||b.action==='heavy';
    for(const f of front?[a,b]:[b,a]){
      if(dt>0&&(f.action==='dash'||f.move==='rise')&&!this.echo.some(g=>g.f.i===f.i&&t-g.t<.046))
        this.echo.push({f:{...f},t,life:.11});
      actor(c,f,t);
    }
    this.fx.front(c,duel,t);
    if(b.alt&&duel.winner===-1){
      // Keep the player's identity obvious on a mirror match, even after a crossover.
      c.save();c.translate(a.x,Math.max(130,a.y-246+Math.sin(t*4)*4));
      c.beginPath();c.moveTo(-11,-9);c.lineTo(11,-9);c.lineTo(0,4);c.closePath();
      c.fillStyle='#ffe6a1';c.strokeStyle='#381911';c.lineWidth=2;c.fill();c.stroke();
      c.restore();
    }
    c.restore();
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
