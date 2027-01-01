import { FighterLook, glowLine } from './characters';
import { rgbOf } from './gridworld';
import { drawHorizon, drawScenery } from './scenery';
import { riseOf } from './road';
import { Realm, StageConfig } from './types';
import { drawFighterJet, JET_CLAW } from './vehicles';

type Pt = [number, number];

interface Raider {
  id: number;
  lane: number;
  goal: number;
  depth: number; // 1 = horizon, 0 = your bumper
  hold: number; // distance it settles at
  hp: number;
  cooldown: number;
  aim: number; // > 0 while taking aim
  up: number; // 0..1 how far the rear gun has risen
  hot: number; // keeps the gun up for a moment after a shot
  weave: number;
  evade: number;
  evadeCooldown: number;
  flash: number;
  color: string;
  wreck: number; // > 0 once shot down: seconds since the hit
  spin: number;
}

interface Shot {
  mine: boolean;
  lane: number;
  depth: number;
  target: number;
  damage: number;
  spent: boolean;
  alt: number; // jet only: height it was fired at
}

export interface PovInput {
  mx: number;
  my: number;
  fire: boolean;
  heavy: boolean;
  dodge: boolean;
  jump: boolean;
  blast: boolean; // the special weapon lands now
}

interface Block {
  bar: boolean; // spans the whole way
  span?: [number, number]; // jet only: how low and how high it reaches
  lane: number;
  half: number;
  depth: number;
  passed: boolean;
}

export interface PovHooks {
  hurt: (damage: number) => void;
  kill: () => void;
  dodged: () => void;
  sfx: (id: 'discThrow' | 'heavyHit' | 'shatter' | 'jump' | 'punch') => void;
}

const HORIZON = 188;
const GROUND = 500;
const RAIDER_HP = 4;
const AIM_WIDTH = { foot: 0.2, cycle: 0.21, car: 0.29, plane: 0.26 }; // how far off centre a shot still hits
const CLIMB = 70; // how much one unit of altitude lifts the jet
const FLIGHT = 60; // height of a level jet
const MAGAZINE = 12;
const DISCS = 2;
// Same bulk as in the side view
const BULK = { foot: [1, 1], cycle: [1.62, 1.28], car: [1.48, 1.4], plane: [1.3, 1.3] } as const;
const ROLL = 0.52; // how fast the road comes at you

interface Roadside {
  ground: [string, string];
  tar: [string, string, string];
  wall: [string, string];
  front: [string, string];
  haze: string; // r, g, b
  lights: string[];
  height: [number, number];
  gaps: number; // share of empty plots
  neon: boolean;
}

function roadside(stage: StageConfig, realm: Realm): Roadside {
  if (realm === 'grid') {
    const a = rgbOf(stage.primaryColor);
    return {
      ground: ['#0d1930', '#03060c'],
      tar: ['#14213c', '#080e1b', '#04070e'],
      wall: ['#16233f', '#070c18'],
      front: ['#0f1930', '#050912'],
      haze: '10, 22, 46',
      lights: [`rgb(${a})`, `rgb(${a})`, '#ffffff', stage.secondaryColor],
      height: [90, 300],
      gaps: 0.12,
      neon: true,
    };
  }
  const coast = stage.id === 2;
  return {
    ground: coast ? ['#5a4152', '#1b1622'] : ['#2a2f40', '#0f1220'],
    tar: ['#4b505c', '#2c303a', '#1b1e26'],
    wall: coast ? ['#6a4a56', '#34263a'] : ['#33456b', '#141c33'],
    front: coast ? ['#4c3646', '#261c2c'] : ['#22304f', '#0d1326'],
    haze: coast ? '196, 112, 92' : '78, 98, 148',
    lights: ['#ffd994', '#fff0cc', coast ? '#ffb27a' : '#bcdcff'],
    height: coast ? [34, 92] : [110, 330],
    gaps: coast ? 0.5 : 0.1,
    neon: false,
  };
}

export interface PovMount {
  paint: string;
  accent: string;
  style: number;
}

const JUMP_TIME = 0.85;

export class PovFight {
  public kills = 0;
  public locked = 0;
  public reloading = false;
  public discs = DISCS;
  private ammo = MAGAZINE;
  private idle = 0;
  public hint = '';
  private raiders: Raider[] = [];
  private shots: Shot[] = [];
  private sparks: { lane: number; depth: number; t: number; color: string }[] = [];
  private lane = 0;
  private alt = 0; // jet only, -1 low .. 1 high
  private tilt = 0;
  private fireCooldown = 0;
  private heavyCooldown = 0;
  private dodge = 0;
  private dodgeDir = 1;
  private dodgeCooldown = 0;
  private spawnIn = 0.4;
  private blocks: Block[] = [];
  private blockIn = 2.2;
  private jump = 0;
  private word = '';
  private jolt = 0;
  private recoil = 0;
  private notice = 0;
  private nextId = 1;

  constructor(
    public readonly stage: StageConfig,
    public readonly goal: number,
    private readonly realm: Realm,
    private readonly difficulty: number
  ) {}

  public get done(): boolean {
    return this.kills >= this.goal && this.raiders.length === 0;
  }

  public get ammoShare(): number {
    return this.ammo / MAGAZINE;
  }

  private get flying(): boolean {
    return this.stage.mode === 'plane';
  }

  private get alive(): number {
    return this.raiders.filter((r) => r.hp > 0).length;
  }

  public update(dt: number, inp: PovInput, hooks: PovHooks): void {
    this.idle += dt;
    this.ammo = Math.min(MAGAZINE, this.ammo + dt * (this.reloading ? 6.5 : this.idle > 0.6 ? 2 : 0));
    if (this.ammo >= MAGAZINE) this.reloading = false;
    this.discs = Math.min(DISCS, this.discs + dt * 0.55);
    this.fireCooldown -= dt;
    this.heavyCooldown -= dt;
    this.dodgeCooldown -= dt;
    this.recoil = Math.max(0, this.recoil - dt * 7);
    this.notice = Math.max(0, this.notice - dt);

    if (inp.dodge && this.dodgeCooldown <= 0) {
      this.dodge = 0.42;
      this.dodgeCooldown = 0.85;
      this.dodgeDir = inp.mx !== 0 ? Math.sign(inp.mx) : this.lane > 0 ? -1 : 1;
      hooks.sfx('jump');
    }
    const speed = this.dodge > 0 ? this.dodgeDir * 1.9 : inp.mx * 1.15;
    this.dodge = Math.max(0, this.dodge - dt);
    this.lane = Math.max(-0.95, Math.min(0.95, this.lane + speed * dt));
    this.tilt += (speed * 0.09 - this.tilt) * Math.min(1, dt * 9);

    this.jump = Math.max(0, this.jump - dt);
    if (this.flying) this.alt = Math.max(-1, Math.min(1, this.alt - inp.my * 1.7 * dt));
    else if (inp.jump && this.jump <= 0) {
      this.jump = JUMP_TIME;
      hooks.sfx('jump');
    }
    this.updateBlocks(dt, hooks);
    this.spawn(dt);
    for (const r of this.raiders) {
      if (r.hp > 0) this.moveRaider(r, dt, hooks);
      else {
        r.wreck += dt;
        r.depth -= dt * (0.12 + r.wreck * 0.35);
        r.lane += r.spin * dt * 0.35;
      }
    }

    const target = this.raiders
      .filter((r) => r.hp > 0 && r.depth < 0.9 && Math.abs(r.lane - this.lane) < AIM_WIDTH[this.stage.mode])
      .sort((a, b) => a.depth - b.depth)[0];
    this.locked = target?.id ?? 0;
    if (inp.blast) this.blast(hooks);
    const heavy = inp.heavy && this.heavyCooldown <= 0 && this.discs >= 1;
    if (heavy || (inp.fire && this.fireCooldown <= 0 && !this.reloading)) {
      if (heavy) {
        this.heavyCooldown = 0.3;
        this.discs -= 1;
      } else {
        this.ammo -= 1;
        this.idle = 0;
        if (this.ammo < 1) this.reloading = true;
      }
      this.fireCooldown = 0.16;
      this.recoil = 1;
      this.shots.push({ mine: true, lane: this.lane, depth: 0.04, target: 0, damage: heavy ? 3 : 1, spent: false, alt: this.alt });
      hooks.sfx('discThrow');
      if (target && target.evadeCooldown <= 0 && Math.random() < [0.08, 0.16, 0.28][this.difficulty]) {
        target.evade = 0.4;
        target.evadeCooldown = 2.6;
        target.goal = Math.max(-0.85, Math.min(0.85, target.lane + (target.lane > 0 ? -0.55 : 0.55)));
      }
    }
    this.moveShots(dt, hooks);
    this.raiders = this.raiders.filter((r) => r.wreck < 1.1 && r.depth > 0.02);
    this.shots = this.shots.filter((s) => !s.spent && s.depth > -0.05 && s.depth < 1.2);
    for (const s of this.sparks) s.t += dt * 2.4;
    this.sparks = this.sparks.filter((s) => s.t < 1);
  }

  // Half of every rival's strength, all at once
  private blast(hooks: PovHooks): void {
    this.jolt = 0.3;
    for (const r of this.raiders) if (r.hp > 0 && r.depth < 0.95) this.wound(r, RAIDER_HP / 2, hooks);
  }

  private wound(r: Raider, damage: number, hooks: PovHooks): void {
    r.hp -= damage;
    r.flash = 0.1;
    this.sparks.push({ lane: r.lane, depth: r.depth, t: 0.5, color: '#ffffff' });
    hooks.sfx('heavyHit');
    if (r.hp > 0) return;
    this.kills++;
    this.sparks.push({ lane: r.lane, depth: r.depth, t: 0, color: r.color });
    hooks.sfx('shatter');
    hooks.kill();
  }

  private get height(): number {
    return this.jump > 0 ? Math.sin((Math.PI * this.jump) / JUMP_TIME) : 0;
  }

  // Every one of these can be passed over, under or beside
  private addSkyBlocks(roll: number): void {
    const level = (alt: number): number => FLIGHT + alt * CLIMB;
    const add = (lane: number, half: number, lo: number, hi: number) => this.blocks.push({ bar: false, span: [lo, hi], lane, half, depth: 1, passed: false });
    const near = Math.max(-0.6, Math.min(0.6, this.lane * 0.9));
    if (roll < 0.35) add(near, 0.5, level(-0.34), level(0.34));
    else if (roll < 0.6) {
      add(near - 0.5, 0.3, -160, level(0.25));
      add(near + 0.5, 0.3, level(-0.25), 330);
    } else if (roll < 0.8) add(near, 0.34, -160, level(0.4));
    else {
      add(near - 0.35, 0.3, level(0.1), level(0.62));
      add(near + 0.35, 0.3, level(-0.62), level(-0.1));
    }
  }

  private updateBlocks(dt: number, hooks: PovHooks): void {
    this.blockIn -= dt;
    if (this.blockIn <= 0 && this.kills < this.goal) {
      this.blockIn = [3.6, 2.7, 2.0][this.difficulty] * (0.8 + Math.random() * 0.45);
      const roll = Math.random();
      if (this.flying) this.addSkyBlocks(roll);
      else if (roll < 0.45) this.blocks.push({ bar: true, lane: 0, half: 1.18, depth: 1, passed: false });
      else if (roll < 0.75) {
        const lane = Math.max(-0.75, Math.min(0.75, this.lane * 0.9 + (Math.random() - 0.5) * 0.3));
        this.blocks.push({ bar: false, lane, half: 0.3, depth: 1, passed: false });
      } else {
        const open = [-0.7, 0, 0.7][Math.floor(Math.random() * 3)];
        for (const lane of [-0.78, 0, 0.78]) if (Math.abs(lane - open) > 0.3) this.blocks.push({ bar: false, lane, half: 0.3, depth: 1, passed: false });
      }
    }
    for (const b of this.blocks) {
      b.depth -= dt * ROLL;
      if (b.passed || b.depth > 0.075) continue;
      b.passed = true;
      const inWay = b.bar || Math.abs(b.lane - this.lane * 0.9) < b.half + 0.1;
      const jet = FLIGHT + this.alt * CLIMB;
      const clear = b.span ? jet > b.span[1] + 5 || jet < b.span[0] - 5 : b.bar && this.height > 0.38;
      if (!inWay || clear) continue;
      hooks.hurt(14);
      hooks.sfx('heavyHit');
      this.word = 'CRASH!';
      this.notice = 0.7;
      this.jolt = 0.35;
      this.sparks.push({ lane: b.bar ? this.lane : b.lane, depth: 0.12, t: 0, color: '#ff9500' });
    }
    this.blocks = this.blocks.filter((b) => b.depth > 0.005);
    this.jolt = Math.max(0, this.jolt - dt);
  }

  private spawn(dt: number): void {
    this.spawnIn -= dt;
    const limit = [2, 3, 4][this.difficulty];
    if (this.spawnIn > 0 || this.alive >= limit || this.kills + this.alive >= this.goal) return;
    const lane = (Math.random() - 0.5) * 1.6;
    this.raiders.push({
      id: this.nextId++,
      lane,
      goal: lane,
      depth: 1.1,
      hold: 0.22 + Math.random() * 0.2,
      hp: RAIDER_HP,
      cooldown: 1 + Math.random() * 0.8,
      aim: 0,
      up: 0,
      hot: 0,
      weave: 1 + Math.random(),
      evade: 0,
      evadeCooldown: 0,
      flash: 0,
      wreck: 0,
      spin: Math.random() < 0.5 ? -1 : 1,
      color: ['#ff3b3b', '#ff9500', '#c83bff'][this.nextId % 3],
    });
    this.spawnIn = [1.7, 1.25, 0.95][this.difficulty];
  }

  private moveRaider(r: Raider, dt: number, hooks: PovHooks): void {
    r.flash -= dt;
    r.evade -= dt;
    r.evadeCooldown -= dt;
    r.weave -= dt;
    r.hot -= dt;
    r.up = Math.max(0, Math.min(1, r.up + (r.aim > 0 || r.hot > 0 ? 6 : -3) * dt));
    if (r.weave <= 0 && r.aim <= 0) {
      r.weave = 1.1 + Math.random() * 1.4;
      const free = [-0.75, -0.4, 0, 0.4, 0.75].filter((l) => !this.raiders.some((o) => o !== r && o.hp > 0 && Math.abs(o.goal - l) < (this.stage.mode === 'car' ? 0.55 : 0.38)));
      r.goal = free.length ? free[Math.floor(Math.random() * free.length)] : r.lane;
    }
    r.depth += (r.hold - r.depth) * Math.min(1, dt * 1.5);
    const step = (r.evade > 0 ? 1.9 : 0.5) * dt;
    r.lane += Math.max(-step, Math.min(step, r.goal - r.lane));

    if (r.aim > 0) {
      r.aim -= dt;
      if (r.aim <= 0) {
        this.shots.push({ mine: false, lane: this.lane + (Math.random() - 0.5) * 0.12, depth: r.depth - 0.03, target: r.id, damage: 17, spent: false, alt: this.alt });
        r.hot = 0.45;
        r.cooldown = [2.4, 1.8, 1.35][this.difficulty] + Math.random() * 0.7;
        hooks.sfx('punch');
      }
    } else if (r.depth < 0.8) {
      r.cooldown -= dt;
      if (r.cooldown <= 0) r.aim = 0.55;
    }
  }

  private moveShots(dt: number, hooks: PovHooks): void {
    for (const s of this.shots) {
      if (s.mine) {
        const before = s.depth;
        s.depth += dt * 2.3;
        const r = this.raiders.find(
          (o) => o.hp > 0 && s.depth >= o.depth && before < o.depth + 0.02 && Math.abs(s.lane - o.lane) < AIM_WIDTH[this.stage.mode]
        );
        if (!r) continue;
        s.spent = true;
        this.wound(r, s.damage, hooks);
      } else {
        s.depth -= dt * 0.72;
        if (s.depth > 0.04) continue;
        s.spent = true;
        const near = Math.abs(s.lane - this.lane) < 0.2 && (!this.flying || Math.abs(s.alt - this.alt) < 0.4);
        if (this.dodge > 0) {
          this.word = 'DODGED!';
          this.notice = 0.7;
          if (near) hooks.dodged();
        }
        else if (near) hooks.hurt(s.damage);
      }
    }
  }

  private project(lane: number, depth: number, W: number): { x: number; y: number; k: number } {
    const t = 1 - Math.max(0, Math.min(1.1, depth));
    const near = Math.pow(Math.max(0, t), 2.1);
    return {
      x: W / 2 + (lane - this.lane * 0.9) * (26 + near * W * 0.62) - this.lane * 20,
      y: HORIZON + near * (GROUND - HORIZON) + 3 + (this.flying ? this.alt * CLIMB * (0.14 + near * 2.7) : 0),
      k: 0.14 + near * 2.7,
    };
  }

  public render(ctx: CanvasRenderingContext2D, W: number, H: number, time: number, look: FighterLook, mount: PovMount, chase = 0): void {
    const mode = this.stage.mode;
    ctx.save();
    ctx.translate(W / 2, H * 0.6);
    ctx.rotate(-this.tilt);
    ctx.scale(1.12, 1.12);
    const shake = this.jolt * 40;
    ctx.translate(-W / 2 + (Math.random() - 0.5) * shake, -H * 0.6 + this.height * 64 + (Math.random() - 0.5) * shake);
    if (this.height > 0) {
      ctx.fillStyle = '#04060f';
      ctx.fillRect(-W * 0.3, -160, W * 1.6, 200);
    }
    this.drawWorld(ctx, W, H, time);
    const things = [
      ...this.raiders.map((r) => ({ depth: r.depth, draw: () => this.drawRaider(ctx, r, W, time) })),
      ...this.blocks.map((b) => ({ depth: b.depth, draw: () => this.drawBlock(ctx, b, W, time) })),
    ];
    for (const t of things.sort((a, b) => b.depth - a.depth)) t.draw();
    for (const s of this.shots) {
      const p = this.project(s.lane, s.depth, W);
      const q = this.project(s.lane, s.depth + (s.mine ? -0.07 : 0.07), W);
      const color = s.mine ? look.glow : '#ff3b3b';
      const lift = mode === 'plane' ? 60 + s.alt * CLIMB * (1 - Math.min(1, s.depth * (s.mine ? 4 : 2.4))) : s.mine ? 26 : 26 + 46 * Math.min(1, s.depth * 2.4);
      glowLine(ctx, [[q.x, q.y - lift * q.k], [p.x, p.y - lift * p.k]], color, Math.max(1.5, (s.damage > 1 && s.mine ? 7 : 4) * p.k));
    }
    for (const s of this.sparks) {
      const p = this.project(s.lane, s.depth, W);
      ctx.globalAlpha = 1 - s.t;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const r = (10 + s.t * 90) * p.k;
        glowLine(ctx, [[p.x + Math.cos(a) * r * 0.6, p.y - 30 * p.k + Math.sin(a) * r * 0.6], [p.x + Math.cos(a) * r, p.y - 30 * p.k + Math.sin(a) * r]], s.color, 2);
      }
      ctx.globalAlpha = 1;
    }
    if (chase <= 0) this.drawSight(ctx, W, mode);
    if (chase > 0) this.drawOwnMachine(ctx, W, H, time, look, mount, chase);
    ctx.restore();

    ctx.save();
    ctx.translate(0, Math.min(1, chase * 1.6) * 190);
    this.drawCockpit(ctx, W, H, time, look);
    ctx.restore();
    if (chase > 0) return;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = 'bold 12px NeonStand, sans-serif';
    const plate = ctx.measureText(this.hint).width / 2 + 16;
    ctx.fillStyle = 'rgba(5, 8, 18, 0.78)';
    ctx.fillRect(W / 2 - plate, 84, plate * 2, 48);
    ctx.fillStyle = '#ffe600';
    ctx.font = 'bold 18px NeonStand, sans-serif';
    ctx.fillText('AMBUSH', W / 2, 102);
    ctx.fillStyle = '#26304e';
    ctx.fillRect(W / 2 - 110, 128, 220, 3);
    ctx.fillStyle = '#ffe600';
    ctx.fillRect(W / 2 - 110, 128, (220 * this.kills) / this.goal, 3);
    ctx.fillStyle = '#cfd8ff';
    ctx.font = 'bold 12px NeonStand, sans-serif';
    ctx.fillText(this.hint, W / 2, 120);
    if (this.reloading) {
      ctx.fillStyle = '#ff9500';
      ctx.font = 'bold 15px NeonStand, sans-serif';
      ctx.fillText('RELOADING', W / 2, 152);
    }
    if (this.notice > 0) {
      ctx.fillStyle = this.word === 'CRASH!' ? '#ff3b3b' : '#6eff3d';
      ctx.font = '900 26px NeonStand, sans-serif';
      ctx.fillText(this.word, W / 2, 168);
    }
    ctx.restore();
  }

  private drawSight(ctx: CanvasRenderingContext2D, W: number, mode: string): void {
    const p = this.project(this.lane, 0.34, W);
    const y = p.y - (mode === 'plane' ? 60 : 42) * p.k;
    const on = this.locked > 0;
    const r = (on ? 15 : 21) + this.recoil * 5;
    ctx.strokeStyle = on ? '#ff3b3b' : 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = on ? 3 : 2;
    ctx.beginPath();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      ctx.moveTo(p.x + dx * r * 0.5, y + dy * r * 0.5);
      ctx.lineTo(p.x + dx * r * 1.25, y + dy * r * 1.25);
    }
    ctx.moveTo(p.x + r, y);
    ctx.arc(p.x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = on ? '#ff3b3b' : '#ffffff';
    ctx.fillRect(p.x - 1.5, y - 1.5, 3, 3);
  }

  private drawOwnMachine(ctx: CanvasRenderingContext2D, W: number, H: number, time: number, look: FighterLook, mount: PovMount, chase: number): void {
    const near = 1 - chase;
    const k = 1.35 + near * near * 3.4;
    ctx.save();
    ctx.globalAlpha *= Math.min(1, chase * 3);
    ctx.translate(W / 2 - this.lane * 20, H * 0.8 + near * near * 260);
    ctx.scale(k, k);
    if (this.stage.mode === 'plane') {
      ctx.translate(0, -70);
      drawFighterJet(ctx, { ...mount, hit: false }, -this.tilt, time, { yaw: -Math.PI / 2, pitch: 0.26, scale: 0.95 });
    } else if (this.stage.mode === 'car') {
      this.carTail(ctx, mount.paint, false);
    } else {
      this.bikeTail(ctx, mount.paint, false, time, false);
      this.riderBack(ctx, look);
    }
    ctx.restore();
  }

  private drawWorld(ctx: CanvasRenderingContext2D, W: number, H: number, time: number): void {
    const { mode } = this.stage;
    if (mode === 'plane') {
      this.drawSkyAhead(ctx, W, H, time);
      return;
    }
    const side = roadside(this.stage, this.realm);
    const accent = this.stage.primaryColor;
    ctx.save();
    ctx.translate(-W * 0.2, HORIZON - 266 - 60);
    ctx.scale(1.4, 1.225);
    drawHorizon(ctx, this.stage, 400 + this.lane * 60, time, W, this.realm);
    ctx.restore();

    const at = (lane: number, u: number, h = 0): Pt => {
      const p = this.project(lane, 1 - u, W);
      return [p.x, p.y - h * p.k];
    };
    const fillPoly = (pts: Pt[], fill: string | CanvasGradient) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };
    const strip = (l0: number, l1: number, u0: number, u1: number, fill: string | CanvasGradient) =>
      fillPoly([at(l0, u0), at(l1, u0), at(l1, u1), at(l0, u1)], fill);
    const down = (stops: string[]): CanvasGradient => {
      const g = ctx.createLinearGradient(0, HORIZON, 0, H);
      stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
      return g;
    };

    ctx.fillStyle = down(side.ground);
    ctx.fillRect(-W * 0.3, HORIZON, W * 1.6, H * 1.3);
    const [left] = at(-1.25, 1);
    const [right] = at(1.25, 1);
    fillPoly([at(-1.25, 0), at(1.25, 0), at(1.25, 1), [right + W * 0.3, H * 1.3], [left - W * 0.3, H * 1.3], at(-1.25, 1)], down(side.tar));

    if (side.neon) {
      ctx.strokeStyle = accent;
      for (let i = 0; i < 16; i++) {
        const u = (time * ROLL + i / 16) % 1;
        ctx.globalAlpha = 0.15 + u * 0.55;
        ctx.lineWidth = 0.6 + u * 2;
        ctx.beginPath();
        ctx.moveTo(...at(-6, u));
        ctx.lineTo(...at(6, u));
        ctx.stroke();
      }
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let l = -12; l <= 12; l++) {
        ctx.moveTo(...at(l * 0.42, 0));
        ctx.lineTo(...at(l * 0.42, 1));
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    for (let i = 0; i < 12; i++) {
      const u = (time * ROLL + i / 12) % 1;
      const w = 0.012 + u * 0.035;
      if (!side.neon && i % 2) strip(-1.1 + (i % 5) * 0.4, -0.7 + (i % 5) * 0.4, u, Math.min(1, u + w * 1.6), 'rgba(0, 0, 0, 0.18)');
      for (const lane of [-0.42, 0.42]) strip(lane - 0.016, lane + 0.016, u, Math.min(1, u + w * 1.5), side.neon ? '#ffffff' : 'rgba(232, 232, 220, 0.85)');
    }

    this.drawRoadside(ctx, side, time, at, fillPoly);

    for (const s of [-1, 1]) {
      strip(s * 1.18, s * 1.2, 0, 1, side.neon ? accent : 'rgba(236, 196, 96, 0.8)');
      fillPoly([at(s * 1.3, 0), at(s * 1.3, 1), at(s * 1.3, 1, 34), at(s * 1.3, 0, 34)], side.neon ? down(['#1a2847', '#0a1122']) : down(['#6d7482', '#a4acba']));
      if (!side.neon) {
        ctx.strokeStyle = 'rgba(30, 34, 44, 0.75)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(...at(s * 1.3, 0, 17));
        ctx.lineTo(...at(s * 1.3, 1, 17));
        ctx.stroke();
      }
      glowLine(ctx, [at(s * 1.3, 0, 34), at(s * 1.3, 1, 34)], accent, side.neon ? 3 : 1.6);
    }
    for (let i = 5; i >= 0; i--) {
      const u = (time * ROLL + i / 6) % 1;
      for (const s of [-1, 1]) {
        const { k } = this.project(s * 1.42, 1 - u, W);
        const foot = at(s * 1.42, u);
        const top = at(s * 1.42, u, 190);
        const arm: Pt = [top[0] - s * 46 * k, top[1] - 6 * k];
        ctx.strokeStyle = side.neon ? '#16213b' : '#1a1d25';
        ctx.lineWidth = 7 * k;
        ctx.beginPath();
        ctx.moveTo(...foot);
        ctx.lineTo(...top);
        ctx.lineTo(...arm);
        ctx.stroke();
        if (side.neon) glowLine(ctx, [foot, top, arm], accent, 1.6 * k);
        const r = 34 * k + 3;
        const g = ctx.createRadialGradient(arm[0], top[1], 0, arm[0], top[1], r);
        g.addColorStop(0, side.neon ? 'rgba(235, 250, 255, 0.95)' : 'rgba(255, 240, 205, 0.95)');
        g.addColorStop(1, side.neon ? 'rgba(80, 200, 255, 0)' : 'rgba(255, 210, 140, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(arm[0] - r, top[1] - r, r * 2, r * 2);
      }
    }
  }

  private drawRoadside(
    ctx: CanvasRenderingContext2D,
    side: Roadside,
    time: number,
    at: (lane: number, u: number, h?: number) => Pt,
    fillPoly: (pts: Pt[], fill: string) => void
  ): void {
    const count = 14;
    const plots = Array.from({ length: count }, (_, i) => ({ i, u: (time * ROLL + i / count) % 1 })).sort((a, b) => a.u - b.u);
    const rnd = (n: number): number => {
      const v = Math.sin(n * 127.1 + this.stage.id * 31.7) * 43758.5453;
      return v - Math.floor(v);
    };
    for (const { i, u } of plots) {
      for (const s of [-1, 1]) {
        const seed = i * 7 + (s > 0 ? 100 : 0);
        if (rnd(seed) < side.gaps) continue;
        const h = side.height[0] + rnd(seed + 1) * (side.height[1] - side.height[0]);
        const inner = s * (1.75 + rnd(seed + 2) * 0.35);
        const outer = inner + s * (0.9 + rnd(seed + 3) * 0.8);
        const back = Math.max(0, u - 0.05);
        const wall = [at(inner, back), at(inner, u), at(inner, u, h), at(inner, back, h)];
        const front = [at(inner, u), at(outer, u), at(outer, u, h), at(inner, u, h)];
        fillPoly(wall, side.wall[1]);
        fillPoly(front, side.front[0]);
        if (side.neon && u > 0.12) {
          for (let c = 0; c < 6; c++) {
            const lo = h * rnd(seed + c * 3.1) * 0.6;
            const hi = Math.min(h * 0.94, lo + h * (0.15 + rnd(seed + c * 5.7) * 0.5));
            const f = (c + 0.5) / 6;
            const color = side.lights[rnd(seed + c * 2.3) < 0.85 ? 0 : 3];
            ctx.globalAlpha = 0.25 + rnd(seed + c) * 0.55;
            const v = back + (u - back) * f;
            const thin = (u - back) * 0.022;
            fillPoly([at(inner, v - thin, lo), at(inner, v + thin, lo), at(inner, v + thin, hi), at(inner, v - thin, hi)], color);
            const l = inner + (outer - inner) * f;
            const half = (outer - inner) * 0.012;
            fillPoly([at(l - half, u, lo), at(l + half, u, lo), at(l + half, u, hi), at(l - half, u, hi)], color);
          }
          ctx.globalAlpha = 0.7;
          const band = h * (0.3 + rnd(seed + 9) * 0.5);
          fillPoly([at(inner, back, band), at(inner, u, band), at(inner, u, band + 2.5), at(inner, back, band + 2.5)], side.lights[0]);
          fillPoly([at(inner, u, band), at(outer, u, band), at(outer, u, band + 2.5), at(inner, u, band + 2.5)], side.lights[0]);
          ctx.globalAlpha = 1;
        } else if (u > 0.12) {
          const rows = Math.min(9, Math.max(2, Math.floor(h / 30)));
          for (let r = 0; r < rows; r++) {
            const lo = (h * (r + 0.35)) / rows;
            const hi = lo + (h / rows) * 0.42;
            for (let c = 0; c < 4; c++) {
              const pick = rnd(seed + r * 5.3 + c * 11.9);
              if (pick > 0.62) continue;
              const color = side.lights[Math.floor((pick / 0.62) * side.lights.length)];
              ctx.globalAlpha = 0.35 + rnd(seed + r + c * 3) * 0.55;
              const a = back + ((u - back) * (c + 0.2)) / 4;
              const b = back + ((u - back) * (c + 0.8)) / 4;
              fillPoly([at(inner, a, lo), at(inner, b, lo), at(inner, b, hi), at(inner, a, hi)], color);
              const la = inner + ((outer - inner) * (c + 0.2)) / 4;
              const lb = inner + ((outer - inner) * (c + 0.8)) / 4;
              ctx.globalAlpha *= 0.6;
              fillPoly([at(la, u, lo), at(lb, u, lo), at(lb, u, hi), at(la, u, hi)], color);
            }
          }
          ctx.globalAlpha = 1;
        }
        if (side.neon) {
          glowLine(ctx, [at(inner, back, h), at(inner, u, h), at(outer, u, h)], i % 4 ? this.stage.primaryColor : this.stage.secondaryColor, 0.5 + u * 2.4);
          glowLine(ctx, [at(inner, u), at(inner, u, h)], this.stage.primaryColor, 0.4 + u * 1.8);
        }
        const fog = Math.max(0, 0.92 - u * 2.1);
        if (fog > 0) {
          fillPoly(wall, `rgba(${side.haze}, ${fog})`);
          fillPoly(front, `rgba(${side.haze}, ${fog})`);
        }
      }
    }
  }

  private drawSkyAhead(ctx: CanvasRenderingContext2D, W: number, H: number, time: number): void {
    const grid = this.realm === 'grid';
    ctx.save();
    ctx.translate(-W * 0.25, 300 - 372 * 1.5 + this.alt * 16);
    ctx.scale(1.5, 1.5);
    if (grid) drawHorizon(ctx, this.stage, 400 + this.lane * 90, time, W, this.realm);
    else drawScenery(ctx, this.stage, 400 + this.lane * 90, 1000, W, H, this.realm);
    ctx.restore();
    const cx = W / 2 - this.lane * 40;
    if (grid) {
      this.drawGridCanyon(ctx, W, H, time, cx);
      return;
    }
    for (let i = 0; i < 30; i++) {
      const a = i * 2.399;
      const z = (time * 0.8 + i * 0.137) % 1;
      const r = 40 + z * z * W * 0.75;
      const x = cx + Math.cos(a) * r;
      const y = 262 + this.alt * 16 + Math.sin(a) * r * 0.7;
      const size = 8 + z * z * 130;
      const g = ctx.createRadialGradient(x, y, 0, x, y, size);
      g.addColorStop(0, `rgba(255, 255, 255, ${z * 0.26})`);
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - size, y - size, size * 2, size * 2);
    }
  }

  private drawGridCanyon(ctx: CanvasRenderingContext2D, W: number, H: number, time: number, cx: number): void {
    const at = (lane: number, u: number, h = 0): Pt => {
      const near = Math.pow(u, 2.1);
      return [cx + (lane - this.lane * 0.5) * (26 + near * W * 0.62), 300 + near * (H - 235) - (h - this.alt * CLIMB) * (0.14 + near * 2.7)];
    };
    const fillPoly = (pts: Pt[], fill: string) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };
    ctx.strokeStyle = this.stage.primaryColor;
    for (let i = 0; i < 18; i++) {
      const u = (time * ROLL + i / 18) % 1;
      const [, y] = at(0, u);
      ctx.globalAlpha = 0.1 + u * 0.6;
      ctx.lineWidth = 0.6 + u * 2.2;
      ctx.beginPath();
      ctx.moveTo(-W * 0.2, y);
      ctx.lineTo(W * 1.2, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    this.drawRoadside(ctx, { ...roadside(this.stage, 'grid'), height: [40, 190], gaps: 0.25, haze: '6, 34, 54' }, time, at, fillPoly);
    for (let i = 0; i < 26; i++) {
      const a = i * 2.399;
      const z = (time * 0.8 + i * 0.137) % 1;
      const r = 60 + z * z * W * 0.75;
      const r2 = r * (1.05 + z * 0.1);
      ctx.globalAlpha = z * 0.8;
      glowLine(ctx, [[cx + Math.cos(a) * r, 262 + Math.sin(a) * r * 0.7], [cx + Math.cos(a) * r2, 262 + Math.sin(a) * r2 * 0.7]], i % 4 ? this.stage.primaryColor : this.stage.secondaryColor, 0.5 + z * 1.6);
    }
    ctx.globalAlpha = 1;
  }

  private drawBlock(ctx: CanvasRenderingContext2D, b: Block, W: number, time: number): void {
    const back = Math.min(1.05, b.depth + 0.035);
    const near = this.project(b.lane, b.depth, W);
    const far = this.project(b.lane, back, W);
    const rise = riseOf(b.depth, 0, 0.42, 0.97);
    // Height range of the finished obstacle
    const [lo, hi] = b.span ?? [0, b.bar ? 36 : 96];
    const hangs = hi > 300;
    const loose = !!b.span && lo > -100 && !hangs;
    const mid = (lo + hi) / 2;
    const h0 = loose ? mid - (mid - lo) * rise : hangs ? hi - (hi - lo) * rise : lo;
    const h1 = loose ? mid + (hi - mid) * rise : hangs ? hi : lo + (hi - lo) * rise;
    const under = !!b.span && h0 * near.k > near.y - HORIZON - 74;
    const half = b.half * (b.bar ? 1 : 0.35 + 0.65 * Math.min(1, rise));
    const color = b.bar ? '#ffc21a' : '#ff5a3c';
    const edge = (p: typeof near, side: number, h: number): Pt => {
      const q = this.project(b.lane + side * half, p === near ? b.depth : back, W);
      return [q.x, q.y - h * q.k];
    };
    const quad = (pts: Pt[], fill: string) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };
    ctx.save();
    const alpha = Math.min(1, (1.02 - b.depth) * 6);
    ctx.globalAlpha = alpha;
    if (!this.flying) {
      quad([edge(near, -1.05, -2), edge(near, 1.05, -2), edge(far, 1.05, 0), edge(far, -1.05, 0)], 'rgba(0, 0, 0, 0.5)');
      ctx.globalAlpha = alpha * (0.35 + 0.2 * Math.sin(time * 22));
      quad([edge(near, -1.1, -4), edge(near, 1.1, -4), edge(far, 1.1, 2), edge(far, -1.1, 2)], color);
      ctx.globalAlpha = alpha;
    }
    if (rise > 0.03) {
      if (under || hangs) quad([edge(far, -1, h0), edge(far, 1, h0), edge(near, 1, h0), edge(near, -1, h0)], '#1b2438');
      else quad([edge(far, -1, h1), edge(far, 1, h1), edge(near, 1, h1), edge(near, -1, h1)], '#3a4764');
      const face = (u: number, v: number): Pt => edge(near, u * 2 - 1, h0 + (h1 - h0) * v);
      quad([face(0, 0), face(1, 0), face(1, 1), face(0, 1)], '#10182a');
      ctx.globalAlpha = alpha * 0.17;
      ctx.fillStyle = color;
      ctx.fill();
      ctx.globalAlpha = alpha * 0.65;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1, 2.2 * near.k);
      ctx.beginPath();
      const bars = b.bar ? 16 : 6;
      for (let i = 1; i < bars; i++) {
        const [from, to] = hangs ? [0.05, 0.3 + ((i * 37) % 40) / 100] : [0.95, 0.7 - ((i * 37) % 40) / 100];
        ctx.moveTo(...face(i / bars, from));
        ctx.lineTo(...face(i / bars, to));
      }
      ctx.stroke();
      const scan = (time * 1.1) % 1;
      ctx.globalAlpha = alpha * (1 - scan);
      ctx.strokeStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(...face(0, hangs ? scan : 1 - scan));
      ctx.lineTo(...face(1, hangs ? scan : 1 - scan));
      ctx.stroke();
      ctx.globalAlpha = alpha;
      glowLine(ctx, [face(0, 0), face(0, 1), face(1, 1), face(1, 0), face(0, 0)], color, Math.max(1.5, 3.2 * near.k));
    }
    if (!this.flying && b.depth < 0.8 && b.depth > 0.1) {
      const size = Math.round(13 + 13 * near.k);
      const ly = near.y - (h1 + 12) * near.k;
      ctx.globalAlpha = 0.75 + 0.25 * Math.sin(time * 16);
      ctx.textAlign = 'center';
      ctx.fillStyle = color;
      ctx.font = `900 ${size}px NeonStand, sans-serif`;
      ctx.fillText(b.bar ? 'JUMP!' : '< STEER >', b.bar ? W / 2 - this.lane * 20 : near.x, Math.max(190, ly));
    }
    ctx.restore();
  }

  private drawRaider(ctx: CanvasRenderingContext2D, r: Raider, W: number, time: number): void {
    const { x, y, k } = this.project(r.lane, r.depth, W);
    const hit = r.flash > 0;
    const mode = this.stage.mode;
    const dead = r.hp <= 0;
    const lift = mode === 'plane' ? 60 + Math.sin(time * 2 + r.id) * 14 - r.wreck * r.wreck * 70 : 0;
    const over = this.blocks.find((b) => Math.abs(b.depth - r.depth) < 0.075 && (b.bar || Math.abs(b.lane - r.lane) < b.half + 0.2));
    const clear = over ? Math.cos(((over.depth - r.depth) / 0.075) * (Math.PI / 2)) * (over.span ? (over.span[1] < 120 ? over.span[1] - 8 : over.span[0] - 118) : over.bar ? 58 : 118) : 0;
    const hop = dead && mode !== 'plane' ? Math.sin(Math.min(1, r.wreck * 1.4) * Math.PI) * 46 : clear;
    const bounce = mode === 'plane' || dead ? 0 : Math.sin(time * 31 + r.id * 2) * 0.7;

    const [wide, tall] = BULK[mode];
    if (mode !== 'plane' && hop > 4) {
      const half = (mode === 'car' ? 66 : 26) * k * wide;
      const g = ctx.createRadialGradient(x, y, 0, x, y, half);
      g.addColorStop(0, 'rgba(0, 0, 0, 0.75)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.save();
      ctx.translate(0, y * 0.82);
      ctx.scale(1, 0.18);
      ctx.fillStyle = g;
      ctx.fillRect(x - half, y - half, half * 2, half * 2);
      ctx.restore();
    }

    if (r.hp <= 2) this.drawSmoke(ctx, x, y - (lift + 34 + hop) * k, k, time + r.id, dead);

    ctx.save();
    ctx.translate(x, y - (lift + hop + bounce) * k);
    ctx.scale(k * wide, k * tall);
    const steer = Math.max(-0.35, Math.min(0.35, (r.goal - r.lane) * 0.6)) * (r.evade > 0 ? 1.6 : 0.5);
    if (dead && mode !== 'plane') ctx.translate(0, -24);
    ctx.rotate(dead ? r.spin * r.wreck * 4.2 : steer);
    if (dead && mode !== 'plane') ctx.translate(0, 24);
    if (dead) ctx.globalAlpha = Math.max(0, Math.min(1, (1.1 - r.wreck) * 3));

    let muzzle: Pt = [0, 4];
    if (mode === 'plane') {
      drawFighterJet(ctx, { paint: r.color, accent: '#ffe600', style: JET_CLAW, hit }, dead ? r.wreck * 6 : steer, time, { yaw: -Math.PI / 2, pitch: 0.2, scale: 0.95 });
      muzzle = this.tailGun(ctx, -6, r, hit);
    } else if (mode === 'car') {
      this.carTail(ctx, r.color, hit);
      muzzle = this.tailGun(ctx, -44, r, hit);
    } else {
      this.bikeTail(ctx, r.color, hit, time, true);
      muzzle = this.tailGun(ctx, -64, r, hit);
    }
    if (r.aim > 0 && !dead) {
      const pulse = 1 - r.aim / 0.55;
      const g = ctx.createRadialGradient(muzzle[0], muzzle[1], 0, muzzle[0], muzzle[1], 6 + pulse * 16);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.35, '#ff5a3c');
      g.addColorStop(1, 'rgba(255, 60, 40, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(muzzle[0] - 24, muzzle[1] - 24, 48, 48);
    }
    ctx.restore();

    if (dead) {
      if (r.wreck < 0.55) this.drawFireball(ctx, x, y - (lift + 34 + hop) * k, k, r.wreck / 0.55, r.id);
      return;
    }
    if (r.id === this.locked) {
      const cy = y - (lift + (mode === 'plane' ? 0 : 42 * tall)) * k;
      const s = 44 * k * tall + 8;
      ctx.strokeStyle = '#ffe600';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        ctx.moveTo(x + sx * s, cy + sy * s * 0.55);
        ctx.lineTo(x + sx * s, cy + sy * s);
        ctx.lineTo(x + sx * s * 0.55, cy + sy * s);
      }
      ctx.stroke();
      ctx.fillStyle = 'rgba(5, 8, 20, 0.8)';
      ctx.fillRect(x - 22, cy - s - 11, 44, 5);
      ctx.fillStyle = '#ffe600';
      ctx.fillRect(x - 22, cy - s - 11, (44 * Math.max(0, r.hp)) / RAIDER_HP, 5);
    }
  }

  private drawSmoke(ctx: CanvasRenderingContext2D, x: number, y: number, k: number, t: number, heavy: boolean): void {
    for (let i = 0; i < 7; i++) {
      const life = (t * 1.3 + i / 7) % 1;
      const r = (8 + life * 26) * k;
      const px = x + Math.sin(i * 2.1 + t) * 9 * k;
      const py = y - life * 74 * k;
      const g = ctx.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, `rgba(${heavy ? '34, 32, 36' : '92, 92, 100'}, ${0.55 * (1 - life)})`);
      g.addColorStop(1, 'rgba(40, 40, 46, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(px - r, py - r, r * 2, r * 2);
    }
  }

  private drawFireball(ctx: CanvasRenderingContext2D, x: number, y: number, k: number, t: number, seed: number): void {
    ctx.save();
    ctx.globalAlpha = 1 - t * t;
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4 + seed;
      const reach = (10 + t * 46) * k * (0.5 + (i % 3) * 0.3);
      const px = x + Math.cos(a) * reach;
      const py = y + Math.sin(a) * reach * 0.8 - t * 20 * k;
      const r = (16 + (1 - t) * 24) * k;
      const g = ctx.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, 'rgba(255, 246, 208, 0.95)');
      g.addColorStop(0.35, 'rgba(255, 168, 52, 0.85)');
      g.addColorStop(0.7, 'rgba(196, 58, 24, 0.5)');
      g.addColorStop(1, 'rgba(60, 20, 16, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(px - r, py - r, r * 2, r * 2);
    }
    ctx.fillStyle = '#20242e';
    for (let i = 0; i < 10; i++) {
      const a = i * 1.9 + seed;
      ctx.fillRect(x + Math.cos(a) * t * 120 * k, y + Math.sin(a) * t * 80 * k + t * t * 60 * k, 5 * k, 3 * k);
    }
    ctx.restore();
  }

  private riderBack(ctx: CanvasRenderingContext2D, look: FighterLook): void {
    const w = (c: string) => c;
    const base = -46;
    const top = base - 30;
    const cloth = ctx.createLinearGradient(-18, 0, 18, 0);
    cloth.addColorStop(0, '#10141d');
    cloth.addColorStop(0.35, '#3d4658');
    cloth.addColorStop(1, '#0c0f16');
    ctx.fillStyle = cloth;
    ctx.beginPath();
    ctx.moveTo(-10, base + 4);
    ctx.bezierCurveTo(-13, base - 10, -17, top + 12, -17, top + 5);
    ctx.quadraticCurveTo(-14, top - 1, -5, top - 2);
    ctx.lineTo(5, top - 2);
    ctx.quadraticCurveTo(14, top - 1, 17, top + 5);
    ctx.bezierCurveTo(17, top + 12, 13, base - 10, 10, base + 4);
    ctx.fill();
    glowLine(ctx, [[0, top + 4], [0, base - 4]], look.glow, 1.8);
    glowLine(ctx, [[-13, top + 6], [-6, top + 14], [6, top + 14], [13, top + 6]], look.glow, 1.4);
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#262d3b';
    ctx.lineWidth = 7.5;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * 14, top + 6);
      ctx.lineTo(s * 26, top + 20);
      ctx.lineTo(s * 24, top + 30);
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
    ctx.fillStyle = w('#0c0f16');
    ctx.fillRect(-4, top - 6, 8, 6);
    const hy = top - 13;
    const dome = ctx.createRadialGradient(-4, hy - 5, 1, 0, hy, 13);
    dome.addColorStop(0, w('#aab6cc'));
    dome.addColorStop(0.35, w('#48536a'));
    dome.addColorStop(1, w('#0d1119'));
    ctx.fillStyle = dome;
    ctx.beginPath();
    ctx.moveTo(-10, hy);
    ctx.bezierCurveTo(-10, hy - 14, 10, hy - 14, 10, hy);
    ctx.lineTo(8.5, hy + 7);
    ctx.lineTo(4, hy + 10.5);
    ctx.lineTo(-4, hy + 10.5);
    ctx.lineTo(-8.5, hy + 7);
    ctx.fill();
    glowLine(ctx, [[-6, hy - 6], [0, hy + 4], [6, hy - 6]], look.glow, 1.3);
  }

  private tailGun(ctx: CanvasRenderingContext2D, deck: number, r: Raider, hit: boolean): Pt {
    const w = (c: string) => (hit ? '#ffffff' : c);
    const up = r.up * r.up * (3 - 2 * r.up);
    const y = deck - 26 * up;
    if (up < 0.02) {
      ctx.fillStyle = w('#0a0d14');
      ctx.fillRect(-13, deck - 2, 26, 3);
      return [0, deck];
    }
    ctx.fillStyle = w('#05070b');
    ctx.fillRect(-17, deck - 3, 34, 5);
    ctx.fillStyle = w('#2b3447');
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.translate(s * 17, deck - 2);
      ctx.rotate(s * 0.9 * up);
      ctx.fillRect(s > 0 ? 0 : -9, -2, 9, 3);
      ctx.restore();
      ctx.strokeStyle = w('#7c8aa6');
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(s * 9, deck);
      ctx.lineTo(s * 5, y + 5);
      ctx.stroke();
    }
    const recoil = Math.max(0, r.hot - 0.33) * 26;
    const shell = ctx.createLinearGradient(0, y - 11, 0, y + 9);
    shell.addColorStop(0, w('#a7b4cc'));
    shell.addColorStop(0.35, w('#3b465c'));
    shell.addColorStop(1, w('#0f141e'));
    ctx.fillStyle = shell;
    ctx.beginPath();
    ctx.moveTo(-17, y - 2);
    ctx.lineTo(-10, y - 11 + recoil);
    ctx.lineTo(10, y - 11 + recoil);
    ctx.lineTo(17, y - 2);
    ctx.lineTo(12, y + 9);
    ctx.lineTo(-12, y + 9);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(205, 220, 246, 0.6)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    for (const s of [-1, 1]) {
      ctx.fillStyle = w('#66748f');
      ctx.beginPath();
      ctx.arc(s * 6.5, y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = r.hot > 0.3 ? '#fff1c4' : '#020306';
      ctx.beginPath();
      ctx.arc(s * 6.5, y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    glowLine(ctx, [[-8, y - 8], [8, y - 8]], r.color, 1.4);
    return [0, y];
  }

  private bikeTail(ctx: CanvasRenderingContext2D, color: string, hit: boolean, time: number, closed: boolean): void {
    const w = (c: string) => (hit ? '#ffffff' : c);
    if (closed) {
      const dome = ctx.createLinearGradient(-20, -92, 20, -50);
      dome.addColorStop(0, w('#6d7d9c'));
      dome.addColorStop(0.3, w('#1a2436'));
      dome.addColorStop(1, w('#05070c'));
      ctx.fillStyle = dome;
      ctx.beginPath();
      ctx.moveTo(-23, -50);
      ctx.bezierCurveTo(-23, -78, -12, -93, 0, -93);
      ctx.bezierCurveTo(12, -93, 23, -78, 23, -50);
      ctx.fill();
      glowLine(ctx, [[-22, -54], [-17, -76], [-8, -89], [8, -89], [17, -76], [22, -54]], color, 1.6);
    }
    const rubber = ctx.createLinearGradient(-16, 0, 16, 0);
    rubber.addColorStop(0, w('#050608'));
    rubber.addColorStop(0.4, w('#343841'));
    rubber.addColorStop(1, w('#07080b'));
    ctx.fillStyle = rubber;
    ctx.beginPath();
    ctx.roundRect(-15, -48, 30, 48, 11);
    ctx.fill();
    ctx.strokeStyle = w('#0a0b0f');
    ctx.lineWidth = 1.3;
    glowLine(ctx, [[0, -45], [0, -3]], hit ? '#ffffff' : color, 3.4);
    for (const x of [-12.5, 12.5]) glowLine(ctx, [[x, -40], [x, -8]], hit ? '#ffffff' : color, 1.2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.fillRect(-1.2, -44 + ((time * 150) % 34), 2.4, 8);
    ctx.fillStyle = w('#4b5568');
    ctx.fillRect(-20, -38, 4, 26);
    ctx.fillRect(16, -38, 4, 26);
    for (const s of [-1, 1]) {
      const pipe = ctx.createRadialGradient(s * 23, -33, 0, s * 23, -33, 6);
      pipe.addColorStop(0, hit ? '#ffffff' : '#ffb15a');
      pipe.addColorStop(0.5, w('#2a1a14'));
      pipe.addColorStop(1, w('#8b95a8'));
      ctx.fillStyle = pipe;
      ctx.beginPath();
      ctx.arc(s * 23, -33, 5.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = w('#1d222d');
      ctx.beginPath();
      ctx.moveTo(s * 11, -46);
      ctx.quadraticCurveTo(s * 25, -40, s * 22, -26);
      ctx.lineTo(s * 25, -18);
      ctx.lineTo(s * 17, -18);
      ctx.quadraticCurveTo(s * 16, -32, s * 8, -38);
      ctx.fill();
    }
    ctx.save();
    ctx.translate(0, -14);
    ctx.scale(1.35, 1.1);
    const shell = ctx.createLinearGradient(0, -52, 0, -34);
    shell.addColorStop(0, w('#8391aa'));
    shell.addColorStop(0.3, w('#2b3343'));
    shell.addColorStop(1, w('#0b0e14'));
    ctx.fillStyle = shell;
    ctx.beginPath();
    ctx.moveTo(-15, -46);
    ctx.quadraticCurveTo(0, -54, 15, -46);
    ctx.lineTo(8, -34);
    ctx.lineTo(-8, -34);
    ctx.fill();
    ctx.fillStyle = w('#d8dde6');
    ctx.fillRect(-6, -36, 12, 6);
    glowLine(ctx, [[-11, -43], [0, -40.5], [11, -43]], '#ff3b30', 2.4);
    glowLine(ctx, [[-14, -46.5], [-9, -36]], color, 1.2);
    glowLine(ctx, [[14, -46.5], [9, -36]], color, 1.2);
    ctx.restore();
  }

  private carTail(ctx: CanvasRenderingContext2D, color: string, hit: boolean): void {
    const w = (c: string) => (hit ? '#ffffff' : c);
    for (const s of [-1, 1]) {
      const rubber = ctx.createLinearGradient(s * 45 - 15, 0, s * 45 + 15, 0);
      rubber.addColorStop(0, w('#050608'));
      rubber.addColorStop(0.5, w('#30343d'));
      rubber.addColorStop(1, w('#050608'));
      ctx.fillStyle = rubber;
      ctx.beginPath();
      ctx.roundRect(s * 45 - 15, -36, 30, 36, 8);
      ctx.fill();
      glowLine(ctx, [[s * 45, -20], [s * 45, -2]], hit ? '#ffffff' : color, 3);
    }
    const roof = ctx.createLinearGradient(0, -58, 0, -38);
    roof.addColorStop(0, w('#7d8aa3'));
    roof.addColorStop(1, w('#1c2230'));
    ctx.fillStyle = roof;
    ctx.beginPath();
    ctx.moveTo(-34, -38);
    ctx.bezierCurveTo(-28, -56, -20, -58, 0, -58);
    ctx.bezierCurveTo(20, -58, 28, -56, 34, -38);
    ctx.fill();
    const glass = ctx.createLinearGradient(-24, -54, 20, -38);
    glass.addColorStop(0, w('#0a0e16'));
    glass.addColorStop(0.5, w('#33445e'));
    glass.addColorStop(1, w('#0b1019'));
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.moveTo(-28, -39);
    ctx.bezierCurveTo(-23, -52, -18, -54, 0, -54);
    ctx.bezierCurveTo(18, -54, 23, -52, 28, -39);
    ctx.fill();
    const shell = ctx.createLinearGradient(0, -42, 0, -8);
    shell.addColorStop(0, w('#8b98b1'));
    shell.addColorStop(0.18, w('#39435a'));
    shell.addColorStop(0.6, w('#171c28'));
    shell.addColorStop(1, w('#07090e'));
    ctx.fillStyle = shell;
    ctx.beginPath();
    ctx.moveTo(-57, -14);
    ctx.bezierCurveTo(-61, -30, -52, -40, -34, -41);
    ctx.lineTo(34, -41);
    ctx.bezierCurveTo(52, -40, 61, -30, 57, -14);
    ctx.lineTo(42, -7);
    ctx.lineTo(-42, -7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(210, 222, 245, 0.45)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-50, -35);
    ctx.quadraticCurveTo(0, -43, 50, -35);
    ctx.stroke();
    ctx.fillStyle = w('#12060a');
    ctx.fillRect(-52, -30, 104, 7);
    glowLine(ctx, [[-50, -27], [-22, -26]], '#ff3b30', 3);
    glowLine(ctx, [[22, -26], [50, -27]], '#ff3b30', 3);
    ctx.fillStyle = w('#d8dde6');
    ctx.fillRect(-11, -21, 22, 7);
    ctx.fillStyle = w('#05060a');
    ctx.fillRect(-34, -12, 68, 6);
    ctx.fillStyle = w('#59647b');
    for (let i = -3; i <= 3; i++) ctx.fillRect(i * 9 - 1, -12, 2, 7);
    for (const s of [-1, 1]) {
      const pipe = ctx.createRadialGradient(s * 27, -12, 0, s * 27, -12, 5);
      pipe.addColorStop(0, hit ? '#ffffff' : '#ff9c4a');
      pipe.addColorStop(0.55, w('#241512'));
      pipe.addColorStop(1, w('#9aa5b8'));
      ctx.fillStyle = pipe;
      ctx.beginPath();
      ctx.arc(s * 27, -12, 4.6, 0, Math.PI * 2);
      ctx.fill();
    }
    glowLine(ctx, [[-56, -17], [-44, -9], [44, -9], [56, -17]], color, 2);
    glowLine(ctx, [[-57, -15], [-57, -29], [-49, -38], [-34, -41], [-26, -53], [-14, -58], [14, -58], [26, -53], [34, -41], [49, -38], [57, -29], [57, -15]], color, 2.2);
  }

  private drawCockpit(ctx: CanvasRenderingContext2D, W: number, H: number, time: number, look: FighterLook): void {
    const mode = this.stage.mode;
    const cx = W / 2 + this.tilt * 60;
    const bob = Math.sin(time * 23) * 1.2 + this.recoil * 6;
    ctx.save();
    ctx.translate(cx, H + bob);
    ctx.rotate(this.tilt * 0.8);
    const dark = ctx.createLinearGradient(0, -110, 0, 0);
    dark.addColorStop(0, '#33405a');
    dark.addColorStop(0.3, '#151c2b');
    dark.addColorStop(1, '#05070d');
    ctx.fillStyle = dark;

    if (mode === 'cycle') {
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(s * 26, -52);
        ctx.lineTo(s * 150, -78);
        ctx.lineTo(s * 156, -62);
        ctx.lineTo(s * 30, -30);
        ctx.fill();
        ctx.beginPath();
        ctx.roundRect(s * 134 - 21, -92, 42, 34, 10);
        ctx.fill();
        glowLine(ctx, [[s * 118, -80], [s * 150, -86]], look.glow, 2);
        ctx.beginPath();
        ctx.moveTo(s * 128, -60);
        ctx.lineTo(s * 200, 10);
        ctx.lineTo(s * 150, 10);
        ctx.lineTo(s * 112, -58);
        ctx.fill();
        glowLine(ctx, [[s * 128, -48], [s * 168, 4]], look.glow, 2);
      }
      ctx.beginPath();
      ctx.moveTo(-64, 6);
      ctx.lineTo(-46, -70);
      ctx.lineTo(46, -70);
      ctx.lineTo(64, 6);
      ctx.fill();
    } else if (mode === 'car') {
      ctx.beginPath();
      ctx.moveTo(-W * 0.42, 14);
      ctx.bezierCurveTo(-W * 0.3, -70, -W * 0.16, -86, 0, -86);
      ctx.bezierCurveTo(W * 0.16, -86, W * 0.3, -70, W * 0.42, 14);
      ctx.fill();
      for (const s of [-1, 1]) glowLine(ctx, [[s * 60, -80], [s * 90, -40], [s * 110, 6]], look.glow, 2.2);
      glowLine(ctx, [[-W * 0.36, -14], [-W * 0.24, -60], [-60, -80], [60, -80], [W * 0.24, -60], [W * 0.36, -14]], look.glow, 2.4);
    } else {
      ctx.beginPath();
      ctx.moveTo(-220, 14);
      ctx.lineTo(-120, -62);
      ctx.lineTo(120, -62);
      ctx.lineTo(220, 14);
      ctx.fill();
      glowLine(ctx, [[-214, 8], [-120, -60], [120, -60], [214, 8]], look.glow, 2.2);
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(s * 200, 0);
        ctx.lineTo(s * W * 0.46, -H);
        ctx.lineTo(s * W * 0.5, -H);
        ctx.lineTo(s * 236, 0);
        ctx.fill();
        glowLine(ctx, [[s * 200, 0], [s * W * 0.46, -H]], look.glow, 1.4);
      }
    }
    ctx.fillStyle = '#2b364b';
    ctx.beginPath();
    ctx.moveTo(-13, -50);
    ctx.lineTo(-7, -112);
    ctx.lineTo(7, -112);
    ctx.lineTo(13, -50);
    ctx.fill();
    glowLine(ctx, [[0, -60], [0, -106]], look.glow, 2.4);
    if (this.recoil > 0.5) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, -116, 11 * this.recoil, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
