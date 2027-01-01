import { quality } from './quality';
import { drawHead, drawRider, FighterLook, glowLine, strokeGlow } from './characters';

function mix(a: string, b: string, t: number): string {
  const p = (c: string, i: number) => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16);
  const ch = [0, 1, 2].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * t));
  return `rgb(${ch.join(',')})`;
}

export interface VehicleLook {
  paint: string; // #rrggbb
  accent: string; // #rrggbb
  style: number;
  hit: boolean;
  airborne?: boolean; // its shadow is then drawn on the road instead
}

export const WHEEL_R = 26;

function hublessWheel(ctx: CanvasRenderingContext2D, x: number, glow: string, time: number, hit: boolean): void {
  const r = WHEEL_R;
  const y = -r;
  const wall = ctx.createRadialGradient(x, y, r - 15, x, y, r);
  wall.addColorStop(0, hit ? '#ffffff' : '#07090f');
  wall.addColorStop(0.45, hit ? '#ffffff' : '#2b3447');
  wall.addColorStop(0.8, hit ? '#ffffff' : '#141925');
  wall.addColorStop(1, hit ? '#ffffff' : '#05070b');
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.arc(x, y, r - 15, 0, Math.PI * 2, true);
  ctx.fillStyle = wall;
  ctx.fill();
  ctx.strokeStyle = 'rgba(210, 226, 255, 0.35)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(x, y, r - 7, Math.PI * 1.1, Math.PI * 1.7);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, r - 1.2, 0, Math.PI * 2);
  strokeGlow(ctx, glow, 2.2);
  ctx.beginPath();
  ctx.arc(x, y, r - 13.5, 0, Math.PI * 2);
  strokeGlow(ctx, glow, 3.4);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  for (const o of [0, Math.PI]) {
    ctx.beginPath();
    ctx.arc(x, y, r - 13.5, time * 13 + o, time * 13 + o + 0.9);
    ctx.stroke();
  }
}

export interface Turret {
  dir: 1 | -1;
  up: number;
  tilt: number;
  flash: number; // 0..1 right after a shot
}

export const TURRET_MOUNT = { car: [66, -74, -58], bike: [34, -62, -62] } as const;

function drawTurret(ctx: CanvasRenderingContext2D, mount: readonly [number, number, number], t: Turret, glow: string): void {
  if (t.up <= 0.02) return;
  const x = t.dir > 0 ? mount[0] : mount[1];
  const y = mount[2] - 15 * t.up;
  ctx.save();
  ctx.strokeStyle = '#5b6b88';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x, mount[2] + 5);
  ctx.lineTo(x, y);
  ctx.stroke();
  ctx.fillStyle = '#222b3d';
  ctx.fillRect(x - 11, mount[2] + 1, 22, 4);
  ctx.translate(x, y);
  ctx.scale(t.dir * Math.min(1, 0.4 + t.up * 0.6), Math.min(1, 0.4 + t.up * 0.6));
  ctx.rotate(t.tilt);
  const kick = -t.flash * 5;
  ctx.fillStyle = '#7d8ca8';
  ctx.fillRect(4 + kick, -5.5, 27, 3.4);
  ctx.fillRect(4 + kick, 1.6, 27, 3.4);
  ctx.fillStyle = '#10151f';
  ctx.fillRect(27 + kick, -6.4, 5, 5.2);
  ctx.fillRect(27 + kick, 0.8, 5, 5.2);
  ctx.fillStyle = '#33405a';
  ctx.beginPath();
  ctx.moveTo(-12, -7);
  ctx.lineTo(7, -9);
  ctx.lineTo(12, 0);
  ctx.lineTo(7, 8);
  ctx.lineTo(-12, 7);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(190, 208, 240, 0.6)';
  ctx.lineWidth = 0.9;
  ctx.stroke();
  glowLine(ctx, [[-8, 0], [6, 0]], glow, 2);
  if (t.flash > 0) {
    ctx.globalAlpha = t.flash;
    const g = ctx.createRadialGradient(36, 0, 1, 36, 0, 20);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.35, '#ffe08a');
    g.addColorStop(1, 'rgba(255, 140, 40, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(40, 0, 22, 9, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function gloss(ctx: CanvasRenderingContext2D, top: number, bottom: number, hit: boolean): CanvasGradient {
  const g = ctx.createLinearGradient(0, top, 0, bottom);
  g.addColorStop(0, hit ? '#ffffff' : '#5a6a88');
  g.addColorStop(0.18, hit ? '#ffffff' : '#1d2536');
  g.addColorStop(0.5, hit ? '#ffffff' : '#0a0e17');
  g.addColorStop(0.72, hit ? '#ffffff' : '#1a2233');
  g.addColorStop(1, hit ? '#ffffff' : '#05070c');
  return g;
}

export function groundGlow(ctx: CanvasRenderingContext2D, half: number, glow: string): void {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.beginPath();
  ctx.ellipse(0, 1, half, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha *= 0.3;
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.ellipse(0, 1, half * 0.85, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha /= 0.3;
}

function thruster(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, w: number, color: string): void {
  for (const [k, c, a] of [
    [1, color, 0.55],
    [0.55, '#ffffff', 0.9],
  ] as const) {
    ctx.globalAlpha = a;
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(x, y - w * k);
    ctx.lineTo(x - len * k, y);
    ctx.lineTo(x, y + w * k);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

interface Body {
  shell: string;
  glow: string;
  trim: string;
}
interface CarBody extends Body {
  glass: string;
  head: [number, number];
  spoiler?: string;
  blower?: string;
  cage?: string;
}
interface BikeBody extends Body {
  engine: string;
  arm?: string;
  bars?: string;
  exhaust?: string;
}
const pathCache = new Map<string, Path2D>();
function path(d: string): Path2D {
  let p = pathCache.get(d);
  if (!p) pathCache.set(d, (p = new Path2D(d)));
  return p;
}

function neon(ctx: CanvasRenderingContext2D, d: string, color: string, width: number): void {
  const p = path(d);
  const alpha = ctx.globalAlpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color;
  const { glow } = quality.current;
  if (glow === 1) {
    ctx.lineWidth = width * 1.2;
    ctx.stroke(p);
    return;
  }
  ctx.globalAlpha = alpha * 0.22;
  ctx.lineWidth = width * 3.6;
  ctx.stroke(p);
  ctx.globalAlpha = alpha;
  ctx.lineWidth = width;
  ctx.stroke(p);
  if (glow === 2) return;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.lineWidth = width * 0.35;
  ctx.stroke(p);
}

function panel(ctx: CanvasRenderingContext2D, d: string, fill: string | CanvasGradient): void {
  ctx.fillStyle = fill;
  ctx.fill(path(d));
  ctx.strokeStyle = 'rgba(165, 186, 225, 0.5)';
  ctx.lineWidth = 0.9;
  ctx.stroke(path(d));
}

function pipe(ctx: CanvasRenderingContext2D, d: string, color: string, width: number): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke(path(d));
}

const ARCHES = 'L86,-12 C86,-70 26,-70 26,-12 L-24,-12 C-24,-70 -84,-70 -84,-14';

export const CAR_NAMES = ['VECTOR', 'BRUTE', 'PHANTOM', 'DUNE'];
export const BIKE_NAMES = ['VECTOR', 'STREET', 'BLADE', 'CHOPPER'];
export const JET_NAMES = ['VECTOR', 'RALLY', 'PHANTOM', 'MANTA', 'RAPTOR', 'LANCER'];
export const JET_CLAW = 10;
export const JET_CARRIER = 11;

const CARS: CarBody[] = [
  {
    shell: `M-96,-26 L-95,-50 C-84,-64 -62,-66 -46,-63 C-34,-71 -14,-77 2,-75 C16,-73 26,-65 40,-62 C66,-64 90,-52 102,-16 ${ARCHES} Z`,
    glass: 'M-36,-63 C-24,-72 -8,-75 4,-73 C16,-70 24,-64 34,-60 C10,-57 -16,-58 -36,-63 Z',
    glow: 'M-94,-46 C-80,-60 -58,-61 -40,-57 M-22,-34 L-12,-44 L18,-44 L26,-36 M46,-58 C68,-60 86,-50 98,-24',
    trim: 'M-20,-17 L22,-17 M-94,-38 L-88,-28',
    head: [-6, -64],
  },
  {
    shell: `M-100,-26 L-101,-56 L-52,-62 L-38,-80 L4,-80 L18,-62 L86,-59 L101,-48 L101,-18 ${ARCHES} L-100,-16 Z`,
    glass: 'M-42,-62 L-34,-75 L1,-75 L11,-62 Z',
    glow: 'M-100,-50 L-52,-57 L14,-57 L86,-54 L100,-45 M-20,-20 L22,-20',
    trim: 'M-20,-26 L22,-26 M-20,-32 L22,-32 M-104,-64 L-70,-64',
    spoiler: 'M-94,-56 L-104,-66 L-68,-66 L-74,-59 Z',
    blower: 'M38,-60 L41,-72 L60,-72 L63,-60 Z',
    head: [-14, -66],
  },
  {
    shell: 'M-106,-46 C-74,-56 -52,-80 -8,-79 C32,-77 76,-62 112,-15 L88,-11 C86,-66 28,-68 26,-12 L-24,-12 C-26,-42 -84,-44 -92,-13 L-101,-20 Z',
    glass: 'M-34,-70 C-14,-79 20,-77 48,-57 C16,-54 -12,-57 -34,-70 Z',
    glow: 'M-104,-44 C-76,-52 -52,-66 -20,-62 L24,-54 M52,-62 C74,-54 94,-38 108,-17',
    trim: 'M-78,-34 L-34,-34 M-20,-17 L22,-17',
    spoiler: 'M-56,-68 L-112,-92 L-92,-54 Z M-30,-76 L-62,-92 L-52,-72 Z',
    head: [0, -66],
  },
  {
    shell: 'M-78,-40 L-32,-48 L26,-46 L72,-42 L84,-34 L50,-24 L24,-13 L-26,-13 L-44,-26 L-74,-30 Z',
    glass: 'M12,-47 L20,-66 L24,-66 L20,-47 Z',
    glow: 'M-74,-37 L-32,-44 L26,-42 L78,-37 M-22,-17 L20,-17',
    trim: 'M-20,-28 L-8,-36 L6,-28 L18,-36',
    cage: 'M-46,-46 L-26,-82 L14,-82 L40,-46 M-26,-82 L-12,-47 M14,-82 L4,-47 M-46,-46 L14,-82',
    head: [-6, -62],
  },
];

const BIKES: BikeBody[] = [
  {
    shell: 'M-82,-32 C-80,-58 -58,-66 -38,-62 L-14,-48 C0,-45 8,-54 22,-63 C42,-72 68,-62 80,-34 L70,-32 C62,-52 48,-56 36,-50 C22,-42 22,-24 12,-14 L-16,-12 C-22,-26 -20,-48 -40,-53 C-58,-55 -68,-46 -72,-30 Z',
    engine: 'M-14,-38 L16,-38 L14,-16 L-14,-15 Z',
    glow: 'M-78,-36 C-74,-55 -56,-62 -38,-57 L-14,-43 C4,-41 12,-50 25,-58 C44,-65 62,-57 74,-37',
    trim: 'M-12,-20 L-4,-30 L8,-20',
  },
  {
    shell: 'M-28,-60 L-72,-78 L-64,-66 L-34,-50 L-16,-38 L16,-36 L42,-58 L56,-56 L48,-46 L62,-54 L46,-70 L30,-70 L10,-66 C0,-64 -10,-58 -18,-57 Z',
    engine: 'M-16,-40 L18,-40 L26,-24 L16,-12 L-10,-12 L-20,-24 Z',
    glow: 'M-70,-76 L-32,-57 L-14,-52 L14,-60 L36,-64',
    trim: 'M-10,-32 L14,-32 M-10,-26 L18,-26 M-8,-20 L14,-20',
    arm: 'M-12,-22 L-46,-26 M36,-62 L46,-26',
  },
  {
    shell: 'M-96,-66 L-48,-60 L-12,-45 L12,-50 L38,-68 L102,-34 L64,-40 L42,-48 L24,-16 L-22,-12 L-28,-44 L-54,-51 L-100,-52 L-70,-58 Z',
    engine: 'M-14,-38 L20,-40 L16,-16 L-14,-15 Z',
    glow: 'M-94,-64 L-48,-56 L-12,-40 L14,-45 L40,-62 L96,-36',
    trim: 'M-98,-53 L-56,-47 L-32,-40 M-10,-18 L16,-24',
  },
  {
    shell: 'M-84,-34 C-80,-62 -50,-68 -26,-52 C-18,-70 14,-74 32,-62 L26,-48 L-20,-42 L-48,-54 C-62,-56 -72,-46 -75,-32 Z',
    engine: 'M-18,-44 L-6,-44 L0,-30 L8,-44 L22,-44 L14,-13 L-16,-13 Z',
    glow: 'M-80,-38 C-74,-58 -50,-62 -27,-47 C-14,-52 10,-54 28,-52',
    trim: 'M-14,-38 L-4,-20 M14,-38 L4,-20',
    arm: 'M-14,-20 L-46,-26 M28,-68 L58,-26',
    bars: 'M28,-66 L20,-84 L8,-80',
    exhaust: 'M8,-16 L-20,-10 L-86,-14 M8,-24 L-20,-18 L-80,-22',
  },
];
const BIKE_FRONT = [46, 46, 48, 60];

export function drawSportsCar(ctx: CanvasRenderingContext2D, look: VehicleLook, time: number, boost = false, turret?: Turret, driver: FighterLook | null = null, open = 0): void {
  const { hit } = look;
  const c = CARS[look.style % CARS.length];
  const glow = hit ? '#ffffff' : look.paint;
  const accent = hit ? '#ffffff' : look.accent;
  const dark = hit ? '#ffffff' : '#0c111c';
  ctx.save();
  if (!look.airborne) groundGlow(ctx, 98, glow);
  thruster(ctx, c.cage ? -74 : -94, c.cage ? -36 : -24, (boost ? 74 : 26) + Math.sin(time * 50) * 6, boost ? 8 : 5, boost ? '#ff9500' : glow);
  if (turret) drawTurret(ctx, TURRET_MOUNT.car, turret, glow);
  if (c.spoiler) panel(ctx, c.spoiler, dark);
  if (c.cage) {
    pipe(ctx, 'M-54,-26 L-28,-40 M-54,-26 L-26,-20 M56,-26 L26,-40 M56,-26 L24,-18', hit ? '#ffffff' : '#55637f', 4);
    ctx.fillStyle = dark;
    ctx.fill(path('M-24,-46 C-24,-58 -14,-60 -8,-56 L6,-46 Z'));
  }
  ctx.fillStyle = dark;
  if (!c.cage) ctx.fill(path('M-90,-14 L88,-14 L80,-40 L-80,-40 Z'));
  hublessWheel(ctx, -54, glow, time, hit);
  hublessWheel(ctx, 56, glow, time, hit);

  const [hx, hy] = c.head;
  const head = () => {
    if (!driver) return;
    ctx.save();
    ctx.translate(hx, hy - (c.cage ? 2 : 1));
    ctx.scale(0.86, 0.86);
    drawHead(ctx, driver, 0, 0, 0.1);
    ctx.restore();
  };
  panel(ctx, c.shell, gloss(ctx, -80, -12, hit));
  if (c.blower) {
    panel(ctx, c.blower, dark);
    neon(ctx, 'M42,-69 L59,-69', accent, 1.6);
  }
  if (c.cage) head();
  const glass = ctx.createLinearGradient(-30, -78, 30, -56);
  glass.addColorStop(0, '#05080f');
  glass.addColorStop(0.6, '#14304c');
  glass.addColorStop(1, hit ? '#ffffff' : mix(look.paint, '#0a1424', 0.3));
  if (!c.cage) {
    if (open > 0) {
      ctx.fillStyle = '#04060c';
      ctx.fill(path(c.glass));
      ctx.save();
      ctx.translate(-36, -64);
      ctx.rotate(-0.95 * open);
      ctx.translate(36, 64);
    }
    ctx.fillStyle = glass;
    ctx.fill(path(c.glass));
    if (driver && open <= 0) {
      ctx.save();
      ctx.clip(path(c.glass));
      head();
      ctx.globalAlpha *= 0.22;
      ctx.fillStyle = glass;
      ctx.fill(path(c.glass));
      ctx.restore();
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 1.1;
    ctx.stroke(path(c.glass));
    if (open > 0) ctx.restore();
  } else {
    ctx.fillStyle = glass;
    ctx.fill(path(c.glass));
    pipe(ctx, c.cage, hit ? '#ffffff' : '#7484a4', 3.6);
    neon(ctx, 'M-24,-84 L12,-84', '#ffffff', 3);
  }
  neon(ctx, c.glow, glow, 2.1);
  neon(ctx, c.trim, accent, 1.6);
  const [tx, nx, ty] = c.cage ? [-77, 82, -36] : [-97, look.style === 2 ? 104 : 97, -36];
  neon(ctx, `M${tx},${ty - 4} L${tx + 1},${ty + 5}`, '#ff3b3b', 3);
  neon(ctx, `M${nx - 9},${ty + 7} L${nx},${ty + 13}`, '#ffffff', 2.6);
  ctx.restore();
}

export function drawBike(
  ctx: CanvasRenderingContext2D,
  look: VehicleLook,
  rider: FighterLook | null,
  time: number,
  boost: boolean,
  strike: boolean,
  turret?: Turret
): void {
  const { hit } = look;
  const style = look.style % BIKES.length;
  const b = BIKES[style];
  const front = BIKE_FRONT[style];
  const glow = hit ? '#ffffff' : look.paint;
  const accent = hit ? '#ffffff' : look.accent;
  const steel = hit ? '#ffffff' : '#51607f';
  ctx.save();
  if (!look.airborne) groundGlow(ctx, 76, glow);
  thruster(ctx, style === 3 ? -86 : -66, style === 3 ? -15 : -28, (boost ? 62 : 20) + Math.sin(time * 50) * 5, boost ? 7 : 4, boost ? '#ff9500' : glow);
  if (turret) drawTurret(ctx, TURRET_MOUNT.bike, turret, glow);
  hublessWheel(ctx, -46, glow, time, hit);
  hublessWheel(ctx, front, glow, time, hit);
  if (b.arm) {
    pipe(ctx, b.arm, hit ? '#ffffff' : '#141b2a', 7);
    pipe(ctx, b.arm, steel, 3.6);
  } else {
    pipe(ctx, `M28,-54 L${front},-26 M-14,-24 L-46,-26`, steel, 4);
  }
  if (b.exhaust) pipe(ctx, b.exhaust, hit ? '#ffffff' : '#9aa9c6', 4);
  panel(ctx, b.engine, hit ? '#ffffff' : '#1a2233');
  panel(ctx, b.shell, gloss(ctx, -72, -12, hit));
  if (style !== 3) {
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = glow;
    ctx.fill(path('M30,-66 L42,-78 L52,-62 Z'));
    ctx.globalAlpha = 1;
  }
  if (b.bars) pipe(ctx, b.bars, steel, 3);

  if (rider) {
    ctx.save();
    ctx.translate(-14, style === 3 ? -52 : -50);
    ctx.scale(0.86, 0.86);
    if (look.airborne) ctx.translate(2, -5);
    drawRider(ctx, rider, style === 3 ? -1.4 : look.airborne ? -0.7 : boost ? 1 : 0, strike);
    ctx.restore();
  }
  neon(ctx, b.glow, glow, 2);
  neon(ctx, b.trim, accent, 1.6);
  const [tx, ty] = [[-81, -36], [-71, -76], [-96, -58], [-83, -38]][style];
  const [nx, ny] = [[76, -42], [58, -54], [98, -35], [38, -62]][style];
  neon(ctx, `M${tx},${ty} L${tx + 4},${ty + 6}`, '#ff3b3b', 2.6);
  neon(ctx, `M${nx - 4},${ny - 3} L${nx},${ny}`, '#ffffff', 2.8);
  ctx.restore();
}

type V3 = [number, number, number];
interface Face {
  pts: V3[];
  color: string;
  thin?: boolean;
  lit?: boolean;
}

function hull(stations: [number, number, number, number][], color: string, cy = 0): Face[] {
  const sides = 10;
  const ring = ([x, w, top, bottom]: [number, number, number, number]): V3[] =>
    Array.from({ length: sides }, (_, i) => {
      const a = (i / sides) * Math.PI * 2;
      const mid = (top + bottom) / 2;
      return [x, cy + Math.cos(a) * w, mid + (Math.sin(a) * (top - bottom)) / 2];
    });
  const faces: Face[] = [];
  for (let s = 0; s < stations.length - 1; s++) {
    const a = ring(stations[s]);
    const b = ring(stations[s + 1]);
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      faces.push({ pts: [a[i], b[i], b[j], a[j]], color });
    }
  }
  return faces;
}

const HULL = '#161c2a';
const HULL_DARK = '#0c1018';

const NOZZLES: Record<number, { x: number; y: number[] }> = {
  3: { x: -46, y: [-9, 9] },
  4: { x: -58, y: [-6, 6] },
  5: { x: -58, y: [0] },
  [JET_CLAW]: { x: -44, y: [-3, 3] },
  [JET_CARRIER]: { x: -90, y: [-58, -10, 10, 58] },
};

function buildSpecialJet(style: number, paint: string, accent: string): Face[] {
  const faces: Face[] = [];
  const thin = (color: string, ...pts: V3[]) => faces.push({ pts, color, thin: true });
  const lit = (color: string, ...pts: V3[]) => faces.push({ pts, color, thin: true, lit: true });
  const glass = '#27506e';
  if (style === 3) {
    faces.push(...hull([[64, 0.6, 1, -1], [38, 12, 7, -4], [2, 21, 11, -6], [-30, 17, 8, -5], [-46, 10, 4, -3]], HULL));
    faces.push(...hull([[46, 0.4, 5, 4], [30, 5, 12, 5], [8, 4.5, 13, 7], [-10, 0.4, 10, 9]], glass));
  } else if (style === 4) {
    faces.push(...hull([[90, 0.5, 0, -2], [62, 5, 5, -5], [30, 8, 8, -7], [0, 12, 8, -7], [-46, 12, 6, -6], [-58, 9, 4, -5]], HULL));
    faces.push(...hull([[58, 0.4, 5, 4], [42, 4.6, 13, 5], [22, 5, 14, 6], [2, 0.4, 9, 8]], glass));
  } else {
    faces.push(...hull([[104, 0.4, 0, -1], [60, 4, 4, -4], [10, 7, 7, -6], [-40, 8, 7, -7], [-58, 5, 4, -4]], HULL));
    faces.push(...hull([[50, 0.3, 4, 3], [36, 3.6, 10, 4], [18, 3.8, 11, 5], [0, 0.3, 8, 7]], glass));
    const n = 18;
    const R = 30;
    const at = (i: number, x: number, r = R): V3 => [x, Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * r];
    for (let i = 0; i < n; i++) {
      thin(HULL, at(i, -14), at(i + 1, -14), at(i + 1, -42), at(i, -42));
      lit(paint, at(i, -13), at(i + 1, -13), at(i + 1, -16), at(i, -16));
      lit(accent, at(i, -41), at(i + 1, -41), at(i + 1, -43), at(i, -43));
    }
  }
  for (const s of [-1, 1]) {
    const y = (v: number) => v * s;
    if (style === 3) {
      thin(HULL, [44, y(9), 0], [-34, y(74), -3], [-52, y(74), -3], [-26, y(40), 0], [-40, y(12), 0]);
      thin(HULL_DARK, [-36, y(74), -3], [-54, y(80), 15], [-62, y(80), 15], [-52, y(74), -3]);
      lit(paint, [40, y(13), 0.6], [-34, y(74), -2.4], [-37, y(73), -2.4], [32, y(16), 0.6]);
      lit(paint, [-36, y(74.4), -3], [-54, y(80.4), 15], [-57, y(80.4), 15], [-40, y(74.4), -3]);
      lit(accent, [6, y(20), 6], [-22, y(34), 1.6], [-25, y(33), 1.6], [0, y(18), 7]);
      lit('#ffffff', [-46, y(5), 3], [-46, y(13), 2], [-46, y(13), -1], [-46, y(5), -2]);
    } else if (style === 4) {
      faces.push(...hull([[28, 3, 2, -7], [8, 5, 4, -8], [-24, 5, 4, -7]], HULL_DARK, y(14)));
      thin(HULL, [24, y(12), 0], [-20, y(54), 0], [-36, y(54), 0], [-36, y(12), 0]);
      thin(HULL, [-42, y(11), -1], [-62, y(33), -1], [-74, y(33), -1], [-60, y(9), -1]);
      thin(HULL, [-24, y(10), 5], [-48, y(23), 33], [-60, y(23), 33], [-54, y(10), 3]);
      lit(paint, [18, y(17), 0.6], [-20, y(54), 0.6], [-24, y(54), 0.6], [10, y(19), 0.6]);
      lit(paint, [-45, y(21.4), 30], [-48, y(23), 33], [-60, y(23), 33], [-59, y(21.4), 30]);
      lit(accent, [-44, y(12.4), -0.4], [-62, y(33), -0.4], [-65, y(33), -0.4], [-48, y(12.4), -0.4]);
      lit(accent, [64, y(5), 1], [30, y(8.6), 1.6], [0, y(12.4), 1.6], [0, y(12.4), 0], [30, y(8.6), 0], [64, y(5), 0]);
      lit('#ffffff', [-59, y(2), 3], [-59, y(9), 3], [-59, y(9), -3], [-59, y(2), -3]);
    } else {
      thin(HULL, [-12, y(6), 0], [-20, y(30), 0], [-36, y(30), 0], [-36, y(7), 0]);
      thin(HULL, [-20, 0, 7 * s], [-24, 0, 30 * s], [-36, 0, 30 * s], [-38, 0, 7 * s]);
      thin(HULL, [48, y(4), 0], [30, y(20), 0], [22, y(20), 0], [26, y(6), 0]);
      lit(paint, [46, y(6), 0.5], [30, y(20), 0.5], [27, y(20), 0.5], [40, y(6.5), 0.5]);
      lit(paint, [70, y(3.4), 1], [10, y(7.4), 1.6], [-14, y(7.8), 1.6], [-14, y(7.8), 0], [10, y(7.4), 0], [70, y(3.4), 0]);
    }
  }
  return faces;
}

function buildJet(style: number, paint: string, accent: string): Face[] {
  const faces: Face[] = [];
  const thin = (color: string, ...pts: V3[]) => faces.push({ pts, color, thin: true });
  const lit = (color: string, ...pts: V3[]) => faces.push({ pts, color, thin: true, lit: true });

  if (style >= 3 && style <= 5) return buildSpecialJet(style, paint, accent);
  if (style === JET_CARRIER) {
    faces.push(...hull([[96, 6, 4, -6], [70, 22, 13, -12], [0, 30, 18, -16], [-70, 26, 16, -14], [-92, 18, 10, -10]], HULL));
    faces.push(...hull([[10, 8, 30, 14], [-22, 11, 36, 14], [-50, 9, 30, 12]], '#26304a'));
    for (const s of [-1, 1]) {
      faces.push(...hull([[74, 3, 4, -5], [40, 10, 8, -9], [-60, 11, 8, -9], [-84, 7, 5, -6]], HULL, 58 * s));
      thin(HULL_DARK, [30, 28 * s, 2], [18, 50 * s, 1], [-40, 50 * s, 1], [-50, 26 * s, 2]);
      lit(paint, [66, 24 * s, 3], [66, 24 * s, 0], [-64, 28 * s, 0], [-64, 28 * s, 3]);
      lit(accent, [40, 69 * s, 2], [40, 69 * s, -1], [-56, 70 * s, -1], [-56, 70 * s, 2]);
      lit(paint, [-24, 12 * s, 32], [-24, 12 * s, 28], [-46, 10 * s, 26], [-46, 10 * s, 30]);
    }
    return faces;
  }

  const claw = style === JET_CLAW;
  faces.push(...hull(claw
    ? [[34, 1, 3, -3], [20, 9, 8, -6], [-14, 12, 9, -8], [-44, 7, 5, -5]]
    : [[86, 0.4, 0, -1], [56, 5, 4, -5], [18, 10, 9, -8], [-24, 11, 9, -8], [-52, 7, 5, -5]], HULL));
  faces.push(...hull(claw
    ? [[24, 1, 7, 5], [12, 5, 13, 5], [-8, 4, 12, 6]]
    : [[42, 0.3, 6, 5], [28, 4.5, 13, 5], [8, 5, 14, 6], [-14, 0.3, 9, 8]], claw ? paint : '#27506e'));
  for (const s of [-1, 1]) {
    const y = (n: number) => n * s;
    if (claw) {
      thin(HULL, [6, y(8), 0], [22, y(34), -4], [-30, y(38), -4], [-28, y(8), 0]);
      thin(HULL_DARK, [22, y(34), -4], [70, y(26), -6], [30, y(44), -8], [-34, y(40), -4]);
      lit(paint, [68, y(26), -5], [26, y(39), -6], [24, y(42), -7], [66, y(27), -7]);
      thin(HULL, [-18, y(9), 6], [-40, y(16), 24], [-50, y(16), 24], [-42, y(8), 4]);
      continue;
    }
    faces.push(...hull([[6, 2, 2, -5], [-10, 6, 4, -8], [-54, 5, 3, -7]], HULL, y(18)));
    lit('#ffffff', [-55, y(14), 1], [-55, y(22), 1], [-55, y(22), -5], [-55, y(14), -5]);
    const wing: V3[] =
      style === 0
        ? [[-20, y(20), -1], [26, y(58), 3], [12, y(60), 3], [-48, y(20), -1]]
        : style === 1
        ? [[16, y(20), -1], [-14, y(50), -5], [-40, y(50), -5], [-44, y(20), -1]]
        : [[34, y(9), 0], [-50, y(62), 0], [-60, y(56), 0], [-36, y(9), 0]];
    thin(HULL, ...wing);
    const [r0, t0, t1] = wing;
    const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t + 0.4];
    lit(paint, lerp(r0, t0, 0.25), t0, t1, lerp(r0, t0, 0.88));
    if (style === 1) {
      thin(HULL, [44, y(6), 1], [38, y(24), 2], [30, y(24), 2], [28, y(8), 1]);
      lit(accent, [38, y(24), 2], [36, y(28), 2], [28, y(28), 2], [30, y(24), 2]);
    }
    thin(HULL, [-24, y(12), 8], [-50, y(style === 2 ? 26 : 16), 28], [-60, y(style === 2 ? 26 : 16), 28], [-50, y(10), 5]);
    lit(paint, [-46, y(style === 2 ? 24 : 15.4), 25], [-50, y(style === 2 ? 26 : 16), 28], [-60, y(style === 2 ? 26 : 16), 28], [-58, y(style === 2 ? 24 : 15.4), 25]);
    lit(paint, [60, y(4.8), 1.6], [16, y(10.4), 2.4], [-26, y(11.4), 2.4], [-26, y(11.4), 0.6], [16, y(10.4), 0.6], [60, y(4.8), 0.4]);
    lit(accent, [22, y(3), 9.2], [-20, y(5), 9.4], [-20, y(3.6), 9.8], [22, y(1.8), 9.6]);
  }
  return faces;
}

const jetCache = new Map<string, Face[]>();

export function drawFighterJet(
  ctx: CanvasRenderingContext2D,
  look: VehicleLook,
  roll: number,
  time: number,
  { yaw = 0.2, pitch = 0.5, scale = 0.62, boost = false } = {}
): void {
  const key = `${look.style}|${look.paint}|${look.accent}`;
  let faces = jetCache.get(key);
  if (!faces) {
    faces = buildJet(look.style, look.paint, look.accent);
    jetCache.set(key, faces);
  }
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  const view = ([x, y, z]: V3): V3 => {
    const y1 = y * cr - z * sr;
    const z1 = y * sr + z * cr;
    const x2 = x * Math.cos(yaw) - y1 * Math.sin(yaw);
    const y2 = x * Math.sin(yaw) + y1 * Math.cos(yaw);
    return [
      x2 * scale,
      (y2 * Math.sin(pitch) - z1 * Math.cos(pitch)) * scale,
      (y2 * Math.cos(pitch) + z1 * Math.sin(pitch)) * scale,
    ];
  };

  ctx.save();
  ctx.lineJoin = 'round';

  const burn = (boost ? 80 : 40) + Math.sin(time * 47) * 8;
  const { x: tail, y: nozzles } = NOZZLES[look.style] ?? { x: -55, y: [-18, 18] };
  for (const y of nozzles) {
    const [ax, ay] = view([tail, y, -2]);
    const [bx, by] = view([tail - burn, y, -2]);
    for (const [w, k, color] of [
      [5.5 * scale, 1, look.paint],
      [3 * scale, 0.6, '#ffffff'],
    ] as const) {
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(ax, ay - w);
      ctx.lineTo(ax + (bx - ax) * k, ay + (by - ay) * k);
      ctx.lineTo(ax, ay + w);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  const drawn = faces
    .map((f) => {
      const p = f.pts.map(view);
      const u = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]];
      const last = p[p.length - 1];
      const v = [last[0] - p[0][0], last[1] - p[0][1], last[2] - p[0][2]];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const len = Math.hypot(n[0], n[1], n[2]) || 1;
      return { f, p, n: n.map((c) => c / len), depth: p.reduce((s, q) => s + q[2], 0) / p.length };
    })
    .filter(({ f, n }) => f.thin || n[2] > 0)
    .sort((a, b) => a.depth - b.depth);

  for (const { f, p, n } of drawn) {
    const flip = f.thin && n[2] < 0 ? -1 : 1;
    const light = Math.max(0, (n[0] * 0.2 - n[1] * 0.8 + n[2] * 0.55) * flip);
    const color = look.hit
      ? '#ffffff'
      : f.lit
      ? f.color
      : light > 0.6
      ? mix(f.color, '#c4d6f5', (light - 0.6) * 1.5)
      : mix(f.color, '#04060e', 0.68 * (1 - light / 0.6));
    ctx.beginPath();
    p.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    if (f.lit) {
      strokeGlow(ctx, look.hit ? '#ffffff' : f.color, 1.1);
    } else {
      ctx.strokeStyle = f.thin && !look.hit ? '#53637f' : color;
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }
  }
  ctx.restore();
}
