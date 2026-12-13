// Simulation in world pixels and seconds. No canvas, DOM or system clock dependencies.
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
  jab:    { duration: .265, start: .32, damage: 5,  range: 150, push: 84,  stun: .244, power: 1 },
  cross:  { duration: .285, start: .32, damage: 6,  range: 164, push: 95,  stun: .278, power: 1 },
  finish: { duration: .385, start: .32, damage: 8,  range: 180, push: 430, stun: .345, power: 2 },
  heavy:  { duration: .478, start: .46, damage: 13, range: 201, push: 497, stun: .365, power: 2 },
  rise:   { duration: .555, start: .38, damage: 15, range: 171, push: 396, stun: .475, power: 2 },
  fire:   { duration: .614, start: .38, power: 2 },
  super:  { duration: .865, start: .38, power: 3 }
};
const signatures = [
  { duration: .58, start: .28, range: 165 },
  { duration: .73, start: .64, range: 270 },
  { duration: .83, start: .50, range: 300 }
];
const attacks = ['light', 'heavy', 'special'];
const active = f => attacks.includes(f.action);
const grounded = f => f.y >= FLOOR && f.vy >= 0;

function fighter(id, i, hp, energy) {
  return {
    i, id, hp, energy, x: i ? 870 : 410, y: FLOOR, face: i ? -1 : 1, vx: 0, vy: 0,
    action: 'idle', age: 0, duration: 1, p: 0, move: '', combo: 1, hits: 0,
    keys: {}, axis: 0, directions: [], tapTime: -1, tapDir: 0,
    blockUntil: -1, guardLock: 0, queue: [], hitTimer: 0, chainTime: 0, nextCombo: 1,
    count: 0, landed: false, strike: null, invulnerable: 0, dashDir: 1, wasAir: false
  };
}

function pose(f, action, duration = 1) {
  f.action = action;
  f.age = f.p = 0;
  f.duration = duration;
  f.move = '';
  f.counter = false;
  f.landed = false;
  f.strike = null;
}
function locomotion(f, action, duration) {
  if (f.action !== action) pose(f, action, duration);
  else if (f.p >= 1) f.age = f.p = 0;
}
function gain(f, amount) { f.energy = Math.min(100, f.energy + amount); }

export class Duel {
  constructor({ player = 0, cpu = 1, level = 1, practice = false, hp = 100, energy = 0, random = Math.random } = {}) {
    this.practice = practice;
    this.fighters = [
      fighter(player, 0, clamp(hp, 0, 100), practice ? 100 : clamp(energy, 0, 100)),
      fighter(cpu, 1, 100, practice ? 100 : 0)
    ];
    this.events = [];
    this.shots = [];
    this.time = 60;
    this.winner = -1;
    this.clock = 0;
    this.freeze = 0;
    this.ai = { level: clamp(level, 1, 3), wait: .46, keys: {}, random };
  }
  emit(type, f, power = 1, move = f.move || f.action, x = f.x, y = f.y - 110) {
    this.events.push({ type, i: f.i, x, y, power, move });
  }

  // The AI makes short commitments and uses the exact same controls as the player.
  think(dt) {
    if (this.practice) return {};
    const ai = this.ai, level = ai.level, rng = ai.random;
    const [a, b] = this.fighters;
    ai.wait -= dt;
    if (ai.wait > 0) {
      const { left, right, down } = ai.keys;
      return { left, right, down };
    }
    const d = Math.abs(a.x - b.x), forward = a.x < b.x ? 'left' : 'right';
    const back = forward === 'left' ? 'right' : 'left';
    const act = (keys, delay = 0) => {
      ai.wait = delay || (.355 - level * .068) * (.8 + rng() * .56);
      return ai.keys = keys;
    };
    if (b.action === 'hit' || b.action === 'parry') return act({}, .09);
    if (!grounded(b) && !active(b)) {
      if (b.vy > 0 && d < 201) return act({ heavy: true, [forward]: true }, .21);
      return act({ [forward]: true }, .10);
    }
    if (b.energy >= 100 && rng() < .18 * level) return act({ super: true });
    const threat = this.shots.find(s => s.i === 0 && Math.abs(s.x - b.x) < 526 && (b.x - s.x) * s.vx > 0);
    if (threat && rng() < .2 + .25 * level) {
      const step = Math.abs(threat.x - b.x);
      if (step > 274 && rng() < .33 + level * .2) return act({ up: true, [forward]: true }, .42);
      if (step < 319) return act({ [back]: true, down: true }, Math.min(.5, step / Math.abs(threat.vx) + .09));
      return act({ [forward]: true }, .075);
    }
    if (d < 252 && active(a) && rng() < .135 * level) return act({ [back]: true }, .26);
    if (b.action === 'light' && b.landed && b.combo < 3 && rng() < .24 + level * .2)
      return act({ light: true }, .16);
    if (active(b) && b.p < .76) return act({}, .074);
    if (d < 202 && a.y < FLOOR - 60 && rng() < .2 * level) return act({ down: true, skill: true });
    if (rng() < .407 - level * .119) return act({}, .25 + rng() * .275);
    if (grounded(b) && d < (b.id === 1 ? 195 : 298) && rng() < .04 + .031 * level)
      return act({ [forward]: true, skill: true }, .36);
    if (d > 205) {
      if (d > 350 && rng() < .12 + level * .055) return act({ skill: true });
      if (d < 539 && rng() < .055 * level) return act({ [forward]: true, up: true }, .32);
      return act({ [forward]: true }, Math.min(.43, (d - 135) / kits[b.id].walk));
    }
    const n = rng();
    if (n < .13) return act({ [back]: true }, .21);
    if (n < .24 && grounded(b)) return act({ skill: true });
    if (n < .49 || d > 169) return act({ heavy: true });
    return act({ light: true });
  }

  // Store direction changes relative to the current facing. A diagonal can
  // finish a quarter circle; resting the stick at center adds no accidental input.
  read(f, k) {
    const prev = f.keys, axis = direction(k), now = this.clock;
    const down = !!k.down && !k.up;
    const command = (move, ttl = .17) => {
      if (f.queue.length < 3) f.queue.push({ move, until: now + ttl });
    };
    const history = f.directions;
    while (history.length && now - history[0].t > .78) history.shift();
    const record = d => history.push({ d, t: now });
    if (down && !prev.down) {
      record(2);
      // A down input separates motions like forward-down-forward from a dash.
      f.tapTime = -1;
    }
    if (axis && axis !== f.axis) {
      record(axis === f.face ? 6 : 4);
      if (axis === -f.face) f.blockUntil = now + .105;
      if (!down && !k.up && axis === f.tapDir && now - f.tapTime < .225) {
        f.dashDir = axis;
        command('dash', .085);
        f.tapTime = -1;
      } else {
        f.tapTime = down ? -1 : now;
        f.tapDir = axis;
      }
    }
    if (prev.down && !down && axis && axis === f.axis && history.at(-1)?.d === 2)
      record(axis === f.face ? 6 : 4);
    const pattern = history.map(v => v.d).join('');
    const motion = code => pattern.endsWith(code) && now - history.at(-code.length).t < (code.length === 4 ? .78 : .43);
    let move = '';
    if (k.super && !prev.super) move = 'super';
    else if (k.skill && !prev.skill) move = k.down || k.up ? 'rise' : axis === f.face ? 'unique' : 'fire';
    else if (k.light && !prev.light) {
      if (f.energy >= 100 && motion('2626')) move = 'super';
      else if (motion('626') || motion('24')) move = 'rise';
      else if (motion('26')) move = 'fire';
      else move = 'light';
    } else if (k.heavy && !prev.heavy) {
      if (motion('26') && grounded(f)) move = 'unique';
      else if (!down) move = 'heavy';
    }
    if (move) {
      if (move === 'super' && f.energy < 100) this.emit('empty', f, 1, move);
      else {
        if (move !== 'light') f.queue = f.queue.filter(item => item.move === 'jump');
        command(move);
      }
      history.length = 0;
      f.tapTime = -1;
    } else if (k.up && !prev.up && !k.skill) command('jump', .113);
    f.axis = axis;
    f.keys = { ...k };
    f.queue = f.queue.filter(entry => entry.until >= now);
  }

  begin(f, move) {
    const kit = kits[f.id];
    if (move === 'jump') {
      pose(f, 'jump', .39);
      f.vy = -1000;
      f.vx = f.axis * kit.walk * 1.47;
      this.emit('jump', f, 1, move, f.x, f.y);
      return;
    }
    if (move === 'dash') {
      pose(f, 'dash', .174);
      f.vx = f.dashDir * kit.walk * 3.28;
      this.emit('dash', f, 1, move, f.x, f.y - 68);
      return;
    }
    const combo = move === 'light' && f.chainTime > 0 ? f.nextCombo : 1;
    const def = move === 'unique' ? signatures[f.id] : moves[move === 'light' ? ['jab','cross','finish'][combo - 1] : move];
    const air = !grounded(f);
    pose(f, move === 'light' || move === 'heavy' ? move : 'special', def.duration * (move === 'unique' ? 1 : kit.pace));
    f.move = move;
    f.combo = combo;
    f.strike = def;
    f.count = 0;
    f.wasAir = air;
    f.chainTime = 0;
    if (!air) f.vx = 0;
    if (move === 'super') {
      f.energy = this.practice ? 100 : 0;
      f.invulnerable = f.duration * .44;
      this.freeze = Math.max(this.freeze, .115);
      this.emit('super', f, 3, move);
    } else if (move === 'fire' || move === 'rise' || move === 'unique') {
      if (move === 'rise') f.invulnerable = .138;
      gain(f, 3);
      this.emit('skill', f, 2, move);
    } else {
      gain(f, 1);
      this.emit('swing', f, def.power, move);
    }
  }

  control(f, other, dt) {
    const kit = kits[f.id], floor = grounded(f);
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
    if (f.action === 'dash' && f.p < .56) return;
    if (active(f) && f.p < 1) {
      const pending = f.queue[0]?.move;
      const cancel = f.landed && (
        (f.action === 'light' && f.p >= .45 && (f.combo < 3 || pending === 'super')) ||
        (f.action === 'heavy' && f.p >= .54 && ['rise','fire','super','unique'].includes(pending)) ||
        (f.action === 'special' && f.p >= .58 && pending === 'super')
      );
      if (!cancel || !pending || (!floor && !['light','heavy'].includes(pending))) {
        if (!f.wasAir && floor) {
          const advancing = f.p < f.strike.start;
          f.vx = advancing ? f.face * ({ light: 242, heavy: 193, rise: 228 }[f.move] || 0) : 0;
          if (f.move === 'unique' && f.id === 0 && Math.abs(other.x - f.x) > 108)
            f.vx = f.face * (advancing ? 1040 : f.p < .62 ? 215 : 0);
        }
        return;
      }
    }
    if (Math.abs(other.x - f.x) > 1) f.face = Math.sign(other.x - f.x);
    while (f.queue.length) {
      const cmd = f.queue[0].move;
      if (!floor && !['light','heavy'].includes(cmd)) break;
      if (cmd === 'fire' && this.shots.some(s => s.i === f.i && !s.super)) break;
      f.queue.shift();
      if (cmd === 'super' && f.energy < 100) continue;
      this.begin(f, cmd);
      return;
    }
    if (!floor) {
      f.vx = approach(f.vx, f.axis * kit.walk * 1.47, dt * (f.axis ? 1270 : 518));
      locomotion(f, f.vy < 0 ? 'jump' : 'fall', .4);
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
    } else {
      f.vx = f.axis * kit.walk * (f.axis === f.face ? 1 : .8);
      locomotion(f, f.axis ? 'walk' : 'idle', f.axis ? .46 : 1.1);
    }
  }

  physics(f, dt) {
    f.x = clamp(f.x + dt * f.vx, WALL, WIDTH - WALL);
    if (!grounded(f)) {
      f.vy += G * dt;
      f.y += dt * f.vy;
      if (f.y >= FLOOR) {
        f.y = FLOOR;
        f.vy = 0;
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
      id: f.id, i: f.i, x: f.x + 83 * f.face,
      y: f.y - 103 + (n ? (n % 2 ? 18 : -22) : 0),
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
  strike(f, b) {
    if (!active(f)) return;
    const def = f.strike;
    if (f.p < def.start) return;
    if (f.move === 'unique') return this.signature(f, b);
    if (f.move === 'fire' || f.move === 'super') {
      this.launch(f);
      return;
    }
    const rise = f.move === 'rise';
    if (rise && !f.count) { f.count = 1; f.vy = -484; f.vx = f.face * 205; }
    if (f.landed || f.p > def.start + (rise ? .32 : .21)) return;
    const dx = (b.x - f.x) * f.face;
    if (dx < -15 || dx > def.range + (f.id === 2 ? 9 : 0)) return;
    const y = f.y - (f.wasAir ? 62 : f.move === 'heavy' ? 145 : 120);
    const top = b.y - (b.action === 'crouch' ? 116 : 200);
    if (y + (rise ? 50 : 22) < top || y - (rise ? 137 : 29) > b.y - 12) return;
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
    const x = b.x - sign * 32;
    const melee = ['light','heavy','rise'].includes(move) || (move === 'unique' && f.id === 0);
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
      this.freeze = .09;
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
    if (guarded) {
      const parry = this.clock <= b.blockUntil;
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
      this.freeze = Math.max(this.freeze, parry ? .09 : .042);
      this.emit('guard', f, power, parry ? 'parry' : move, x, y);
      return true;
    }
    const chain = b.action === 'hit' && b.p < 1;
    f.hits = chain ? f.hits + 1 : 1;
    f.hitTimer = .83;
    b.hits = 0;
    b.chainTime = 0;
    b.guardLock = 0;
    const scaled = Math.max(1, Math.round(damage * (move === 'super' ? 1 : Math.max(.65, 1 - .055 * (f.hits - 1)))));
    b.hp = Math.max(this.practice ? 1 : 0, b.hp - scaled);
    gain(b, 4 + scaled * .78);
    if (power < 3) gain(f, move === 'fire' ? 5 : 8);
    pose(b, 'hit', stun);
    b.face = -sign;
    b.vx = sign * push;
    b.queue.length = 0;
    if (move === 'rise') b.vy = -554;
    else if (push > 400) b.vy = -237;
    else if (!grounded(b)) b.vy = Math.min(b.vy, -92);
    this.freeze = Math.max(this.freeze, power === 1 ? .048 : power === 3 && push < 200 ? .034 : .084);
    this.emit('hit', f, power, move, x, y);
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
    this.strike(a, b);
    this.strike(b, a);
    this.projectiles(dt);
    if (this.practice) {
      a.energy = b.energy = 100;
      if (a.hitTimer < -.58) b.hp = 100;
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
