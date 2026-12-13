// Anatomical targets are measured from the floor. Body geometry is drawn in
// local frames so a turn of the torso never shears a face, boot or forearm.
const ink = '#111320', deep = '#090e19', silk = '#fff0c6', gold = '#e9b56c';
const palettes = [
  { main:'#c22d32', shadow:'#701831', dark:'#39172a', high:'#ff6850', pale:'#ffb26b', cloth:'#292134', hair:'#201826', sheen:'#583043', cuff:'#3d1c29' },
  { main:'#147e80', shadow:'#164155', dark:'#122537', high:'#40c6b7', pale:'#b3ebd2', cloth:'#1d3247', hair:'#171d2a', sheen:'#3b4653', cuff:'#1d444e' },
  { main:'#754ca2', shadow:'#472e69', dark:'#281f48', high:'#b885ec', pale:'#ffde8f', cloth:'#30254d', hair:'#f6efe2', sheen:'#b6abce', cuff:'#463551' }
];
const alternate = [
  { ...palettes[0], main:'#eca525', shadow:'#99521a', dark:'#573318', high:'#ffe270', pale:'#fff3aa', cloth:'#332626', cuff:'#49311b' },
  { ...palettes[1], main:'#2e64d9', shadow:'#203e95', dark:'#142354', high:'#71adff', pale:'#c4e9ff', cloth:'#232949', cuff:'#253971' },
  { ...palettes[2], main:'#de3354', shadow:'#911836', dark:'#521d39', high:'#ff8190', pale:'#ffe09d', cloth:'#48203c', cuff:'#67223c' }
];
const {sin, cos, atan2, hypot, acos, PI} = Math;
const sat = n => Math.min(1, Math.max(0,n));
const smooth = n => (n=sat(n),n*n*(3-2*n));
const mix = (a,b,n) => a.map((x,i)=>x+(b[i]-x)*n);
const pt = (x,y,a,u,v)=>[x+u*cos(a)-v*sin(a),y+u*sin(a)+v*cos(a)];

// Smoothly pass from windup through contact and settle back into stance.
function strike(idle,windup,contact,release,p,at){
  const w=at*.57, h=at+.075;
  if(p<w) return mix(idle,windup,smooth(p/w));
  if(p<at) return mix(windup,contact,smooth((p-w)/(at-w)));
  if(p<h) return contact;
  if(p<h+.12) return mix(contact,release,smooth((p-h)/.12));
  return mix(release,idle,smooth((p-h-.12)/(1-h-.12)));
}

// Keyframes are normalized to each fighter's own duration. Short holds keep
// the extended hand or planted heel readable through hit stop.
function sequence(p, idle, keys){
  let from=idle, start=0;
  for(const [end,to] of keys){
    if(p<=end)return mix(from,to,smooth((p-start)/(end-start)));
    start=end;from=to;
  }
  return mix(from,idle,smooth((p-start)/(1-start)));
}
function signature(id,p,idle,counter){
  if(id===0){
    const first=[17,-80,.54,-63,-10,61,-9,130,-129,13,-108,.15,0];
    const second=[32,-92,.56,-49,-16,69,-9,24,-113,130,-157,.05,0];
    const last=[31,-67,.66,-62,-14,76,-9,136,-104,4,-118,.31,0];
    return sequence(p,idle,[
      [.14,[-10,-70,.55,-64,-9,38,-9,43,-102,-26,-118,.32,0]],
      [.28,first],[.31,first],[.45,second],[.48,second],[.62,last],[.69,last],
      [.8,[19,-71,.61,-62,-9,70,-9,106,-97,3,-111,.29,0]]
    ]);
  }
  if(id===1){
    const brace=[-11,-81,.16,-63,-9,53,-9,43,-108,58,-151,.11,0];
    // The engine skips directly from the parry window to .56 on a catch.
    if(counter){
      const thrust=[25,-81,.51,-62,-9,69,-9,137,-135,25,-121,.09,0];
      return sequence(p,idle,[[.08,brace],[.56,brace],[.64,thrust],[.75,thrust]]);
    }
    return sequence(p,idle,[[.08,brace],[.52,brace],
      [.75,[-8,-78,.33,-62,-9,53,-9,67,-98,22,-62,.37,0]]]);
  }
  const lift=[-12,-113,-.1,-32,-9,35,-87,27,-210,-87,-211,-.06,.36];
  const slam=[11,-66,.48,-54,-9,64,-9,87,-73,-49,-74,.47,0];
  return sequence(p,idle,[
    [.12,[-13,-82,.04,-42,-9,44,-9,50,-132,13,-107,.16,0]],
    [.3,lift],[.38,lift],[.50,slam],[.6,slam],
    [.72,[10,-77,.31,-54,-9,62,-9,84,-91,-59,-98,.31,0]]
  ]);
}

// Pelvis x/y, spine angle, back and lead ankles, far and near wrists,
// head tilt, lead boot pitch. The solver supplies shoulders and knees.
function stance(f,t,id){
  const p=sat(f.p||0), b=sin(t*3.2+id), k=sin(t*2.6+id);
  const idle = [
    [-7,-95+b*2,.14+k*.025,-59,-9,43,-9,65,-155+4*k,18,-129+3*b,.04,0],
    [-9,-90+b*1.7,.09+k*.015,-65,-9,48,-9,68,-141+k*3,26,-110+b*2,.05,0],
    [-6,-99+b*1.8,.08+k*.02,-58,-9,42,-9,46,-125+k*5,-37,-96+b*3,.01,0]
  ][id];
  let pose=idle;
  switch(f.action){
    case 'walk': {
      const direction=f.vx<0?-1:1;
      const phase=t*11.7*direction, step=sin(phase), lift=cos(phase);
      pose=[-6,-92+5*Math.abs(step),direction>0?.32:.01,
        -27-35*step,-9-16*Math.max(0,-lift),25+35*step,-9-16*Math.max(0,lift),
        50-22*step,-132+15*step,17+30*step,-118-24*step,.13,0]; break;
    }
    case 'jump': pose=[-3,-103,.27,-57,-40,49,-65,61,-194,-55,-121,-.12,.72]; break;
    case 'fall': pose=[-6,-95,.12,-56,-42,43,-15,74,-141,-64,-149,.16,.3]; break;
    case 'dash': pose=f.vx<0 ?
      [-2,-81,-.45,-62,-9,70,-18,31,-151,12,-98,-.19,.22]:
      [5,-70,.92,-96,-20,40,-10,84,-91,-57,-99,.52,.14]; break;
    case 'crouch': pose=[-17,-54,.44,-46,-9,42,-9,70,-100,22,-82,.04,0];break;
    case 'guard': pose=[-14,-80,.24,-63,-9,43,-9,46,-152,35,-167,.23,0];break;
    case 'parry': pose=mix([-14,-80,.24,-63,-9,43,-9,46,-152,35,-167,.23,0],[3,-90,.23,-57,-9,55,-9,62,-113,67,-191,-.07,0],sin(p*PI));break;
    case 'charge': pose=[-3,-73+b*3,.04,-67,-9,52,-9,47,-102+k*3,4,-98-k*3,.22,0];break;
    case 'light': {
      if(f.combo===2) pose=strike(idle,[-8,-85,-.12,-59,-9,47,-9,56,-134,-44,-128,-.04,0],
        [27,-86,.53,-58,-9,66,-9,-3,-95,135,-142,.16,0],
        [22,-85,.55,-58,-9,65,-9,-11,-86,105,-149,.21,0],p,.32);
      else if(f.combo===3) pose=strike(idle,[-13,-62,.52,-62,-9,45,-9,15,-74,24,-118,.3,0],
        [31,-93,.35,-49,-9,75,-9,102,-187,-22,-124,-.19,0],
        [29,-100,.12,-40,-9,73,-9,76,-221,-34,-110,-.31,0],p,.32);
      else pose=strike(idle,[-13,-89,.06,-59,-9,43,-9,32,-124,24,-151,.04,0],
        [21,-91,.43,-57,-9,56,-9,133,-146,17,-114,.15,0],
        [17,-88,.45,-57,-9,55,-9,108,-141,39,-117,.16,0],p,.32);
      break;
    }
    case 'heavy': pose=strike(idle,[-14,-84,.26,-45,-9,20,-68,61,-162,24,-128,.16,.85],
      [20,-107,-.56,-9,-9,130,-147,46,-165,-81,-106,-.17,1.15],
      [17,-99,-.41,-17,-9,116,-117,48,-156,-73,-92,-.06,1.21],p,.46);break;
    case 'special': {
      if(f.move==='unique')pose=signature(id,p,idle,f.counter);
      else if(f.move==='rise') pose=strike(idle,[-14,-56,.56,-57,-9,45,-9,12,-67,15,-97,.36,0],
        [11,-115,.22,-28,-14,57,-71,66,-242,-23,-132,-.42,.93],
        [8,-112,-.08,-25,-13,60,-61,35,-248,-53,-106,-.56,.8],p,.38);
      else if(f.move==='super') pose=strike(idle,[-14,-69,-.27,-66,-9,60,-9,9,-191,-56,-102,-.2,0],
        [29,-82,.62,-60,-9,77,-9,140,-144,128,-106,.14,0],
        [23,-76,.52,-62,-9,71,-9,132,-176,109,-80,.13,0],p,.38);
      else pose=strike(idle,[-17,-77,-.06,-63,-9,59,-9,12,-113,-36,-100,.05,0],
        [20,-77,.45,-67,-9,70,-9,131,-136,114,-112,.12,0],
        [15,-75,.38,-67,-9,68,-9,119,-132,108,-113,.09,0],p,.38);
      break;
    }
    case 'hit': pose=mix(idle,[-14,-85,-.46,-68,-9,47,-9,39,-123,-55,-74,-.57,.2],.3+.7*cos(1.57*p));break;
    case 'ko': {
      const recoil=[-23,-75,-.72,-59,-9,61,-10,-43,-181,-89,-89,-.74,.22];
      pose=p<.2?mix(idle,recoil,smooth(p/.2)):mix(recoil,[-19,-18,-1.51,77,-9,89,-14,-143,-13,-15,-23,-1.47,.24],smooth((p-.2)/.58));break;
    }
    case 'win': pose=mix(idle,[-5,-109,.01,-30,-9,26,-9,50,-166,39,-167,-.07,0],smooth(p*2.4));break;
  }
  return pose;
}

// Cubic and polygon paths. Static paths are compiled only on first use.
const shapes=new Map();
function path(d){
  let p=shapes.get(d);
  if(!p){p=new Path2D(d);shapes.set(d,p);}
  return p;
}
function paint(c,d,fill,stroke,width=1){
  if(typeof d==='string') d=path(d);
  else if(Array.isArray(d)){
    const a=new Path2D(); a.moveTo(d[0],d[1]);
    for(let i=2;i<d.length;i+=2)a.lineTo(d[i],d[i+1]);
    if(fill)a.closePath();
    d=a;
  }
  if(fill){c.fillStyle=fill;c.fill(d);}
  if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke(d);}
}
function at(c,x,y,a,fn){
  c.save();c.translate(x,y);if(a)c.rotate(a);fn();c.restore();
}
function joint(a,b,upper,lower,bend){
  const x=b[0]-a[0],y=b[1]-a[1],d=Math.max(.001,hypot(x,y));
  const r=atan2(y,x)+bend*acos(Math.min(1,Math.max(-1,(upper*upper+d*d-lower*lower)/(2*upper*d))));
  return [a[0]+upper*cos(r),a[1]+upper*sin(r)];
}
function segment(c,a,b,base,fn){
  const dx=b[0]-a[0],dy=b[1]-a[1];
  at(c,...a,atan2(-dx,dy),()=>{c.scale(1,Math.max(.23,hypot(dx,dy)/base));fn();});
}

function leg(c,p,hip,ankle,pitch,far){
  const knee=joint(hip,ankle,57,54,-1);
  const pnt=(...a)=>paint(c,...a);
  segment(c,hip,knee,57,()=>{
    pnt('M-14 -8 Q-28 10 -18 38 L-21 46 L-14 44 L-11 59 Q-3 71 10 64 L20 51 L17 42 L22 45 Q17 32 18 15 Q17 -7 11 -9Z',far?deep:ink,deep,2.5);
    pnt('M8 0 Q24 27 15 37 L18 45 L6 37 L13 50 L-2 41 L-8 9Z',far?ink:p.cloth);
    pnt('M15 48 L4 50 L-8 34 L-4 49 L-17 42 L-9 56 L12 59Z',far?deep:p.dark);
    pnt('M7 -7 Q19 4 18 29 Q15 7 7 5Z',p.shadow);
    if(!far)pnt('M-12 -7 Q-23 9 -18 32',null,p.high,1.6);
  });
  segment(c,knee,ankle,54,()=>{
    pnt('M-11 -6 L10 -8 Q18 1 13 18 L7 42 L9 57 L-10 57 L-9 33 L-14 21Z',far?deep:ink,deep,2);
    pnt('M-10 3 L10 -6 Q17 1 11 22 L4 41 L2 13Z',far?ink:p.cloth);
    pnt('M-14 0 L13 -4 L15 2 L-12 10Z',p.shadow);
    pnt('M-11 10 L14 2 L11 9 L-10 15Z',far?p.shadow:p.main);
    pnt('M-11 0 L12 -4 M-9 44 L8 42',null,gold,1.4);
    pnt('M-10 17 L9 24 L-9 27 L8 35',null,far?p.cloth:p.shadow,2);
  });
  at(c,...ankle,pitch,()=>{
    pnt('M-9 -5 L5 -6 Q14 2 22 0 L25 -2 Q30 3 23 7 Q10 10 -8 8 Q-12 6 -9 -5Z',deep,deep,1.8);
    pnt('M-8 6 Q13 9 25 3 L22 7 Q12 10 -8 8Z',far?p.shadow:gold);
    pnt('M5 -7 L17 1 L8 3 L1 -1Z',p.shadow);
    pnt('M1 -2 L10 -5',null,p.main,2);
  });
}

function hand(c,angle,shape){
  const draw=(...a)=>paint(c,...a);
  const skin='#d88f65';
  at(c,0,0,angle,()=>{
    if(shape==='palm'){
      draw('M-4 -6 L4 -8 L8 -18 Q10 -22 12 -20 L12 -15 L13 -24 Q16 -27 16 -21 L17 -25 Q20 -26 20 -22 L19 -18 Q23 -23 23 -18 L21 -10 L18 -4 L18 2 L13 7 L6 7 L-4 5Z',skin,deep,1.8);
      draw('M-4 -5 L5 -9 L10 -12 L11 -8 L16 -7 L18 -9 L18 2 L13 7 L-4 5Z',ink);
      draw('M5 -9 L10 -12 L11 -5 L18 0 M12 -16 L11 -11',null,gold,1.3);
      draw('M17 -22 L16 -12 M20 -18 L19 -12',null,'#854745',1);
    } else {
      draw('M-4 -6 L5 -8 L9 -11 L17 -9 L19 -2 L17 4 L11 7 L-4 5Z',skin,deep,2);
      draw('M-5 -6 L6 -8 L12 -5 L11 0 L18 0 L16 5 L11 7 L-4 5Z',ink);
      draw('M4 -7 L11 -4 L10 0 L16 1 M13 -8 L13 -6',null,gold,1.3);
    }
  });
}
function arm(c,p,shoulder,wrist,near,open,gloveAngle){
  const elbow=joint(shoulder,wrist,40,40,1);
  const draw=(...a)=>paint(c,...a);
  segment(c,shoulder,elbow,40,()=>{
    draw('M-13 -4 Q-8 -17 8 -11 Q20 -7 16 16 L21 17 L16 25 L21 29 L16 41 L18 51 L5 46 L-11 48 L-19 37 L-13 36 L-18 28Z',near?p.cloth:p.dark,deep,2.4);
    draw('M-9 -9 L-5 1 L-11 24 L-4 20 L-12 38 L3 47 L-12 46 L-18 38 L-13 36 L-18 28Z',ink);
    draw('M14 8 L6 23 L16 18 L7 29 L17 25 L15 38 L5 42 L19 44 L16 29 L19 30 L16 24 L19 18Z',p.shadow);
    draw('M-12 -5 Q-2 -17 9 -10 L17 1 L15 11 L5 8 L2 15 L-6 8 L-15 12Z',near?p.main:p.shadow,deep,1.5);
    draw('M-13 7 L-3 4 L2 9 L7 4 L14 7 M-9 -8 L-2 -9 L3 -11',null,gold,1.4);
    draw('M-1 -7 L3 -2 L0 3 L-4 -2Z',p.pale);
    draw('M-12 -5 Q-2 -16 9 -10',null,p.high,1.9);
  });
  segment(c,elbow,wrist,40,()=>{
    draw('M-9 -7 L9 -9 L14 4 L13 21 L8 26 L10 37 L8 42 L-8 42 L-12 35 L-12 20 L-16 8Z',p.cuff,deep,2.3);
    draw('M-10 -5 L10 -6 L15 0 L14 8 L-14 13 L-16 6Z',near?p.main:p.shadow);
    draw('M-11 14 L12 9 L8 27 L2 36 L-7 33Z',near?p.cloth:ink);
    draw('M-14 10 L13 5 M-10 33 L8 29 M-8 37 L10 34',null,gold,1.5);
    draw('M-6 16 L9 10 L-2 25 L5 23 L1 31 L1 26 L-7 28 L3 16Z',near?p.main:p.shadow);
  });
  at(c,...wrist,0,()=>hand(c,gloveAngle,open?'palm':'fist'));
}

// Cloth strips share a moving centreline and taper to split, pointed tips.
function pennant(c,x,y,dx,dy,w,phase,amp,fill,edge,border=0){
  const top=[],low=[];
  for(let j=0;j<=12;j++){
    const q=j/12;
    const wave=q*(sin(phase-6*q)*amp+sin(phase*.6-10*q)*amp*.26);
    const a=x+q*dx+sin(q*PI)*dy*.09, b=y+q*dy+wave-12*sin(q*PI);
    const width=w*(1-.94*q*q)*(1+.25*sin(q*PI));
    const vx=width*dy/(Math.abs(dx)+Math.abs(dy)+1);
    top.push(a-vx,b-width); low.unshift(a+vx,b+width);
  }
  paint(c,top.concat(low),fill,border?deep:null,border);
  paint(c,top,null,edge,w>9?1.8:1.1);
}
function mantle(c,id,p,t,power){
  const draw=(...a)=>paint(c,...a);
  const wind=sin(t*4)*6-power*30;
  if(id===2) {
    // Split ivory mantle folds behind the back and heel.
    const cape=new Path2D();
    cape.moveTo(4,-65);cape.quadraticCurveTo(-34,-85,-60,-29+wind*.46);
    cape.bezierCurveTo(-81,-4,-86,14+wind,-137,20+wind*1.7);
    cape.lineTo(-108,33+wind*1.3);cape.lineTo(-121,41+wind*1.3);
    cape.quadraticCurveTo(-85,51+wind,-73,40+wind);cape.lineTo(-90,59+wind);
    cape.quadraticCurveTo(-28,54+wind,4,-16);cape.closePath();
    draw(cape,'#ede5dc',ink,2.3);
    c.save();c.clip(cape);
    draw([-8,-63,-84,31+wind,-111,38+wind,-77,38+wind,-20,11,-84,52+wind,-34,72,2,14],p.sheen);
    draw([-19,-54,-43,-25,-93,11+wind,-34,-20],silk);
    draw([-106,28+wind,-95,30+wind,-68,15+wind,-90,25+wind],p.main);
    draw([-115,9+wind*1.5,-103,50+wind*1.1,-72,56+wind],null,gold,2);
    draw('M-19 -62 C-47 -42 -28 -18 -55 -12 C-70 -9 -63 -27 -54 -20 Q-49 -15 -56 -15 M-26 -49 L-35 -16 L-64 8',null,'#d59c60',1.35);
    c.restore();
  } else if(id===1){
    pennant(c,-12,-51,-115,42+wind,17,t*2.6,11,p.shadow,p.high,2);
    pennant(c,-18,-60,-123,23+wind,12,t*2.6-.6,13,p.main,p.pale,1.8);
    pennant(c,-12,-44,-79,71+wind,6,t*2.8,8,p.main,gold);
  } else {
    pennant(c,-14,-63,-122,16+wind,7,t*3.6,15,p.main,p.high,1.3);
    pennant(c,-12,-60,-101,34+wind,4,t*3.6+.7,15,p.shadow,gold);
  }
}
function coat(c,p,id,t,power,tilt){
  const draw=(...a)=>paint(c,...a);
  const wind=sin(3.7*t)*6-30*power;
  at(c,-1,-5,-tilt*.6,()=>{
    draw('M-16 -11 Q-30 17 -52 28 L-37 27 L-73 57 Q-39 60 -23 48 L-32 67 Q-12 61 4 42 L13 17 L18 0Z',p.dark,deep,2.2);
    draw('M-15 -5 Q-28 29 -61 50 Q-28 46 -10 26 L-22 45 Q0 34 4 19Z',p.shadow);
    draw('M-18 0 Q-30 26 -52 29 Q-34 27 -21 15 L-41 42 Q-23 33 -14 23Z',p.main);
    draw('M-5 -4 L13 -8 Q22 11 36 27 L29 23 L38 39 L21 33 Q25 44 21 58 L10 51 L8 61 Q-15 39 -7 13Z',p.cloth,deep,2);
    draw('M-3 0 L9 0 L21 21 L15 23 L20 50 L8 35 L-3 39 L1 24Z',id===0?p.main:p.shadow);
    draw('M9 -5 L21 19 M-1 32 L11 39 L15 36 M-33 52 L-17 45',null,gold,1.4);
    draw('M7 15 L12 22 L9 29 L4 22Z',gold);
    pennant(c,-14,0,-98,35+wind,6,t*3.4,12,p.main,p.high,1);
    pennant(c,-11,3,-86,47+wind,3,t*3.4-1,10,p.shadow,gold);
  });
}
function body(c,p,id){
  const draw=(...a)=>paint(c,...a);
  const slim=id===0;
  draw('M-10 -82 L9 -82 L11 -62 L-15 -61Z','#b7664d',deep,2);
  c.save();if(!slim)c.scale(1.12,1);
  draw('M-14 -66 L7 -71 Q21 -71 23 -57 L25 -44 L18 -33 L16 -19 L21 -8 L13 3 L-16 3 L-21 -8 L-17 -24 Q-32 -49 -22 -59Z',p.cloth,deep,2.2);
  draw('M17 -64 Q22 -62 22 -54 L24 -46 L13 -36 L8 -24 L16 -25 L6 -7 L-10 -7 L-15 -26 L-22 -50Z',p.shadow);
  draw('M23 -51 L15 -39 L0 -51 L5 -37 L16 -31 L4 -21 L17 -22 L10 -14 L18 -14 L20 -35 L25 -42Z',ink);
  draw('M-24 -63 L-4 -66 L15 -33 L-5 -19 L3 -26 L-3 -36 L-29 -39Z',p.main);
  draw('M-11 -61 L4 -44 L17 -67 L5 -73Z',slim?'#f4ac79':'#c97951');
  draw('M12 -70 L20 -63 L-8 -22 L-2 -37Z',id===2?p.pale:silk);
  draw('M-14 -69 L15 -28 L9 -21 L-24 -62Z',p.dark);
  draw('M-10 -66 L13 -32 M-16 -63 L5 -32',null,gold,1.1);
  draw('M-15 -67 L-2 -58 L3 -50 L-19 -61Z',p.high);
  draw('M-19 -21 Q-3 -15 18 -21 L19 -10 L-18 -8Z',p.main,deep,1.6);
  draw('M-19 -14 L20 -18 L19 -8 L-17 -4Z',ink,gold,1.4);
  draw('M8 -22 L15 -14 L9 -5 L2 -12Z',gold,deep,1);
  draw('M8 -18 L12 -14 L9 -9 L5 -13Z',p.main);
  c.restore();

  if(id===0){
    draw('M13 -74 Q-10 -65 -26 -78 L-22 -58 L-6 -52 L-10 -58 L5 -56 L17 -68Z',p.main,ink,1.8);
    draw('M-24 -74 L-10 -64 L9 -69 L-6 -62Z',p.high);
  }else if(id===1){
    draw('M12 -74 Q-4 -66 -22 -78 L-40 -53 L-31 -55 L-35 -46 L-13 -56 L3 -49 L18 -62Z',p.main,ink,2);
    draw('M-18 -73 L-34 -54 L-7 -67 L6 -64Z',p.high);
    draw('M-31 -52 L-15 -60 L1 -54 L14 -62',null,gold,1.5);
  }else{
    draw('M14 -76 Q-3 -70 -18 -83 L-16 -76 L-33 -77 L-26 -71 L-42 -63 L-34 -62 L-43 -50 L-24 -56 L-20 -51 L-17 -56 L0 -51 L-3 -57 L12 -56 L8 -61 L18 -64Z',p.hair,ink,1.8);
    draw('M-26 -71 L-17 -65 L-1 -63 L-16 -61 L-32 -57 L-23 -65Z',p.sheen);
    draw('M-9 -67 L0 -64 L12 -68',null,gold,1.5);
  }
}

function hair(c,id,p,t,power){
  const draw=(...a)=>paint(c,...a);
  const wave=sin(t*3)*7-power*24;
  if(id===1){
    pennant(c,-9,0,-48,38+wave,12,t*2,8,p.hair,p.sheen,1.6);
    return;
  }
  const pony=new Path2D();
  pony.moveTo(-9,-11);
  if(id===0){
    pony.bezierCurveTo(-36,-67,-56,2+wave,-96,-5+wave);
    pony.quadraticCurveTo(-87,3+wave,-78,3+wave);
    pony.lineTo(-106,6+wave);pony.quadraticCurveTo(-68,18+wave,-41,-10);
    pony.lineTo(-63,15+wave);pony.quadraticCurveTo(-38,11+wave,-30,-9);
    pony.lineTo(-16,-7);
  }else{
    pony.bezierCurveTo(-41,-52,-56,18+wave,-102,9+wave);
    pony.quadraticCurveTo(-92,19+wave,-74,15+wave);
    pony.lineTo(-91,25+wave);pony.quadraticCurveTo(-51,22+wave,-36,-5);
    pony.lineTo(-47,13+wave);pony.lineTo(-24,-5);pony.lineTo(-13,0);
  }
  pony.closePath();
  draw(pony,p.hair,deep,2);
  draw([-16,-13,-32,-17,-70,11+wave,-39,-4,-29,-11],p.sheen);
  draw([-26,-14,-52,-1,-74,9+wave,-49,-5],null,id===2?silk:p.sheen,1.4);
  if(id===0)draw('M-19 -23 Q-31 -35 -44 -26 L-58 -16 L-37 -25Z',p.sheen);
  draw('M-19 -15 Q-24 -24 -17 -27 Q-6 -31 -6 -20 L-8 -13Z',p.hair,deep,1.5);
  draw('M-22 -18 L-9 -24 L-5 -13 L-18 -10Z',p.main,deep,1.5);
  draw('M-21 -17 L-9 -22 M-19 -11 L-7 -16',null,gold,1.6);
  if(id===2)draw('M-23 -21 L-16 -18 L-13 -29 L-7 -23 L-4 -25 L-7 -14 L-16 -12Z',gold,deep,1);
  pennant(c,-18,-15,id===0?-122:-76,-6+wave,3.6,t*4,9,p.main,p.high,1);
  pennant(c,-16,-12,id===0?-89:-58,12+wave,1.7,t*4+.9,8,p.main,gold);
}
function head(c,id,p,hit){
  const draw=(...a)=>paint(c,...a);
  const skin=id===1?'#d98d58':id===2?'#f7cba5':'#f6b37f';
  draw('M-13 -10 Q-7 -23 9 -16 L17 -7 L16 -3 L20 2 L17 4 L16 11 L12 15 L6 14 L-3 11 L-10 2Z',skin,deep,1.8);
  draw('M-10 -10 L14 -12 L15 -5 L4 -2 L3 6 L11 14 L3 12 L-7 7Z','#b3624d');
  draw('M8 4 L18 2 L16 4 L15 9 L12 9Z',skin);
  draw('M15 -6 L4 -9 L8 -5 L15 -4Z',deep);
  if(!hit) {
    draw('M7 -3 L15 -3 L13 0 L11 0Z',silk,deep,1);
    draw('M12 -3 L15 -3 L14 0 L12 0Z',ink);
  }else draw('M8 -2 L14 0',null,deep,1.4);
  draw('M16 -2 L19 2 L17 2 M12 14 L16 11',null,silk,1.1);
  draw('M12 7 L16 6',null,'#823935',1.1);
  draw('M-12 12 Q-14 3 -20 -9 L-17 -8 Q-15 -23 1 -23 Q14 -24 21 -12 L14 -13 L8 -8 L4 2 L3 -4 L-2 3 L-8 -1 L-6 9Z',p.hair,deep,1.9);
  draw('M-18 -5 Q-14 -17 4 -20 L-10 -12 L7 -15 L-7 -6 L-12 4Z',p.sheen);
  draw('M-4 -21 L4 -23 L15 -19 L24 -14 L10 -13 L5 -4 L1 -2 L4 -13Z',p.hair);
  draw('M-12 -15 L-1 -20 L10 -20',null,id===2?silk:p.sheen,1.4);
  draw('M-5 -2 Q-11 -7 -8 2 Q-4 7 -2 3Z',skin,deep,1.3);
  if(id===1){
    draw('M-4 6 L11 12 L16 10 L14 18 L11 17 L8 20 L0 15Z',p.hair,deep,1.3);
    draw('M6 8 Q11 3 16 5 L16 7 L12 6Z',ink);
    draw('M-26 -11 Q-13 -1 -7 14 L15 16 L31 -12',null,ink,1.2);
    draw('M-14 -29 Q-19 -43 -7 -42 Q3 -42 3 -31Z',p.hair,deep,1.8);
    draw('M-15 -37 L-8 -40 L-1 -39',null,p.sheen,1.6);
    draw('M1 -31 Q-12 -38 -24 -31 L-39 -35 L-28 -28 L-7 -30Z',p.main,deep,1.2);
    draw('M-47 -6 L-9 -31 Q-3 -35 3 -32 L45 -9 Q19 -3 -47 -6Z','#915737',deep,2.5);
    draw('M-40 -10 L-6 -30 L-20 -9 L-5 -28 L-7 -9 L-2 -29 L15 -11 L4 -27 L39 -9Z','#ce874e');
    draw('M-42 -10 L42 -11 L46 -7 L-47 -5Z','#6a4731',deep,1.5);
    draw('M-44 -6 L45 -8 M-15 -26 L-3 -34 L18 -24',null,gold,1.6);
    draw('M-20 -22 L-3 -25 L16 -24 L21 -21 L-23 -20Z','#71482f');
    draw('M-26 -18 L23 -19 M-34 -13 L34 -15',null,'#66422b',.9);
  } else if(id===0){
    draw('M-4 0 L-1 -9 Q1 8 -6 15 L1 11 Q9 3 4 -11Z',p.hair);
    draw('M-6 3 L-8 11 L-5 14 L-4 9Z',gold,ink,1);
    draw('M-18 -18 L-11 -16 L-9 -21 L-7 -14 L-3 -14 L-9 -10 L-11 -6 L-13 -11 L-20 -10 L-15 -14Z',gold,deep,.65);
    draw('M-15 -14 L-12 -16 L-9 -13 L-12 -11Z',p.main);
  } else {
    draw('M-6 -11 L4 -17 Q7 -3 -1 10 L1 2 L-4 6 L-1 -5Z',p.hair,ink,.85);
    draw('M-17 -11 L-23 8 L-13 3 L-11 12 L-7 5Z',p.sheen,ink,1.1);
    draw('M4 4 L10 9',null,p.shadow,1.3);
  }
}

export function drawFighter(ctx,f,time=0){
  const id=Number(f.id)||0, c=ctx, state=f.action;
  const p=(f.i===1&&f.alt===true?alternate:palettes)[id]||palettes[0];
  const [x,y,lean,bx,by,fx,fy,ax,ay,hx,hy,look,boot]=stance(f,time,id);
  const lead=pt(x,y,lean,11,-56), near=pt(x,y,lean,-12,-56);
  const neck=pt(x,y,lean,2,-87);
  const power=state==='dash'?1:['special','heavy','light','jump'].includes(state)?sin((f.p||0)*PI):sat(Math.abs(f.vx||0)/420)*.65;
  const unique=state==='special'&&f.move==='unique';
  const open=state==='guard'||state==='win'||state==='charge'||state==='parry'||(state==='special'&&f.move!=='rise'&&(!unique||id===1));
  const fighting=state==='light'||state==='special';
  const stomp=unique&&id===2?smooth(((f.p||0)-.38)/.12):0;
  const palmPitch=unique&&id===2?-1.1+stomp*1.7:state==='special'&&f.move==='rise'?-1.33:state==='light'&&f.combo===3?-.91:state==='charge'?.5:state==='guard'?-.1:0;
  const fistPitch=unique&&id===2?-1.91-stomp*1.77:unique&&id===0?-.15:state==='charge'?-.48:state==='light'&&f.combo===2?-.06:state==='guard'||state==='win'?-1.28:state==='special'&&f.move!=='rise'?.14:state==='heavy'?2.4:-.43;
  c.save();
  c.lineCap='round';c.lineJoin='round';
  const down=state==='ko'?smooth(((f.p||0)-.25)/.43):0;
  if(down||state==='crouch'||state==='charge'){
    const floor=new Path2D();floor.rect(-300,-300,600,301); c.clip(floor);
  }
  at(c,x,y,lean*.46*(1-down),()=>{
    c.scale(1,1-down*.85);mantle(c,id,p,time,power);
  });
  at(c,...neck,look*.42*(1-down),()=>{
    c.scale(1,1-down*.6);hair(c,id,p,time,power);
  });
  const backPitch=Math.min(.73,Math.max(0,(-by-9)/29));
  leg(c,p,pt(x,y,lean,-8,0),[bx,by],backPitch,true);
  arm(c,p,lead,[ax,ay],false,open||!fighting&&id!==2,palmPitch);
  leg(c,p,pt(x,y,lean,7,1),[fx,fy],boot,false);
  at(c,x,y,lean*(1-down),()=>{
    c.scale(1,1-.74*down);coat(c,p,id,time,power,lean*(1-down));
  });
  at(c,x,y,lean,()=>body(c,p,id));
  at(c,...neck,look,()=>head(c,id,p,state==='hit'||state==='ko'));
  arm(c,p,near,[hx,hy],true,(open&&state!=='win')||(state==='idle'&&id===1),fistPitch);
  c.restore();
}
