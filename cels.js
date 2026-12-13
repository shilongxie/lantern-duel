// Each exposure points to a complete painting. Repeating a cel holds a pose.
// Attack tracks follow the simulation clock, including hit stop and cancels.
const tracks = {
  jab:      [[0,16],[.14,17],[.30,18],[.52,17],[.73,19],[.92,0]],
  cross:    [[0,20],[.14,21],[.30,22],[.51,21],[.73,23],[.93,0]],
  upper:    [[0,24],[.16,25],[.31,26],[.57,25],[.74,27],[.90,0]],
  kick:     [[0,16],[.09,28],[.23,29],[.41,30],[.59,29],[.71,31],[.87,19],[.97,0]],
  flying:   [[0,72],[.2,73],[.41,74],[.61,75],[.79,72],[.93,51]],
  diving:   [[0,80],[.14,81],[.30,82],[.54,81],[.73,83],[.95,51]],
  fire:     [[0,32],[.19,33],[.35,34],[.58,35],[.78,33],[.93,0]],
  rise:     [[0,36],[.20,37],[.36,38],[.55,39],[.78,50],[.94,51]],
  super:    [[0,40],[.085,41],[.16,42],[.24,43],[.30,44],[.35,45],[.38,46],
             [.716,47],[.83,35],[.94,0]],
  rush:     [[0,64],[.235,65],[.362,66],[.43,67],[.535,68],[.60,69],[.76,70],[.89,71]],
  catch:    [[0,64],[.08,65],[.24,66],[.42,65],[.55,67],[.58,68],[.61,69],[.64,70],[.86,71]],
  miss:     [[0,64],[.08,65],[.25,66],[.43,65],[.58,64],[.91,0]],
  stomp:    [[0,64],[.104,65],[.21,66],[.33,67],[.42,68],[.495,69],[.73,70],[.9,71]],
  jump:     [[0,48],[.085,49],[.44,50]],
  fall:     [[0,50],[.35,51],[.83,48]],
  hit:      [[0,56],[.24,57],[.57,59],[.88,0]],
  ko:       [[0,56],[.09,57],[.22,60],[.39,61],[.59,62],[.80,63]],
  win:      [[0,0],[.1,76],[.32,77],[.51,78],[.74,79]],
};
const idle=[0,1,2,3,2,1];
const charging=[40,41,42,41];
const frameIn = (track,p) => {
  let index=track.length-1;
  while(index>0 && p<track[index][0])index--;
  return track[index][1];
};

export function frameFor(f){
  const p=Math.min(1,Math.max(0,f.p||0));
  switch(f.action){
    case 'idle': return idle[Math.floor(p*idle.length)%idle.length];
    case 'walk': {
      const step=Math.floor(p*8)%8;
      return 4+(f.vx<0?(8-step)%8:step);
    }
    case 'dash': return 12+Math.min(3,Math.floor(p*6.5));
    case 'guard': return f.keys?.down?53:f.guardLock>0?55:54;
    case 'parry': return p<.55?55:54;
    case 'crouch': return 52;
    case 'charge': return charging[Math.floor(p*4)%4];
    case 'light': {
      if(f.wasAir)return frameIn(tracks.diving,p);
      return frameIn(f.combo===3?tracks.upper:f.combo===2?tracks.cross:tracks.jab,p);
    }
    case 'heavy': return frameIn(f.wasAir?tracks.flying:tracks.kick,p);
    case 'special': {
      if(f.move!=='unique')return frameIn(tracks[f.move]||tracks.fire,p);
      const skill=f.id===0?tracks.rush:f.id===2?tracks.stomp:f.counter?tracks.catch:tracks.miss;
      return frameIn(skill,p);
    }
    case 'hit': if(f.vy>60&&f.y<493)return 60;
      if(f.duration>.36&&p>.43&&p<.7)return 58;
      return frameIn(tracks.hit,p);
    default:return tracks[f.action]?frameIn(tracks[f.action],p):0;
  }
}
