// Simulation in world pixels and seconds. No canvas, DOM or system clock dependencies.
import {kick, opener, spinHits, chaseHits, boots, stepWeight, turnWeight, turnHeight, vaultHeight} from './kicks.js?v=3.4';
import {forms, directionalMove, arc, ease} from './forms.js?v=3.4';
export const MAX_HP = 200;
const FLOOR = 530, WALL = 78, WIDTH = 1280, G = 2210;
const clamp = (v, a, b) => Math.max(a, Math.min(v, b));
const approach = (v, goal, d) => v + clamp(goal - v, -d, d);
const direction = k => Number(!!k.right) - Number(!!k.left);
const kits = [
  // stride, action duration multiplier, strength, projectile speed, radius, hits, total damage
  { walk: 354, pace: 0.90, power: 0.94, wave: 780, radius: 24, pulses: 2, damage: 10, burst: 5 },
  { walk: 323, pace: 1.00, power: 1.00, wave: 670, radius: 35, pulses: 1, damage: 12, burst: 3 },
  { walk: 291, pace: 1.11, power: 1.13, wave: 547, radius: 44, pulses: 1, damage: 15, burst: 2 }
];
const moves = {
  jab:    { duration: .210, start: .32, damage: 5,  range: 150, push: 84,  stun: .289, power: 1 },
  cross:  { duration: .232, start: .32, damage: 6,  range: 164, push: 95,  stun: .31, power: 1 },
  finish: { duration: .345, start: .34, damage: 8,  range: 180, push: 363, stun: .58, power: 2 },
  heavy:  { duration: .425, start: kick.high, damage: 13, push: 497, stun: .365, power: 2 },
  vault:  { duration: .509, start: kick.vault, damage: 13, push: 451, stun: .55, power: 2 },
  rise:   { duration: .47, start: .38, damage: 15, range: 171, push: 369, stun: .62, power: 2 },
  spin:   { duration: .748, start: kick.first },
  chase:  { duration: .54, start: .22, range: 189 },
  dive:   { duration: .368, start: .42, damage: 14, range: 171, push: 340, stun: .39, power: 2 },
  fire:   { duration: .52, start: .38, power: 2 },
  super:  { duration: .77, start: .38, power: 3 }
};
const signatures = [
  { duration: .492, start: .28, range: 165 },
  { duration: .73, start: .64, range: 270 },
  { duration: .68, start: .50, range: 300 }
];
const attacks = ['light', 'heavy', 'special'];
const active = f => attacks.includes(f.action);
const grounded = f => f.y >= FLOOR && f.vy >= 0;
const opponentTop = f => f.y - (f.action==='crouch'||(f.part?.low&&f.beat>.24&&f.beat<.8) ? 116 : 200);
const inKickArc = (f,y) => y+22>=opponentTop(f) && y-29<=f.y-12;
const launcher = f => f.move === 'rise' || (f.move === 'light' && f.combo === 3 && !f.wasAir);
const canPursue = (f,b) => launcher(f) && f.confirmed && b.action === 'hit' && !grounded(b);

function fighter(id, i, hp, energy) {
  return {
    i, id, hp, energy, guard:100, guardDelay:0, x: i ? 870 : 410, y: FLOOR, face: i ? -1 : 1, vx: 0, vy: 0,
    action: 'idle', age: 0, duration: 1, p: 0, move: '', combo: 1, hits: 0,
    keys: {}, axis: 0, directions: [], tapTime: -1, tapDir: 0,
    blockUntil: -1, guardLock: 0, queue: [], hitTimer: 0, chainTime: 0, nextCombo: 1,
    count: 0, landed: false, confirmed: false, strike: null, invulnerable: 0, dashDir: 1, wasAir: false
  };
}

function pose(f, action, duration = 1) {
  // A scripted arc can rise much faster than a normal jump. On interruption,
  // release it with bounded momentum before applying knockback or gravity.
  if (f.vault || f.part) {
    f.vy = clamp(f.vy,-310,720);
    f.vx = clamp(f.vx,-490,490);
  }
  f.action = action;
  f.age = f.p = 0;
  f.duration = duration;
  f.move = '';
  f.vault = false;
  f.part = null;
  f.pursue = false;
  f.counter = false;
  f.slam = f.fallFromDive = false;
  f.reeling = false;
  f.confirmed = f.landed = false;
  f.strike = null;
}
function locomotion(f, action, duration) {
  if (f.action !== action) pose(f, action, duration);
  else if (f.p >= 1) f.age = f.p = 0;
}
function gain(f, amount) { f.energy = Math.min(100, f.energy + amount); }

export class Duel {
  constructor({ player = 0, cpu = 1, level = 1, practice = false, hp = MAX_HP, energy = 0, random = Math.random } = {}) {
    this.practice = practice;
    this.fighters = [
      fighter(player, 0, clamp(hp, 0, MAX_HP), practice ? 100 : clamp(energy, 0, 100)),
      fighter(cpu, 1, MAX_HP, practice ? 100 : 0)
    ];
    this.events = [];
    this.shots = [];
    this.time = 60;
    this.winner = -1;
    this.clock = 0;
    this.freeze = 0;
    this.ai = { level: clamp(level, 1, 3), wait: .46, keys: {}, random };
  }
  emit(type, f, power = 1, move = f.move || f.action, x = f.x, y = f.y - 110, bonus) {
    this.events.push({ type, i: f.i, x, y, power, move, bonus });
  }

  // The AI makes short commitments and uses the exact same controls as the player.
  think(dt, sparring = false) {
    if (this.practice && !sparring) return {};
    const ai = this.ai, level = Math.round(ai.level), rng = ai.random;
    const [player, b] = this.fighters;
    const lag = [0,.20,.14,.10][level], now = this.clock;
    // Observe only poses and objects already visible on screen. Store copies,
    // so the player's current inputs, queued moves and hitboxes stay private.
    if (!ai.frames) {
      ai.frames = [];
      ai.wait = lag + .04;
      ai.repeats = ai.upperCount = 0;
      ai.upperAt = ai.sweepAt = -Infinity;
      ai.nextWave = ai.nextBreather = ai.nextGuard = ai.nextSuper = ai.nextBurst = 0;
    }
    ai.frames.push({
      time: now, x: player.x, y: player.y, vx: player.vx, action: player.action,
      move: player.move, age: player.age, duration: player.duration, hits: player.hits,
      shots: this.shots.filter(s=>s.i===0).map(s=>({x:s.x,vx:s.vx,r:s.r}))
    });
    while (ai.frames.length>1 && ai.frames[1].time<=now-lag) ai.frames.shift();
    const a = ai.frames[0], elapsed = now-a.time;
    if (elapsed+1e-8<lag) return {};
    if (a.move && (a.move!==ai.lastPose || a.age<ai.lastAge)) {
      ai.repeats = ai.lastAttack===a.move && now-ai.lastSeen<1.7 ? Math.min(4,ai.repeats+1) : 0;
      if (a.move==='reap' || a.move==='spring') ai.sweepAt=now;
      if (a.move==='rise') {
        ai.upperCount = now-ai.upperAt<2.2 ? ai.upperCount+1 : 1;
        ai.upperAt = now;
      }
      ai.lastAttack = a.move;
      ai.lastSeen = now;
    }
    ai.lastPose = a.move;
    ai.lastAge = a.age;
    const spam = ai.repeats>=2 && now-ai.lastSeen<1.45;
    const expectsRise = now-ai.upperAt<1.8 && ai.upperCount>=2;
    const predicted = a.x + clamp(a.vx*elapsed,-64,64);
    const d = Math.abs(predicted-b.x);
    const forward = b.face===1?'right':'left', back = b.face===1?'left':'right';
    const act = (keys, delay = lag*.6) => {
      ai.wait = delay;
      ai.keys = {};
      // Hold movement, but tap each attack and jump only once.
      for (const dir of ['left','right','down']) if(keys[dir]) ai.keys[dir]=true;
      return keys;
    };
    const guard = time => act({[back]:true,down:true},time);
    const roll = (code,button) => {
      ai.sequence = [];
      for (const digit of code) {
        const dir = digit==='2'?'down':digit==='6'?forward:back;
        ai.sequence.push({[dir]:true},{[dir]:true});
      }
      ai.sequence.at(-1)[button]=true;
      return act({},lag);
    };
    const jump = () => act({up:true,[forward]:true},.22);
    if (b.action==='hit' || b.guardLock>0) {
      ai.sequence = null;
      ai.followed = false;
      const lock = b.guardLock || (b.duration-b.age);
      // Spend half a gauge when cornered or caught in a long string. Decide
      // once per opening rather than rerolling a chance on every frame.
      if (level>1 && d<230 && now>=ai.nextBurst && this.canEscape(b) &&
          (a.hits>=2 || (b.guardLock>0 && spam && a.move))) {
        ai.nextBurst = now+1.05;
        const danger = (spam ? .18 : 0)+(b.hp<55 ? .18 : 0)+(a.hits>=3 ? .16 : 0);
        if (rng() < (level===3 ? .37 : .17)+danger) {
          ai.nextBurst = now+4;
          return act({[back]:true,power:true},.18);
        }
      }
      if (lock>lag*.65) return act({},0);
      // Buffer a response near the end of stun. Multi-hit pressure beats
      // reckless reversals, while backing off can bait a missed uppercut.
      if (ai.wait>0) { ai.wait-=dt; return ai.keys; }
      if (now-ai.sweepAt<1.45 && d<320 && rng()<.25*level+.02) return guard(lock+.21);
      if (expectsRise && !grounded(b) && rng()<.43+.18*level) return guard(.24);
      if (a.move==='rise' && a.age+elapsed<a.duration*.66) return guard(.14);
      if (d<225 && (b.action==='parry' || rng() < .08*level + (spam ? .26 : 0))) {
        if (d<193 && (spam || rng()<.5)) return act({up:true,light:true},.14);
        return act(d<160?{light:true}:{[forward]:true,quick:true},.14);
      }
      return rng()<.38+.16*level ? guard(lock+.07) : act({},lock+.08);
    }
    if (ai.sequence?.length) return ai.sequence.shift();
    // On contact use the same normal-cancel and pursuit windows as the player.
    if (!b.confirmed) {
      ai.confirmAt = null;
      ai.followed = false;
    }
    if (active(b)) {
      if (!b.confirmed || b.wasAir || b.pursue) return act({},[0,.205,.105,.041][level]);
      ai.confirmAt ??= now + lag*.55;
      if (now<ai.confirmAt || ai.followed) return act({},[0,.16,.078,.033][level]);
      ai.followed = true;
      if (rng()<.13+.27*level) {
        if (launcher(b)) return act({heavy:true});
        if (b.action==='light') return act({light:true});
        if (b.move==='quick') return act({power:true});
        if (b.move==='heavy' && b.vault) return act({heavy:true});
      }
      return {};
    }
    ai.followed = false;
    ai.wait -= dt;
    if (ai.wait>0) return ai.keys;
    if (!grounded(b)) {
      if (b.vy>0 && expectsRise && d<244) return guard(.2);
      if (b.vy>-140 && d<242)
        return act(b.vy<220 && d>145 ? {down:true,power:true} : {heavy:true});
      return act({[forward]:true},.05);
    }
    if (b.action==='land' && expectsRise && d<240 && now>=ai.nextGuard) {
      ai.nextGuard=now+.42;
      return guard(.2);
    }
    if (a.action==='hit' && a.y>FLOOR-28 && a.duration>.32 && level<3 && now>=ai.nextBreather &&
        rng()<(level===1 ? .62 : .20)) {
      ai.nextBreather=now+1.4;
      return act({},level===1 ? .25 : .10);
    }
    const attack = active(a);
    const left = a.duration-a.age-elapsed;
    const recovering = attack && left<.18;
    const wave = ['fire','super','retreat','float'].includes(a.move);
    const threat = a.shots.find(s=>(b.x-s.x)*s.vx>0 &&
      Math.abs(b.x-s.x)-s.r < (elapsed+.38)*Math.abs(s.vx)+50);
    if (threat || (wave && !recovering && d<470)) {
      const eta = threat ? (Math.abs(b.x-threat.x)-threat.r-38)/Math.abs(threat.vx)-elapsed : .31;
      if (rng()<.4+.19*level+(spam ? .13 : 0)) {
        if (d>290 && eta>.14 && rng()<.23+.14*level) return jump();
        return guard(clamp(eta+.13,.1,.38));
      }
    }
    const opening = recovering || a.action==='hit' || a.action==='charge';
    if (spam && d<330 && ['reap','spring','sweep'].includes(a.move) && left>.21 &&
        rng()<.19*level+.09) return guard(Math.min(.33,left-.1));
    // Back + jab sends a retreating wave to keep a repeated launcher out.
    // At close range, block the rising strike and kick into the landing.
    if (a.move==='rise' && d<278 && left>.14 && rng()<.42+.17*level)
      return guard(clamp(left-.13,.115,.27));
    if (expectsRise && rng()<.12+.27*level) {
      if (d>215 && d<460 && now>=ai.nextWave) {
        ai.nextWave=now+1.04;
        return act({[back]:true,light:true});
      }
      if (d<239 && a.action==='walk' && now>=ai.nextGuard) {
        ai.nextGuard=now+.33;
        return guard(.24);
      }
      if (d<280 && (a.action==='fall' || recovering))
        return act({[forward]:true,quick:true});
    }
    const antiAir = a.move!=='rise' && a.y<FLOOR-50 && !opening && d<217;
    if (antiAir && rng()<.12+.19*level) return act({up:true,light:true});
    if (d<365 && attack && !wave && !recovering && now>=ai.nextGuard &&
        rng()<.12+.21*level+(spam ? .24 : 0)) {
      ai.nextGuard=now+.30;
      if (b.id===1 && d<245 && left>.38 && rng()<.27) return roll('26','heavy');
      return guard(clamp(left-.13,.105,.275));
    }
    if (b.energy>=100 && now>=ai.nextSuper && d<640 && a.y>380 &&
        rng()<(opening ? .63 : .1*level)) {
      ai.nextSuper=now+3;
      return roll('2626','power');
    }
    const n=rng();
    if (d>342) {
      if (d<525 && n<.12) return jump();
      if (now>=ai.nextWave && n<(b.id===0 ? .30 : .48)) {
        ai.nextWave=now+1.5;
        return roll('26','light');
      }
      return act({[forward]:true},clamp((d-292)/kits[b.id].walk,.06,.19));
    }
    if (!opening && n<[0,.39,.21,.065][level]) return act({},lag);
    // Feiling closes distance rapidly. Canglan draws out and counters attacks.
    // Jingxue controls the middle distance with sweeping kicks and stomps.
    if (d>236) {
      if (b.id===0 && n<.37) return roll('26','heavy');
      if (b.id===2 && d<290 && n<.3) return roll('26','heavy');
      if (b.id===1 && !opening && n<.2) return guard(.12);
      if (n<.44) return act({[forward]:true,down:true,quick:true});
      if (n<.69) return act({[forward]:true,power:true});
      if (n<.88) return act({[forward]:true,up:true,quick:true});
      return act({[forward]:true,down:true,heavy:true});
    }
    if (spam && d<190 && n<.14*level+.1) return act({up:true,light:true});
    if (!opening && b.id===1 && n<.24) return roll('26','heavy');
    if (a.action==='crouch' || n<.27) return act({down:true,power:true});
    if (d<163 && n<.65) return act({light:true});
    if (d<191 && n<.68) return act({quick:true});
    if (d<202 && n<.76) return act({up:true,light:true});
    if (n<.82) return act({[forward]:true,quick:true});
    if (n<.92) return act({heavy:true});
    return act({[forward]:true,heavy:true});
  }

  // Store direction changes relative to the current facing. A diagonal can
  // finish a quarter circle; resting the stick at center adds no accidental input.
  read(f, k) {
    const prev = f.keys, axis = direction(k), now = this.clock;
    const down = !!k.down && !k.up;
    const command = (move, ttl = .215) => {
      if (f.queue.length < 3) f.queue.push({ move, until: now + ttl });
    };
    const history = f.directions;
    while (history.length && now - history[0].t > .78) history.shift();
    // Preserve ordered changes inside a display frame, including a fast roll
    // during hit stop. A single diagonal is one sample, never a quarter circle.
    let lastAxis=f.axis, lastDown=!!prev.down && !prev.up;
    for(const state of k.motion?.length?k.motion:[k]){
      const sample=f.sample=(f.sample||0)+1;
      const record=d=>history.push({d,t:now,sample});
      const horizontal=direction(state), low=!!state.down && !state.up;
      if(low&&!lastDown){record(2);f.tapTime=-1;}
      if(horizontal&&horizontal!==lastAxis){
        record(horizontal===f.face?6:4);
        if(horizontal===-f.face)f.blockUntil=now+.105;
        if(!low&&!state.up&&horizontal===f.tapDir&&now-f.tapTime<.225){
          f.dashDir=horizontal;
          command('dash',.085);
          f.tapTime=-1;
        }else{
          f.tapTime=low?-1:now;
          f.tapDir=horizontal;
        }
      }
      if(lastDown&&!low&&horizontal&&horizontal===lastAxis&&history.at(-1)?.d===2)
        record(horizontal===f.face?6:4);
      lastAxis=horizontal;lastDown=low;
    }
    const pattern=history.map(v=>v.d).join('');
    const roll=code=>{
      if(!pattern.endsWith(code)||now-history.at(-code.length).t>(code.length===4?.78:.43))return false;
      for(let i=1;i<code.length;i++)if(history.at(-i).sample===history.at(-i-1).sample)return false;
      return true;
    };
    const x=axis*f.face, y=k.up?-1:down?1:0;
    const jumping=f.action==='jump'||f.action==='fall';
    const steer=grounded(f)||f.vault||(k.up&&jumping);
    const button=['light','quick','power','heavy'].findIndex(key=>k[key]&&!prev[key]);
    const punch=button===0||button===2;
    let move='';
    if(button!==-1){
      const chord=k.light&&k.quick&&(!prev.light||!prev.quick);
      const merge=chord && active(f) && f.age<=.075 && !f.landed && !f.count &&
        (f.action!=='special'||f.part||f.move==='rise');
      if(button===2 && x<0 && !y && this.canEscape(f)){
        f.queue.length=0;
        move='escape';
      }else if(merge){
        pose(f,grounded(f)?'idle':'jump');
        f.vx=0;
        move=x||y?directionalMove(x,y,2):'pair';
      }else if(!punch && launcher(f))move='heavy';
      else if(jumping && down && button===2)move='dive';
      else if(!steer)move=['light','airQuick','airPower','heavy'][button];
      else if(punch&&roll('2626'))move='super';
      else if(punch&&(roll('626')||roll('24')))move='rise';
      else if(roll('26'))move=punch?'fire':'unique';
      else if(!punch&&roll('24'))move='spin';
      else if(chord)move=x||y?directionalMove(x,y,2):'pair';
      else move=directionalMove(x,y,button);
    }
    if (move) {
      if (move === 'super' && f.energy < 100) this.emit('empty', f, 1, move);
      else {
        const finish = (move === 'heavy' || move === 'spin') && (launcher(f) ||
          (f.move === 'light' && f.combo + f.queue.filter(q => q.move === 'light').length >= 3));
        if (finish) {
          // A flurry of extra taps must not put another jab ahead of pursuit.
          const needed = launcher(f) ? 0 : 3 - f.combo;
          f.queue = f.queue.filter(q => q.move === 'light').slice(0,needed);
        } else if (move !== 'light') f.queue = f.queue.filter(item => item.move === 'jump');
        const chaining = move === 'light' && f.move === 'light' && f.queue.length;
        const linking = f.action==='heavy' && !f.wasAir && ['heavy','spin','rise','fire','super','unique'].includes(move);
        command(move, finish ? .49 : linking ? .44 : chaining ? .32 : undefined);
      }
      history.length = 0;
      f.tapTime = -1;
    } else if (k.up && !prev.up) command('jump', .113);
    f.axis = axis;
    f.keys = { ...k };
    f.queue = f.queue.filter(entry => entry.until >= now);
  }

  canEscape(f){
    const other=this.fighters[1-f.i];
    return grounded(f) && !f.invulnerable && f.energy>=50 && Math.abs(other.x-f.x)<255 &&
      (f.guardLock>0 || (f.action==='hit' && f.p<1 && other.hits>=2));
  }

  // A defensive burst buys space, never damage. Resolve before hit stun,
  // including inputs buffered during a freeze. Both sides pay the same cost.
  escape(f,b){
    const sign=Math.sign(b.x-f.x)||f.face;
    f.queue.length=b.queue.length=0;
    f.chainTime=b.chainTime=0;
    pose(f,'parry',.18);
    f.energy-=50;
    f.guardLock=.18;
    f.invulnerable=.25;
    f.vx=-sign*350;
    pose(b,'hit',.26);
    b.hits=b.guardLock=0;
    b.vx=sign*810;
    b.vy=grounded(b)?-187:Math.max(b.vy,0);
    this.freeze=.062;
    this.emit('guard',b,2,'parry',f.x+sign*48,f.y-114,'escape');
  }

  begin(f, move) {
    const kit = kits[f.id];
    if (move === 'jump') {
      pose(f, 'jump', .46);
      f.vy = -1000;
      f.vx = f.axis * kit.walk * 1.47;
      this.emit('jump', f, 1, move, f.x, f.y);
      return;
    }
    if (move === 'dash') {
      pose(f, 'dash', .203);
      f.vx = f.dashDir * kit.walk * .72;
      this.emit('dash', f, 1, move, f.x, f.y - 68);
      return;
    }
    if(grounded(f)&&move==='airQuick')move='quick';
    if(grounded(f)&&move==='airPower')move='power';
    const auto = move==='ascend';
    if(auto)move='rise';
    const air = !grounded(f);
    const combo = move === 'light' && f.chainTime > 0 ? f.nextCombo : 1;
    const vault = !air && (move==='heavy'||move==='spin');
    if (move==='high') move='heavy';
    const def = forms[move] || (move === 'unique' ? signatures[f.id] : move==='heavy' && vault ? moves.vault :
      moves[move === 'light' ? ['jab','cross','finish'][combo - 1] : move]);
    const followKick = f.move==='heavy' && !f.wasAir && f.confirmed && f.p<.92;
    pose(f, move === 'light' || move === 'heavy' ? move : 'special',
      def.duration * (move === 'unique' || move === 'chase' ? 1 : kit.pace));
    f.move = move;
    f.combo = combo;
    f.strike = def;
    f.count = 0;
    f.wasAir = air;
    f.vault = vault;
    f.pursue = auto;
    // A thumb often rolls to up just before the action button. Carry the
    // beginning of that jump into the uppercut instead of sailing over it.
    f.riseEntry = move==='rise' && air ? FLOOR-f.y : 0;
    if(def.parts){
      f.partIndex = -1;
      f.originHeight=FLOOR-f.y;
      this.advanceForm(f,this.fighters[1-f.i],0);
    }
    f.followKick = followKick;
    f.chainTime = 0;
    if (!air) f.vx = 0;
    if ((move === 'heavy' && !air) || move === 'spin') {
      const distance = (this.fighters[1-f.i].x-f.x)*f.face;
      const reach = vault ? boots[f.id].vaultX : boots[f.id].highX;
      f.footwork = clamp(distance-reach-12, -62, move==='spin' ? 108 : 82);
      f.turnTravel = 0;
      if (move==='spin' && followKick) {
        // A second tap after contact keeps the landing and skips the opener.
        f.count = 1;
        f.p = kick.pivot;
        f.age = f.p*f.duration;
      }
    }
    if (move === 'super') {
      f.energy = this.practice ? 100 : 0;
      f.invulnerable = f.duration * .44;
      this.freeze = Math.max(this.freeze, .05);
      this.emit('super', f, 3, move);
    } else if (['quick','power','airQuick','airPower'].includes(move)) {
      gain(f,1);
      this.emit('swing',f,move==='power'||move==='airPower'?2:1,move);
    } else if (f.action === 'special') {
      if (move === 'rise') f.invulnerable = auto ? 0 : .10;
      if (move === 'dive') {
        f.vy = Math.min(f.vy * .22, -85);
        f.vx = f.face * 368;
      }
      if (move === 'chase') this.emit('jump',f,1,move,f.x,f.y);
      gain(f, 3);
      this.emit('skill', f, 2, auto?'ascend':move);
    } else {
      gain(f, 1);
      this.emit(vault?'skill':'swing', f, def.power, move);
    }
  }

  // Linked moves use the same beat for the drawing, movement and contact.
  // Fix each step's length at wind-up so a dodging opponent can make it miss.
  advanceForm(f,b,dt){
    const parts=f.strike.parts;
    let index=0, age=f.p*f.strike.duration;
    while(index<parts.length-1 && age>=parts[index].time)age-=parts[index++].time;
    const part=parts[index], phase=Math.min(1,age/part.time);
    // Reach the authored contact drawing faster, and keep recovery explicit.
    // Travel, hit boxes, trails and the animation share this local clock.
    const t=part.pose==='palm'?phase:phase<.38?phase*.44/.38:.44+(phase-.38)*.56/.62;
    if(f.partIndex!==index){
      f.part=part;
      f.partIndex=index;
      f.spent=false;
      f.offset=0;
      const gap=(b.x-f.x)*f.face;
      f.travel=part.pose==='palm'?0:clamp(gap+part.retreat-part.reach-12,-54,part.travel);
      if(part.retreat)f.invulnerable=.104;
      if(index)this.emit('swing',f,2);
    }
    const offset=-part.retreat*ease(t/.215)+f.travel*ease((t-(part.retreat?.18:.05))/(part.retreat?.26:.39));
    if(f.move!=='airPower'&&f.move!=='airQuick')f.vx=dt?f.face*(offset-f.offset)/dt:0;
    f.offset=offset;
    f.beat=t;
    const flight=clamp((t-.17)/.62,0,1);
    f.altitude=part.peak*arc(flight)+(index===0?f.originHeight*(1-ease(t/.44)):0);
  }

  formStrike(f,b){
    const part=f.part;
    if(part.pose==='palm')return this.launch(f);
    if(f.spent||f.beat<.44||f.beat>.56)return;
    const dx=(b.x-f.x)*f.face,y=f.y-part.height;
    if(dx<0||dx>part.reach+43||!inKickArc(b,y))return;
    f.spent=true;
    const end=f.partIndex===f.strike.parts.length-1;
    const floorHit=part.pose==='sweep'||part.pose==='slam';
    // A normal kick must recover later than its own hit stun. Leave enough
    // time to link a different, heavier follow-up on a confirmed hit.
    const lightStun=Math.min(.205,part.time*kits[f.id].pace-.02);
    const stun=!end ? .52 : floorHit ? .43 : part.damage<8 ? lightStun : .285;
    const power=end&&part.damage>=8?2:1;
    this.contact(f,b,f.move,Math.round(part.damage*kits[f.id].power),power,
      end?(floorHit?318:power===2?462:185):123,stun,
      clamp(y,opponentTop(b)+8,b.y-12),f.face);
  }

  control(f, other, dt) {
    const kit = kits[f.id], floor = grounded(f);
    if(f.queue[0]?.move==='escape'){
      f.queue.shift();
      if(this.canEscape(f))return this.escape(f,other);
    }
    f.guardDelay=Math.max(0,f.guardDelay-dt);
    if(!f.guardDelay)f.guard=Math.min(100,f.guard+dt*24);
    f.age += dt;
    f.p = Math.min(1, f.age / f.duration);
    f.guardLock = Math.max(0, f.guardLock - dt);
    f.invulnerable = Math.max(0, f.invulnerable - dt);
    f.chainTime -= dt;
    f.hitTimer -= dt;
    if (f.hitTimer <= 0) f.hits = 0;
    if (f.action === 'hit' && f.p < 1) {
      f.vx = approach(f.vx, 0, dt * (floor ? 1440 : 526));
      return;
    }
    if (f.guardLock > 0) {
      f.vx = approach(f.vx, 0, dt * 1240);
      return;
    }
    if (f.action === 'dash' && f.p < 1 && (f.p < .32 || !f.queue.length)) {
      f.vx = f.dashDir * kit.walk * (.5 + 3.36 * Math.sin(f.p * Math.PI));
      return;
    }
    // Tap down + kick to sweep. Keep it held through the crouch to charge.
    if(f.move==='sweep' && f.age>=.133 && !f.spent && f.keys.heavy && f.keys.down && !f.axis && f.p<.44){
      pose(f,'idle');
      f.vx=0;
    }
    if (active(f) && f.p < 1) {
      if (f.move==='heavy' && !f.wasAir && f.confirmed && f.p<.92 && f.queue[0]?.move==='heavy')
        f.queue[0].move='spin';
      const pending = f.queue[0]?.move;
      if (canPursue(f,other) && (f.pursue||['heavy','spin'].includes(pending)) && f.p >= .49) {
        f.queue.shift();
        this.begin(f,'chase');
        return;
      }
      const cancel = f.landed && (
        (f.action === 'light' && f.p >= .50 && (f.combo < 3 || pending === 'super')) ||
        (f.action === 'heavy' && f.p >= .54 && ['rise','fire','super','unique','spin'].includes(pending)) ||
        ((f.move==='quick'||f.move==='stepKick') && f.p>=.46 && ['power','heavy','spin','unique','rise','fire'].includes(pending)) ||
        (f.move==='power' && f.p>=.56 && ['unique','rise','fire'].includes(pending)) ||
        (f.action === 'special' && f.p >= .58 && pending === 'super')
      );
      if (!cancel || !pending || (!floor && !['light','heavy'].includes(pending))) {
        if (f.part) {
          this.advanceForm(f,other,dt);
        } else if (f.move === 'chase') {
          // Pursue along the target's arc, easing into striking distance. Keep
          // momentum between hits and release both actors on the final slam.
          if (f.count < 3 && other.action === 'hit') {
            const gap = (other.x - f.x) * f.face - 111;
            f.vx = f.face * clamp(other.vx * f.face + gap * 14, 0, 990);
            f.vy = clamp(other.vy + (other.y - f.y - 18) * 17, -1390, 470);
          } else {
            f.vx = approach(f.vx, 0, 1550 * dt);
            f.vy = approach(f.vy, 841, 2700 * dt);
          }
        } else if (f.move === 'spin' || (f.move === 'heavy' && !f.wasAir)) {
          const spin = f.move === 'spin', prev = f.p-dt/f.duration;
          const scale = spin ? opener : 1;
          const step = stepWeight(f.p/scale,f.vault) - stepWeight(prev/scale,f.vault);
          if (f.vault && prev < kick.takeoff*scale && f.p >= kick.takeoff*scale) {
            this.emit('jump',f,1,f.move,f.x,FLOOR);
            this.emit('swing',f,2,f.move);
          }
          if (spin && prev <= kick.pivot+1e-8 && f.p > kick.pivot) {
            const gap = (other.x-f.x)*f.face;
            const drift = clamp(other.vx*f.face*(f.followKick?.157:.085), 0, 70);
            f.turnTravel = clamp(gap + drift - boots[f.id].turnX - 8, 0, 125);
          }
          const pivot = spin ? turnWeight(f.p)-turnWeight(prev) : 0;
          f.vx = f.face*(f.footwork*step + f.turnTravel*pivot)/dt;
          if (spin && prev < kick.lift && f.p >= kick.lift) {
            this.emit('jump',f,1,'spin',f.x,FLOOR);
            this.emit('swing',f,2,'spin');
          }
        } else if (f.move === 'dive') {
          if (f.p > .22 && !floor) f.vy = Math.min(1010, f.vy + dt * 4300);
          if (floor) f.vx = approach(f.vx,0,dt*2540);
        } else if (!f.wasAir && floor) {
          const advancing = f.p < f.strike.start;
          f.vx = advancing ? f.face * ({ light: 318, rise: 280 }[f.move] || 0) : 0;
          if (advancing && f.followKick && f.move==='rise' && (other.x-f.x)*f.face>142)
            f.vx=f.face*735;
          if (f.move === 'unique' && f.id === 0 && Math.abs(other.x - f.x) > 108)
            f.vx = f.face * (advancing ? 1290 : f.p < .62 ? 258 : 0);
        }
        return;
      }
    }
    if (Math.abs(other.x - f.x) > 1) f.face = Math.sign(other.x - f.x);
    while (f.queue.length) {
      const cmd = f.queue[0].move;
      const jumpInput=(f.action==='jump'||f.action==='fall')&&
        (forms[cmd]||cmd==='rise'||cmd==='ascend');
      if (!floor && !jumpInput && !['light','heavy','dive'].includes(cmd)) break;
      if (!floor && cmd==='heavy' && f.vy>0) {
        // If we would touch down before extension, buffer a grounded kick.
        // Include the current step and leave two frames for the foot to extend.
        const windup = moves.heavy.duration*kit.pace*kick.high;
        const t = (Math.ceil(windup/dt)+3)*dt;
        if (f.y+f.vy*t+G*t*(t+dt)/2>=FLOOR) {
          f.queue[0].until = Math.max(f.queue[0].until,this.clock+t);
          break;
        }
      }
      if (['fire','retreat','float'].includes(cmd) && this.shots.some(s => s.i === f.i && !s.super)) break;
      f.queue.shift();
      if (cmd === 'dive' && floor) continue;
      if (cmd === 'super' && f.energy < 100) continue;
      this.begin(f, cmd);
      return;
    }
    if (!floor) {
      f.vx = approach(f.vx, f.axis * kit.walk * 1.47, dt * (f.axis ? 1270 : 518));
      const up = f.vy < 0;
      locomotion(f, up ? 'jump' : 'fall', .47);
      // An aerial attack can finish at any point on the arc.
      f.p = clamp(up ? 1 + f.vy / 1000 : f.vy / 1000, 0, 1);
    } else if (f.keys.down && f.keys.heavy) {
      if (f.action !== 'charge') this.emit('charge', f, 1, 'charge');
      locomotion(f, 'charge', .62);
      f.vx = 0;
      gain(f, dt * 37);
    } else if (f.axis === -f.face && (Math.abs(other.x - f.x) < 246 ||
      this.shots.some(s => s.i !== f.i && Math.abs(s.x - f.x) < 234))) {
      locomotion(f, 'guard', .73);
      f.vx = f.keys.down ? 0 : f.axis * kit.walk * .39;
    } else if (f.keys.down) {
      locomotion(f, 'crouch', .76);
      f.vx = 0;
    } else if (f.action === 'land' && f.p < 1 && !f.axis) {
      f.vx = approach(f.vx, 0, dt * 6820);
    } else {
      f.vx = approach(f.vx, f.axis * kit.walk * (f.axis === f.face ? 1 : .8), dt * 5700);
      locomotion(f, f.axis ? 'walk' : 'idle', f.axis ? .39 * kit.pace : 1.1);
    }
  }

  physics(f, dt) {
    f.x = clamp(f.x + dt * f.vx, WALL, WIDTH - WALL);
    if(f.move==='airQuick'||f.move==='airPower'){
      f.vy+=G*dt;
      f.y+=f.vy*dt;
      if(f.y>=FLOOR){
        f.y=FLOOR;f.vy=0;
        pose(f,'land',.10);
        this.emit('land', f, 1, 'land', f.x, FLOOR);
      }
    }else if(f.move==='rise'&&f.riseEntry&&!f.count){
      const t=ease(f.p/.38);
      f.y=FLOOR-(f.riseEntry+(64-f.riseEntry)*t);
      f.vy=0;
    }else if(f.part){
      const y=FLOOR-f.altitude;
      if(f.y===FLOOR&&y<FLOOR)this.emit('jump',f,1,f.move,f.x,FLOOR);
      if(f.y<FLOOR&&y===FLOOR)this.emit('land',f,1,f.move,f.x,FLOOR);
      f.vy=y===FLOOR?0:(y-f.y)/dt;
      f.y=y;
    }else if (f.vault) {
      const spin = f.move==='spin';
      const y = FLOOR-(spin && f.p>=kick.pivot ? turnHeight(f.p) : vaultHeight(f.id,f.p/(spin?opener:1)));
      if (f.y<FLOOR && y===FLOOR) this.emit('land',f,1,f.move,f.x,FLOOR);
      f.vy = y===FLOOR ? 0 : (y-f.y)/dt;
      f.y = y;
    } else if (!grounded(f)) {
      f.vy += G * dt;
      f.y += dt * f.vy;
      if (f.y >= FLOOR) {
        f.y = FLOOR;
        f.vy = 0;
        if (f.action === 'fall' || f.action === 'jump' || (f.wasAir && f.move==='heavy'))
          pose(f, 'land', .10);
        if (f.action === 'hit' && f.slam) this.emit('stomp',f,2,'slam',f.x,FLOOR);
        this.emit('land', f, 1, 'land', f.x, FLOOR);
      }
    }
  }
  separate() {
    let [l, r] = this.fighters;
    if (l.x > r.x) [l, r] = [r, l];
    const overlap = 84 - (r.x - l.x);
    if (overlap <= 0 || Math.abs(l.y - r.y) > 129) return;
    l.x = clamp(l.x - overlap * .5, WALL, WIDTH - WALL - 84);
    r.x = Math.min(WIDTH - WALL, l.x + 84);
  }
  launch(f) {
    const kit = kits[f.id], ult = f.move === 'super';
    const total = ult ? kit.burst : kit.pulses;
    if (f.count >= total || f.age < f.duration * .38 + f.count * (.32 / total)) return;
    const speed = ult ? 1025 : kit.wave;
    const damage = ult ? 34 : kit.damage;
    const part = Math.floor(damage / total);
    const n = f.count++;
    this.shots.push({
      id: f.id, i: f.i, x: f.x + 103 * f.face,
      y: f.y - (ult ? 135 : n ? 112 : 134),
      vx: f.face * speed, super: ult, r: kit.radius + (ult ? 27 : 0),
      damage: part + (n < damage % total ? 1 : 0),
      last: n === total - 1, move: f.move
    });
  }
  signature(f, b) {
    const dx = (b.x - f.x) * f.face;
    if (f.id === 0) {
      // Three discrete windows, so a late entry can still connect on the last palm.
      if (f.count >= 3 || f.p < .28 + .17 * f.count) return;
      const finish = ++f.count === 3;
      if (dx < 0 || dx > f.strike.range || b.y < FLOOR - 132) return;
      this.contact(f, b, 'unique', finish ? 8 : 5, finish ? 2 : 1,
        finish ? 431 : 75, finish ? .345 : .192, f.y - [130,159,104][f.count - 1], f.face);
    } else if (f.id === 1) {
      if (!f.counter || f.count || dx < 0 || dx > f.strike.range) return;
      f.count = 1;
      this.contact(f, b, 'unique', 20, 2, 560, .39, b.y - 110, f.face);
    } else if (!f.count) {
      f.count = 1;
      this.emit('stomp', f, 2, 'unique', f.x, FLOOR);
      if (grounded(b) && dx >= 0 && dx <= f.strike.range)
        this.contact(f, b, 'unique', 17, 2, 460, .35, FLOOR - 28, Math.sign(b.x - f.x));
    }
  }
  series(f, b) {
    const chase = f.move === 'chase';
    const windows = chase ? chaseHits : spinHits;
    const index = f.count;
    if (index >= windows.length || f.p < windows[index]) return;
    if (f.p > windows[index] + (chase?.095:.075)) { f.count++; return; }
    const dx = (b.x - f.x) * f.face;
    const reach = chase ? f.strike.range : (index?boots[f.id].turnX:boots[f.id].vaultX)+48;
    const bootY = f.y - (index ? boots[f.id].turn : boots[f.id].vault);
    const misses = chase ? Math.abs(b.y-f.y)>135 : !inKickArc(b,bootY);
    if (dx < -10 || dx > reach || misses) return;
    const end = ++f.count === windows.length;
    const damage = Math.round((chase ? (end ? 9 : 4) : (end ? 10 : 6)) * kits[f.id].power);
    const y = chase ? b.y - [118,boots[f.id].flying+18,97][index] :
      clamp(bootY,opponentTop(b)+9,b.y-32);
    this.contact(f, b, f.move, damage, end ? 2 : 1,
      end ? (chase ? 349 : 517) : (chase ? 265 : 380), end ? .41 : chase ? .32 : .50, y, f.face);
  }
  strike(f, b) {
    if (!active(f)) return;
    const def = f.strike;
    if (f.p < def.start) return;
    if(f.part)return this.formStrike(f,b);
    if (f.move === 'chase' || f.move === 'spin') return this.series(f,b);
    if (f.move === 'unique') return this.signature(f, b);
    if (f.move === 'fire' || f.move === 'super') {
      this.launch(f);
      return;
    }
    const rise = f.move === 'rise';
    if (rise && !f.count) { f.count = 1; f.vy = -484; f.vx = f.face * 205; }
    if (f.landed || f.p > def.start + (rise ? .32 : f.vault ? .115 : .21)) return;
    const dx = (b.x - f.x) * f.face;
    const reach = f.move==='heavy' ? (f.wasAir?boots[f.id].airX:f.vault?boots[f.id].vaultX:boots[f.id].highX)+48 :
      def.range + (f.id === 2 ? 9 : 0);
    const guardReach = f.move==='heavy' && b.action==='guard' ? 12 : 0;
    if (dx < -15 || dx > reach + guardReach) return;
    const y = f.y - (f.move === 'heavy' ? boots[f.id][f.wasAir?'flying':f.vault?'vault':'high'] :
      f.move === 'dive' ? 32 : f.wasAir ? 62 : f.move==='light' ? [0,159,150,170][f.combo] : 120);
    const top = opponentTop(b);
    if (rise ? y+50<top || y-137>b.y-12 : !inKickArc(b,y)) return;
    const impact = clamp(y, top + 9, b.y - 32);
    const damage = Math.round(def.damage * kits[f.id].power);
    this.contact(f, b, f.move, damage, def.power, def.push, def.stun, impact, f.face);
  }
  projectiles(dt) {
    for (const s of this.shots) s.x += dt * s.vx;
    for (let i = 0; i < this.shots.length; i++) {
      const s = this.shots[i];
      if (s.dead) continue;
      const f = this.fighters[s.i], target = this.fighters[1 - s.i];
      for (let j = i + 1; j < this.shots.length; j++) {
        const t = this.shots[j];
        if (t.dead || t.i === s.i || Math.hypot(t.x - s.x, t.y - s.y) > s.r + t.r) continue;
        s.dead = !s.super || t.super;
        t.dead = !t.super || s.super;
        this.emit('guard', f, 2, 'clash', (s.x + t.x) / 2, (s.y + t.y) / 2);
        if (s.dead) break;
      }
      if (s.dead) continue;
      if (Math.abs(s.x - target.x) > 37 + s.r || s.y - s.r > target.y - 7 ||
          s.y + s.r < target.y - (target.action === 'crouch' ? 116 : 200)) continue;
      s.dead = this.contact(f, target, s.move, s.damage, s.super ? 3 : 2,
        s.last ? (s.super ? 678 : 330) : 70, s.last ? .34 : .264, s.y, Math.sign(s.vx));
    }
    this.shots = this.shots.filter(s => !s.dead && s.x > -90 && s.x < WIDTH + 90);
  }
  contact(f, b, move, damage, power, push, stun, y, sign) {
    if (b.invulnerable > 0) return false;
    const part=f.move===move?f.part:null;
    const kicking = part?.leg||move==='heavy'||move==='spin'||(move==='chase'&&f.count===2);
    const x = b.x - sign * (kicking ? 10 : 32);
    const melee = (part&&part.pose!=='palm')||['light','heavy','rise','spin','dive','chase'].includes(move) || (move === 'unique' && f.id === 0);
    if (melee && b.id === 1 && b.move === 'unique' && b.p >= .08 && b.p <= .52) {
      b.counter = true;
      b.p = .56;
      b.age = b.p * b.duration;
      b.face = -sign;
      gain(b, 8);
      pose(f, 'hit', .24);
      f.vx = 0;
      f.chainTime = 0;
      f.queue.length = 0;
      this.freeze = .05;
      this.emit('guard', f, 2, 'parry', x, y);
      return true;
    }
    const guarded = grounded(b) && (b.guardLock > 0 || (b.axis === -b.face &&
      ['idle', 'walk', 'guard', 'parry', 'crouch'].includes(b.action)));
    if (f.move === move) f.landed = true;
    if (move === 'light') {
      f.nextCombo = f.combo % 3 + 1;
      f.chainTime = .4;
    }
    // Well-timed guards restore posture. Holding back indefinitely breaks
    // against sustained pressure, even at full health.
    const parry=guarded && this.clock<=b.blockUntil;
    if(guarded){
      const cost=power===3?19:power===2?33:16;
      b.guard=parry?Math.min(100,b.guard+24):Math.max(0,b.guard-cost);
      b.guardDelay=1.4;
    }
    const broken=guarded && b.guard===0;
    if (guarded && !broken) {
      pose(b, parry ? 'parry' : 'guard', parry ? .112 : .169);
      b.guardLock = b.duration;
      b.vx = sign * (parry ? 48 : 192);
      if (!parry && ['fire', 'rise', 'super'].includes(move)) b.hp = Math.max(1, b.hp - Math.ceil(damage * .12));
      gain(b, parry ? 15 : 7);
      if (power < 3) gain(f, 3);
      if (parry && f.move === move && melee) {
        pose(f, 'hit', .277);
        f.vx = -sign * 257;
        f.chainTime = 0;
      }
      this.freeze = Math.max(this.freeze, parry ? .05 : .022);
      this.emit('guard', f, power, parry ? 'parry' : move, x, y);
      return true;
    }
    const clash=melee && active(b) && !b.landed;
    const bonus=broken?'break':clash?(b.p<.45?'counter':'punish'):undefined;
    if(broken){
      b.guard=60;
      stun=Math.max(stun,.47);
    }
    if (f.move === move) f.confirmed = true;
    const chain = b.action === 'hit' && b.p < 1;
    f.hits = chain ? f.hits + 1 : 1;
    f.hitTimer = .83;
    b.hits = 0;
    b.chainTime = 0;
    b.guardLock = 0;
    const rate=move==='super'?1:Math.max(.42,1-.08*(f.hits-1));
    const scaled=Math.max(1,Math.round(damage*rate*(bonus?1.2:1)));
    b.hp = Math.max(this.practice ? 1 : 0, b.hp - scaled);
    gain(b, 4 + scaled * .78);
    if (power < 3) gain(f, move === 'fire' ? 5 : 8);
    pose(b, 'hit', stun);
    b.reeling = (part&&f.partIndex<f.strike.parts.length-1) || (move==='spin' && f.count===1) || (move==='heavy' && f.vault);
    b.face = -sign;
    b.vx = sign * push;
    b.queue.length = 0;
    b.fallFromDive = grounded(b)&&(move==='dive'||(part&&!b.reeling&&['sweep','slam'].includes(part.pose)));
    b.slam = (move === 'chase' && f.count === 3) || (move === 'dive' && !b.fallFromDive);
    if (b.slam && !grounded(b)) b.vy = 1030;
    else if (move === 'chase') b.vy = f.count === 1 ? -211 : -125;
    else if (f.move === move && launcher(f)) {
      const clearance = Math.max(0, b.y - 332);
      b.vy = -Math.min(move === 'rise' ? 899 : 835, Math.sqrt(2 * G * clearance));
    }
    else if (push > 400) b.vy = -237;
    else if (!grounded(b)) b.vy = Math.min(b.vy, -92);
    // The final blow of a long string forces a reset. Don't interrupt a
    // scripted sequence halfway through or let a corner trap become infinite.
    if(f.hits>=6 && !b.reeling && move!=='super' && !launcher(f)){
      b.invulnerable=Math.max(b.invulnerable,stun+.095);
      b.vx=sign*Math.max(485,push);
    }
    const lightImpact=power===1 || (power===3 && push<200);
    const stop=bonus ? .067 : lightImpact ? .016 : (power===3 || b.slam) ? .061 : .048;
    this.freeze=Math.max(this.freeze,stop);
    this.emit('hit',f,power,move,x,y,bonus);
    return true;
  }

  step(dt, input = {}) {
    if (!(dt > 0)) return;
    dt = Math.min(.05, dt);
    if (this.winner !== -1) {
      for (const f of this.fighters) {
        f.age += dt;
        f.p = Math.min(1, f.age / f.duration);
        f.vx = approach(f.vx, 0, 1220 * dt);
        this.physics(f, dt);
      }
      return;
    }
    const [a, b] = this.fighters;
    this.read(a, input);
    if (this.freeze > 0) {
      this.freeze = Math.max(0, this.freeze - dt);
      return;
    }
    this.clock += dt;
    if (!this.practice) this.time = Math.max(0, this.time - dt);
    this.read(b, this.think(dt));
    this.control(a, b, dt);
    this.control(b, a, dt);
    this.physics(a, dt);
    this.physics(b, dt);
    this.separate();
    // Alternate priority after a clash so neither side wins every trade.
    const first=this.priority??0;
    const attacksTogether=active(a)&&active(b);
    this.strike(this.fighters[first],this.fighters[1-first]);
    this.strike(this.fighters[1-first],this.fighters[first]);
    if(attacksTogether && this.freeze>0)this.priority=1-first;
    this.projectiles(dt);
    if (this.practice) {
      a.energy = b.energy = 100;
      if (a.hitTimer < -.58) b.hp = MAX_HP;
      if (b.hitTimer < -.58) a.hp = MAX_HP;
      return;
    }
    if (a.hp > 0 && b.hp > 0 && this.time > 1e-7) return;
    if (this.time < 1e-7) this.time = 0;
    this.winner = a.hp >= b.hp ? 0 : 1;
    this.shots.length = 0;
    const win = this.fighters[this.winner], lose = this.fighters[1 - this.winner];
    pose(win, 'win', .68);
    pose(lose, 'ko', .57);
    win.vx = 0;
    lose.vx = -lose.face * 261;
    this.emit('ko', win, 3, this.time === 0 ? 'time' : 'ko', lose.x, lose.y - 98);
  }
}
