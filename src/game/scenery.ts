import { ROAD_BOTTOM, ROAD_TOP, roadScale, roadToScreen } from './road';
import { drawGridAir, drawGridRoad, drawGridScenery, drawGridSky, drawSkyBeams, gridLayers } from './gridworld';
import { blit, cloud, Ctx, glow, Layer, makeLayer, pick, Rng, seeded, vertical, wrapCloud } from './paint';
import { quality } from './quality';
import { Realm, StageConfig } from './types';

const BASE = 263; // where buildings meet the pavement

interface Facade {
  top: string;
  bottom: string;
  side: string;
  lit: number; // share of lit windows
  lights: readonly string[];
  dark: string; // unlit glass
  cell: number; // window pitch
  roof?: boolean;
}

function building(c: Ctx, r: Rng, x: number, w: number, h: number, f: Facade): void {
  const y = BASE - h;
  const side = Math.min(16, w * 0.18);
  const front = w - side;
  c.fillStyle = vertical(c, y, BASE, [[0, f.top], [1, f.bottom]]);
  c.fillRect(x, y, front, h);
  c.fillStyle = f.side;
  c.beginPath();
  c.moveTo(x + front, y);
  c.lineTo(x + w, y + side * 0.45);
  c.lineTo(x + w, BASE);
  c.lineTo(x + front, BASE);
  c.fill();
  for (let i = 0; i < 5; i++) {
    c.fillStyle = `rgba(0, 0, 0, ${0.04 + r() * 0.07})`;
    c.fillRect(x + r() * front * 0.9, y + r() * h * 0.4, 2 + r() * 7, h * (0.3 + r() * 0.4));
  }

  const style = Math.floor(r() * 3);
  const p = f.cell;
  const cols = Math.max(1, Math.floor((front - 6) / p));
  const margin = (front - cols * p) / 2;
  for (let fy = y + 9; fy < BASE - 12; fy += p * 1.25) {
    const busy = r() < 0.25 ? f.lit * 2 : f.lit; // some floors work late
    for (let i = 0; i < cols; i++) {
      const wx = x + margin + i * p;
      const on = r() < busy;
      c.fillStyle = on ? pick(r, f.lights) : f.dark;
      c.globalAlpha = on ? 0.45 + r() * 0.5 : 0.9;
      const ww = style === 1 ? p - 0.8 : p * 0.58;
      const wh = style === 2 ? p * 1.02 : p * 0.72;
      c.fillRect(wx + (p - ww) / 2, fy, ww, wh);
      if (on && r() < 0.4) {
        c.fillStyle = 'rgba(20, 16, 20, 0.5)';
        c.fillRect(wx + (p - ww) / 2, fy, ww, wh * r() * 0.7);
      }
    }
    c.globalAlpha = 1;
    if (style !== 2) {
      c.fillStyle = 'rgba(255, 255, 255, 0.05)';
      c.fillRect(x, fy + p, front, 0.8);
    }
  }
  c.fillStyle = 'rgba(255, 255, 255, 0.12)';
  c.fillRect(x, y, front, 1.2);
  c.fillRect(x + front - 0.6, y, 0.8, h);

  if (f.roof === false) return;
  c.fillStyle = f.side;
  for (let i = 0; i < 2 + r() * 2; i++) {
    const rw = 6 + r() * 14;
    const rh = 4 + r() * 9;
    c.fillRect(x + 3 + r() * (front - rw - 3), y - rh, rw, rh);
  }
  if (r() < 0.45) {
    const ax = x + front * (0.25 + r() * 0.5);
    const ah = 14 + r() * 26;
    c.strokeStyle = f.side;
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(ax, y);
    c.lineTo(ax, y - ah);
    c.moveTo(ax - 4, y - ah * 0.55);
    c.lineTo(ax + 4, y - ah * 0.55);
    c.stroke();
    glow(c, ax, y - ah, 6, '255, 70, 60', 0.9);
  }
}

function skyline(c: Ctx, r: Rng, width: number, f: Facade, minH: number, maxH: number, minW: number, maxW: number): void {
  let x = 0;
  while (x < width) {
    const w = Math.min(minW + r() * (maxW - minW), width - x + 6);
    building(c, r, x, w, minH + Math.pow(r(), 1.7) * (maxH - minH), f);
    x += w + (r() < 0.25 ? r() * 14 : -1);
  }
}

function lampPost(c: Ctx, x: number, height: number, rgb: string, reach = 22): void {
  const top = BASE - height;
  c.strokeStyle = '#11141b';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(x, BASE + 4);
  c.lineTo(x, top + 8);
  c.quadraticCurveTo(x, top, x + 8, top);
  c.lineTo(x + reach, top);
  c.stroke();
  c.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  c.lineWidth = 0.8;
  c.beginPath();
  c.moveTo(x - 1, BASE + 4);
  c.lineTo(x - 1, top + 8);
  c.stroke();
  const lx = x + reach - 3;
  const cone = c.createLinearGradient(0, top, 0, BASE + 5);
  cone.addColorStop(0, `rgba(${rgb}, 0.34)`);
  cone.addColorStop(1, `rgba(${rgb}, 0.02)`);
  c.fillStyle = cone;
  c.beginPath();
  c.moveTo(lx - 4, top + 2);
  c.lineTo(lx + 4, top + 2);
  c.lineTo(lx + 34, BASE + 5);
  c.lineTo(lx - 34, BASE + 5);
  c.fill();
  glow(c, lx, top + 2, 20, rgb, 0.85);
  c.fillStyle = '#fff8e6';
  c.fillRect(lx - 5, top, 10, 2.4);
}

function ridge(c: Ctx, r: Rng, width: number, base: number, height: number, stops: [number, string][], snow?: string): void {
  const n = 10;
  const step = width / n;
  const peaks = Array.from({ length: n }, () => 0.35 + r() * 0.65);
  const at = (x: number): number => {
    const k = x / step;
    const i = Math.floor(k);
    const f = k - i;
    const a = peaks[((i % n) + n) % n];
    const b = peaks[(((i + 1) % n) + n) % n];
    const s = f * f * (3 - 2 * f);
    const tau = (Math.PI * 2 * x) / width;
    return (a + (b - a) * s) * height + Math.sin(tau * 23) * height * 0.05 + Math.sin(tau * 57 + 1) * height * 0.025;
  };
  c.beginPath();
  c.moveTo(0, base);
  for (let x = 0; x <= width; x += 4) c.lineTo(x, base - at(x));
  c.lineTo(width, base);
  c.fillStyle = vertical(c, base - height, base, stops);
  c.fill();
  for (let x = 0; x < width; x += 7) {
    const h0 = at(x);
    if (at(x + 7) <= h0) continue;
    c.fillStyle = snow ?? 'rgba(255, 210, 190, 0.07)';
    c.beginPath();
    c.moveTo(x, base - h0);
    c.lineTo(x + 7, base - at(x + 7));
    c.lineTo(x + 3, base - h0 * (0.82 + r() * 0.12));
    c.fill();
  }
}

const SHOPS = ['NOODLES', '24H MART', 'ARCADE', 'REPAIRS', 'HOTEL', 'CAFE', 'RECORDS', 'PHARMACY', 'TAILOR', 'BOOKS'];

function shopfront(c: Ctx, r: Rng, x: number, w: number, h: number, name: string): void {
  const y = BASE - h;
  const wall = pick(r, [['#4a3d3b', '#2a2326'], ['#3d4350', '#22262f'], ['#54493f', '#2c2723'], ['#39434a', '#1f262b']]);
  c.fillStyle = vertical(c, y, BASE, [[0, wall[0]], [1, wall[1]]]);
  c.fillRect(x, y, w, h);
  c.fillStyle = 'rgba(0, 0, 0, 0.13)';
  for (let by = y + 4; by < BASE - 56; by += 4) {
    c.fillRect(x, by, w, 0.7);
    for (let bx = x + ((by / 4) % 2 ? 0 : 4); bx < x + w; bx += 8) c.fillRect(bx, by, 0.7, 4);
  }
  c.fillStyle = wall[1];
  c.fillRect(x - 2, y - 4, w + 4, 6);
  c.fillStyle = 'rgba(255, 255, 255, 0.16)';
  c.fillRect(x - 2, y - 4, w + 4, 1);

  const cols = Math.max(2, Math.floor(w / 34));
  const pitch = w / cols;
  for (let fy = y + 10; fy < BASE - 84; fy += 34) {
    for (let i = 0; i < cols; i++) {
      const wx = x + i * pitch + pitch / 2 - 9;
      c.fillStyle = '#14161c';
      c.fillRect(wx - 1.5, fy - 1.5, 21, 25);
      const on = r() < 0.5;
      c.fillStyle = on
        ? vertical(c, fy, fy + 22, [[0, pick(r, ['#ffdf9e', '#ffc77a', '#cfe4ff'])], [1, '#b37a45']])
        : vertical(c, fy, fy + 22, [[0, '#33435a'], [1, '#141b27']]);
      c.fillRect(wx, fy, 18, 22);
      if (on && r() < 0.5) {
        c.fillStyle = 'rgba(60, 30, 25, 0.75)';
        c.fillRect(wx, fy, 5, 22);
        c.fillRect(wx + 13, fy, 5, 22);
      }
      c.fillStyle = '#14161c';
      c.fillRect(wx + 8.4, fy, 1.4, 22);
      c.fillRect(wx, fy + 10, 18, 1.4);
      c.fillStyle = 'rgba(220, 225, 235, 0.25)';
      c.fillRect(wx - 3, fy + 23, 24, 2.4);
      if (r() < 0.35) {
        c.fillStyle = '#858d97';
        c.fillRect(wx + 1, fy + 25.5, 15, 7);
        c.fillStyle = '#3d434b';
        for (let g = 0; g < 4; g++) c.fillRect(wx + 3 + g * 3, fy + 27, 1.4, 4);
      }
    }
  }
  c.fillStyle = 'rgba(0, 0, 0, 0.4)';
  c.fillRect(x + w - 6, y, 3, h);

  const sy = BASE - 52;
  const tint = pick(r, ['#ffcf87', '#ffb27a', '#bfe6ff', '#ffe3b5']);
  c.fillStyle = '#101218';
  c.fillRect(x + 5, sy - 3, w - 10, 55);
  c.fillStyle = vertical(c, sy, BASE - 6, [[0, tint], [0.6, '#a9693f'], [1, '#3a2620']]);
  c.fillRect(x + 8, sy, w - 46, 44);
  c.fillStyle = 'rgba(25, 14, 14, 0.75)';
  for (let sx = x + 12; sx < x + w - 48; sx += 11) c.fillRect(sx, BASE - 14 - r() * 14, 7, 26);
  for (const shelf of [sy + 12, sy + 22]) c.fillRect(x + 8, shelf, w - 46, 1);
  c.fillStyle = 'rgba(255, 255, 255, 0.16)';
  c.beginPath();
  c.moveTo(x + 20, sy);
  c.lineTo(x + 36, sy);
  c.lineTo(x + 18, sy + 44);
  c.lineTo(x + 8, sy + 44);
  c.fill();
  c.fillStyle = vertical(c, sy, BASE, [[0, '#3b4656'], [1, '#161b24']]);
  c.fillRect(x + w - 33, sy, 22, 52);
  c.fillStyle = tint;
  c.globalAlpha = 0.6;
  c.fillRect(x + w - 30, sy + 4, 16, 26);
  c.globalAlpha = 1;
  const stripe = pick(r, ['#9c3440', '#2f6b72', '#a86a2c', '#4a4f8c']);
  for (let i = 0; i * 9 < w - 10; i++) {
    c.fillStyle = i % 2 ? stripe : '#d8d2c6';
    c.beginPath();
    c.moveTo(x + 7 + i * 9, sy - 8);
    c.lineTo(x + 16 + i * 9, sy - 8);
    c.lineTo(x + 15 + i * 9 - 3, sy + 4);
    c.lineTo(x + 5 + i * 9 - 1, sy + 4);
    c.fill();
  }
  c.fillStyle = vertical(c, sy - 8, sy + 5, [[0, 'rgba(0, 0, 0, 0)'], [1, 'rgba(0, 0, 0, 0.5)']]);
  c.fillRect(x + 3, sy - 8, w - 8, 13);
  const signRgb = pick(r, ['255, 120, 90', '110, 220, 255', '255, 205, 110', '240, 130, 210']);
  glow(c, x + w * 0.45, sy - 19, 52, signRgb, 0.35);
  c.fillStyle = '#12141b';
  c.fillRect(x + 12, sy - 27, w - 36, 17);
  c.font = 'bold 12px sans-serif';
  c.textAlign = 'center';
  c.fillStyle = `rgb(${signRgb})`;
  c.fillText(name, x + 12 + (w - 36) / 2, sy - 14, w - 44);
}

function districtLayers(): Layer[] {
  return [
    makeLayer(1500, 268, 0.07, 11, (c, r, w) => {
      skyline(c, r, w, { top: '#2b3650', bottom: '#4a4a60', side: '#232c43', lit: 0.2, lights: ['#ffd9a0', '#bcd4f5'], dark: '#27314a', cell: 6 }, 60, 205, 40, 84);
      c.fillStyle = vertical(c, 120, BASE, [[0, 'rgba(120, 100, 115, 0)'], [1, 'rgba(130, 104, 112, 0.55)']]);
      c.fillRect(0, 60, w, 210);
    }),
    makeLayer(1500, 268, 0.2, 23, (c, r, w) => {
      skyline(c, r, w, { top: '#202838', bottom: '#2c2c38', side: '#151a26', lit: 0.3, lights: ['#ffcf8a', '#ffe7bd', '#cfe2ff'], dark: '#141b29', cell: 9 }, 70, 180, 60, 120);
      c.fillStyle = vertical(c, 170, BASE, [[0, 'rgba(90, 76, 90, 0)'], [1, 'rgba(96, 78, 84, 0.45)']]);
      c.fillRect(0, 100, w, 170);
    }),
    makeLayer(1720, 272, 0.5, 37, (c, r, w) => {
      const names = [...SHOPS];
      let x = 0;
      while (x < w - 60) {
        const bw = Math.min(118 + r() * 62, w - x - 36);
        shopfront(c, r, x, bw, 118 + r() * 62, names.splice(Math.floor(r() * names.length), 1)[0] ?? 'OPEN');
        c.fillStyle = vertical(c, 150, BASE, [[0, '#0c0f16'], [1, '#1b1a20']]);
        c.fillRect(x + bw, 150, 36, BASE - 150);
        lampPost(c, x + bw + 8, 104, '255, 214, 150');
        x += bw + 36;
      }
      pavement(c, w);
    }),
  ];
}

function pavement(c: Ctx, w: number): void {
  c.fillStyle = vertical(c, BASE - 2, 272, [[0, '#565b64'], [1, '#2b2e35']]);
  c.fillRect(0, BASE - 1, w, 10);
  c.fillStyle = 'rgba(0, 0, 0, 0.35)';
  for (let x = 0; x < w; x += 40) c.fillRect(x, BASE - 1, 1, 10);
}

function coastLayers(): Layer[] {
  return [
    makeLayer(1700, 268, 0.03, 5, (c, r, w) => {
      for (let i = 0; i < 9; i++) {
        wrapCloud(c, r, w, r() * w, 40 + r() * 100, 170 + r() * 190, 26 + r() * 26, '255, 176, 140', '96, 58, 100', 0.5);
      }
    }, true),
    makeLayer(1600, 268, 0.08, 6, (c, r, w) => {
      ridge(c, r, w, 222, 92, [[0, '#4b3458'], [1, '#8a5468']]);
      ridge(c, r, w, 224, 50, [[0, '#33264a'], [1, '#5c3c58']]);
      for (let i = 0; i < 260; i++) {
        c.fillStyle = pick(r, ['#ffd792', '#ffefc9', '#ff9f6b']);
        c.globalAlpha = 0.4 + r() * 0.6;
        c.fillRect(r() * w, 213 + r() * 9, 1.3, 1.3);
      }
      c.globalAlpha = 1;
      c.fillStyle = vertical(c, 223, 268, [[0, '#b06a62'], [0.35, '#5b3c5e'], [1, '#241c3a']]);
      c.fillRect(0, 223, w, 45);
      for (let i = 0; i < 420; i++) {
        const y = 224 + r() * 42;
        c.fillStyle = `rgba(255, ${170 + r() * 60}, 150, ${0.08 + r() * 0.2})`;
        c.fillRect(r() * w, y, 6 + (y - 220) * r(), 0.9);
      }
    }),
    makeLayer(1500, 268, 0.22, 7, (c, _r, w) => {
      const steel = '#2a2036';
      const deck = 206;
      c.fillStyle = steel;
      c.fillRect(0, deck, w, 7);
      c.fillStyle = 'rgba(255, 190, 150, 0.5)';
      c.fillRect(0, deck, w, 1);
      for (let x = 6; x < w; x += 12) {
        c.strokeStyle = 'rgba(30, 22, 40, 0.9)';
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(x - 6, deck + 7);
        c.lineTo(x, deck + 13);
        c.lineTo(x + 6, deck + 7);
        c.stroke();
      }
      for (const tx of [250, 1000]) {
        for (const o of [-9, 9]) {
          c.fillStyle = vertical(c, 60, 262, [[0, '#4d3850'], [1, '#1d1628']]);
          c.fillRect(tx + o - 4, 64, 8, 200);
          c.fillStyle = 'rgba(255, 190, 150, 0.4)';
          c.fillRect(tx + o - 4, 64, 1.4, 200);
        }
        c.fillStyle = steel;
        for (const by of [70, 110, 156]) c.fillRect(tx - 13, by, 26, 6);
        glow(c, tx, 60, 10, '255, 80, 70', 0.9);
      }
      const cable = (x: number): number => {
        const span = 750;
        const t = ((((x - 250) % span) + span) % span) / span;
        return 68 + 4 * t * (1 - t) * 128;
      };
      c.strokeStyle = steel;
      c.lineWidth = 2.6;
      c.beginPath();
      for (let x = 0; x <= w; x += 6) c.lineTo(x, cable(x));
      c.stroke();
      c.lineWidth = 0.8;
      for (let x = 10; x < w; x += 15) {
        c.beginPath();
        c.moveTo(x, cable(x));
        c.lineTo(x, deck);
        c.stroke();
        if (x % 60 === 10) glow(c, x, deck - 4, 7, '255, 214, 150', 0.8);
      }
    }),
    makeLayer(1440, 272, 0.5, 8, (c, r, w) => {
      c.fillStyle = vertical(c, 236, 270, [[0, '#2b2438'], [1, '#15131f']]);
      c.beginPath();
      c.moveTo(0, 272);
      for (let x = 0; x <= w; x += 8) c.lineTo(x, 244 + Math.sin((x / w) * Math.PI * 8) * 3 + Math.sin((x / w) * Math.PI * 26) * 1.4);
      c.lineTo(w, 272);
      c.fill();
      for (let i = 0; i < 90; i++) {
        const x = r() * w;
        const s = 5 + r() * 12;
        c.fillStyle = pick(r, ['#1a1a26', '#22202e', '#2c2536']);
        c.beginPath();
        c.ellipse(x, 250, s, s * 0.7, 0, Math.PI, 0);
        c.fill();
      }
      for (let x = 20; x < w; x += 240) {
        lampPost(c, x, 132, '255, 206, 140', 30);
      }
      c.fillStyle = '#3c404b';
      for (let x = 0; x < w; x += 36) c.fillRect(x + 8, 246, 5, 20);
      c.fillStyle = vertical(c, 246, 258, [[0, '#a9b0bd'], [0.45, '#5f6672'], [0.55, '#8d95a3'], [1, '#474d58']]);
      c.fillRect(0, 246, w, 11);
      for (let x = 26; x < w; x += 72) {
        c.fillStyle = '#ff7a4d';
        c.fillRect(x, 250, 5, 3);
      }
      pavement(c, w);
    }),
  ];
}

function worksLayers(): Layer[] {
  const metal = (c: Ctx, x: number, w: number): CanvasGradient => {
    const g = c.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, '#1d1b21');
    g.addColorStop(0.3, '#5d565c');
    g.addColorStop(0.55, '#3a353b');
    g.addColorStop(1, '#121116');
    return g;
  };
  return [
    makeLayer(1600, 268, 0.07, 51, (c, r, w) => {
      for (let i = 0; i < 6; i++) {
        const x = i * 266 + r() * 60;
        const th = 110 + r() * 40;
        c.fillStyle = vertical(c, BASE - th, BASE, [[0, '#4b2f33'], [1, '#6d3a35']]);
        c.beginPath();
        c.moveTo(x, BASE);
        c.bezierCurveTo(x + 26, BASE - th * 0.5, x + 26, BASE - th * 0.8, x + 18, BASE - th);
        c.lineTo(x + 92, BASE - th);
        c.bezierCurveTo(x + 84, BASE - th * 0.8, x + 84, BASE - th * 0.5, x + 110, BASE);
        c.fill();
        cloud(c, r, x + 70, BASE - th - 26, 130, 58, '180, 104, 88', '58, 36, 42', 0.4);
        const sx = x + 150;
        c.fillStyle = '#4a2d31';
        c.fillRect(sx, BASE - th - 46, 11, th + 46);
        c.fillStyle = 'rgba(200, 80, 60, 0.55)';
        for (const b of [6, 24]) c.fillRect(sx, BASE - th - 46 + b, 11, 8);
      }
      c.fillStyle = vertical(c, 110, BASE, [[0, 'rgba(150, 66, 50, 0)'], [1, 'rgba(168, 76, 54, 0.6)']]);
      c.fillRect(0, 60, w, 210);
    }),
    makeLayer(1600, 268, 0.22, 52, (c, r, w) => {
      for (let x = 10; x < w; x += 58 + r() * 40) {
        const cw = 14 + r() * 24;
        const ch = 90 + r() * 110;
        c.fillStyle = metal(c, x, cw);
        c.beginPath();
        c.roundRect(x, BASE - ch, cw, ch, [cw / 2, cw / 2, 0, 0]);
        c.fill();
        for (let y = BASE - ch + 24; y < BASE - 14; y += 24) {
          c.fillStyle = '#17151a';
          c.fillRect(x - 7, y, cw + 14, 2.4);
          c.strokeStyle = 'rgba(150, 130, 130, 0.45)';
          c.lineWidth = 0.7;
          c.strokeRect(x - 7, y - 6, cw + 14, 6);
          if (r() < 0.7) glow(c, x + (r() < 0.5 ? -5 : cw + 5), y - 4, 9, '255, 190, 120', 0.95);
        }
        glow(c, x + cw / 2, BASE - ch, 7, '255, 60, 50', 0.9);
        c.strokeStyle = '#2b272c';
        c.lineWidth = 4;
        const py = BASE - 30 - r() * 70;
        c.beginPath();
        c.moveTo(x + cw, py);
        c.lineTo(x + cw + 40, py);
        c.lineTo(x + cw + 40, BASE);
        c.stroke();
      }
      c.fillStyle = vertical(c, 170, BASE, [[0, 'rgba(110, 50, 44, 0)'], [1, 'rgba(120, 54, 44, 0.45)']]);
      c.fillRect(0, 120, w, 150);
    }),
    makeLayer(1680, 272, 0.5, 53, (c, r, w) => {
      c.fillStyle = vertical(c, 150, BASE, [[0, '#2c272c'], [1, '#1a171b']]);
      c.fillRect(0, 168, w, BASE - 168);
      for (let x = 0; x < w; x += 28) {
        c.fillStyle = x % 56 ? 'rgba(255, 255, 255, 0.03)' : 'rgba(0, 0, 0, 0.18)';
        c.fillRect(x, 168, 28, BASE - 168);
      }
      for (let i = 0; i < 7; i++) {
        const x = i * 240 + 14;
        if (i % 2 === 0) {
          c.fillStyle = metal(c, x, 104);
          c.beginPath();
          c.roundRect(x, 142, 104, BASE - 142, [22, 22, 0, 0]);
          c.fill();
          c.fillStyle = 'rgba(0, 0, 0, 0.35)';
          for (const y of [170, 206, 240]) c.fillRect(x, y, 104, 1.6);
          c.fillStyle = '#c9b8a8';
          c.font = 'bold 19px sans-serif';
          c.textAlign = 'center';
          c.globalAlpha = 0.6;
          c.fillText(`T-${10 + i * 7}`, x + 50, 196);
          c.globalAlpha = 1;
          c.strokeStyle = '#8d8380';
          c.lineWidth = 1.2;
          for (let y = 150; y < BASE; y += 6) c.strokeRect(x + 84, y, 9, 6);
        } else {
          c.fillStyle = vertical(c, 150, BASE, [[0, '#4a4247'], [1, '#262126']]);
          c.fillRect(x, 150, 130, BASE - 150);
          for (let wx = 0; wx < 4; wx++) {
            c.fillStyle = vertical(c, 162, 188, [[0, r() < 0.7 ? '#ffb877' : '#39414c'], [1, '#6e3a26']]);
            c.fillRect(x + 9 + wx * 30, 162, 23, 24);
          }
          c.fillStyle = '#121014';
          c.fillRect(x + 42, 208, 46, 56);
          c.fillStyle = '#d9a520';
          for (let s = 0; s < 6; s++) {
            c.beginPath();
            c.moveTo(x + 40 + s * 9, 208);
            c.lineTo(x + 45 + s * 9, 208);
            c.lineTo(x + 41 + s * 9, 201);
            c.lineTo(x + 36 + s * 9, 201);
            c.fill();
          }
          glow(c, x + 65, 196, 24, '255, 70, 50', 0.8);
        }
      }
      for (const [y, t] of [[136, 9], [150, 6], [224, 7]]) {
        const g = vertical(c, y, y + t, [[0, '#8f8583'], [0.4, '#575055'], [1, '#1c1a1e']]);
        c.fillStyle = g;
        c.fillRect(0, y, w, t);
        c.fillStyle = '#2a262a';
        for (let x = 30; x < w; x += 120) c.fillRect(x, y - 2, 7, t + 4);
      }
      for (let x = 12; x < w; x += 210) {
        c.fillStyle = '#201c21';
        c.fillRect(x, 130, 6, BASE - 130);
      }
      pavement(c, w);
    }),
  ];
}

function downtownLayers(): Layer[] {
  return [
    makeLayer(1600, 268, 0.06, 71, (c, r, w) => {
      skyline(c, r, w, { top: '#26365f', bottom: '#4a5f90', side: '#1f2d52', lit: 0.28, lights: ['#ffe2ad', '#d8e6ff'], dark: '#2a3b66', cell: 5 }, 70, 215, 34, 70);
      c.fillStyle = vertical(c, 110, BASE, [[0, 'rgba(90, 112, 165, 0)'], [1, 'rgba(110, 130, 178, 0.55)']]);
      c.fillRect(0, 50, w, 220);
    }),
    makeLayer(1600, 268, 0.18, 72, (c, r, w) => {
      skyline(c, r, w, { top: '#18233f', bottom: '#26324f', side: '#0e1730', lit: 0.34, lights: ['#ffdf9f', '#fff1cf', '#a9cdfb'], dark: '#101a33', cell: 8 }, 90, 225, 62, 116);
      c.fillStyle = vertical(c, 160, BASE, [[0, 'rgba(56, 74, 118, 0)'], [1, 'rgba(60, 80, 124, 0.45)']]);
      c.fillRect(0, 100, w, 170);
    }),
    makeLayer(1700, 272, 0.5, 73, (c, r, w) => {
      let x = 0;
      let n = 0;
      while (x < w - 90) {
        const bw = Math.min(170 + r() * 80, w - x - 70);
        const bh = 84 + r() * 74;
        const y = BASE - bh;
        c.fillStyle = vertical(c, y, BASE, [[0, '#33456b'], [0.5, '#1a2540'], [1, '#0f1629']]);
        c.fillRect(x, y, bw, bh);
        for (let gx = 0; gx < bw - 4; gx += 15) {
          for (let gy = 0; gy < bh - 46; gy += 13) {
            const lit = r();
            c.fillStyle = lit < 0.24 ? pick(r, ['#ffd994', '#fff0cc', '#bcdcff']) : `rgba(140, 175, 235, ${0.05 + r() * 0.14})`;
            c.globalAlpha = lit < 0.24 ? 0.75 : 1;
            c.fillRect(x + gx + 1.4, y + gy + 3, 12.4, 10.6);
            c.globalAlpha = 1;
          }
        }
        c.fillStyle = 'rgba(255, 255, 255, 0.07)';
        c.beginPath();
        c.moveTo(x + bw * 0.2, y);
        c.lineTo(x + bw * 0.42, y);
        c.lineTo(x + bw * 0.24, BASE);
        c.lineTo(x + bw * 0.02, BASE);
        c.fill();
        c.fillStyle = vertical(c, BASE - 40, BASE, [[0, '#ffe2ac'], [0.7, '#96683d'], [1, '#33241f']]);
        c.fillRect(x + 7, BASE - 38, bw - 14, 34);
        c.fillStyle = '#121829';
        for (let gx = x + 7; gx < x + bw - 8; gx += 24) c.fillRect(gx, BASE - 40, 3, 38);
        c.fillRect(x, BASE - 44, bw, 6);
        if (n % 2 === 0) {
          const [a, b, label] = pick(r, [['#c8483f', '#f0b45a', 'VOLT COLA'], ['#1f6f8b', '#9fe0d8', 'AERO RIDE'], ['#5a3a8c', '#f08fb6', 'NIGHT FM']] as const);
          const by = y - 50;
          c.fillStyle = '#131a2b';
          c.fillRect(x + 32, by + 40, 5, 14);
          c.fillRect(x + 126, by + 40, 5, 14);
          c.fillRect(x + 18, by - 3, 128, 48);
          const g = c.createLinearGradient(x + 20, by, x + 144, by + 42);
          g.addColorStop(0, a);
          g.addColorStop(1, b);
          c.fillStyle = g;
          c.fillRect(x + 21, by, 122, 42);
          c.fillStyle = 'rgba(255, 255, 255, 0.2)';
          c.beginPath();
          c.arc(x + 122, by + 21, 16, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = '#ffffff';
          c.font = 'bold 15px sans-serif';
          c.textAlign = 'left';
          c.fillText(label, x + 29, by + 26);
          glow(c, x + 82, by + 20, 92, '255, 200, 160', 0.16);
        }
        const px = x + bw + 32;
        c.strokeStyle = '#1a1c22';
        c.lineWidth = 4.5;
        c.beginPath();
        c.moveTo(px, BASE);
        c.quadraticCurveTo(px + 5, BASE - 50, px - 2, BASE - 92);
        c.stroke();
        for (let l = 0; l < 9; l++) {
          const a = Math.PI + (l / 8) * Math.PI;
          c.strokeStyle = l % 2 ? '#1d3230' : '#284640';
          c.lineWidth = 3.4;
          c.beginPath();
          c.moveTo(px - 2, BASE - 92);
          c.quadraticCurveTo(px - 2 + Math.cos(a) * 20, BASE - 106 + Math.sin(a) * 13, px - 2 + Math.cos(a) * 36, BASE - 84 + Math.sin(a) * 9);
          c.stroke();
        }
        lampPost(c, px + 12, 118, '214, 232, 255', 26);
        x += bw + 70;
        n++;
      }
      pavement(c, w);
    }),
  ];
}

function skyLayers(): Layer[] {
  const deck = (seed: number, speed: number, y: number, size: number, light: string, shade: string, alpha: number): Layer =>
    makeLayer(1500, 560, speed, seed, (c, r, w) => {
      for (let i = 0; i < 13; i++) {
        wrapCloud(c, r, w, (i / 13) * w + r() * 60, y + r() * 34, size * (0.9 + r()), size * (0.34 + r() * 0.34), light, shade, alpha);
      }
    }, true, Math.max(0, Math.floor(y - size * 0.95)));
  return [
    makeLayer(1600, 560, 0.05, 91, (c, r, w) => {
      ridge(c, r, w, 470, 118, [[0, '#6f7fae'], [1, '#c79a9c']], 'rgba(255, 236, 226, 0.5)');
    }, false, 335),
    deck(92, 0.1, 470, 170, '250, 205, 184', '122, 100, 142', 0.55),
    deck(93, 0.28, 516, 210, '236, 206, 204', '84, 84, 136', 0.6),
    deck(94, 0.7, 570, 260, '188, 194, 226', '48, 58, 108', 0.62),
  ];
}

const builders: Record<number, () => Layer[]> = {
  1: districtLayers,
  2: coastLayers,
  3: worksLayers,
  4: downtownLayers,
  5: skyLayers,
};
const cache = new Map<string, Layer[]>();

function layersFor(stage: StageConfig, realm: Realm): Layer[] {
  const key = `${realm}${stage.id}`;
  let layers = cache.get(key);
  if (!layers) {
    if (cache.size >= 3) cache.delete(cache.keys().next().value as string);
    layers = realm === 'grid' ? gridLayers(stage) : (builders[stage.id] ?? districtLayers)();
    cache.set(key, layers);
  }
  return layers;
}

export function prepareScenery(stage: StageConfig): void {
  layersFor(stage, 'earth');
  layersFor(stage, 'grid');
}

const SKIES: Record<number, [number, string][]> = {
  1: [[0, '#070b16'], [0.5, '#1a2338'], [1, '#6b5562']],
  2: [[0, '#1a1535'], [0.4, '#573056'], [0.72, '#c0604f'], [1, '#f0a567']],
  3: [[0, '#0d0b10'], [0.5, '#33191c'], [1, '#93402d']],
  4: [[0, '#040814'], [0.5, '#132248'], [1, '#5970a4']],
};

const ROADS: Record<number, [string, string, string]> = {
  1: ['#333944', '#20242d', '#262b35'],
  2: ['#4a414b', '#2a2731', '#302c37'],
  3: ['#40383a', '#272326', '#2d282b'],
  4: ['#333d52', '#1e2534', '#262e3f'],
};

let puffSprite: HTMLCanvasElement | null = null;
function smokePuff(): HTMLCanvasElement {
  if (!puffSprite) {
    puffSprite = document.createElement('canvas');
    puffSprite.width = puffSprite.height = 128;
    const c = puffSprite.getContext('2d')!;
    const r = seeded(3);
    for (let i = 0; i < 22; i++) glow(c, 64 + (r() - 0.5) * 50, 64 + (r() - 0.5) * 50, 18 + r() * 22, '120, 92, 90', 0.2);
  }
  return puffSprite;
}

export function drawScenery(ctx: Ctx, stage: StageConfig, camX: number, time: number, width: number, height: number, realm: Realm): void {
  if (realm === 'grid') {
    drawGridScenery(ctx, stage, layersFor(stage, realm), camX, time, width, height);
    return;
  }
  if (stage.mode === 'plane') {
    drawSky(ctx, stage, camX, time, width, height);
    return;
  }
  const layers = layersFor(stage, 'earth');
  drawEarthSky(ctx, stage, time, width);

  layers.forEach((layer, i) => {
    if (i === layers.length - 1) drawBetweenLayers(ctx, stage, camX, time, width);
    blit(ctx, layer, camX, width);
  });

  if (stage.id === 1) {
    ctx.strokeStyle = 'rgba(190, 210, 240, 0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 90; i++) {
      const x = ((i * 97.3 + time * 60 - camX * 0.8) % (width + 40) + width + 40) % (width + 40);
      const y = (i * 53.9 + time * 760) % 290 - 20;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 3, y + 15);
    }
    ctx.stroke();
  }
}

function drawEarthSky(ctx: Ctx, stage: StageConfig, time: number, width: number): void {
  ctx.fillStyle = vertical(ctx, 0, 268, SKIES[stage.id] ?? SKIES[1]);
  ctx.fillRect(0, 0, width, 270);

  if (stage.id === 2) {
    const sunX = width * 0.66;
    glow(ctx, sunX, 214, 190, '255, 190, 120', 0.7);
    ctx.fillStyle = '#ffe9c4';
    ctx.beginPath();
    ctx.arc(sunX, 210, 21, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#dfe8ff';
    for (let i = 0; i < 46; i++) {
      ctx.globalAlpha = (stage.id === 4 ? 0.55 : 0.2) * (0.6 + 0.4 * Math.sin(time * 1.4 + i));
      ctx.fillRect((i * 211.7) % width, (i * 37.3) % 120, 1.2, 1.2);
    }
    ctx.globalAlpha = 1;
  }
  if (stage.id === 4) {
    const mx = width * 0.74;
    glow(ctx, mx, 66, 120, '190, 208, 255', 0.42);
    const moon = ctx.createRadialGradient(mx - 9, 57, 4, mx, 66, 30);
    moon.addColorStop(0, '#fbfaf0');
    moon.addColorStop(1, '#b9c0d2');
    ctx.fillStyle = moon;
    ctx.beginPath();
    ctx.arc(mx, 66, 27, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(130, 138, 160, 0.35)';
    for (const [dx, dy, r] of [[-9, 3, 6], [7, -9, 4], [9, 9, 5], [-3, -13, 3]]) {
      ctx.beginPath();
      ctx.arc(mx + dx, 66 + dy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (stage.id === 3) {
    const beat = time % 7.3;
    if (beat < 0.12 || (beat > 0.2 && beat < 0.27)) {
      ctx.fillStyle = 'rgba(255, 214, 196, 0.2)';
      ctx.fillRect(0, 0, width, 268);
    }
  }
}

const SPACE = '#01030a';
const FADE = 420;

export function drawSkyAbove(ctx: Ctx, stage: StageConfig, camX: number, time: number, width: number, lift: number, realm: Realm): void {
  ctx.fillStyle = SPACE;
  ctx.fillRect(0, -lift, width, lift + 1);
  if (realm === 'earth') {
    ctx.fillStyle = vertical(ctx, -FADE, 0, [[0, SPACE], [1, (SKIES[stage.id] ?? SKIES[1])[0][1]]]);
    ctx.fillRect(0, -Math.min(lift, FADE), width, Math.min(lift, FADE) + 1);
  }
  ctx.fillStyle = '#cfe3ff';
  for (let i = 0; i < 40; i++) {
    const y = -((i * 47) % 600);
    if (y > -lift) ctx.fillRect((((i * 211 - camX * 0.03) % width) + width) % width, y, 1.8, 1.8);
  }
  if (realm === 'grid') drawSkyBeams(ctx, stage, camX, time, width, -lift, 0);
}

function drawBetweenLayers(ctx: Ctx, stage: StageConfig, camX: number, time: number, width: number): void {
  if (stage.id === 3) {
    const puff = smokePuff();
    for (let i = 0; i < 12; i++) {
      const life = (time * 0.09 + i * 0.29) % 1;
      const x = (((i % 4) * 430 + 160 - camX * 0.22) % (width + 300) + width + 300) % (width + 300) - 150;
      ctx.globalAlpha = 0.55 * (1 - life);
      const s = 50 + life * 150;
      ctx.drawImage(puff, x + life * 70 - s / 2, 96 - life * 120 - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
    return;
  }
  if (stage.id === 1) {
    const y = 128;
    ctx.fillStyle = '#191d27';
    ctx.fillRect(0, y + 17, width, 7);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.fillRect(0, y + 17, width, 1);
    const pier = 190;
    for (let x = -((camX * 0.35) % pier); x < width + 20; x += pier) {
      ctx.fillStyle = '#161a23';
      ctx.fillRect(x, y + 24, 11, 120);
    }
    const tx = ((time * 170 - camX * 0.2) % (width + 1300) + width + 1300) % (width + 1300) - 520;
    for (let k = 0; k < 5; k++) {
      const cx = tx + k * 88;
      ctx.fillStyle = vertical(ctx, y - 4, y + 17, [[0, '#a7aebb'], [0.5, '#6c7482'], [1, '#3a404c']]);
      ctx.fillRect(cx, y - 4, 85, 21);
      ctx.fillStyle = '#ffe3a8';
      for (let w = 0; w < 6; w++) ctx.fillRect(cx + 5 + w * 13, y, 10, 8);
    }
    return;
  }
  const y = stage.id === 2 ? 203 : 238;
  if (stage.id === 4) {
    ctx.fillStyle = '#1c2438';
    ctx.fillRect(0, y + 3, width, 8);
    ctx.fillStyle = 'rgba(190, 210, 255, 0.3)';
    ctx.fillRect(0, y + 3, width, 1);
  }
  for (let i = 0; i < 16; i++) {
    const right = i % 2 === 0;
    const v = (right ? 1 : -1) * (60 + (i % 5) * 16);
    const x = ((i * 163 + time * v - camX * 0.22) % (width + 60) + width + 60) % (width + 60) - 30;
    ctx.fillStyle = '#10131c';
    ctx.fillRect(x, y - 3, 11, 4);
    ctx.fillStyle = right ? '#ff5a48' : '#fff3cf';
    ctx.fillRect(x, y - 2, 2.4, 1.8);
  }
}

function drawSky(ctx: Ctx, stage: StageConfig, camX: number, time: number, width: number, height: number): void {
  ctx.fillStyle = vertical(ctx, 0, height, [[0, '#0a1a3c'], [0.36, '#2c5288'], [0.62, '#7f93bb'], [0.8, '#eab49a'], [1, '#f6cfa6']]);
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 50; i++) {
    ctx.globalAlpha = Math.max(0, 0.7 - ((i * 31) % 170) / 200);
    ctx.fillRect((i * 173.3) % width, (i * 31) % 170, 1.2, 1.2);
  }
  ctx.globalAlpha = 1;
  const sx = width * 0.76;
  glow(ctx, sx, 372, 300, '255, 214, 160', 0.75);
  ctx.fillStyle = '#fff6df';
  ctx.beginPath();
  ctx.arc(sx, 368, 24, 0, Math.PI * 2);
  ctx.fill();
  const travel = camX + time * 190; // the jets are always moving
  for (const layer of layersFor(stage, 'earth')) blit(ctx, layer, travel, width, height - 552);
  for (let i = 0; i < 9; i++) {
    const x = width + 240 - ((time * (420 + i * 40) + i * 260 + camX) % (width + 520));
    const y = 70 + ((i * 97) % 360);
    const g = ctx.createLinearGradient(x, 0, x + 210, 0);
    g.addColorStop(0, 'rgba(255, 255, 255, 0)');
    g.addColorStop(0.5, 'rgba(255, 255, 255, 0.2)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, 210, 2 + (i % 3));
  }
}

let grit: HTMLCanvasElement | null = null;
function gritTile(): HTMLCanvasElement {
  if (!grit) {
    grit = document.createElement('canvas');
    grit.width = 512;
    grit.height = 256;
    const c = grit.getContext('2d')!;
    const r = seeded(77);
    for (let i = 0; i < 9000; i++) {
      c.fillStyle = r() < 0.5 ? `rgba(255, 255, 255, ${r() * 0.1})` : `rgba(0, 0, 0, ${r() * 0.22})`;
      c.fillRect(r() * 512, r() * 256, 1 + r() * 2.5, 1);
    }
    for (let i = 0; i < 9; i++) {
      c.fillStyle = `rgba(0, 0, 0, ${0.05 + r() * 0.08})`;
      c.fillRect(r() * 440, r() * 230, 30 + r() * 60, 8 + r() * 20);
    }
  }
  return grit;
}

export function drawRoadSurface(ctx: Ctx, stage: StageConfig, camX: number, width: number, height: number, realm: Realm): void {
  if (realm === 'grid') {
    drawGridRoad(ctx, stage, layersFor(stage, realm), camX, width, height);
    return;
  }
  const [far, mid, near] = ROADS[stage.id] ?? ROADS[1];
  ctx.fillStyle = vertical(ctx, ROAD_TOP, height, [[0, far], [0.45, mid], [1, near]]);
  ctx.fillRect(0, ROAD_TOP, width, height - ROAD_TOP);

  const tile = gritTile();
  const strip = quality.current.glow === 1 ? 16 : 8;
  for (let y = ROAD_TOP; y < height; y += strip) {
    const k = roadScale(y + strip / 2);
    const tw = 512 * k;
    let x = roadToScreen(Math.floor((camX + width / 2 - width / 2 / k) / 512) * 512, y + strip / 2, camX, width);
    for (; x < width; x += tw) ctx.drawImage(tile, 0, y - ROAD_TOP, 512, strip, x, y, tw + 0.5, strip);
  }

  if (stage.id === 1 || stage.id === 4) {
    const layers = layersFor(stage, 'earth');
    const street = layers[layers.length - 1];
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, ROAD_TOP, width, 130);
    ctx.clip();
    ctx.globalAlpha = 0.13;
    ctx.translate(0, ROAD_TOP * 2);
    ctx.scale(1, -1);
    blit(ctx, street, camX, width);
    ctx.restore();
  }

  const spacing = 168;
  const reach = width / 2 / roadScale(ROAD_TOP) + spacing;
  const first = Math.floor((camX + width / 2 - reach) / spacing);
  const last = Math.ceil((camX + width / 2 + reach) / spacing);
  const race = stage.mode !== 'foot';
  for (let n = first; n <= last; n++) {
    const x = n * spacing;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(roadToScreen(x, ROAD_TOP, camX, width), ROAD_TOP);
    ctx.lineTo(roadToScreen(x, height, camX, width), height);
    ctx.stroke();
    ctx.fillStyle = 'rgba(226, 226, 214, 0.62)';
    for (const y of race ? [350, 436] : [396]) {
      const left = roadToScreen(x + 44, y, camX, width);
      ctx.fillRect(left, y - 2, roadToScreen(x + 124, y, camX, width) - left, 4 * roadScale(y));
    }
  }
  ctx.fillStyle = 'rgba(232, 190, 92, 0.7)';
  ctx.fillRect(0, ROAD_TOP + 9, width, 2.4);
  ctx.fillRect(0, ROAD_BOTTOM - 13, width, 4);

  ctx.fillStyle = '#6b7079';
  ctx.fillRect(0, ROAD_TOP - 4, width, 5);
  ctx.fillStyle = '#7c828d';
  ctx.fillRect(0, ROAD_BOTTOM, width, 5);
  ctx.fillStyle = '#23262d';
  ctx.fillRect(0, ROAD_BOTTOM + 5, width, height - ROAD_BOTTOM);
  ctx.globalAlpha = 0.8;
  ctx.fillStyle = stage.primaryColor;
  ctx.fillRect(0, ROAD_TOP - 1, width, 1.4);
  ctx.fillRect(0, ROAD_BOTTOM + 1.5, width, 1.8);
  ctx.globalAlpha = 1;
}

export function touchScenery(ctx: Ctx, stage: StageConfig): void {
  for (const realm of ['earth', 'grid'] as const) {
    for (const layer of layersFor(stage, realm)) ctx.drawImage(layer.canvas, 0, 0, 0.5, 0.5);
  }
}

export function drawHorizon(ctx: Ctx, stage: StageConfig, camX: number, time: number, width: number, realm: Realm): void {
  if (realm === 'grid' && stage.mode === 'plane') {
    drawGridAir(ctx, stage, layersFor(stage, realm), camX, time, width, 540, true);
    return;
  }
  if (realm === 'grid') {
    drawGridSky(ctx, stage, camX, time, width, 268);
    for (const layer of layersFor(stage, realm).slice(0, 2)) blit(ctx, layer, camX, width);
    return;
  }
  drawEarthSky(ctx, stage, time, width);
  for (const layer of layersFor(stage, realm).slice(0, 2)) blit(ctx, layer, camX, width);
}
