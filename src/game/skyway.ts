import { riseOf } from './road';
import { StageConfig } from './types';

export interface SkyBlock {
  x: number;
  half: number;
  top: number;
  bottom: number;
  drift: number; // how far it travels, 0 = fixed
  phase: number;
}

export const POV_FLIGHT = 1100; // sky covered during a first-person fight

const wall = (x: number, open: number, room: number): SkyBlock[] => [
  { x, half: 30, top: -60, bottom: open - room / 2, drift: 0, phase: 0 },
  { x, half: 30, top: open + room / 2, bottom: 600, drift: 0, phase: 0 },
];

const slabs = (x: number, phase: number): SkyBlock[] =>
  [0, 1, 2].map((i) => ({ x: x + i * 240, half: 26, top: 230 + (i % 2) * 60 - 46, bottom: 230 + (i % 2) * 60 + 46, drift: 85, phase: phase + i * 2.1 }));

export function buildSkyBlocks(stage: StageConfig, portals: { x: number }[], difficulty: number): SkyBlock[] {
  if (stage.mode !== 'plane') return [];
  const room = [230, 195, 170][difficulty];
  const result: SkyBlock[] = [];
  stage.waves.forEach((wave, i) => {
    const from = i ? stage.waves[i - 1].lockX + 880 + (stage.waves[i - 1].view === 'pov' ? POV_FLIGHT : 0) : 520;
    const spots = i ? [from, from + 620] : [from];
    spots.forEach((x, n) => {
      if (x > wave.lockX - 760 || portals.some((p) => Math.abs(p.x - x) < 520)) return;
      if ((i + n) % 2) result.push(...slabs(x - 240, i));
      else result.push(...wall(x, 170 + Math.random() * 200, room));
    });
  });
  return result;
}

export function blockSpan(b: SkyBlock, time: number): [number, number] {
  const shift = Math.sin(time * 1.1 + b.phase) * b.drift;
  return [b.top + shift, b.bottom + shift];
}

export function drawSkyBlock(ctx: CanvasRenderingContext2D, b: SkyBlock, camX: number, viewW: number, time: number, lead: number): void {
  const x = b.x - camX;
  if (x < -120 || x > viewW + 120) return;
  const rise = riseOf(b.x, lead, 360, 760);
  if (rise < 0.02) return;
  let [top, bottom] = blockSpan(b, time);
  const fromTop = b.top < 0;
  const fromBottom = b.bottom > 560;
  const tall = (bottom - top) * rise;
  if (fromTop) bottom = top + tall;
  else if (fromBottom) top = bottom - tall;
  else {
    const mid = (top + bottom) / 2;
    top = mid - tall / 2;
    bottom = mid + tall / 2;
  }
  const w = b.half * (fromTop || fromBottom ? 1 : rise);
  const lean = (x - viewW / 2) * 0.05;
  const edge = x - Math.sign(lean) * w;
  ctx.fillStyle = '#0a101d';
  ctx.beginPath();
  ctx.moveTo(edge, top);
  ctx.lineTo(edge - lean, top + 12);
  ctx.lineTo(edge - lean, bottom - 12);
  ctx.lineTo(edge, bottom);
  ctx.fill();
  ctx.fillStyle = '#121b2f';
  ctx.fillRect(x - w, top, w * 2, tall);
  ctx.fillStyle = 'rgba(255, 90, 60, 0.15)';
  ctx.fillRect(x - w, top, w * 2, tall);
  ctx.fillStyle = 'rgba(255, 138, 112, 0.7)';
  for (let i = 0; i < 5; i++) {
    const run = tall * (0.25 + ((i * 37) % 50) / 100);
    const at = fromTop ? bottom - 12 - run : fromBottom ? top + 12 : (top + bottom - run) / 2;
    ctx.fillRect(x - w * 0.72 + i * w * 0.34, at, 2, run);
  }
  const scan = (time * 110) % Math.max(1, tall);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.fillRect(x - w, fromTop ? bottom - scan : top + scan, w * 2, 2);
  ctx.strokeStyle = 'rgba(255, 90, 60, 0.3)';
  ctx.lineWidth = 9;
  ctx.strokeRect(x - w, top, w * 2, tall);
  ctx.strokeStyle = '#ff8a70';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(x - w, top, w * 2, tall);
}
