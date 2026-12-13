import {kick, boots} from './kicks.js?v=3.4';
// All effect lifetimes are in seconds. No gameplay state is changed here.
const { PI, cos, sin, min, max, random, sqrt } = Math;
const TAU = 2 * PI, sat = x => min(1, max(0, x));
// Outer ink, enamel, reflected light, core.
const styles = [
  ['#95142a', '#ff4320', '#ffb733', '#fff7c5'],
  ['#05496a', '#02aba8', '#61ffdd', '#ebffff'],
  ['#422178', '#9657ff', '#ffce71', '#fff9ff']
];
const defend = ['#1a487a','#4995ef','#86eeff','#ffffff'];
const gold = ['#934424','#ef9b26','#ffea83','#ffffed'];

function glow(c, x, y, w, h, color, opacity) {
  if (w < 1 || h < 1 || opacity <= 0) return;
  c.save();
  c.translate(x, y);
  c.scale(w, h);
  c.globalAlpha *= opacity;
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, color);
  g.addColorStop(.35, color + 'a8');
  g.addColorStop(1, color + '00');
  c.fillStyle = g;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}

function oval(c, x, y, w, h, color, stroke = 0) {
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, TAU);
  if (stroke) {
    c.strokeStyle = color;
    c.lineWidth = stroke;
    c.stroke();
  } else {
    c.fillStyle = color;
    c.fill();
  }
}

// Slender diamond with one long point. Reused for sparks, speed lines and frost.
function shard(c, x, y, angle, len, width, color) {
  const a = cos(angle), b = sin(angle);
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x + a * len, y + b * len);
  c.lineTo(x - b * width, y + a * width);
  c.lineTo(x - a * len * .34, y - b * len * .34);
  c.lineTo(x + b * width, y - a * width);
  c.fill();
}

function crescent(c, x, y, r, angle, span, width, color) {
  const end = angle + span;
  c.beginPath();
  c.arc(x, y, r, angle, end, span < 0);
  const inner = r * (2 - cos(span / 2)) - width * 2;
  const mid = angle + span / 2;
  c.quadraticCurveTo(x + inner * cos(mid), y + inner * sin(mid),
    x + r * cos(angle), y + r * sin(angle));
  c.fillStyle = color;
  c.fill();
}

// A single ribbon joins the leading super pulse to the palms. Shorten it as
// the fighter recovers so it can never point back across the arena.
function stream(c, pulses, t, caster) {
  const s=pulses[0],tail=pulses.at(-1);
  const sign=Math.sign(s.vx), p=styles[s.id];
  const reach=(s.x-caster.x)*sign-125, span=(s.x-tail.x)*sign;
  const release=caster.move==='super'&&caster.face===sign?sat((caster.p-.67)*6):1;
  const len=max(span,min(reach,span+125+(1-release)*max(0,reach-span-125)));
  if(len<18)return;
  c.save();
  c.translate(s.x-len*sign, s.y);
  c.scale(sign,1);
  const r=s.r*(.92+.05*sin(t*43));
  glow(c,len*.51,0,len*.64,r*1.91,p[1],.85);
  const start=.58-.56*release;
  for(let j=0;j<4;j++){
    const w=r*[1,.82,.61,.39][j];
    c.fillStyle=p[j];
    c.beginPath();
    c.arc(0,0,w*start,PI/2,PI*1.5);
    c.quadraticCurveTo(len*.53,-w*.99,len,-w);
    c.arc(len,0,w,-PI/2,PI/2);
    c.quadraticCurveTo(len*.53,w*.99,0,w*start);
    c.fill();
  }
  glow(c,0,0,r*.98,r*.96,p[2],.8*(1-release));
  glow(c,0,0,r*.56,r*.54,p[3],1-release);
  for(let j=0;j<14;j++){
    const u=(t*2.5+j*.618)%1,side=j%2?1:-1;
    shard(c,len*u,side*r*(start+(1-start)*u+.13*sin(t*26+j)),0,min(len*.21,89),2.6,p[2+j%2]);
  }
  for(let j=0;j<3;j++){
    const u=(j/3+t*2.6)%1;
    c.save();
    c.translate(len*u,0);
    c.scale(.27,1);
    crescent(c,0,0,r*(.74+u*.61),-1.45,2.9,9,p[3]);
    c.restore();
  }
  glow(c,len,0,r*1.4,r*1.4,p[3],.83);
  crescent(c,len,0,r*1.1,-1.39,2.78,6,p[2]);
  crescent(c,len,0,r*1.17,-.91,1.82,3,p[3]);
  c.restore();
}

function projectile(c, s, t, caster) {
  const p = styles[s.id], r = s.r, cycle = 12 * t + .018 * s.x;
  // The plume grows only as it travels clear of the caster's hands.
  const plume = sat((Math.abs(s.x - caster.x) - 41) / (r * 3.5));
  c.save();
  c.translate(s.x, s.y);
  c.scale(Math.sign(s.vx), 1);
  glow(c, -r * .45, 0, r * 2.55, r * 1.9, p[1], .74);
  // Ribbons unfurl behind the moving core.
  for (let j = 0; j < 6; j++) {
    const side = j % 2 ? -1 : 1, phase = j * 3.71 + cycle;
    const y = r * side * (1 - .14 * j), x = -r * plume * (2.55 + .8 * sin(phase) + .14 * j);
    c.fillStyle = p[j < 2 ? 0 : j < 4 ? 1 : 2];
    c.beginPath();
    c.moveTo(r * .45, 0);
    c.quadraticCurveTo(-r * .18, y * 1.6, x, y * (.3 + .65 * cos(phase)));
    c.quadraticCurveTo(-r, y * .4, r * .34, -y * .4);
    c.fill();
    shard(c, x - r * .45, y, PI + sin(phase) * .18, .28 * r, .04 * r, p[j % 2 + 2]);
  }
  oval(c, 0, 0, r, r, p[0]);
  oval(c, 0, 0, .96 * r, .96 * r, p[1]);
  if (s.id === 0) {
    // Two swift, overlapping tongues of flame.
    for (let j = -1; j <= 1; j++) {
      const d = j * r * .52;
      c.beginPath();
      c.moveTo(.85 * r, 0);
      c.bezierCurveTo(.4 * r, d * 2, -.65 * r, d, -r * plume * (1.7 + .3 * sin(cycle + j)), d * 1.65);
      c.quadraticCurveTo(-.3 * r, d * .18, .26 * r, d - .3 * r);
      c.fillStyle = j ? p[2] : p[3];
      c.fill();
    }
  } else if (s.id === 1) {
    // Three breaking waves orbit a pale center.
    for (let j = 0; j < 3; j++) {
      const a = t * 8 + j * TAU / 3;
      crescent(c, 0, 0, .87 * r, a, 2.32, .32 * r, p[2]);
      oval(c, cos(a) * r * .52, sin(a) * r * .52, .2 * r, .2 * r, p[3]);
      oval(c, cos(a + .3) * r * 1.16, sin(a + .3) * r * 1.16, 3, 3, p[2]);
    }
  } else {
    for (let j = 0; j < 6; j++) {
      const a = t * 4 + PI * j / 3;
      shard(c, 0, 0, a, 1.31 * r, .18 * r, p[2]);
      shard(c, 0, 0, a + .04, 1.1 * r, .13 * r, p[3]);
      shard(c, 0, 0, a + PI / 6, .79 * r, .12 * r, '#e1c6ff');
    }
  }
  glow(c, .18 * r, 0, .88 * r, .77 * r, p[3], .95);
  oval(c, r * .14, 0, .46 * r, .32 * r, p[3]);
  crescent(c, 0, 0, r, -1.33, 2.66, r * .12, p[3]);
  if (s.super) {
    c.scale(.68, 1);
    oval(c, -.06 * r, 0, 1.34 * r, 1.34 * r, p[3], 2);
    for (let j = 0; j < 3; j++) {
      crescent(c, 0, 0, r * 1.44, t * 16 + j * TAU / 3, 1.7, 6, p[2]);
    }
  }
  c.restore();
}

// Signature attacks track the stance timeline, including its contact freezes.
function signature(c, f, p) {
  const u = f.p;
  if (f.id === 0) {
    // Three alternating sweeps with a short, tapering afterimage at each height.
    for (let j = 0; j < 3; j++) {
      const d = u - (.28 + .17 * j);
      if (d < -.085 || d > .21) continue;
      c.save();
      const x = 144 - 103 * sat(-d / .085) + 23 * sat(d / .18);
      c.translate(x, [-124, -135, -78][j]);
      c.rotate([-.14, -.30, .25][j]);
      c.globalAlpha *= sat(1 + d / .085) * sat(1 - d / .21);
      glow(c, -14, 0, 65, 29, p[1], .82);
      for (let k = -1; k <= 1; k++) {
        shard(c, -20, k * 11, PI - k * .09, k ? 84 : 109, k ? 4 : 9, k ? p[1] : p[2]);
      }
      shard(c, -18, 0, PI, 75, 3, p[3]);
      crescent(c, -6, 0, 30, -1.58, 3.13, 9, p[1]);
      crescent(c, -6, 0, 26, -1.38, 2.76, 5, p[3]);
      c.restore();
    }
  } else if (f.id === 1) {
    // The ward vanishes during failed recovery. Only a successful read emits a wave.
    if (u <= .55) {
      c.globalAlpha *= sat((u - .04) / .05) * sat((.55 - u) / .06);
      c.translate(63, -129);
      glow(c, 21, 0, 41, 97, p[1], .75);
      c.scale(.46, 1);
      crescent(c, -15, 0, 89, -1.49, 2.98, 15, p[2]);
      crescent(c, -15, 0, 96, -1.26, 2.52, 4, p[3]);
      for (let j = 0; j < 5; j++) {
        const a = j * .56 - 1.12 + .12 * sin(14 * u);
        shard(c, -15 + 106 * cos(a), 106 * sin(a), a + PI / 2, 12, 5, p[3]);
      }
    } else if (f.counter) {
      const v = sat((u - .56) / .12);
      c.globalAlpha *= sat((.91 - u) / .2);
      c.translate(48 + 112 * v, -135);
      glow(c, 23, 0, 143, 59, p[1], .77);
      for (let j = 0; j < 3; j++) {
        crescent(c, -21 * j, 0, 64 + v * 52, -1.28, 2.56, 20 - 5 * j, p[3 - j]);
      }
      shard(c, 25, 0, 0, 95, 6, p[3]);
    }
  } else {
    if (u < .5) {
      const v = sat((u - .38) / .12), a = v * v * (3 - 2 * v);
      glow(c, 46 + 41 * a, -79 + 76 * a, 31, 38, p[2], sat((u - .16) / .14));
      return;
    }
    // A low, broken ridge of faceted ice follows the boot's point of impact.
    const d = u - .5;
    c.globalAlpha *= sat((.46 - d) / .23);
    glow(c, 178, -4, 168, 27, p[1], .82);
    c.beginPath();
    c.moveTo(65, 0);
    for (let i = 0; i <= 12; i++) c.lineTo(83 + 18 * i, i % 2 ? 5 : -4);
    c.strokeStyle = p[0];
    c.lineWidth = 7;
    c.stroke();
    c.strokeStyle = p[2];
    c.lineWidth = 2;
    c.stroke();
    for (let i = 0; i < 8; i++) {
      const v = d - i * .008;
      if (v <= 0) continue;
      const h = (48 + sin(i * 4.1) * 21) * sat(v * 21) * sat((.31 - v) / .16);
      const x = 84 + 26 * i, tip = x + h * (.24 + .26 * cos(i));
      c.fillStyle = p[0];
      c.beginPath();
      c.moveTo(x - 14, 0); c.lineTo(tip, -h); c.lineTo(x + 15, 0); c.fill();
      c.fillStyle = '#c0aeff';
      c.beginPath();
      c.moveTo(x - 11, -1); c.lineTo(tip, -h); c.lineTo(x, -h * .18); c.fill();
      c.fillStyle = p[2];
      c.beginPath();
      c.moveTo(x + 14, -1); c.lineTo(tip, -h); c.lineTo(x + 6, -h * .27); c.fill();
      shard(c, x + 35 * v, -h - 146 * v, i + v * 11, 11, 4, p[3]);
    }
  }
}

// Draw a tapered wake in the plane of the boot. The broad wash passes
// behind the painted actors. Only the near edge of a turning arc crosses them.
function wake(c, points, from, to, width, offset, color, opacity) {
  const first=Math.round(from*(points.length-1)), last=Math.round(to*(points.length-1));
  if(last<=first)return;
  c.save();
  c.globalAlpha*=opacity;
  c.beginPath();
  for(const side of [1,-1]){
    for(let i=first;i<=last;i++){
      const j=side>0?i:last-i+first, pt=points[j];
      const u=(j-first)/(last-first);
      const d=offset+side*width*sin(PI*u)*(.46+.84*u);
      c.lineTo(pt.x+d*pt.nx,pt.y+d*pt.ny);
    }
  }
  c.closePath();
  c.fillStyle=color;
  c.fill();
  c.restore();
}
function kickTrail(c, f, front) {
  if(f.part){
    const {pose,leg,time}=f.part;
    if(!leg)return;
    if(pose==='snap'||pose==='airQuick'){
      if(front)return;
      const t=(f.beat-.44)/.24;
      if(t<=-1||t>=1)return;
      const p=styles[f.id],air=pose==='airQuick';
      c.save();
      c.translate(f.part.reach-9-53*max(0,-t),-f.part.height);
      c.rotate(air?.43:-.61);
      c.globalAlpha*=1-t*t;
      shard(c,-35,0,PI,86,7,p[1]);
      shard(c,-32,-2,PI,74,2,p[3]);
      shard(c,-46,11,PI-.06,56,2,p[2]);
      c.restore();
      return;
    }
    if(pose==='sweep'||pose==='shin'){
      const t=(f.beat-.44)/.24;
      if(front||t<=-1||t>=1)return;
      const p=styles[f.id],a=-2.6+2.6*sat(t+1)+.82*max(0,t);
      c.save();c.globalAlpha*=1-t*t;
      c.translate(0,-19);c.scale(1,.205);
      for(let j=0;j<3;j++)crescent(c,0,0,169-j*9,a,-2.6,53-j*21,p[1+j]);
      c.restore();
      return;
    }
    const turning=pose==='turn';
    f={...f,move:turning?'spin':'heavy',wasAir:pose==='flying'||pose==='airQuick',
       p:(turning?kick.turn:kick.high)+(f.beat-.44)*.88,duration:time};
  }
  const spin=f.move==='spin', pursuit=f.move==='chase';
  if(!spin&&!pursuit&&f.move!=='heavy')return;
  const turn=spin&&f.p>=kick.pivot;
  const vault=f.vault&&!turn;
  if(front&&!turn)return;
  const flying=pursuit||f.wasAir;
  const hit=turn?kick.turn:spin?kick.first:vault?kick.vault:pursuit?kick.pursuit:kick.high;
  const duration=turn?.385:vault?(spin?.26:.315):pursuit?.147:.285;
  const t=(f.p-hit)*f.duration/duration;
  if(t<-.44||t>.56)return;
  const p=styles[f.id], foot=boots[f.id];
  const opacity=sat((t+.44)*4.5)*sat((.56-t)*2.5);
  const pts=[];
  const h=turn?foot.turn:vault?foot.vault:flying?foot.flying:foot.high;
  const r=turn?foot.turnX:vault?foot.vaultX:flying?foot.airX:foot.highX;
  // The head reaches the toe at impact. Let the thin end break away afterwards.
  const head=sat(1+t/.44)+max(0,t)*(vault&&f.id===0?1.95:.67);
  const tail=max(0,head-(turn?1.23:1)+max(0,t)*1.09);
  for(let j=0;j<=32;j++){
    const u=tail+(head-tail)*j/32;
    let x,y;
    if(turn){
      const a=(u-1)*4.52;
      x=(r+20)*cos(a);
      y=-h+(front?50:60)*sin(a)+24*(u-1);
    }else if(vault){
      // The arc rolls over Feiling's head. Canglan spins horizontally,
      // while Jingxue opens out from the centre of a split.
      if(f.id===0){
        const a=(1-u)*1.91;
        x=-12+(r+20)*cos(a);
        y=-h+155*sin(a);
      }else if(f.id===1){
        const a=(u-1)*3.67;
        x=(r+11)*cos(a);
        y=-h+73*sin(a)+19*(u-1);
      }else{
        x=(r+9)*(2*u-1);
        y=-h+71*sin(PI*u);
      }
    }else if(flying){
      x=r+8-252*(1-u);
      y=-h-70*(1-u)+31*sin(PI*u);
    }else{
      const a=-1.57+u*2.27;
      x=-9+(r+10)*sin((a+1.57)*.93);
      y=-12-(h-12)*(1+sin(a))/1.644;
    }
    pts.push({x,y});
  }
  c.save();
  c.globalAlpha*=opacity;
  for(let i=0;i<pts.length;i++){
    const a=pts[max(0,i-1)],b=pts[min(32,i+1)];
    const l=Math.hypot(b.x-a.x,b.y-a.y)||1;
    pts[i].nx=(a.y-b.y)/l;
    pts[i].ny=(b.x-a.x)/l;
  }
  const w=(turn?28:flying?15:19)*(1-max(0,t)*1.2);
  if(front){
    // Preserve the body outline at the front of the spiral.
    if(t>-.02){
      const begin=sat((1-tail)/(head-tail));
      wake(c,pts,begin,1,w*.49,0,p[1],.64);
      wake(c,pts,begin,1,2,3,p[3],.97);
    }
  }else{
    wake(c,pts,0,1,w*1.52,0,p[1],.24);
    wake(c,pts,0,1,w,.18*w,p[1],.9);
    wake(c,pts,.19,1,w*.57,-.04*w,p[2],.88);
    wake(c,pts,.23,1,w*.17,-.31*w,p[3],.98);
    wake(c,pts,.05,.81,2.3,w*1.23,p[2],.9);
    wake(c,pts,.37,.98,1.5,-w*1.21,p[3],.96);
    const tip=pts[32];
    glow(c,tip.x,tip.y,43,41,p[2],.54);
    for(let j=0;j<11;j++){
      const u=(j*.618+.92*(.56-t))%1, pt=pts[1+Math.floor(u*30)];
      const d=(j%2?1:-1)*(w*(1.03+.37*cos(j))+(1-u)*35);
      const phi=Math.atan2(pt.nx,-pt.ny);
      shard(c,pt.x+pt.nx*d,pt.y+pt.ny*d,phi,3+13*u,j%3===1?2.5:1.4,p[2+j%2]);
    }
  }
  c.restore();
}

// A short brush stroke behind each advancing fist. The head stays clear
// of the painted hand, the tail collapses as soon as the arm retracts.
function punch(c, p, t, x, y, angle) {
  if(t<=-.18||t>=.20)return;
  const drive=sat(1+t/.18),fade=sat(1-t/.20);
  c.save();
  c.translate(x-63*(1-drive),y);
  c.rotate(angle);
  c.globalAlpha*=drive*fade;
  shard(c,-25,-9,PI+.07,89*fade,4,p[1]);
  shard(c,-21,-9,PI+.07,66*fade,1.6,p[3]);
  shard(c,-16,14,PI-.08,67*fade,2.6,p[2]);
  crescent(c,-4,0,18,-1.25,2.5,3,p[3]);
  c.restore();
}

function trail(c, f) {
  if(f.part){
    const part=f.part;
    if(part.leg)return kickTrail(c,f,true);
    if(part.pose==='slam')f={...f,move:'dive',p:f.beat};
    else if(part.pose==='upper')return;
    else if(part.pose!=='palm'){
      return punch(c,styles[f.id],f.beat-.44,part.reach,-part.height,part.low?.1:-.08);
    }
  }
  const p = styles[f.id], phase = f.p;
  if (f.move === 'unique') return signature(c, f, p);
  if (f.move === 'spin' || f.move === 'heavy') return kickTrail(c,f,true);
  if(f.move==='chase' || f.move==='dive'){
    if(f.move==='chase'&&phase<.56){
      if(phase>.32)return;
      c.globalAlpha*=sin(sat((phase-.117)/.203)*PI);
      for(let j=-2;j<=2;j++)
        shard(c,96,-97+j*10,PI-.08,107-22*Math.abs(j),j?2:5,p[j?2:3]);
    }else{
      const u=sat((phase-(f.move==='chase'?.594:.245))/(f.move==='chase'?.32:.46));
      c.globalAlpha*=sin(PI*u);
      const a=-1.49+u*3.17;
      for(let j=0;j<3;j++)crescent(c,4,-123,143-6*j,a,-1.52,27-10*j,p[1+j]);
      glow(c,4+142*cos(a),-123+142*sin(a),49,51,p[2],.8);
    }
    return;
  }
  if (f.action === 'special' && f.move !== 'rise') {
    const ult = f.move === 'super', a = sat(phase / .36);
    const r = (ult ? 44 : 26) * (.42 + a * .58);
    const push = sat((phase - .21) / .17);
    const x = -10 + (ult?140:127) * push;
    const palmY = ult ? [130,140,133][f.id] : [158,146,149][f.id];
    const y = -115 + (115-palmY)*push;
    c.globalAlpha *= sat((.69 - phase) * 5);
    glow(c, x, y, r * 1.6, r * 1.6, p[1], .88);
    glow(c, x, y, r, r, p[3], .98);
    for (let j = 0; j < 3; j++) {
      crescent(c, x, y, r, 16 * phase + j * TAU / 3, 1.96, 5, p[j + 1]);
    }
    if (ult) shard(c, x, y, 0, 104, 3, p[3]);
    return;
  }
  if(f.move==='light'&&(f.combo!==3||f.wasAir))
    punch(c,p,phase-(f.strike?.start??.32),132,f.wasAir?-61:f.combo===2?-149:-157,f.wasAir?.27:-.08);
}

function uppercut(c,f){
  const p=styles[f.id],rise=f.move==='rise';
  const offset=f.part?f.beat-.44:f.p-(f.strike?.start??.34);
  if (offset < -.14 || offset > .29) return;
  c.globalAlpha *= sat((offset + .14) * 8) * sat((.29 - offset) * 5.35);
  const advance = sat((offset + .14) * 6);
  const x=rise?-12:11, y=rise?-144:-145;
  const radius=rise?135:111;
  const a=1.19-2.36*advance-max(0,offset)*1.6;
  const arc=(rise?2.32:1.65)*(.48+.52*advance);
  crescent(c,x,y,radius,a,arc,14,p[1]);
  crescent(c,x,y,radius+8,a+.1,arc*.93,4,p[2]);
  crescent(c,x,y,radius-3,a,arc*.78,6,p[3]);
  glow(c,x+radius*cos(a),y+radius*sin(a),29,29,p[2],.65);
}

function aura(c, f, time) {
  const p = styles[f.id], pulse = sin(time * 16);
  glow(c, 0, -92, 120 + pulse * 9, 172, p[1], .7);
  glow(c, 0, 0, 141, 24, p[2], .68);
  for (let j = 0; j < 14; j++) {
    const u = (time * 1.7 + j * .618) % 1, side = j % 2 ? 1 : -1;
    const x = side * (39 + 43 * sin(j + u * 3)), y = -u * 201;
    const size = sin(PI * u);
    shard(c, x, y, -PI / 2 + side * .23, (j % 3 ? 18 : 48) * size, 3 * size, p[1 + j % 3]);
  }
  for (let j = 0; j < 2; j++) {
    const u = (time * 1.8 + j / 2) % 1;
    oval(c, 0, -2, 35 + u * 107, 10 + u * 18, p[2], 3 * (1 - u));
  }
}

// The lightest hit makes a compact tick. Hard contacts carry a second,
// broken crescent out in the attack direction.
function impact(c,e,u){
  const p=e.palette, v=1-u, hard=e.power>1||e.bonus;
  const span=e.type==='ko'?136:hard?86:48, width=hard?6:3.4;
  const radius=span*(.23+.74*sqrt(u));
  c.rotate(e.angle);
  glow(c,5,0,span*.78*v,span*.59*v,p[2],.64);
  for(const a of [0,-.59,.72,-1.49,1.65]){
    const length=span*(a===0?1.1:.68)*v;
    const r=radius*u;
    const x=r*cos(a), y=r*sin(a);
    shard(c,x,y,a,length,width*v,p[1]);
    shard(c,x,y,a,length*.88,width*.68*v,p[2]);
    shard(c,x,y,a,length*.71,width*.35*v,p[3]);
  }
  if(hard){
    c.save();
    c.scale(.56,1);
    crescent(c,radius*.26,0,radius,-1.55,2.84,7*v,p[2]);
    crescent(c,radius*.26,0,radius+6,-1.17,2.15,3*v,p[3]);
    c.restore();
  }
  glow(c,0,0,20*v,17*v,p[3],1);
}

function burst(c, e) {
  const u = sat(e.age / e.life), v = 1 - u, p = e.palette;
  const r = (32 + 15 * e.power) * (.54 + sqrt(u));
  c.save();
  c.translate(e.x, e.y);
  c.scale(e.face, 1);
  c.globalAlpha *= v;
  if (e.move === 'slam') {
    const w=34+165*sqrt(u);
    glow(c,0,0,w,32,p[2],.9);
    oval(c,0,0,w,w*.18,p[2],4*v);
    oval(c,0,0,w*.76,w*.145,p[3],2*v);
    for(let j=0;j<11;j++){
      const a=PI+.2+j*.272;
      shard(c,w*.52*cos(a),28*sin(a),a,58*v,5*v,p[1+j%3]);
    }
  } else if (e.type==='hit'||e.type==='ko') {
    impact(c,e,u);
  } else if (e.type === 'guard') {
    glow(c, 0, 0, r * .82, r * 1.54, p[1], .86);
    c.scale(.54, 1);
    oval(c, 0, 0, r, r, p[3], 4 * v);
    crescent(c, 0, 0, r, 1.66, 2.94, 11, p[2]);
    if (e.move === 'parry' || e.move === 'clash') oval(c, 0, 0, 1.35 * r, 1.35 * r, p[2], 2);
  } else {
    const big = e.type === 'super' || e.type === 'ko';
    glow(c, 0, 0, r * 1.4, r * 1.4, p[1], .77);
    glow(c, 0, 0, r * .8, r * .8, p[2], .92);
    oval(c, 0, 0, r, r, p[2], 2 * v);
    const n = big ? 16 : 10;
    for (let j = 0; j < n; j++) {
      const a = TAU * j / n + .21 + u * .24, len = r * (j % 2 ? 1.3 : .77) * v;
      shard(c, 0, 0, a, len * 1.23, 10 * v, p[2]);
      shard(c, 0, 0, a, len, 6 * v, p[3]);
    }
    if (big) {
      shard(c, 0, 0, 0, 370 * v, 5, p[3]);
      shard(c, 0, 0, PI, 370 * v, 5, p[3]);
      oval(c, 0, 0, 1.53 * r, 1.53 * r, p[3], 3 * v);
    }
  }
  c.restore();
}

export class Effects {
  constructor() {
    this.flashes = [];
    this.sparks = [];
  }

  emit(e, duel) {
    const f = duel.fighters[e.i], type = e.type;
    const dust = type === 'dash' || type === 'land' || type === 'jump';
    if (!dust && !['hit','guard','super','ko'].includes(type) && e.move!=='slam') return;
    if(type==='ko'){
      // Upgrade the last contact rather than stacking a second explosion.
      const last=this.flashes.at(-1);
      if(last?.type==='hit'&&last.i===e.i&&last.age===0){
        last.type='ko';last.life=.27;last.power=3;last.palette=gold;
        return;
      }
      if(e.move==='time')return;
    }
    const palette = type==='ko'||e.bonus==='break'?gold:type === 'guard' ? (e.move === 'parry' ? gold : defend) :
      styles[e.move==='slam'?duel.fighters[1-e.i].id:f.id];
    const pose=f.move===e.move?f.part?.pose:null;
    const face=Math.sign(e.x-f.x)||f.face;
    const upper=pose==='upper'||e.move==='rise'||(e.move==='light'&&f.combo===3);
    const angle=upper ? -1.35 : pose==='slam'||e.move==='dive' ? .78 :
      f.part?.low ? -.23 : pose==='flying'||f.wasAir ? .29 : pose==='high'||pose==='snap' ? -.50 : -.13;
    // On the painted uppercut, the glove has swept past the contact point.
    // Carry the spark along the wrist, keeping it within the struck torso.
    const y=type==='hit'&&upper ? max(e.y-32,duel.fighters[1-e.i].y-200) : e.y;
    if (!dust) this.flashes.push({
      ...e, y, palette, angle, face, age: 0, life: type==='super'?.34:type==='ko'?.27:e.power===1?.12:.186
    });
    const hit=type==='hit'||type==='ko';
    const amount = dust ? 7 : hit?(e.power===1?6:12):6+e.power*3;
    for (let j = 0; j < amount && this.sparks.length < 128; j++) {
      const phi=dust?-.14-random()*2.86:hit?angle+(j%5===4?PI:0)+(random()-.5)*2.62:
        TAU*j/amount+random()*.32;
      const speed = dust ? 90 + random() * 185 : 255 + random() * (250 + e.power * 80);
      this.sparks.push({
        age: 0, life: hit?.105+e.power*.032+random()*.105:.18 + random() * .21, dust,
        x: e.x, y: dust ? f.y - 3 : y,
        vx: speed * cos(phi)*(hit?face:1) - (type === 'dash' ? f.dashDir * 198 : 0),
        vy: speed * sin(phi) * (dust ? .5 : 1),
        size: dust ? 7 + random() * 17 : 1 + random() * 2,
        color: dust ? (j % 2 ? '#ffdfa9' : '#aa9274') : palette[1 + j % 3]
      });
    }
  }

  update(dt) {
    for (const list of [this.sparks, this.flashes]) {
      let count = 0;
      for (const o of list) {
        o.age += dt;
        if (o.age < o.life) list[count++] = o;
      }
      list.length = count;
    }
  }

  behind(c, duel, time) {
    c.save();
    for (const o of this.flashes) {
      if (o.type === 'super' || o.type === 'ko') {
        c.fillStyle = '#100b25';
        c.globalAlpha = .42 * sat(1 - o.age / o.life);
        c.fillRect(-100, -100, 1480, 920);
        c.globalAlpha = 1;
      }
    }
    for (const f of duel.fighters) {
      c.save();
      c.translate(f.x, f.y);
      c.scale(f.face, 1);
      kickTrail(c,f,false);
      if(f.part?.pose==='upper'||f.move==='rise'||(f.move==='light'&&f.combo===3&&!f.wasAir))
        uppercut(c,f);
      if (f.action === 'charge' || f.move === 'super' && f.p < .6) aura(c, f, time);
      if(f.move==='chase' && f.p<.28){
        const p=styles[f.id];
        c.globalAlpha*=sin(PI*f.p/.28);
        for(let j=0;j<9;j++){
          const x=17*j-99;
          shard(c,x,-70+36*cos(j*7),1.93,85+37*sin(j*9),j%3+1,p[1+j%3]);
        }
      }
      const dash=f.action==='dash';
      if (dash || (f.part&&Math.abs(f.vx)>510)) {
        c.scale((dash?f.dashDir:Math.sign(f.vx)) * f.face, 1);
        const p = styles[f.id];
        const u=dash?f.p:f.beat;
        const speed=dash?sin(PI*u):sat(Math.abs(f.vx)/1300);
        c.globalAlpha*=speed;
        for (let j = 0; j < 6; j++) {
          const y=-12-j*(f.part?.low?16:26);
          const len=50+speed*(66+sin(j*7+u*5)*49);
          shard(c,-51,y,PI,len,j%3+1,p[1+j%3]);
          if(j===1||j===4)shard(c,-74,y-6,PI,len*.8,1.6,p[3]);
        }
      }
      c.restore();
    }
    for (const o of this.sparks) if (o.dust) {
      const a = o.age, u = a / o.life;
      c.globalAlpha = (1 - u) * .48;
      oval(c, o.x + o.vx * a * (1 - .43 * u), o.y + o.vy * a, o.size * (1 + u), o.size * .52, o.color);
    }
    c.restore();
  }

  front(c, duel, time) {
    c.save();
    for (const f of duel.fighters) {
      if (f.action !== 'light' && f.action !== 'heavy' && f.action !== 'special') continue;
      c.save();
      c.translate(f.x, f.y);
      c.scale(f.face, 1);
      trail(c, f);
      c.restore();
    }
    for(const s of duel.shots){
      if(!s.super)projectile(c,s,time,duel.fighters[s.i]);
      else {
        const pulses=duel.shots.filter(w=>w.super&&w.i===s.i);
        if(s!==pulses[0])continue;
        const f=duel.fighters[s.i];
        if((s.x-f.x)*Math.sign(s.vx)<150)projectile(c,s,time,f);
        else stream(c,pulses,time,f);
      }
    }
    for (const o of this.flashes) burst(c, o);
    for (const o of this.sparks) if (!o.dust&&o.age>0) {
      const a = o.age, v = 1 - a / o.life;
      c.globalAlpha = min(1, v * 2);
      shard(c, o.x + o.vx * a, o.y + o.vy * a + 301 * a * a,
        Math.atan2(o.vy + 602 * a, o.vx), 11 * o.size * v, o.size * v, o.color);
    }
    c.restore();
  }
}
