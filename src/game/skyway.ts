import { StageConfig } from './types';

export interface SkyBlock {
  x: number;
  half: number;
  top: number;
  bottom: number;
  drift: number; // how far it travels, 0 = fixed
  phase: number;
}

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
    const from = i ? stage.waves[i - 1].lockX + 880 : 520;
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

export function drawSkyBlock(ctx: CanvasRenderingContext2D, b: SkyBlock, camX: number, viewW: number, time: number): void {
  const x = b.x - camX;
  if (x < -120 || x > viewW + 120) return;
  const [top, bottom] = blockSpan(b, time);
  const w = b.half;
  const lean = (x - viewW / 2) * 0.05;
  ctx.save();
  ctx.fillStyle = '#0a101d';
  ctx.beginPath();
  ctx.moveTo(x - Math.sign(lean) * w, top);
  ctx.lineTo(x - Math.sign(lean) * w - lean, top + 12);
  ctx.lineTo(x - Math.sign(lean) * w - lean, bottom - 12);
  ctx.lineTo(x - Math.sign(lean) * w, bottom);
  ctx.fill();
  const face = ctx.createLinearGradient(x - w, 0, x + w, 0);
  face.addColorStop(0, '#141c30');
  face.addColorStop(0.4, '#42506e');
  face.addColorStop(1, '#0e1424');
  ctx.fillStyle = face;
  ctx.fillRect(x - w, top, w * 2, bottom - top);
  ctx.beginPath();
  ctx.rect(x - w, top, w * 2, bottom - top);
  ctx.clip();
  ctx.fillStyle = '#ff5a3c';
  const near = b.top < 0 ? bottom - 40 : top;
  const count = b.drift ? 4 : 2;
  for (let i = 0; i < count; i++) {
    const y = near + i * 24;
    ctx.beginPath();
    ctx.moveTo(x - w, y + 14);
    ctx.lineTo(x + w, y - 8);
    ctx.lineTo(x + w, y + 4);
    ctx.lineTo(x - w, y + 26);
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = '#ff8a70';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(x - w, top, w * 2, bottom - top);
}
