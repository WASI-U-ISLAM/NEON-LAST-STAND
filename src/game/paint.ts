import { isHandheld } from './quality';

const SS = isHandheld() ? 1 : 2; // phones get lighter layers: a quarter of the memory

if (!CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, radii = 0) {
    const list = (Array.isArray(radii) ? radii : [radii]).map(Number);
    const [a, b = a, c = a, d = b] = list;
    this.moveTo(x + a, y);
    this.arcTo(x + w, y, x + w, y + h, b);
    this.arcTo(x + w, y + h, x, y + h, c);
    this.arcTo(x, y + h, x, y, d);
    this.arcTo(x, y, x + w, y, a);
    this.closePath();
  };
}

export type Ctx = CanvasRenderingContext2D;
export type Rng = () => number;

export interface Layer {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  speed: number;
  top: number; // empty rows above the picture that are not stored
}

export function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeLayer(
  width: number,
  height: number,
  speed: number,
  seed: number,
  paint: (c: Ctx, r: Rng, w: number) => void,
  wrapsItself = false,
  top = 0
): Layer {
  const canvas = document.createElement('canvas');
  canvas.width = width * SS;
  canvas.height = (height - top) * SS;
  const c = canvas.getContext('2d')!;
  for (const shift of wrapsItself ? [0] : [-width, width, 0]) {
    c.setTransform(SS, 0, 0, SS, shift * SS, -top * SS);
    paint(c, seeded(seed), width);
  }
  return { canvas, width, height, speed, top };
}

export function blit(ctx: Ctx, layer: Layer, camX: number, viewW: number, y = 0): void {
  let x = -(((camX * layer.speed) % layer.width) + layer.width) % layer.width;
  if (x > 0) x -= layer.width;
  for (; x < viewW; x += layer.width) ctx.drawImage(layer.canvas, x, y + layer.top, layer.width, layer.height - layer.top);
}

export const pick = <T,>(r: Rng, list: readonly T[]): T => list[Math.floor(r() * list.length)];

export function vertical(c: Ctx, y0: number, y1: number, stops: [number, string][]): CanvasGradient {
  const g = c.createLinearGradient(0, y0, 0, y1);
  for (const [t, color] of stops) g.addColorStop(t, color);
  return g;
}

export function glow(c: Ctx, x: number, y: number, radius: number, rgb: string, alpha: number): void {
  const g = c.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, `rgba(${rgb}, ${alpha})`);
  g.addColorStop(1, `rgba(${rgb}, 0)`);
  c.fillStyle = g;
  c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

export function wrapCloud(c: Ctx, r: Rng, width: number, x: number, y: number, w: number, h: number, light: string, shade: string, alpha: number): void {
  const seed = Math.floor(r() * 1e9);
  for (const shift of [-width, 0, width]) cloud(c, seeded(seed), x + shift, y, w, h, light, shade, alpha);
}

export function cloud(c: Ctx, r: Rng, x: number, y: number, w: number, h: number, lightRgb: string, shadeRgb: string, alpha: number): void {
  const puffs = Math.round(16 + w / 9);
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < puffs; i++) {
      const t = r() * 2 - 1;
      const px = x + t * w * 0.5;
      const lift = Math.sqrt(1 - t * t);
      const radius = h * (0.28 + r() * 0.42) * (0.45 + lift * 0.6);
      const py = y - lift * h * 0.45 * r() + (pass === 0 ? h * 0.16 : -h * 0.05);
      glow(c, px, py, radius * (pass === 0 ? 1.15 : 0.95), pass === 0 ? shadeRgb : lightRgb, alpha * (pass === 0 ? 0.5 : 0.42));
    }
  }
}

const halos = new Map<string, HTMLCanvasElement>();

export function halo(ctx: Ctx, x: number, y: number, rx: number, ry: number, hex: string, alpha: number): void {
  let img = halos.get(hex);
  if (!img) {
    img = document.createElement('canvas');
    img.width = img.height = 64;
    const c = img.getContext('2d')!;
    glow(c, 32, 32, 32, [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', '), 1);
    halos.set(hex, img);
  }
  const before = ctx.globalAlpha;
  ctx.globalAlpha = before * alpha;
  ctx.drawImage(img, x - rx, y - ry, rx * 2, ry * 2);
  ctx.globalAlpha = before;
}
