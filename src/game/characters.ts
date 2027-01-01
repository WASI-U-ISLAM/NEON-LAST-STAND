import { quality } from './quality';

type Pt = [number, number];
type Limb = [number, number];

export interface Pose {
  lean: number;
  drop: number; // how far the hips sink
  nearLeg: Limb;
  farLeg: Limb;
  nearArm: Limb;
  farArm: Limb;
  head: number;
}

export type Helmet = 'crest' | 'sweep' | 'ridge' | 'slit' | 'skater' | 'bastion' | 'fang' | 'crown';
export type Held = 'none' | 'gun' | 'blade' | 'bat' | 'shield';

export interface FighterLook {
  glow: string;
  accent: string;
  helmet: Helmet;
  armor: number; // 0 light suit, 1 flight harness, 2 heavy plates
  bulk: number; // 1 = normal
  held: Held;
  wheels?: boolean;
  coat?: boolean;
  hit: boolean;
  belt?: string;
  variant?: number;
  flow?: number;
  t?: number;
  jetpack?: boolean;
}

export const VARIANTS = [
  { name: 'RUNNER', style: 'scarf / athletic sprint' },
  { name: 'GHOST', style: 'hooded coat / silent dash' },
  { name: 'TITAN', style: 'heavy plate / power stomp' },
  { name: 'ACE', style: 'white flight rig / long bounds' },
] as const;

interface Tone {
  suit: string;
  far: string;
  arm: string;
  plate: string;
  light: string;
}
const TONES: Tone[] = [
  { suit: '#1b2334', far: '#121826', arm: '#222c40', plate: '#303c54', light: '#6a7da1' },
  { suit: '#17131f', far: '#0e0b14', arm: '#1e1829', plate: '#2c2439', light: '#6d5d8c' },
  { suit: '#262a31', far: '#171a1f', arm: '#30353d', plate: '#5a6370', light: '#a3afc0' },
  { suit: '#39445a', far: '#232b3a', arm: '#56637d', plate: '#c3cede', light: '#ffffff' },
];
const toneOf = (look: FighterLook): Tone => TONES[look.variant ?? 0];

export function glowLine(
  ctx: CanvasRenderingContext2D,
  pts: Pt[],
  color: string,
  width: number,
  close = false
): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  if (close) ctx.closePath();
  strokeGlow(ctx, color, width);
}

export function strokeGlow(ctx: CanvasRenderingContext2D, color: string, width: number): void {
  const alpha = ctx.globalAlpha;
  const { glow } = quality.current;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color;
  if (glow === 1) {
    ctx.lineWidth = width * 1.2;
    ctx.stroke();
    return;
  }
  ctx.globalAlpha = alpha * 0.22;
  ctx.lineWidth = width * 3.6;
  ctx.stroke();
  ctx.globalAlpha = alpha;
  ctx.lineWidth = width;
  ctx.stroke();
  if (glow === 2) return;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.lineWidth = width * 0.35;
  ctx.stroke();
}

function shape(ctx: CanvasRenderingContext2D, pts: Pt[], fill: string | CanvasGradient): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

const along = ([x, y]: Pt, angle: number, len: number): Pt => [
  x + Math.sin(angle) * len,
  y + Math.cos(angle) * len,
];

function segment(ctx: CanvasRenderingContext2D, a: Pt, b: Pt, ra: number, rb: number, fill: string): void {
  const t = Math.atan2(b[1] - a[1], b[0] - a[0]);
  ctx.beginPath();
  ctx.arc(a[0], a[1], ra, t + Math.PI / 2, t - Math.PI / 2);
  ctx.arc(b[0], b[1], rb, t - Math.PI / 2, t + Math.PI / 2);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (quality.current.glow === 1) return;
  ctx.strokeStyle = 'rgba(150, 175, 215, 0.3)';
  ctx.lineWidth = 0.7;
  ctx.stroke();
}

function plate(ctx: CanvasRenderingContext2D, a: Pt, b: Pt, r: number, t0: number, t1: number, look: FighterLook): void {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const d: Pt = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  const n: Pt = [d[1], -d[0]];
  const at = (t: number, off: number): Pt => [a[0] + d[0] * len * t + n[0] * off, a[1] + d[1] * len * t + n[1] * off];
  shape(ctx, [at(t0, r * 0.2), at(t0 + 0.08, r * 1.25), at(t1 - 0.1, r * 1.05), at(t1, r * 0.1), at((t0 + t1) / 2, -r * 0.3)], look.hit ? '#ffffff' : toneOf(look).plate);
  if (!look.hit) {
    ctx.strokeStyle = toneOf(look).light;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(...at(t0 + 0.08, r * 1.15));
    ctx.lineTo(...at(t1 - 0.1, r * 0.95));
    ctx.stroke();
  }
}

function drawLeg(ctx: CanvasRenderingContext2D, hip: Pt, leg: Limb, look: FighterLook, near: boolean): void {
  const k = look.bulk;
  const knee = along(hip, leg[0], 22);
  const ankle = along(knee, leg[1], 21);
  const suit = look.hit ? '#ffffff' : near ? toneOf(look).suit : toneOf(look).far;
  segment(ctx, hip, knee, 6.6 * k, 4.6 * k, suit);
  segment(ctx, knee, ankle, 4.8 * k, 3.1 * k, suit);
  if (near) {
    plate(ctx, hip, knee, 5.4 * k, 0.18, 0.8, look);
    plate(ctx, knee, ankle, 4.4 * k, 0.06, 0.92, look);
    if (look.armor === 2) segment(ctx, along(knee, leg[0], -1), along(knee, leg[1], 3), 4.6 * k, 3.8 * k, look.hit ? '#ffffff' : toneOf(look).light);
  }
  const tilt = Math.max(-0.9, Math.min(0.9, leg[1] * -0.55));
  ctx.save();
  ctx.translate(ankle[0], ankle[1]);
  ctx.rotate(tilt);
  shape(ctx, [[-4, -3], [3, -4], [10, 1.4], [10, 4], [-5, 4]], look.hit ? '#ffffff' : near ? toneOf(look).plate : toneOf(look).far);
  if (look.wheels) {
    for (const wx of [-2, 7]) {
      ctx.beginPath();
      ctx.arc(wx, 5, 2.6, 0, Math.PI * 2);
      strokeGlow(ctx, look.glow, 1.4);
    }
  } else {
    glowLine(ctx, [[-4, 3.6], [9.5, 3.6]], look.glow, near ? 1.5 : 1);
  }
  ctx.restore();
  ctx.globalAlpha *= near ? 1 : 0.5;
  glowLine(ctx, [along(hip, leg[0], 7), along(hip, leg[0], 17)], look.glow, 1.3);
  glowLine(ctx, [along(knee, leg[1], 5), along(knee, leg[1], 15)], look.glow, 1.3);
  ctx.globalAlpha /= near ? 1 : 0.5;
}

function drawArm(ctx: CanvasRenderingContext2D, shoulder: Pt, arm: Limb, look: FighterLook, near: boolean): Pt {
  const k = look.bulk;
  const elbow = along(shoulder, arm[0], 15);
  const hand = along(elbow, arm[1], 14);
  const suit = look.hit ? '#ffffff' : near ? toneOf(look).arm : toneOf(look).far;
  segment(ctx, shoulder, elbow, 4.7 * k, 3.5 * k, suit);
  segment(ctx, elbow, hand, 3.7 * k, 2.6 * k, suit);
  if (near) plate(ctx, elbow, hand, 3.6 * k, 0.1, 0.85, look);
  segment(ctx, hand, along(hand, arm[1], 2.5), 2.9 * k, 2.6 * k, look.hit ? '#ffffff' : near ? '#46546f' : '#1f2839');
  if (near) {
    ctx.beginPath();
    ctx.arc(shoulder[0], shoulder[1], (look.armor === 2 ? 7.6 : 5.6) * k, Math.PI * 0.85, Math.PI * 2.05);
    ctx.closePath();
    ctx.fillStyle = look.hit ? '#ffffff' : toneOf(look).plate;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(shoulder[0], shoulder[1], (look.armor === 2 ? 7.6 : 5.6) * k, Math.PI * 1.05, Math.PI * 1.9);
    strokeGlow(ctx, look.armor === 2 ? look.accent : look.glow, 1.2);
    glowLine(ctx, [along(elbow, arm[1], 3), along(elbow, arm[1], 11)], look.glow, 1.3);
  }
  return hand;
}

export function drawHelmet(ctx: CanvasRenderingContext2D, look: FighterLook, x: number, y: number, tilt: number): void {
  const { helmet, glow, accent, hit } = look;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  const s = 1.06 * Math.sqrt(look.bulk);
  ctx.scale(s, s);

  if (helmet === 'sweep') {
    ctx.beginPath();
    ctx.moveTo(-7, -4);
    ctx.quadraticCurveTo(-20, -6, -23, 9);
    strokeGlow(ctx, accent, 2.2);
    ctx.beginPath();
    ctx.moveTo(-8, -1);
    ctx.quadraticCurveTo(-17, 0, -19, 12);
    strokeGlow(ctx, glow, 1.4);
  }
  if (helmet === 'crest') {
    shape(ctx, [[-3, -9], [-15, -15], [-10, -4]], hit ? '#ffffff' : toneOf(look).plate);
    glowLine(ctx, [[-4, -9], [-15, -15]], glow, 1.2);
  }
  if (helmet === 'ridge') {
    shape(ctx, [[5, -9], [0, -15], [-9, -12], [-10, -3]], hit ? '#ffffff' : toneOf(look).plate);
    glowLine(ctx, [[4, -11], [0, -14.5], [-9, -11.5]], accent, 1.3);
  }
  if (helmet === 'fang') {
    shape(ctx, [[-5, -7], [-13, -17], [-10, -2]], hit ? '#ffffff' : toneOf(look).plate);
    shape(ctx, [[2, -9], [-2, -19], [-6, -8]], hit ? '#ffffff' : toneOf(look).plate);
    glowLine(ctx, [[-2, -18], [-5, -9]], glow, 1.1);
  }
  if (helmet === 'crown') {
    for (const [bx, h] of [[-7, 9], [-2, 13], [4, 9]]) {
      shape(ctx, [[bx - 2.5, -7], [bx - 1, -8 - h], [bx + 2.5, -7]], hit ? '#ffffff' : toneOf(look).light);
      glowLine(ctx, [[bx - 1, -8 - h], [bx, -9]], accent, 1.1);
    }
  }

  const shell = ctx.createLinearGradient(-6, -11, 6, 10);
  shell.addColorStop(0, hit ? '#ffffff' : '#46546e');
  shell.addColorStop(0.35, hit ? '#ffffff' : '#1a2131');
  shell.addColorStop(1, hit ? '#ffffff' : '#080b12');
  ctx.beginPath();
  if (helmet === 'bastion') {
    ctx.moveTo(-10, -8);
    ctx.lineTo(7, -10);
    ctx.lineTo(11, -3);
    ctx.lineTo(10, 8);
    ctx.lineTo(2, 11);
    ctx.lineTo(-10, 8);
  } else {
    ctx.moveTo(-9.5, 1);
    ctx.bezierCurveTo(-11, -9, -4, -12, 2, -11.5);
    ctx.bezierCurveTo(9, -11, 11.5, -5, 11, 0);
    ctx.lineTo(9, 7);
    ctx.lineTo(3, 10.5);
    ctx.lineTo(-4, 9);
  }
  ctx.closePath();
  ctx.fillStyle = shell;
  ctx.fill();

  const visors: Record<Helmet, Pt[]> = {
    crest: [[0, -5.5], [11, -4.5], [9.6, 3.5], [3, 2]],
    sweep: [[-2, -4], [11, -5.5], [10.4, 0], [5, 4.5]],
    ridge: [[1, -6], [11, -5], [8.5, 6], [5.5, 6], [4, 0]],
    slit: [[-1, -3.5], [11.3, -3], [10.8, 0.6], [-1, 0]],
    skater: [[-4, -6.5], [10.5, -6], [11, -0.5], [-3, 0.5]],
    bastion: [[2, -6], [10.5, -4], [10.5, -1], [5, -1], [5, 7], [2, 7]],
    fang: [[0, -2], [11.3, -5], [10.5, 1], [6, 3]],
    crown: [[-1, -5], [11, -5], [10, 4], [6, 0.5], [0, 0.5]],
  };
  const visor = visors[helmet];
  const hostile = !['crest', 'sweep', 'ridge'].includes(helmet);
  const glass = ctx.createLinearGradient(0, -6, 9, 5);
  glass.addColorStop(0, hostile ? glow : '#0a1020');
  glass.addColorStop(0.5, hostile ? glow : '#1c3a55');
  glass.addColorStop(1, hostile ? '#ffffff' : accent);
  shape(ctx, visor, hit ? '#ffffff' : glass);
  glowLine(ctx, visor, hostile ? accent : glow, 0.9, true);

  if (!hit) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(-0.5, -1.5, 8.2, Math.PI * 1.12, Math.PI * 1.5);
    ctx.stroke();
    ctx.strokeStyle = '#05070c';
    ctx.lineWidth = 1;
    for (const o of [0, 2.4]) {
      ctx.beginPath();
      ctx.moveTo(4 + o, 6);
      ctx.lineTo(3 + o, 9);
      ctx.stroke();
    }
  }
  glowLine(ctx, [[-8.5, 0], [-4, 1.5], [-2, 5.5]], glow, 1);
  ctx.restore();
}

function drawTorso(ctx: CanvasRenderingContext2D, look: FighterLook, len: number): void {
  const k = look.bulk;
  const suit = ctx.createLinearGradient(-10 * k, 0, 12 * k, 0);
  suit.addColorStop(0, look.hit ? '#ffffff' : '#0e131e');
  suit.addColorStop(0.6, look.hit ? '#ffffff' : toneOf(look).arm);
  suit.addColorStop(1, look.hit ? '#ffffff' : toneOf(look).suit);
  shape(ctx, [[-6.5 * k, 3], [6 * k, 3], [6 * k, -8], [10.5 * k, -len + 8], [6 * k, -len], [-6 * k, -len - 1], [-10 * k, -len + 7], [-6 * k, -9]], suit);

  const fill = look.hit ? '#ffffff' : toneOf(look).plate;
  shape(ctx, [[-3 * k, -len + 2], [6.5 * k, -len + 2], [10.6 * k, -len + 9], [6.5 * k, -13], [-1 * k, -15]], fill);
  shape(ctx, [[-1 * k, -11.5], [6 * k, -10], [5.4 * k, -4], [0, -4]], fill);
  if (!look.hit) {
    ctx.strokeStyle = toneOf(look).light;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-2.5 * k, -len + 2.5);
    ctx.lineTo(6.5 * k, -len + 2.5);
    ctx.lineTo(10.2 * k, -len + 9);
    ctx.stroke();
  }
  glowLine(ctx, [[-7.5 * k, -len + 5], [-3.5 * k, -len + 13], [-3.5 * k, -8], [-5.5 * k, -2]], look.glow, 1.5);
  glowLine(ctx, [[3 * k, -len + 7], [6.5 * k, -len + 11], [3 * k, -len + 15]], look.accent, 1.5);
  if (look.armor === 1) {
    glowLine(ctx, [[6 * k, -len + 2], [-2 * k, -12], [5 * k, -3]], look.accent, 1.1);
  } else if (look.armor === 2) {
    shape(ctx, [[-9 * k, -len - 1], [-2 * k, -len - 4], [7 * k, -len - 2], [8 * k, -len + 3], [-9 * k, -len + 4]], look.hit ? '#ffffff' : toneOf(look).light);
  }
  if (look.variant === 2) {
    ctx.beginPath();
    ctx.arc(4 * k, -len + 13, 3.6, 0, Math.PI * 2);
    strokeGlow(ctx, look.accent, 2);
  }
  shape(ctx, [[-7 * k, -1], [6.8 * k, -1], [6.8 * k, 3], [-7 * k, 3]], look.hit ? '#ffffff' : '#2a3448');
  ctx.fillStyle = look.belt ?? look.glow;
  ctx.fillRect(2.5 * k, -0.4, 3.4, 2.8);
}

function drawHeld(ctx: CanvasRenderingContext2D, held: Held, hand: Pt, angle: number, look: FighterLook): void {
  if (held === 'none') return;
  ctx.save();
  ctx.translate(hand[0], hand[1]);
  ctx.rotate(Math.PI / 2 - angle);
  if (held === 'gun') {
    shape(ctx, [[-3, -3], [15, -3.6], [18, -1], [15, 1.4], [4, 1.8], [1, 7], [-3, 6]], look.hit ? '#ffffff' : '#2b364b');
    shape(ctx, [[3, -5.4], [11, -5.4], [12, -3.4], [2, -3.4]], '#0a0e17');
    glowLine(ctx, [[3, -1.2], [16, -1.2]], look.glow, 1.2);
  } else if (held === 'blade') {
    glowLine(ctx, [[2, 0], [34, -3]], look.glow, 2.2);
    shape(ctx, [[-5, -1.6], [3, -2], [3, 2], [-5, 1.6]], '#2b364b');
  } else if (held === 'bat') {
    glowLine(ctx, [[0, 0], [32, -2]], '#ffe600', 3.6);
  }
  ctx.restore();
}

function drawScarf(ctx: CanvasRenderingContext2D, look: FighterLook, neck: Pt): void {
  const t = look.t ?? 0;
  const flow = look.flow ?? 0;
  segment(ctx, [neck[0] - 5, neck[1] + 1], [neck[0] + 7, neck[1]], 3.6, 3.4, look.hit ? '#ffffff' : look.glow);
  for (const n of [0, 1]) {
    const len = 26 + n * 8 + flow * 14;
    const pts: Pt[] = [];
    for (let i = 0; i <= 6; i++) {
      const k = i / 6;
      const wave = Math.sin(t * (6 + flow * 12) - k * 5 + n) * (2 + k * 4);
      pts.push([neck[0] - 5 - len * k * (0.35 + flow * 0.65), neck[1] + len * k * (0.85 - flow * 0.75) + wave]);
    }
    shape(ctx, [...pts, ...pts.map(([x, y], i): Pt => [x, y + 5.5 - i * 0.35]).reverse()], look.hit ? '#ffffff' : n ? look.glow : '#d8e4f5');
  }
}

function drawHood(ctx: CanvasRenderingContext2D, look: FighterLook, head: Pt, tilt: number, back: boolean): void {
  ctx.save();
  ctx.translate(head[0], head[1]);
  ctx.rotate(tilt);
  if (back) {
    shape(ctx, [[4, -16], [-7, -15], [-16, -6], [-15, 8], [-10, 15], [6, 13]], look.hit ? '#ffffff' : '#2a2240');
  } else {
    shape(ctx, [[8, -14], [-2, -17], [-14, -9], [-16, 5], [-10, 15], [0, 14], [-5, 5], [-4, -5], [2, -9]], look.hit ? '#ffffff' : '#4a3d66');
    glowLine(ctx, [[8, -14], [2, -9], [-4, -5], [-5, 5], [0, 14]], look.glow, 1.1);
  }
  ctx.restore();
}

function drawThrusters(ctx: CanvasRenderingContext2D, look: FighterLook, at: Pt, lean: number): void {
  const t = look.t ?? 0;
  const flow = Math.max(0.8, look.flow ?? 0);
  ctx.save();
  ctx.translate(at[0], at[1]);
  ctx.rotate(lean + 0.12);
  for (const x of [-5, 1]) {
    if (look.jetpack) {
      const len = (14 + Math.sin(t * 60 + x) * 4) * flow;
      shape(ctx, [[x - 3, 18], [x, 18 + len * 1.6], [x + 3, 18]], look.glow);
      shape(ctx, [[x - 1.5, 18], [x, 18 + len], [x + 1.5, 18]], '#ffffff');
    }
    shape(ctx, [[x - 3, -8], [x + 2, -10], [x + 4, -4], [x + 4, 14], [x + 2, 18], [x - 3, 18], [x - 4, 12]], look.hit ? '#ffffff' : x < 0 ? '#8b98ad' : '#dbe4f0');
    glowLine(ctx, [[x, -4], [x, 10]], look.accent, 1.1);
  }
  ctx.restore();
}

export function drawTurningFigure(ctx: CanvasRenderingContext2D, pose: Pose, look: FighterLook, yaw: number, disc?: (x: number, y: number, squash: number) => void): void {
  const k = look.bulk;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const tone = toneOf(look);
  const hipY = -47 + pose.drop;
  type V = [f: number, y: number, l: number];
  const flat = ([f, y, l]: V): Pt => [f * c - l * s, y];
  const deep = ([f, , l]: V): number => f * s + l * c;
  const spine = (d: number, l = 0, f = 0): V => [Math.sin(pose.lean) * d + Math.cos(pose.lean) * f, hipY - Math.cos(pose.lean) * d + Math.sin(pose.lean) * f, l];
  const swing = ([f, y, l]: V, a: number, len: number): V => [f + Math.sin(a) * len, y + Math.cos(a) * len, l];
  const hit = (color: string) => (look.hit ? '#ffffff' : color);
  const parts: { z: number; draw: () => void }[] = [];
  const add = (z: number, draw: () => void) => parts.push({ z, draw });
  const bone = (a: V, b: V, ra: number, rb: number, color: string) => {
    const [p, q] = [flat(a), flat(b)];
    if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 1) {
      ctx.beginPath();
      ctx.arc(p[0], p[1], Math.max(ra, rb), 0, Math.PI * 2);
      ctx.fillStyle = hit(color);
      ctx.fill();
    } else segment(ctx, p, q, ra, rb, hit(color));
  };

  for (const side of [1, -1] as const) {
    const leg = side > 0 ? pose.nearLeg : pose.farLeg;
    const hip: V = [0, hipY, side * 5.2 * k];
    const knee = swing(hip, leg[0], 22);
    const ankle = swing(knee, leg[1], 21);
    const toe: V = [ankle[0] + 11, ankle[1] + 2.5, ankle[2]];
    const lit = deep(hip) + 2 > 0;
    add((deep(hip) + deep(knee)) / 2, () => {
      bone(hip, knee, 6.6 * k, 4.8 * k, lit ? tone.suit : tone.far);
      const [a, b] = [flat(hip), flat(knee)];
      glowLine(ctx, [[a[0] + (b[0] - a[0]) * 0.35, a[1] + (b[1] - a[1]) * 0.35], [a[0] + (b[0] - a[0]) * 0.8, a[1] + (b[1] - a[1]) * 0.8]], look.glow, 1.3);
    });
    add((deep(knee) + deep(ankle)) / 2, () => {
      bone(knee, ankle, 4.9 * k, 3.3 * k, lit ? tone.suit : tone.far);
      bone(swing(knee, leg[1], 3), swing(knee, leg[1], 17), 3.4 * k, 2.4 * k, tone.plate);
      bone([ankle[0] - 3, ankle[1] + 1, ankle[2]], toe, 4.2, 3, tone.plate);
      const [h, t] = [flat([ankle[0] - 4, ankle[1] + 5, ankle[2]]), flat([toe[0] + 1, toe[1] + 2.5, toe[2]])];
      glowLine(ctx, [h, t], look.glow, 1.4);
    });
    const arm = side > 0 ? pose.nearArm : pose.farArm;
    const shoulder = spine(25, side * 11.5 * k);
    const elbow = swing(shoulder, arm[0], 15);
    const hand = swing(elbow, arm[1], 14);
    const ahead = deep(shoulder) + 2 > 0;
    add((deep(shoulder) + deep(elbow)) / 2 + side * 0.1, () => {
      bone(shoulder, elbow, 4.8 * k, 3.6 * k, ahead ? tone.arm : tone.far);
      const [x, y] = flat(shoulder);
      ctx.beginPath();
      ctx.arc(x, y, (look.armor === 2 ? 7.4 : 5.6) * k, 0, Math.PI * 2);
      ctx.fillStyle = hit(tone.plate);
      ctx.fill();
    });
    add((deep(elbow) + deep(hand)) / 2 + side * 0.1, () => {
      bone(elbow, hand, 3.8 * k, 2.9 * k, ahead ? tone.arm : tone.far);
      bone(swing(elbow, arm[1], 2), swing(elbow, arm[1], 11), 2.9 * k, 2.3 * k, tone.plate);
      bone(hand, swing(hand, arm[1], 2.5), 3.4 * k, 3.2 * k, tone.light);
    });
  }

  add(0, () => {
    const half = (depth: number, width: number): number => Math.hypot(depth * k * c, width * k * s);
    const rings: [number, number][] = [[-3, half(6.6, 8.6)], [8, half(6, 7.8)], [20, half(10, 12.6)], [27, half(8.6, 12)], [31, half(5, 6.5)]];
    const middle = rings.map(([d]) => flat(spine(d)));
    const left: Pt[] = rings.map(([, w], i) => [middle[i][0] - w, middle[i][1]]);
    const right: Pt[] = rings.map(([, w], i): Pt => [middle[i][0] + w, middle[i][1]]).reverse();
    const wide = rings[2][1];
    const cloth = ctx.createLinearGradient(middle[2][0] - wide, 0, middle[2][0] + wide, 0);
    cloth.addColorStop(0, hit('#0b0f18'));
    cloth.addColorStop(0.45, hit(tone.arm));
    cloth.addColorStop(1, hit('#10151f'));
    shape(ctx, [...left, ...right], cloth);
    const front = s >= 0;
    const face = (d: number, across: number): Pt => flat(spine(d, across * k, (front ? 8.5 : -8.5) * k));
    if (front) {
      shape(ctx, [face(28, -8), face(28, 8), face(19, 9.5), face(13, 4), face(13, -4), face(19, -9.5)], hit(tone.plate));
      shape(ctx, [face(11, -4.5), face(11, 4.5), face(4, 4), face(4, -4)], hit(tone.plate));
      glowLine(ctx, [face(25, -5), face(17, 0), face(25, 5)], look.accent, 1.6);
      glowLine(ctx, [face(29, -9), face(21, -9.5), face(3, -5)], look.glow, 1.3);
      glowLine(ctx, [face(29, 9), face(21, 9.5), face(3, 5)], look.glow, 1.3);
    } else {
      shape(ctx, [face(28, -8), face(28, 8), face(12, 5), face(12, -5)], hit(tone.plate));
      glowLine(ctx, [face(27, 0), face(3, 0)], look.glow, 1.8);
    }
    const [bx, by] = flat(spine(0));
    ctx.fillStyle = hit('#2a3448');
    ctx.fillRect(bx - half(7, 9), by - 1, half(7, 9) * 2, 4);
  });

  if (look.coat) {
    add(-1.5, () => {
      const w = Math.hypot(8 * k * c, 11 * k * s);
      const [tx, ty] = flat(spine(26));
      const flare = 9 + (look.flow ?? 0) * 12;
      shape(ctx, [[tx - w, ty], [tx + w, ty], [tx + w + flare, hipY + 34], [tx, hipY + 29], [tx - w - flare, hipY + 34]], hit(look.variant === 1 ? '#33294a' : '#0a0d15'));
      glowLine(ctx, [[tx + w + flare, hipY + 34], [tx, hipY + 29], [tx - w - flare, hipY + 34]], look.glow, 1.3);
    });
  }
  if (look.variant === 3 || look.jetpack) {
    for (const l of [-5, 5]) {
      const pod = spine(24, l, -13 * k);
      add(deep(pod), () => bone(pod, spine(6, l, -13 * k), 4, 3.4, '#c9d4e4'));
    }
  }
  if (disc) {
    const back = spine(19, 0, -12 * k);
    add(deep(back), () => disc(...flat(back), Math.max(0.2, Math.abs(s))));
  }

  const headAt = spine(42, 0, 1.5);
  add(deep(headAt) + 1, () => {
    const [x, y] = flat(headAt);
    const r = 10.8 * Math.sqrt(k);
    if (look.variant === 1) {
      ctx.beginPath();
      ctx.ellipse(x - c * 3, y + 1, r + 5, r + 6, 0, 0, Math.PI * 2);
      ctx.fillStyle = hit('#4a3d66');
      ctx.fill();
    }
    const dome = ctx.createRadialGradient(x - 4, y - 5, 1, x, y, r);
    dome.addColorStop(0, hit('#8b9bb8'));
    dome.addColorStop(0.4, hit('#27314a'));
    dome.addColorStop(1, hit('#090d16'));
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = dome;
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.clip();
    const on = (a: number, up: number): Pt => [x + Math.cos(yaw - a) * r * 0.98, y + up];
    const seen = [-1.05, -0.6, -0.2, 0.2, 0.6, 1.05].filter((a) => Math.sin(yaw - a) > -0.15);
    if (seen.length > 1) {
      const visor = [...seen.map((a) => on(a, -4.6)), ...[...seen].reverse().map((a) => on(a, 3.4 - Math.abs(a) * 2))];
      shape(ctx, visor, hit('#1c3a55'));
      glowLine(ctx, visor, look.glow, 1.1, true);
    } else {
      glowLine(ctx, [[x + c * 4, y - r + 1], [x, y + r - 3]], look.glow, 1.4);
    }
    ctx.restore();
    if (look.helmet !== 'sweep') {
      const tip: Pt = [x - c * 14, y - 15];
      shape(ctx, [[x - c * 2 - 2.2, y - 9], tip, [x - c * 9 + 2.2, y - 5]], hit(tone.plate));
      glowLine(ctx, [[x - c * 3, y - 9], tip], look.glow, 1.1);
    }
  });
  if (look.variant === 0) add(deep(spine(31, 0, -5)), () => drawScarf(ctx, look, flat(spine(31, 0, -2))));

  parts.sort((a, b) => a.z - b.z);
  for (const part of parts) part.draw();
}

export function handOf(pose: Pose, bulk = 1): Pt {
  const [x, y] = [Math.sin(pose.lean) * 25 - Math.cos(pose.lean) * 4 * bulk, -47 + pose.drop - Math.cos(pose.lean) * 25 - Math.sin(pose.lean) * 4 * bulk];
  return along(along([x, y], pose.nearArm[0], 15), pose.nearArm[1], 14);
}

export function drawFigure(ctx: CanvasRenderingContext2D, pose: Pose, look: FighterLook, backDisc?: (x: number, y: number) => void): void {
  const legLen = 47;
  const torso = 30;
  const hip: Pt = [0, -legLen + pose.drop];
  const up = (d: number, side = 0): Pt => [
    hip[0] + Math.sin(pose.lean) * d + Math.cos(pose.lean) * side,
    hip[1] - Math.cos(pose.lean) * d + Math.sin(pose.lean) * side,
  ];
  if (look.variant === 3 || look.jetpack) drawThrusters(ctx, look, up(torso - 4, -11 * look.bulk), pose.lean);
  drawArm(ctx, up(torso - 5, 4 * look.bulk), pose.farArm, look, false);
  drawLeg(ctx, [hip[0] + 2, hip[1]], pose.farLeg, look, false);
  if (look.coat) {
    const sway = pose.farLeg[0] * 6 + (look.flow ?? 0) * (22 + Math.sin((look.t ?? 0) * 17) * 5);
    shape(ctx, [up(torso - 4, -9 * look.bulk), up(0, -7 * look.bulk), [hip[0] - 20 - sway, hip[1] + 32], [hip[0] - 7 - sway, hip[1] + 35], up(0, 0)], look.hit ? '#ffffff' : look.variant === 1 ? '#33294a' : '#0a0d15');
    glowLine(ctx, [up(torso - 8, -9 * look.bulk), up(0, -8 * look.bulk), [hip[0] - 20 - sway, hip[1] + 32]], look.glow, 1.3);
  }
  drawLeg(ctx, [hip[0] - 1.5, hip[1]], pose.nearLeg, look, true);
  ctx.save();
  ctx.translate(hip[0], hip[1]);
  ctx.rotate(pose.lean);
  drawTorso(ctx, look, torso);
  ctx.restore();
  if (backDisc) backDisc(...up(torso - 11, -12 * look.bulk));
  segment(ctx, up(torso - 1, 1), up(torso + 4, 1), 3.8 * look.bulk, 3.6 * look.bulk, look.hit ? '#ffffff' : toneOf(look).suit);
  const head = up(torso + 12, 1.5);
  const tilt = pose.head + pose.lean * 0.5;
  if (look.variant === 1) drawHood(ctx, look, head, tilt, true);
  drawHelmet(ctx, look, head[0], head[1], tilt);
  if (look.variant === 1) drawHood(ctx, look, head, tilt, false);
  if (look.variant === 0) drawScarf(ctx, look, up(torso + 1, -2));
  const hand = drawArm(ctx, up(torso - 5, -4 * look.bulk), pose.nearArm, look, true);
  drawHeld(ctx, look.held, hand, pose.nearArm[1], look);
  if (look.held === 'shield') {
    ctx.save();
    ctx.globalAlpha *= 0.28;
    shape(ctx, [[20, -84], [29, -72], [29, -16], [20, -5], [17, -44]], look.glow);
    ctx.restore();
    glowLine(ctx, [[20, -84], [29, -72], [29, -16], [20, -5]], look.glow, 2);
  }
}

export type Action =
  | 'idle' | 'run' | 'aim' | 'jab' | 'cross' | 'kick' | 'flykick' | 'throw'
  | 'air' | 'tuck' | 'surge' | 'hurt' | 'windup' | 'lunge' | 'skate' | 'sprint' | 'swing' | 'land' | 'ready' | 'cheer' | 'fly';

function stride(
  w: number,
  armed: boolean,
  k: { reach: number; bias: number; fold: number; lean: number; arms: number; bounce: number }
): Pose {
  const leg = (phase: number): Limb => {
    const thigh = Math.sin(phase) * k.reach + k.bias;
    return [thigh, thigh - 0.2 - Math.max(0, Math.cos(phase - 0.3)) * k.fold];
  };
  const swing = Math.sin(w) * k.arms;
  return {
    lean: k.lean,
    drop: 5 - Math.abs(Math.sin(w)) * k.bounce,
    nearLeg: leg(w),
    farLeg: leg(w + Math.PI),
    nearArm: armed ? [0.55, 1.45] : [-swing - 0.1, -swing + 1.45],
    farArm: [swing - 0.1, swing + 1.45],
    head: -k.lean * 0.55,
  };
}

const RUNS = [
  { reach: 0.95, bias: 0.2, fold: 1.4, lean: 0.3, arms: 0.95, bounce: 5, rate: 10.5 },
  { reach: 0.85, bias: 0.35, fold: 1.5, lean: 0.62, arms: 0, bounce: 2, rate: 12.5 },
  { reach: 0.72, bias: 0.18, fold: 0.95, lean: 0.14, arms: 0.6, bounce: 3, rate: 8 },
  { reach: 1.15, bias: 0.3, fold: 1.2, lean: 0.18, arms: 1.15, bounce: 11, rate: 8.8 },
];
const SPRINTS = [
  { reach: 1.18, bias: 0.3, fold: 1.85, lean: 0.56, arms: 1.3, bounce: 8, rate: 14.5 },
  { reach: 1.05, bias: 0.45, fold: 1.9, lean: 0.92, arms: 0, bounce: 3, rate: 17 },
  { reach: 0.95, bias: 0.3, fold: 1.3, lean: 0.5, arms: 0.95, bounce: 6, rate: 11.5 },
  { reach: 1.4, bias: 0.4, fold: 1.5, lean: 0.36, arms: 1.4, bounce: 17, rate: 11 },
];

function variantPose(action: Action, t: number, armed: boolean, v: number): Pose | null {
  const b = Math.sin(t * 2.6);
  if (action === 'run' || action === 'sprint') {
    const k = (action === 'run' ? RUNS : SPRINTS)[v];
    const pose = stride(t * k.rate, armed, k);
    if (v === 1) {
      const flap = Math.sin(t * 20) * 0.06;
      if (!armed) pose.nearArm = [-1.25 + flap, -1.35 + flap];
      pose.farArm = [-1.0 - flap, -1.15 - flap];
      pose.drop += 7;
    } else if (v === 2 && !armed) {
      pose.nearArm = [pose.nearArm[0] - 0.3, pose.nearArm[1] + 0.35];
    }
    return pose;
  }
  const pick = (list: (Pose | null)[]): Pose | null => list[v];
  switch (action) {
    case 'idle':
      return pick([
        null,
        { lean: 0.42 + b * 0.02, drop: 11 + b, nearLeg: [-0.55, -0.95], farLeg: [0.85, -0.1], nearArm: armed ? [0.5, 1.45] : [0.35, 0.75], farArm: [0.9, 1.7], head: -0.3 },
        { lean: -0.08, drop: 1.5 + b * 0.4, nearLeg: [-0.38, -0.3], farLeg: [0.4, 0.26], nearArm: armed ? [0.5, 1.45] : [-0.75, 0.95], farArm: [0.75, -0.3], head: 0.06 + b * 0.02 },
        { lean: -0.04 + b * 0.01, drop: 1 + b * 0.3, nearLeg: [-0.06, -0.1], farLeg: [0.3, -0.12], nearArm: armed ? [0.5, 1.45] : [0.3, 1.95], farArm: [0.2, 2.0], head: -0.04 },
      ]);
    case 'air':
      return pick([
        null,
        { lean: 0.55, drop: 0, nearLeg: [1.5, -0.7], farLeg: [1.2, -1.0], nearArm: armed ? [0.9, 1.5] : [-1.7, -1.9], farArm: [-1.4, -1.6], head: -0.35 },
        { lean: 0.2, drop: 0, nearLeg: [0.7, 0.1], farLeg: [-0.2, -0.7], nearArm: armed ? [0.9, 1.5] : [2.4, 2.7], farArm: [2.1, 2.5], head: -0.1 },
        { lean: 0.35, drop: 0, nearLeg: [-0.35, -0.6], farLeg: [0.2, -0.2], nearArm: armed ? [0.9, 1.5] : [-0.6, -0.5], farArm: [2.0, 1.9], head: -0.25 },
      ]);
    case 'swing': {
      const s = Math.sin(t * 5) * 0.14;
      return pick([
        { lean: 0.32, drop: 0, nearLeg: [0.95 + s, -0.5], farLeg: [0.1 - s, -1.1], nearArm: [2.75, 2.95], farArm: [-0.85, -0.1], head: -0.35 },
        { lean: 0.62, drop: 0, nearLeg: [1.95 + s, -0.5], farLeg: [1.6, -0.8 - s], nearArm: [2.9, 3.0], farArm: [1.5, 0.4], head: -0.6 },
        { lean: -0.3, drop: 0, nearLeg: [1.3 + s * 0.5, 1.2], farLeg: [1.05, 0.95 + s * 0.5], nearArm: [2.85, 3.0], farArm: [2.7, 2.9], head: 0.2 },
        { lean: 0.85, drop: 0, nearLeg: [-0.95 + s * 0.4, -1.05], farLeg: [-0.7, -1.3 - s * 0.4], nearArm: [2.35, 2.2], farArm: [-1.1, -1.0], head: -0.75 },
      ]);
    }
    case 'land':
      return pick([
        null,
        { lean: 0.85, drop: 27, nearLeg: [1.65, -1.25], farLeg: [1.35, -1.45], nearArm: [0.5, 0.1], farArm: [-1.7, -1.5], head: -0.8 },
        { lean: 0.95, drop: 20, nearLeg: [-0.5, -1.15], farLeg: [1.15, 0.05], nearArm: [0.35, -0.1], farArm: [0.75, 0.15], head: -0.7 },
        { lean: 0.15, drop: 21, nearLeg: [-0.1, -1.45], farLeg: [1.35, 0], nearArm: [-1.35, -1.5], farArm: [1.5, 1.7], head: -0.05 },
      ]);
    case 'ready':
      return pick([
        { lean: 0.18, drop: 6 + Math.abs(b) * 2, nearLeg: [-0.55, -0.7], farLeg: [0.65, 0.05], nearArm: [0.9, 2.0], farArm: [1.25, 2.2], head: -0.05 },
        { lean: 0.55, drop: 15, nearLeg: [-0.7, -1.2], farLeg: [1.1, -0.05], nearArm: [-1.5, -1.7], farArm: [1.35, 1.5], head: -0.45 },
        { lean: 0.02, drop: 4, nearLeg: [-0.5, -0.4], farLeg: [0.55, 0.3], nearArm: [0.85 + b * 0.05, 2.3], farArm: [1.0, 2.35 + b * 0.1], head: 0.08 },
        { lean: -0.02, drop: 2, nearLeg: [-0.2, -0.25], farLeg: [0.35, 0], nearArm: [1.5, 1.55], farArm: [-0.4, 0.9], head: 0 },
      ]);
    case 'cheer': {
      const hop = Math.abs(Math.sin(t * 7));
      return pick([
        { lean: -0.1, drop: 5 - hop * 5, nearLeg: [-0.3, -0.4], farLeg: [0.45, 0.05 - hop * 0.3], nearArm: [2.7 + hop * 0.25, 3.05], farArm: [-0.4, 1.5], head: -0.2 },
        { lean: -0.05, drop: 1.5, nearLeg: [-0.18, -0.2], farLeg: [0.25, 0.1], nearArm: [0.35, 2.05], farArm: [0.45, 2.1], head: 0.22 + b * 0.05 },
        { lean: -0.12, drop: 4 + b, nearLeg: [-0.5, -0.4], farLeg: [0.5, 0.3], nearArm: [-1.75, -2.75 - hop * 0.2], farArm: [1.75, 2.75 + hop * 0.2], head: -0.15 },
        { lean: -0.03, drop: 1, nearLeg: [-0.05, -0.08], farLeg: [0.12, 0.05], nearArm: [1.75, 3.6], farArm: [-0.15, 0.1], head: 0.02 + b * 0.02 },
      ]);
    }
    default:
      return null;
  }
}

export function poseFor(action: Action, t: number, armed: boolean, variant?: number): Pose {
  const own = variantPose(action, t, armed, variant ?? 0);
  if (own && (variant !== undefined || action === 'ready' || action === 'cheer')) return own;
  const breathe = Math.sin(t * 2.6);
  const idle: Pose = {
    lean: 0.05 + breathe * 0.012,
    drop: 2.4 + breathe * 0.5,
    nearLeg: [-0.3, -0.34],
    farLeg: [0.36, 0.02],
    nearArm: armed ? [0.5, 1.45] : [-0.12, 0.85 + breathe * 0.04],
    farArm: [0.45, 1.25],
    head: 0,
  };
  switch (action) {
    case 'run': {
      return stride(t * 10.5, armed, { reach: 0.95, bias: 0.2, fold: 1.4, lean: 0.3, arms: 0.95, bounce: 5 });
    }
    case 'sprint': {
      return stride(t * 14.5, armed, { reach: 1.18, bias: 0.3, fold: 1.85, lean: 0.56, arms: 1.3, bounce: 8 });
    }
    case 'swing': {
      const sway = Math.sin(t * 5) * 0.12;
      return { lean: 0.32, drop: 0, nearLeg: [0.85 + sway, -0.45], farLeg: [0.2 - sway, -1.0], nearArm: [2.75, 2.95], farArm: [-0.75, -0.1], head: -0.35 };
    }
    case 'fly':
      return { lean: 0.62, drop: 0, nearLeg: [-0.35 + Math.sin(t * 7) * 0.06, -0.75], farLeg: [-0.1, -0.95 + Math.sin(t * 6) * 0.08], nearArm: armed ? [1.2, 1.5] : [-0.75, -0.6], farArm: [0.95, 1.5], head: -0.5 };
    case 'land':
      return { lean: 1.0, drop: 25, nearLeg: [-0.12, -1.5], farLeg: [1.3, -0.12], nearArm: [0.25, -0.05], farArm: [-2.0, -2.25], head: -0.95 };
    case 'skate': {
      const w = Math.sin(t * 6);
      return { lean: 0.42, drop: 8, nearLeg: [0.45 + w * 0.35, -0.35 + w * 0.2], farLeg: [0.45 - w * 0.35, -0.35 - w * 0.2], nearArm: [-0.8 + w * 0.5, -0.3], farArm: [0.8 - w * 0.5, 1.3], head: -0.25 };
    }
    case 'aim':
      return { ...idle, lean: 0.08, nearArm: [1.45, 1.56], farArm: [1.0, 1.9] };
    case 'jab':
      return { lean: 0.26, drop: 5, nearLeg: [-0.62, -0.75], farLeg: [0.75, 0.05], nearArm: [1.5, 1.56], farArm: [0.4, 1.9], head: -0.1 };
    case 'cross':
      return { lean: 0.34, drop: 6, nearLeg: [-0.7, -0.85], farLeg: [0.85, 0.1], nearArm: [-0.7, 0.9], farArm: [1.55, 1.6], head: -0.15 };
    case 'kick':
      return { lean: -0.4, drop: 1, nearLeg: [1.75, 1.62], farLeg: [0, -0.1], nearArm: [-0.8, 0.2], farArm: [0.9, 1.7], head: 0.2 };
    case 'flykick':
      return { lean: -0.25, drop: 0, nearLeg: [1.35, 1.25], farLeg: [1.0, -0.8], nearArm: [-1.0, -0.3], farArm: [1.0, 1.7], head: 0.1 };
    case 'throw':
      return { lean: 0.32, drop: 4, nearLeg: [-0.6, -0.7], farLeg: [0.7, 0.1], nearArm: [1.65, 1.5], farArm: [-0.5, 0.4], head: -0.1 };
    case 'air':
      return { lean: 0.12, drop: 0, nearLeg: [0.95, -0.35], farLeg: [0.1, -0.75], nearArm: armed ? [0.9, 1.5] : [-0.9, 0.1], farArm: [1.3, 1.9], head: -0.05 };
    case 'tuck':
      return { lean: 0.75, drop: 4, nearLeg: [1.75, -0.35], farLeg: [1.6, -0.5], nearArm: [0.9, 1.6], farArm: [1.0, 1.7], head: 0.5 };
    case 'surge':
      return { lean: -0.12, drop: 5, nearLeg: [-0.55, -0.4], farLeg: [0.6, 0.2], nearArm: [-1.9, -2.3], farArm: [1.9, 2.3], head: -0.2 };
    case 'hurt':
      return { lean: -0.42, drop: 5, nearLeg: [0.2, -0.5], farLeg: [0.65, 0.2], nearArm: [0.7, 0.9], farArm: [1.2, 1.0], head: -0.3 };
    case 'windup':
      return { lean: -0.12, drop: 6, nearLeg: [-0.35, -0.6], farLeg: [0.55, 0], nearArm: [-1.2, 0.2], farArm: [0.8, 1.6], head: 0.05 };
    case 'lunge':
      return { lean: 0.42, drop: 7, nearLeg: [-0.85, -0.95], farLeg: [0.95, 0.15], nearArm: [1.45, 1.5], farArm: [-0.6, 0.2], head: -0.2 };
    default:
      return idle;
  }
}

export interface StrikeFrame {
  pose: Pose;
  dx: number; // lunge, along the facing direction
  dy: number; // lift (negative = up)
  spin: number; // somersault, radians
  turn: number; // pirouette, radians: the figure narrows and swings round
}

type Key = [lean: number, drop: number, near: Limb, far: Limb, nearArm: Limb, farArm: Limb, head: number, dx?: number, dy?: number, spin?: number, turn?: number];
const TAU = Math.PI * 2;

const STRIKES: Key[][][] = [
  [
    [[-0.1, 5, [-0.3, -0.7], [0.5, 0], [-1.1, 0.9], [0.8, 2.0], 0], [0.42, 8, [-0.95, -1.05], [1.0, 0.1], [1.5, 1.55], [-0.7, 0.5], -0.25, 14], [0.3, 6, [-0.7, -0.8], [0.8, 0.05], [1.1, 1.7], [-0.2, 0.9], -0.15, 12]],
    [[0.1, 7, [-0.2, -0.7], [0.4, -0.2], [0.4, 2.2], [0.2, 2.2], 0, 4], [0.12, 6, [-0.8, -0.9], [0.8, 0], [1.6, 1.6], [-1.6, -1.5], 0, 14, 0, 0, TAU * 0.75], [0.1, 5, [-0.5, -0.6], [0.6, 0], [1.2, 1.5], [-1.2, -0.8], 0, 16, 0, 0, TAU]],
    [[0.3, 14, [0.4, -0.9], [0.6, -0.8], [-0.9, -0.4], [-0.7, 0], 0], [-0.35, 0, [1.75, 1.65], [0.9, -0.7], [-1.2, -0.8], [1.0, 1.5], 0.1, 20, -44, -TAU * 0.62], [0.2, 6, [0.6, -0.3], [-0.4, -0.7], [-0.6, 0.2], [0.8, 1.4], 0, 26, 0, -TAU]],
  ],
  [
    [[0.3, 12, [-0.5, -1.1], [0.9, -0.1], [-1.5, -0.4], [0.9, 1.8], -0.2], [0.7, 13, [-1.0, -1.25], [1.25, 0.05], [1.75, 1.7], [-1.5, -1.6], -0.5, 20], [0.55, 12, [-0.8, -1.15], [1.1, 0], [1.2, 0.7], [-1.3, -1.4], -0.4, 18]],
    [[0.5, 24, [0.6, -1.5], [1.3, -0.9], [0.8, 0.3], [-0.9, -0.6], -0.4], [0.35, 27, [1.62, 1.56], [1.35, -1.35], [-0.7, -0.2], [0.5, 0.1], -0.3, 12, 0, 0, TAU * 0.5], [0.4, 20, [1.2, 0.5], [1.0, -1.2], [-0.9, -0.5], [0.7, 0.6], -0.3, 14, 0, 0, TAU]],
    [[0.75, 17, [-0.7, -1.4], [1.2, -0.3], [-1.9, -1.5], [-1.4, -1.2], -0.6, -12], [0.95, 13, [-1.3, -1.35], [1.45, 0.3], [1.95, 1.9], [-1.7, -1.8], -0.75, 62], [0.6, 14, [-0.9, -1.2], [1.2, 0], [2.6, 2.9], [-1.3, -1.3], -0.45, 58]],
  ],
  [
    [[-0.22, 6, [-0.6, -0.6], [0.5, 0.1], [-1.7, -0.2], [0.8, 2.0], 0.1, -4], [0.36, 9, [-0.8, -0.85], [0.9, 0.2], [1.35, 1.9], [-0.8, 0.8], -0.15, 14], [0.4, 9, [-0.8, -0.85], [0.9, 0.2], [0.9, 2.5], [-0.6, 0.9], -0.2, 13]],
    [[0.5, 16, [-0.3, -1.0], [0.9, -0.2], [-0.4, 0.5], [0.9, 2.1], -0.25], [-0.2, -2, [-0.35, -0.4], [0.45, 0.1], [2.5, 2.95], [-0.6, 0.6], 0.25, 12, -12], [-0.1, 2, [-0.4, -0.45], [0.5, 0.1], [2.1, 2.7], [-0.5, 0.7], 0.15, 12]],
    [[-0.35, -3, [-0.5, -0.7], [0.6, -0.4], [2.9, 3.4], [2.7, 3.3], 0.25, 2, -30], [0.95, 20, [-0.6, -1.3], [1.2, 0.05], [0.9, 0.35], [1.05, 0.5], -0.55, 20], [0.85, 18, [-0.6, -1.25], [1.15, 0], [0.7, 0.2], [0.85, 0.3], -0.5, 20]],
  ],
  [
    [[-0.05, 3, [0.9, -0.7], [-0.05, -0.15], [0.5, 1.9], [0.7, 2.0], 0], [-0.42, 0, [1.68, 1.6], [-0.1, -0.2], [-0.5, 0.6], [0.9, 1.9], 0.2, 10], [-0.25, 2, [1.2, 0.1], [-0.05, -0.15], [0.1, 1.2], [0.8, 1.9], 0.1, 10]],
    [[0.05, 4, [0.3, -0.5], [0, -0.2], [0.7, 1.9], [0.5, 1.9], 0], [-0.55, -2, [1.85, 1.8], [-0.05, -0.15], [-1.3, -0.9], [0.9, 1.4], 0.3, 14, -6, 0, TAU * 0.7], [-0.15, 3, [0.8, -0.3], [0, -0.2], [-0.5, 0.5], [0.7, 1.7], 0.1, 16, 0, 0, TAU]],
    [[0.45, 20, [0.5, -1.2], [1.0, -0.8], [-0.3, 0.6], [0.6, 1.9], -0.2], [-0.12, -4, [-0.25, -0.5], [0.7, -0.9], [2.85, 3.05], [-0.5, -0.1], 0.3, 14, -58], [0.05, 0, [0.2, -0.5], [0.5, -0.6], [2.2, 2.6], [-0.6, 0.1], 0.1, 18, -26]],
  ],
];

const blend = (a: number, b: number, k: number): number => a + (b - a) * k;

export function strikeFrame(stage: number, t: number, variant: number): StrikeFrame {
  const [wind, hit, rest] = STRIKES[variant % STRIKES.length][stage];
  const early = t < 0.42;
  const k = early ? Math.min(1, Math.pow(Math.max(0, t - 0.12) / 0.3, 2.4)) : (() => {
    const u = Math.max(0, (t - 0.62) / 0.38);
    return u * u * (3 - 2 * u);
  })();
  const [a, b] = early ? [wind, hit] : [hit, rest];
  const limb = (i: 2 | 3 | 4 | 5): Limb => [blend(a[i][0], b[i][0], k), blend(a[i][1], b[i][1], k)];
  const num = (i: 0 | 1 | 6 | 7 | 8 | 9 | 10): number => blend(a[i] ?? 0, b[i] ?? 0, k);
  return {
    pose: { lean: num(0), drop: num(1), nearLeg: limb(2), farLeg: limb(3), nearArm: limb(4), farArm: limb(5), head: num(6) },
    dx: num(7),
    dy: num(8),
    spin: num(9),
    turn: num(10),
  };
}

export function drawHead(ctx: CanvasRenderingContext2D, look: FighterLook, x: number, y: number, tilt: number): void {
  if (look.variant === 1) drawHood(ctx, look, [x, y], tilt, true);
  drawHelmet(ctx, look, x, y, tilt);
  if (look.variant === 1) drawHood(ctx, look, [x, y], tilt, false);
}

export function drawRider(ctx: CanvasRenderingContext2D, look: FighterLook, crouch: number, strike: boolean): void {
  const lean = 0.85 + crouch * 0.2;
  const up = (d: number, side = 0): Pt => [Math.sin(lean) * d + Math.cos(lean) * side, -Math.cos(lean) * d + Math.sin(lean) * side];
  drawArm(ctx, up(25, 3), [0.75, 1.35], look, false);
  drawLeg(ctx, [1, 0], [1.25, -0.75], look, false);
  ctx.save();
  ctx.rotate(lean);
  drawTorso(ctx, look, 30);
  ctx.restore();
  drawLeg(ctx, [-1, 0], [1.15, -0.85], look, true);
  const head = up(41, 1);
  if (look.variant === 1) drawHood(ctx, look, head, 0.18, true);
  drawHelmet(ctx, look, head[0], head[1], 0.18);
  if (look.variant === 1) drawHood(ctx, look, head, 0.18, false);
  if (look.variant === 0) drawScarf(ctx, look, up(30, -2));
  const hand = drawArm(ctx, up(25, -3), strike ? [1.5, 1.6] : [0.6, 1.3], look, true);
  if (strike) drawHeld(ctx, 'blade', hand, 1.6, look);
}
