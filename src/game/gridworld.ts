import { ROAD_BOTTOM, ROAD_TOP, roadScale, roadToScreen } from './road';
import { blit, Ctx, glow, Layer, makeLayer, Rng, vertical } from './paint';
import { isHandheld } from './quality';
import { StageConfig } from './types';

const BASE = 263;

export function rgbOf(hex: string): string {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ');
}

type Pt = [number, number];

function trace(c: Ctx, pts: Pt[], close = false): void {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  if (close) c.closePath();
}

function seam(c: Ctx, pts: Pt[], rgb: string, width: number, alpha = 1): void {
  trace(c, pts);
  c.lineCap = 'butt';
  c.lineJoin = 'miter';
  for (const [w, a, color] of [[7, 0.07, rgb], [3.4, 0.16, rgb], [1, 0.95, rgb], [0.35, 0.8, '255, 255, 255']] as const) {
    c.strokeStyle = `rgba(${color}, ${a * alpha})`;
    c.lineWidth = width * w;
    c.stroke();
  }
}

function slab(c: Ctx, r: Rng, x: number, w: number, h: number, a: string, b: string, near: number): void {
  const y = BASE - h;
  const side = Math.min(20, w * 0.24);
  const f = w - side;
  const cut = Math.min(26, w * 0.35) * (r() < 0.5 ? 1 : 0.3);
  c.fillStyle = vertical(c, y, BASE, [[0, '#18233c'], [0.4, '#0b1222'], [1, '#060a14']]);
  trace(c, [[x, BASE], [x, y + cut], [x + cut, y], [x + f, y], [x + f, BASE]], true);
  c.fill();
  c.fillStyle = vertical(c, y, BASE, [[0, '#0b1120'], [1, '#04070e']]);
  trace(c, [[x + f, y], [x + w, y + side * 0.7], [x + w, BASE], [x + f, BASE]], true);
  c.fill();
  c.fillStyle = `rgba(${a}, 0.05)`;
  trace(c, [[x + f * 0.2, BASE], [x + f * 0.55, y], [x + f * 0.8, y], [x + f * 0.45, BASE]], true);
  c.fill();
  const pitch = 7 * near;
  for (let sx = x + 8 * near; sx < x + f - 7 * near; sx += pitch) {
    if (r() < 0.45) continue;
    let sy = y + cut + 8 + r() * 24;
    while (sy < BASE - 14) {
      const len = (3 + r() * 16) * near;
      c.fillStyle = `rgba(${r() < 0.8 ? a : b}, ${0.14 + r() * 0.5})`;
      c.fillRect(sx, sy, 1.5 * near, len);
      sy += len + (4 + r() * 26) * near;
    }
  }
  const lit = r();
  const color = lit < 0.8 ? a : b;
  seam(c, [[x, BASE], [x, y + cut], [x + cut, y], [x + f, y]], color, 0.9 * near, 0.85);
  seam(c, [[x + f, y], [x + w, y + side * 0.7]], color, 0.7 * near, 0.5);
  if (r() < 0.5) {
    const by = y + h * (0.2 + r() * 0.35);
    seam(c, [[x, by], [x + f, by], [x + w, by + side * 0.5]], color, 1.1 * near, 0.6);
  }
}

function reactor(c: Ctx, r: Rng, x: number, w: number, h: number, a: string, b: string, near: number): void {
  const y = BASE - h;
  const g = c.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, '#05080f');
  g.addColorStop(0.3, '#27304a');
  g.addColorStop(0.6, '#0e1526');
  g.addColorStop(1, '#04060b');
  c.fillStyle = g;
  c.beginPath();
  c.roundRect(x, y, w, h, [w * 0.3, w * 0.3, 0, 0]);
  c.fill();
  for (let cy = y + 18; cy < BASE - 8; cy += 22 + r() * 22) {
    c.fillStyle = '#0a0f1c';
    c.fillRect(x - 5 * near, cy - 3, w + 10 * near, 7);
    seam(c, [[x - 5 * near, cy + 4], [x + w + 5 * near, cy + 4]], r() < 0.75 ? a : b, 1.1 * near, 0.9);
  }
  glow(c, x + w / 2, y, w * 0.9, a, 0.45);
}

function blade(c: Ctx, r: Rng, x: number, w: number, h: number, a: string, b: string, near: number): void {
  const y = BASE - h;
  const m = x + w * (0.35 + r() * 0.3);
  c.fillStyle = vertical(c, y, BASE, [[0, '#1d2a48'], [1, '#070b16']]);
  trace(c, [[x, BASE], [x + w * 0.12, y + h * 0.35], [m, y], [m, BASE]], true);
  c.fill();
  c.fillStyle = vertical(c, y, BASE, [[0, '#0c1324'], [1, '#04060d']]);
  trace(c, [[m, y], [x + w * 0.9, y + h * 0.28], [x + w, BASE], [m, BASE]], true);
  c.fill();
  for (let i = 0; i < 14; i++) {
    const wy = y + h * (0.3 + (i / 14) * 0.65);
    if (r() < 0.35) continue;
    c.fillStyle = `rgba(${r() < 0.75 ? a : b}, ${0.2 + r() * 0.5})`;
    c.fillRect(x + w * 0.16, wy, (m - x - w * 0.2) * (0.3 + r() * 0.65), 1.4 * near);
  }
  seam(c, [[x, BASE], [x + w * 0.12, y + h * 0.35], [m, y], [x + w * 0.9, y + h * 0.28], [x + w, BASE]], a, 0.9 * near, 0.8);
  seam(c, [[m, y], [m, BASE]], b, 0.6 * near, 0.45);
}

const forms = { 1: slab, 2: blade, 3: reactor, 4: slab, 5: slab } as Record<number, typeof slab>;

function haze(c: Ctx, w: number, from: number, rgb: string, alpha: number): void {
  c.fillStyle = vertical(c, from, BASE, [[0, `rgba(${rgb}, 0)`], [1, `rgba(${rgb}, ${alpha})`]]);
  c.fillRect(0, from, w, BASE - from + 6);
}

function frontage(c: Ctx, r: Rng, w: number, id: number, a: string, b: string): void {
  const unit = w / 7;
  for (let i = 0; i < 7; i++) {
    const x = i * unit;
    const bw = unit * (0.62 + r() * 0.12);
    const h = 62 + r() * 62;
    const y = BASE - h;
    c.fillStyle = vertical(c, y, BASE, [[0, '#1b2740'], [0.5, '#0d1425'], [1, '#070b15']]);
    trace(c, [[x, BASE], [x + 14, y], [x + bw - 26, y], [x + bw, y + 26], [x + bw, BASE]], true);
    c.fill();
    seam(c, [[x, BASE], [x + 14, y], [x + bw - 26, y], [x + bw, y + 26], [x + bw, BASE]], a, 1.4);
    c.strokeStyle = 'rgba(140, 170, 220, 0.16)';
    c.lineWidth = 0.8;
    for (let px = x + 34; px < x + bw - 6; px += 30) {
      trace(c, [[px, y + 6], [px, BASE]]);
      c.stroke();
    }
    for (let n = 0; n < 3; n++) {
      const sy = y + 20 + n * (h / 4.2);
      const sx = x + 20 + r() * 24;
      const ex = x + bw - 14 - r() * 30;
      const step = (r() < 0.5 ? -1 : 1) * 8;
      const mx = sx + (ex - sx) * (0.3 + r() * 0.4);
      seam(c, [[sx, sy], [mx, sy], [mx + 8, sy + step], [ex, sy + step]], n === 1 ? b : a, 0.8, 0.7);
      c.fillStyle = `rgba(${n === 1 ? b : a}, 0.9)`;
      c.fillRect(ex - 2, sy + step - 2, 4, 4);
    }
    if (i % 2 === 0) {
      const gx = x + bw * 0.24;
      const gy = y - 48;
      glow(c, gx + 44, gy + 17, 76, b, 0.2);
      c.fillStyle = `rgba(${b}, 0.12)`;
      c.fillRect(gx, gy, 88, 34);
      seam(c, [[gx, gy + 34], [gx, gy], [gx + 88, gy], [gx + 88, gy + 34]], b, 0.8, 0.8);
      for (let k = 0; k < 6; k++) {
        c.fillStyle = `rgba(${k % 3 ? b : '255, 255, 255'}, 0.85)`;
        const kx = gx + 8 + k * 13;
        const kind = Math.floor(r() * 4);
        c.fillRect(kx, gy + 9, 8, 2);
        if (kind !== 1) c.fillRect(kx, gy + 9, 2, 16);
        if (kind !== 2) c.fillRect(kx + 6, gy + 9, 2, 16);
        if (kind !== 3) c.fillRect(kx, gy + 23, 8, 2);
      }
      seam(c, [[gx + 16, gy + 34], [gx + 16, y]], b, 0.5, 0.5);
      seam(c, [[gx + 72, gy + 34], [gx + 72, y]], b, 0.5, 0.5);
    }
    const px = x + bw + unit * 0.15;
    const top = BASE - 138;
    c.fillStyle = '#0a0f1c';
    c.fillRect(px - 4, top, 8, 142);
    seam(c, [[px, top + 6], [px, BASE]], id % 2 ? a : b, 1.6);
    glow(c, px, top, 26, a, 0.75);
    glow(c, px, BASE, 34, a, 0.35);
  }
  if (id === 2 || id === 4) {
    for (let i = 0; i < 3; i++) {
      const cx = w * (0.18 + i * 0.33);
      for (const [rad, k] of [[118, 1], [109, 0.55]]) {
        const pts: Pt[] = [];
        for (let n = 0; n <= 30; n++) {
          const t = Math.PI + (n / 30) * Math.PI;
          pts.push([cx + Math.cos(t) * rad, BASE + Math.sin(t) * rad * 1.35]);
        }
        seam(c, pts, i % 2 ? b : a, 1.8 * k, k);
      }
    }
  }
  c.fillStyle = vertical(c, BASE - 2, 272, [[0, '#1a2540'], [1, '#080c18']]);
  c.fillRect(0, BASE - 1, w, 10);
  c.fillStyle = `rgba(${a}, 0.9)`;
  c.fillRect(0, BASE - 1, w, 1.3);
}

export function gridLayers(stage: StageConfig): Layer[] {
  const a = rgbOf(stage.primaryColor);
  const b = rgbOf(stage.secondaryColor);
  const id = stage.id;
  if (stage.mode === 'plane') return skyGridLayers(a, b);
  const form = forms[id] ?? slab;
  const row = (c: Ctx, r: Rng, w: number, count: number, lo: number, hi: number, near: number, build = form) => {
    const unit = w / count;
    for (let i = 0; i < count; i++) build(c, r, i * unit + r() * unit * 0.2, unit * (0.55 + r() * 0.4), lo + Math.pow(r(), 1.5) * (hi - lo), a, b, near);
  };
  return [
    makeLayer(1600, 268, 0.05, 200 + id, (c, r, w) => {
      c.globalAlpha = 0.75;
      row(c, r, w, 22, 50, id === 4 ? 225 : 180, 0.6);
      c.globalAlpha = 1;
      haze(c, w, 70, a, 0.34);
    }),
    makeLayer(1600, 268, 0.18, 220 + id, (c, r, w) => {
      row(c, r, w, id === 4 ? 15 : 11, 70, 205, 1);
      for (let i = 0; i < 4; i++) {
        const y = 110 + r() * 90;
        const x = r() * w;
        c.fillStyle = '#0a101e';
        c.fillRect(x, y, 190, 5);
        seam(c, [[x, y + 6], [x + 190, y + 6]], i % 2 ? b : a, 0.9, 0.9);
      }
      haze(c, w, 150, a, 0.22);
    }),
    makeLayer(1680, 272, 0.5, 240 + id, (c, r, w) => frontage(c, r, w, id, a, b)),
  ];
}

const AIR_HORIZON = 372;
const AIR_SLIDE = 0.0025;
const AIR_SHIFT = 12;

function monolith(c: Ctx, r: Rng, x: number, w: number, top: number, base: number, a: string, b: string, k: number): void {
  const h = base - top;
  const side = w * (0.24 + r() * 0.12);
  const f = w - side;
  const kind = Math.floor(r() * 3); // flat head, chamfer, blade
  const cut = kind === 0 ? 0 : kind === 1 ? Math.min(w * 0.45, h * 0.2) : Math.min(w * 1.5, h * 0.45);
  const front: Pt[] = [[x, base], [x, top + cut], [x + f, top], [x + f, base]];
  const flank: Pt[] = [[x + f, top], [x + w, top + side * 0.55 + cut * 0.25], [x + w, base], [x + f, base]];
  c.fillStyle = vertical(c, top, base, [[0, '#1c2c4c'], [0.35, '#0a1224'], [1, '#050912']]);
  trace(c, front, true);
  c.fill();
  c.fillStyle = vertical(c, top, base, [[0, '#0b1428'], [1, '#02050b']]);
  trace(c, flank, true);
  c.fill();
  c.save();
  trace(c, front, true);
  c.clip();
  c.fillStyle = `rgba(${a}, 0.07)`;
  trace(c, [[x, base], [x + f * 0.7, top], [x + f, top], [x + f * 0.3, base]], true);
  c.fill();
  for (let lx = x + 6 * k; lx < x + f - 4 * k; lx += 9 * k) {
    if (r() < 0.35) continue;
    let y = top + cut + r() * h * 0.25;
    while (y < base - 6) {
      const len = (6 + r() * 34) * k;
      c.fillStyle = `rgba(${r() < 0.88 ? a : b}, ${0.16 + r() * 0.55})`;
      c.fillRect(lx, y, 1.5 * k, len);
      y += len + (6 + r() * 40) * k;
    }
  }
  c.restore();
  for (let n = 0; n < 2; n++) {
    const by = top + cut + (h - cut) * (0.12 + r() * 0.7);
    seam(c, [[x, by], [x + f, by], [x + w, by + side * 0.3]], n ? b : a, 1.1 * k, 0.75);
  }
  const color = r() < 0.86 ? a : b;
  seam(c, [[x, base], [x, top + cut], [x + f, top], [x + w, top + side * 0.55 + cut * 0.25], [x + w, base]], color, 1.25 * k);
  seam(c, [[x + f, top], [x + f, base]], color, 0.8 * k, 0.6);
  const deep = Math.min(h * 0.5, 70 * k);
  c.fillStyle = vertical(c, base, base + deep, [[0, `rgba(${color}, 0.32)`], [1, `rgba(${color}, 0)`]]);
  c.fillRect(x, base, w, deep);
  seam(c, [[x - 5 * k, base], [x + w + 5 * k, base]], color, 1.4 * k);
  glow(c, x + w / 2, base, w * 0.9, color, 0.3);
}

function lightRing(c: Ctx, cx: number, base: number, rx: number, ry: number, a: string, b: string, k: number): void {
  for (const [q, width, rgb, alpha] of [[1, 3.2, a, 1], [0.86, 1.2, b, 0.8]] as const) {
    const pts: Pt[] = [];
    for (let i = 0; i <= 64; i++) {
      const t = (i / 64) * Math.PI * 2;
      pts.push([cx + Math.cos(t) * rx * q, base - ry + Math.sin(t) * ry * q]);
    }
    trace(c, pts, true);
    c.strokeStyle = '#0a1426';
    c.lineWidth = 9 * k * q;
    c.stroke();
    seam(c, pts, rgb, width * k, alpha);
  }
  glow(c, cx, base, rx, a, 0.4);
}

function skyGridLayers(a: string, b: string): Layer[] {
  const row = (seed: number, ground: number, width: number, count: number, wide: [number, number], high: [number, number], k: number, ring: number): Layer => {
    const base = ground + AIR_SHIFT;
    const highest = Math.max(high[1] + 20, ring * 2 + 16);
    return makeLayer(width, Math.min(560, base + 80), (ground - AIR_HORIZON) * AIR_SLIDE, seed, (c, r, w) => {
      if (ring > 0) lightRing(c, w * 0.62, base, ring * 0.5, ring, a, b, k);
      for (let i = 0; i < count; i++) {
        const mw = wide[0] + r() * (wide[1] - wide[0]);
        const mh = high[0] + Math.pow(r(), 1.6) * (high[1] - high[0]);
        monolith(c, r, ((i + r() * 0.6) / count) * w, mw, base - mh, base, a, b, k);
      }
    }, false, Math.max(0, Math.floor(base - highest)));
  };
  return [
    row(321, 386, 1500, 40, [14, 40], [18, 120], 0.45, 0),
    row(322, 412, 1600, 13, [34, 74], [50, 200], 0.75, 150),
    row(323, 470, 1900, 6, [70, 130], [60, 250], 1.15, 0),
  ];
}

const stills = new Map<string, HTMLCanvasElement>();

function airStill(stage: StageConfig, a: string, width: number, height: number, ahead: boolean): HTMLCanvasElement {
  const key = `${stage.id}|${width}|${ahead}`;
  const old = stills.get(key);
  if (old) return old;
  if (stills.size >= 3) stills.clear();
  const canvas = document.createElement('canvas');
  const k = isHandheld() ? 1 : 2;
  canvas.width = width * k;
  canvas.height = (height + 60) * k;
  const c = canvas.getContext('2d')!;
  c.scale(k, k);
  const hz = AIR_HORIZON;
  c.fillStyle = vertical(c, 0, hz, [[0, '#000207'], [0.5, '#020917'], [1, '#07304a']]);
  c.fillRect(0, 0, width, hz + 1);
  c.fillStyle = vertical(c, hz, height, [[0, '#07283f'], [0.25, '#041022'], [1, '#01040a']]);
  c.fillRect(0, hz, width, height - hz + 60);
  if (!ahead) {
    for (const [reach, strength] of [[-hz, 0.13], [height - hz + 60, 0.8]]) {
      for (let n = 1; n < 26; n++) {
        const t = 1 / (1 + (n - 1) * 0.42);
        const y = hz + reach * t;
        c.fillStyle = `rgba(${a}, ${strength * Math.min(1, 0.3 + t) * 0.16})`;
        c.fillRect(0, y - 2.5, width, 5);
        c.fillStyle = `rgba(${a}, ${strength * Math.min(1, 0.3 + t)})`;
        c.fillRect(0, y - 0.55, width, 1.1);
      }
    }
  }
  c.save();
  c.translate(width / 2, hz);
  c.scale(1, 0.13);
  glow(c, 0, 0, width * 0.75, a, 0.75);
  c.restore();
  c.fillStyle = 'rgba(235, 253, 255, 0.85)';
  c.fillRect(0, hz - 0.8, width, 1.6);
  stills.set(key, canvas);
  return canvas;
}

export function drawGridAir(ctx: Ctx, stage: StageConfig, layers: Layer[], travel: number, time: number, width: number, height: number, ahead: boolean): void {
  const a = rgbOf(stage.primaryColor);
  const b = rgbOf(stage.secondaryColor);
  const hz = AIR_HORIZON;
  ctx.drawImage(airStill(stage, a, width, height, ahead), 0, 0, width, height + 60);

  const pitch = 170;
  const reachX = width / 2 / AIR_SLIDE / 55;
  for (const [end, alpha] of [[0, 0.11], [height + 60, 0.62]]) {
    const s = AIR_SLIDE * Math.abs(end - hz);
    ctx.beginPath();
    for (let i = Math.floor((travel - reachX) / pitch); i * pitch < travel + reachX; i++) {
      const dx = (i * pitch - travel) * s;
      ctx.moveTo(width / 2 + dx * 0.09, hz + (end - hz) * 0.09);
      ctx.lineTo(width / 2 + dx, end);
    }
    ctx.strokeStyle = `rgba(${a}, ${alpha})`;
    ctx.lineWidth = 1.3;
    ctx.stroke();
  }

  for (let i = 0; i < 4; i++) {
    const x = ((((i * 430 + 160 - travel * 0.03) % (width + 240)) + width + 240) % (width + 240)) - 120;
    const w = 26 + (i % 2) * 16;
    const rgb = i === 2 ? b : a;
    const g = ctx.createLinearGradient(x - w, 0, x + w, 0);
    g.addColorStop(0, `rgba(${rgb}, 0)`);
    g.addColorStop(0.5, `rgba(${rgb}, 0.26)`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - w, 0, w * 2, hz + 8);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.fillRect(x - 0.7, 0, 1.4, hz + 8);
    for (let n = 0; n < 5; n++) {
      const y = ((time * (90 + i * 30) + n * 83) % (hz + 20)) - 10;
      ctx.fillStyle = `rgba(${rgb}, 0.95)`;
      ctx.fillRect(x - 3, i % 2 ? hz - y : y, 6, 12);
    }
  }

  layers.slice(0, ahead ? 1 : layers.length).forEach((layer, i) => {
    blit(ctx, layer, travel, width, height - 540 - AIR_SHIFT);
    if (i !== 1) return;
    for (let n = 0; n < 8; n++) {
      const dir = n % 2 ? -1 : 1;
      const y = 424 + (n % 4) * 9;
      const x = ((((n * 257 + time * dir * (240 + n * 22) - travel * 0.15) % (width + 260)) + width + 260) % (width + 260)) - 130;
      const g = ctx.createLinearGradient(x - dir * 120, 0, x, 0);
      g.addColorStop(0, `rgba(${n % 3 ? a : b}, 0)`);
      g.addColorStop(1, `rgba(${n % 3 ? a : b}, 1)`);
      ctx.fillStyle = g;
      ctx.fillRect(Math.min(x, x - dir * 120), y, 120, 2.4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x - 3, y - 0.5, 6, 3.4);
    }
  });
  if (ahead) return;

  for (let n = 0; n < 12; n++) {
    const depth = 0.25 + (n % 4) * 0.2;
    const x = ((((n * 331 - travel * depth) % (width + 120)) + width + 120) % (width + 120)) - 60;
    const y = 60 + ((n * 83) % 280) + Math.sin(time + n) * 8;
    const s = 3 + depth * 9;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(time * 0.5 + n);
    ctx.fillStyle = 'rgba(4, 10, 22, 0.9)';
    ctx.fillRect(-s, -s, s * 2, s * 2);
    ctx.strokeStyle = `rgba(${n % 4 ? a : b}, ${0.4 + depth * 0.5})`;
    ctx.lineWidth = 1.3;
    ctx.strokeRect(-s, -s, s * 2, s * 2);
    ctx.restore();
  }
}

export function drawGridSky(ctx: Ctx, stage: StageConfig, camX: number, time: number, width: number, height: number): void {
  const a = rgbOf(stage.primaryColor);
  const b = rgbOf(stage.secondaryColor);
  ctx.fillStyle = vertical(ctx, 0, height, [[0, '#010309'], [0.55, '#050b1c'], [1, '#0c1a38']]);
  ctx.fillRect(0, 0, width, height + 2);
  const base = height;
  ctx.fillStyle = vertical(ctx, base * 0.4, base, [[0, `rgba(${a}, 0)`], [1, `rgba(${a}, 0.3)`]]);
  ctx.fillRect(0, base * 0.4, width, base * 0.6);
  for (let i = 0; i < 5; i++) {
    const y = base * (0.12 + i * 0.09) + Math.sin(time * 0.25 + i) * 6;
    const x = (((i * 390 - camX * 0.02 + time * (6 + i * 2)) % (width + 700)) + width + 700) % (width + 700) - 500;
    const g = ctx.createLinearGradient(x, 0, x + 480, 0);
    g.addColorStop(0, `rgba(${i % 2 ? b : a}, 0)`);
    g.addColorStop(0.5, `rgba(${i % 2 ? b : a}, 0.12)`);
    g.addColorStop(1, `rgba(${i % 2 ? b : a}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x, y, 480, 5 + i * 3);
  }
  ctx.fillStyle = '#cfe6ff';
  for (let i = 0; i < 60; i++) {
    ctx.globalAlpha = 0.25 + 0.3 * Math.sin(time * 1.2 + i * 1.7);
    if (ctx.globalAlpha > 0) ctx.fillRect((i * 173.3) % width, (i * 41.7) % (base * 0.55), 1.4, 1.4);
  }
  ctx.globalAlpha = 1;
  drawSkyBeams(ctx, stage, camX, time, width, 0, base);
}

export function drawSkyBeams(ctx: Ctx, stage: StageConfig, camX: number, time: number, width: number, top: number, bottom: number): void {
  const a = rgbOf(stage.primaryColor);
  const b = rgbOf(stage.secondaryColor);
  for (let i = 0; i < 3; i++) {
    const x = (((i * 520 + 230 - camX * 0.04) % (width + 200)) + width + 200) % (width + 200) - 100;
    const w = 9 + Math.sin(time * 1.4 + i * 2) * 3;
    const g = ctx.createLinearGradient(x - w * 4, 0, x + w * 4, 0);
    g.addColorStop(0, `rgba(${a}, 0)`);
    g.addColorStop(0.5, `rgba(${i % 2 ? b : a}, 0.3)`);
    g.addColorStop(1, `rgba(${a}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - w * 4, top, w * 8, bottom - top);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fillRect(x - 0.7, top, 1.4, bottom - top);
  }
}

export function drawGridScenery(ctx: Ctx, stage: StageConfig, layers: Layer[], camX: number, time: number, width: number, height: number): void {
  const a = rgbOf(stage.primaryColor);
  const b = rgbOf(stage.secondaryColor);
  if (stage.mode === 'plane') {
    drawGridAir(ctx, stage, layers, camX + time * 190, time, width, height, false);
    return;
  }
  drawGridSky(ctx, stage, camX, time, width, 268);
  layers.forEach((layer, i) => {
    if (i === layers.length - 1) {
      const y = 214;
      ctx.fillStyle = '#0a1120';
      ctx.fillRect(0, y, width, 7);
      ctx.fillStyle = `rgba(${a}, 0.55)`;
      ctx.fillRect(0, y + 6, width, 1.2);
      for (let k = 0; k < 9; k++) {
        const dir = k % 2 ? -1 : 1;
        const x = (((k * 233 + time * dir * (170 + k * 14) - camX * 0.3) % (width + 200)) + width + 200) % (width + 200) - 100;
        const g = ctx.createLinearGradient(x - dir * 70, 0, x, 0);
        g.addColorStop(0, `rgba(${k % 3 ? a : b}, 0)`);
        g.addColorStop(1, `rgba(${k % 3 ? a : b}, 0.95)`);
        ctx.fillStyle = g;
        ctx.fillRect(Math.min(x, x - dir * 70), y - 3, 70, 3);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x - 2, y - 4, 5, 4);
      }
      for (let k = 0; k < 7; k++) {
        const x = (((k * 277 - camX * (0.1 + k * 0.02)) % (width + 80)) + width + 80) % (width + 80) - 40;
        const cy = 60 + ((k * 47) % 100) + Math.sin(time * 0.8 + k) * 9;
        const s = 5 + (k % 3) * 3;
        ctx.save();
        ctx.translate(x, cy);
        ctx.rotate(time * 0.3 + k);
        ctx.fillStyle = 'rgba(8, 13, 26, 0.9)';
        ctx.fillRect(-s, -s, s * 2, s * 2);
        ctx.strokeStyle = `rgba(${k % 2 ? a : b}, 0.8)`;
        ctx.lineWidth = 1;
        ctx.strokeRect(-s, -s, s * 2, s * 2);
        ctx.restore();
      }
    }
    blit(ctx, layer, camX, width);
  });
}

export function drawGridRoad(ctx: Ctx, stage: StageConfig, layers: Layer[], camX: number, width: number, height: number): void {
  const a = rgbOf(stage.primaryColor);
  const b = rgbOf(stage.secondaryColor);
  ctx.fillStyle = vertical(ctx, ROAD_TOP, height, [[0, '#111c34'], [0.4, '#080e1c'], [1, '#04070f']]);
  ctx.fillRect(0, ROAD_TOP, width, height - ROAD_TOP);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, ROAD_TOP, width, 170);
  ctx.clip();
  ctx.globalAlpha = 0.24;
  ctx.translate(0, ROAD_TOP * 2);
  ctx.scale(1, -1);
  blit(ctx, layers[layers.length - 1], camX, width);
  ctx.restore();
  ctx.fillStyle = vertical(ctx, ROAD_TOP, ROAD_TOP + 170, [[0, 'rgba(6, 10, 20, 0)'], [1, 'rgba(6, 10, 20, 0.85)']]);
  ctx.fillRect(0, ROAD_TOP, width, 170);

  const spacing = 84;
  const reach = width / 2 / roadScale(ROAD_TOP) + spacing;
  const first = Math.floor((camX + width / 2 - reach) / spacing);
  const last = Math.ceil((camX + width / 2 + reach) / spacing);
  const lattice = () => {
    ctx.beginPath();
    for (let n = first; n <= last; n++) {
      ctx.moveTo(roadToScreen(n * spacing, ROAD_TOP, camX, width), ROAD_TOP);
      ctx.lineTo(roadToScreen(n * spacing, ROAD_BOTTOM, camX, width), ROAD_BOTTOM);
    }
    for (let i = 1; i < 6; i++) {
      const y = ROAD_TOP + Math.pow(i / 6, 1.35) * (ROAD_BOTTOM - ROAD_TOP);
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();
  };
  ctx.strokeStyle = `rgba(${a}, 0.08)`;
  ctx.lineWidth = 5;
  lattice();
  ctx.strokeStyle = `rgba(${a}, 0.42)`;
  ctx.lineWidth = 1;
  lattice();
  if (stage.mode !== 'foot') {
    ctx.fillStyle = `rgba(${b}, 0.8)`;
    for (let n = Math.floor(first / 2); n <= last / 2; n++) {
      for (const y of [350, 436]) {
        const left = roadToScreen(n * 168 + 44, y, camX, width);
        ctx.fillRect(left, y - 1.5, roadToScreen(n * 168 + 124, y, camX, width) - left, 3 * roadScale(y));
      }
    }
  }
  for (const [y, h] of [[ROAD_TOP - 2, 3], [ROAD_BOTTOM, 4]]) {
    ctx.fillStyle = `rgba(${a}, 0.16)`;
    ctx.fillRect(0, y - 6, width, h + 12);
    ctx.fillStyle = `rgb(${a})`;
    ctx.fillRect(0, y, width, h);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillRect(0, y + h * 0.35, width, h * 0.3);
  }
  ctx.fillStyle = '#03050b';
  ctx.fillRect(0, ROAD_BOTTOM + 5, width, height - ROAD_BOTTOM);
}
