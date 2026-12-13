// Every key is a complete painting. Timing follows the simulation, including
// hit stop. Use shared hand-off cels at the boundaries between linked punches.
import {kick,opener} from './kicks.js?v=3.3';
export const MOTION_START=84;
export const MOTION_COUNT=112;
export const VAULT_START=MOTION_START+MOTION_COUNT;
export const VAULT_COUNTS=[25,16,16];
export const DIRECTION_START=VAULT_START+Math.max(...VAULT_COUNTS);
export const DIRECTION_COUNT=32;
// The backflip needs more drawings around the inversion. All three sequences
// land on the same simulation beats for the short and the linked versions.
const vaultTimes=[
  [0,.033,.067,.101,.135,.168,.201,.235,.27,.305,.34,.375,
   kick.vault,.479,.516,.55,.586,.62,.654,.69,.725,.757,kick.touchdown,.852,.926],
  [0,.054,.111,.168,.22,.27,.32,.365,
   kick.vault,.502,.568,.626,.695,kick.touchdown,.851,.926]
];
function vaultFrame(id,p){
  const times=vaultTimes[id===0?0:1];
  let i=times.length-1;
  while(i && p<times[i])i--;
  return VAULT_START+i;
}
const m=n=>MOTION_START+n;
const high=n=>m(16+n), turn=n=>m(80+n), air=n=>m(96+n);
const tracks={
  jab:   [[0,m(0)],[.09,m(1)],[.19,m(2)],[.30,m(3)],[.485,m(4)],[.66,19],[.83,m(0)]],
  cross: [[0,m(4)],[.09,m(5)],[.19,m(6)],[.30,m(7)],[.47,m(8)],[.65,23],[.82,m(0)]],
  upper: [[0,m(8)],[.075,m(9)],[.16,m(10)],[.24,m(11)],[.325,m(12)],[.445,m(13)],
          [.62,m(14)],[.75,27],[.88,m(15)]],
  kick:  [[0,high(0)],[.05,high(1)],[.11,high(2)],[.185,high(3)],[.25,high(4)],[.31,high(5)],
          [.37,high(6)],[.411,high(7)],[kick.high,high(8)],[.542,high(9)],[.61,high(10)],
          [.665,high(11)],[.73,high(12)],[.795,high(13)],[.86,high(14)],[.93,high(15)]],
  spin:  [[kick.pivot,turn(0)],[.478,turn(1)],[.507,turn(2)],[kick.lift,turn(3)],
          [.566,turn(4)],[.6,turn(5)],[.637,turn(6)],[.672,turn(7)],
          [kick.turn,turn(8)],[.765,turn(9)],[.8,turn(10)],[.835,turn(11)],[.868,turn(12)],
          [kick.land,turn(13)],[.935,turn(14)],[.969,turn(15)]],
  chase: [[0,m(52)],[.055,m(53)],[.108,m(56)],[.151,80],[.183,81],[.21,82],[.28,83],
          [.315,air(2)],[.346,air(4)],[.378,air(5)],[.408,air(6)],[kick.pursuit,air(8)],
          [.479,air(10)],[.51,air(12)],[.54,m(56)],[.58,m(57)],[.62,m(58)],
          [.67,m(59)],[.70,m(60)],[.80,m(61)],[.89,m(62)],[.958,m(63)]],
  dive:  [[0,m(56)],[.095,m(57)],[.19,m(58)],[.325,m(59)],[.405,m(60)],[.57,m(61)],
          [.75,m(62)],[.89,m(63)]],
  flying:[[0,air(0)],[.06,air(1)],[.12,air(2)],[.18,air(3)],[.24,air(4)],[.298,air(5)],
          [.357,air(6)],[.41,air(7)],[kick.high,air(8)],[.535,air(9)],[.6,air(10)],
          [.656,air(11)],[.716,air(12)],[.78,air(13)],[.85,air(14)],[.924,air(15)]],
  diving:[[0,m(35)],[.08,80],[.18,81],[.30,82],[.54,83],[.76,m(36)],[.93,m(37)]],
  fire:  [[0,m(64)],[.105,m(65)],[.245,m(66)],[.36,m(67)],[.51,m(68)],[.64,m(69)],
          [.755,m(70)],[.885,m(71)]],
  rise:  [[0,m(32)],[.075,m(48)],[.175,m(49)],[.27,m(50)],[.365,m(51)],[.47,m(52)],
          [.625,m(53)],[.78,m(54)],[.91,m(55)]],
  super: [[0,40],[.06,m(72)],[.122,m(73)],[.19,m(74)],[.26,m(75)],[.318,45],
          [.37,m(76)],[.535,m(77)],[.725,m(78)],[.83,m(79)],[.945,0]],
  rush:  [[0,m(41)],[.075,64],[.16,m(43)],[.235,65],[.362,66],[.43,67],[.535,68],[.60,69],[.76,70],[.89,71]],
  catch: [[0,64],[.08,65],[.24,66],[.42,65],[.55,67],[.58,68],[.61,69],[.64,70],[.86,71]],
  miss:  [[0,64],[.08,65],[.25,66],[.43,65],[.58,64],[.91,0]],
  stomp: [[0,64],[.104,65],[.21,66],[.33,67],[.42,68],[.495,69],[.73,70],[.9,71]],
  jump:  [[0,m(32)],[.085,m(33)],[.21,m(34)],[.43,m(35)],[.77,m(36)]],
  fall:  [[0,m(36)],[.23,m(37)],[.86,51]],
  land:  [[0,m(38)],[.55,m(39)]],
  hit:   [[0,56],[.28,57],[.58,59],[.89,0]],
  collapse:[[0,56],[.095,57],[.17,60],[.265,61],[.37,62],[.57,58],[.80,59]],
  ko:    [[0,56],[.09,57],[.22,60],[.39,61],[.59,62],[.80,63]],
  win:   [[0,0],[.1,76],[.32,77],[.51,78],[.74,79]]
};
const idle=[0,1,2,3,2,1];
const charging=[40,41,42,41];
const frameIn=(track,p)=>{
  let index=track.length-1;
  while(index>0 && p<track[index][0])index--;
  return track[index][1];
};

// Jingxue connects on the rising diagonal, then carries the kick overhead.
// Canglan turns the heel back through the lower diagonal before folding.
function highFrame(f,p){
  const at=kick.high;
  if(f.id===2 && p>=at-.05 && p<.67){
    const t=(p-at)/.21;
    return high(t<0?6:t<.27?7:t<.49?8:t<.7?9:t<.85?8:10);
  }
  if(f.id===1 && p>=.626 && p<.706)return high(p<.665?8:7);
  return frameIn(tracks.kick,p);
}

// All linked attacks reach their key pose on the same local beat.
function partFrame(f){
  const t=f.beat, pose=f.part.pose;
  const at=peak=>t<.44?t*peak/.44:peak+(t-.44)*(1-peak)/.56;
  const wide=t<.44?Math.floor(8*t/.44):t<.54?8:Math.min(15,9+Math.floor(7*(t-.54)/.46));
  const short=t<.44?Math.floor(4*t/.44):t<.56?4:Math.min(7,5+Math.floor(3*(t-.56)/.44));
  switch(pose){
    case 'snap': return high([0,1,3,4,5,6,6,7,7,7,6,5,4,13,14,15][wide]);
    case 'shin': return DIRECTION_START+[0,1,2,3,4,5,6,6,7,7,6,5,12,13,14,15][wide];
    case 'airQuick': return [118,119,72,73,74,75,120,121][short];
    case 'airPower': return frameIn(tracks.diving,at(.30));
    case 'sweep': return DIRECTION_START+wide;
    case 'low': return DIRECTION_START+16+short;
    case 'dart': return DIRECTION_START+24+short;
    case 'high': return highFrame(f,at(kick.high));
    case 'turn': return turn(wide);
    case 'flying': return air(wide);
    case 'jab': return frameIn(tracks.jab,at(.30));
    case 'upper': return frameIn(tracks.upper,at(.325));
    case 'slam': return frameIn(tracks.dive,at(.405));
    case 'palm': return frameIn(tracks.fire,t);
    default: throw Error('Unknown strike '+pose);
  }
}

export function frameFor(f){
  if(f.part)return partFrame(f);
  const p=Math.min(1,Math.max(0,f.p||0));
  switch(f.action){
    case 'idle': return idle[Math.floor(p*idle.length)%idle.length];
    case 'walk': {
      const step=Math.floor(p*8)%8;
      return 4+(f.vx<0?(8-step)%8:step);
    }
    case 'dash': return m(40+Math.min(7,Math.floor(p*8)));
    case 'guard': return f.keys?.down?53:f.guardLock>0?55:54;
    case 'parry': return p<.55?55:54;
    case 'crouch': return 52;
    case 'charge': return charging[Math.floor(p*4)%4];
    case 'light': {
      if(f.wasAir)return frameIn(tracks.diving,p);
      return frameIn(f.combo===3?tracks.upper:f.combo===2?tracks.cross:tracks.jab,p);
    }
    case 'heavy': return f.wasAir?frameIn(tracks.flying,p):f.vault?vaultFrame(f.id,p):highFrame(f,p);
    case 'special': {
      if(f.move==='spin')return p<kick.pivot?vaultFrame(f.id,p/opener):frameIn(tracks.spin,p);
      if(f.move!=='unique')return frameIn(tracks[f.move],p);
      const skill=f.id===0?tracks.rush:f.id===2?tracks.stomp:f.counter?tracks.catch:tracks.miss;
      return frameIn(skill,p);
    }
    case 'hit':
      if(f.reeling)return p<.27?56:p<.62?57:59;
      if(f.fallFromDive)return frameIn(tracks.collapse,p);
      if(f.y<508){
        if(f.slam)return 61;
        if(f.vy>60)return 60;
        return p<.2?56:57;
      }
      if(f.slam)return p<.41?62:p<.73?58:59;
      if(f.duration>.36&&p>.43&&p<.7)return 58;
      return frameIn(tracks.hit,p);
    default:return tracks[f.action]?frameIn(tracks[f.action],p):0;
  }
}
