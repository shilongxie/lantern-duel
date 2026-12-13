// Relative to the fighter's facing. Light punch, light kick, heavy punch, heavy kick.
const layout = {
  '原地':['light','quick','power','heavy'],
  '→':['dart','stepKick','rush','spin'],
  '←':['retreat','checkKick','reverse','high'],
  '↑':['rise','knee','ascend','wheel'],
  '↓':['low','ankle','break','sweep'],
  '↗':['sky','leapKick','meteor','wing'],
  '↖':['float','fadeKick','eagle','rebound'],
  '↘':['slide','glideKick','spring','reap'],
  '↙':['sink','lowHook','coil','hook']
};
export const titles = {
  quick:'弹腿',power:'重勾拳',stepKick:'进步弹腿',checkKick:'侧身踢',knee:'跃膝踢',ankle:'低踢',
  leapKick:'飞燕腿',fadeKick:'退身踢',glideKick:'滑步低踢',lowHook:'回勾腿',
  light:'三连拳',heavy:'腾空踢',pair:'拳腿连击',dart:'飞身冲拳',spin:'回风连环腿',rush:'疾风三叠',
  retreat:'退步气掌',high:'高踢',reverse:'燕返',rise:'升龙',wheel:'凌空旋踢',ascend:'挑空追击',
  low:'伏虎拳',sweep:'扫堂腿',break:'破下盘',sky:'冲天拳',wing:'穿云飞踢',meteor:'流星坠',
  float:'踏风气掌',rebound:'回身踢',eagle:'鹰击长空',slide:'滑步双拳',reap:'扫腿接旋踢',
  spring:'地龙翻身',sink:'藏身拳',hook:'退步勾踢',coil:'回马连击'
};
export const directionRows=Object.entries(layout).map(([key,row])=>[key,...row.map(m=>titles[m])]);
export function directionalMove(x,y,button){
  const keys=[['↖','↑','↗'],['←','原地','→'],['↙','↓','↘']];
  return layout[keys[y+1][x+1]][button];
}

// Time, movement, art and collision are defined per strike, not per animation.
// Reach is measured to the hand or boot, height is relative to the moving root.
const part=(pose,time,damage,reach,height,travel=38,peak=0,retreat=0)=>({
  pose,time:time*.84,damage,reach,height,travel,peak,retreat,
  leg:['airQuick','snap','shin','high','turn','flying','sweep'].includes(pose),
  low:pose==='shin'||pose==='sweep'||pose==='low'
});
const jab=()=>part('jab',.196,4,127,147,66);
const low=(d=7,step=38,back=0)=>part('low',.345,d,148,69,step,0,back);
const dart=(d=10,step=145,peak=42,back=0)=>part('dart',.412,d,163,108,step,peak,back);
const sweep=(d=11,step=48,back=0)=>part('sweep',.51,d,164,21,step,0,back);
const turn=(d=12,step=84,peak=80,back=0)=>part('turn',.49,d,159,100,step,peak,back);
const fly=(d=12,step=178,peak=127,back=0)=>part('flying',.468,d,145,33,step,peak,back);
const high=()=>part('high',.408,10,129,189,70);
const upper=()=>part('upper',.36,10,115,163,116,33);
const palm=peak=>part('palm',.62,0,118,130,0,peak,76);
const slam=()=>part('slam',.46,10,129,26,105,72);
function chain(...parts){
  const duration=parts.reduce((n,part)=>n+part.time,0);
  return {duration,start:0,parts};
}
const snap=(step,peak=0,back=0)=>part('snap',.278,6,130,158,step,peak,back);
const shin=(step,back=0)=>part('shin',.316,6,149,18,step,0,back);
export const forms={
  airQuick:chain(part('airQuick',.263,6,146,50)),
  airPower:chain(part('airPower',.37,11,130,65)),
  quick:chain(snap(24)),power:chain(part('upper',.432,12,121,160,50)),
  stepKick:chain(snap(105)),checkKick:chain(snap(56,0,46)),
  knee:chain(snap(59,43)),ankle:chain(shin(24)),
  leapKick:chain(part('flying',.332,7,145,33,136,95)),
  fadeKick:chain(snap(112,29,66)),glideKick:chain(shin(122)),lowHook:chain(shin(80,60)),
  dart:chain(dart()), low:chain(low()), sweep:chain(sweep()), wheel:chain(turn()),
  retreat:chain(palm(0)), float:chain(palm(80)),
  sky:chain(dart(11,173,78)),wing:chain(fly()),
  rebound:chain(turn(11,132,58,86)),slide:chain(low(5,164),jab()),
  reap:chain(sweep(6,153),turn(8,86,52)),sink:chain(low(8,90,72)),hook:chain(sweep(10,85,70)),
  pair:chain(jab(),high()),
  rush:chain(dart(5),jab(),turn(8,88,53)),
  reverse:chain(fly(8,175,98,108),dart(8,112)),
  break:chain(low(6),sweep(10,86)),
  meteor:chain(fly(7,191),slam()),
  eagle:chain(dart(7,216,76,93),turn(9,110,70)),
  spring:chain(sweep(6,145),upper()),
  coil:chain(low(5,110,76),high(),dart(6,88))
};
export const ease=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
export const arc=t=>4*t*(1-t);
