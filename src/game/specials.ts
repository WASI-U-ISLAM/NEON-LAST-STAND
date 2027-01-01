import { glowLine } from './characters';
import { FighterId } from './types';

export const SPECIAL_TIME = 0.8;
export const SPECIAL_LABEL: Record<FighterId, string> = { pixx: 'BLADE', nova: 'HAMMER', kira: 'WAVE' };

const ease = (v: number): number => {
  const k = Math.max(0, Math.min(1, v));
  return k * k * (3 - 2 * k);
};

// Drawn from the fighter's feet, facing right. t runs 0..1 over the whole move.
export function drawSpecial(ctx: CanvasRenderingContext2D, id: FighterId, t: number, color: string, reach: number): void {
  ctx.save();
  if (id === 'pixx') blade(ctx, t, color, reach);
  else if (id === 'nova') hammer(ctx, t, color, reach);
  else wave(ctx, t, color, reach);
  ctx.restore();
}

// Slides out from behind the back, then cuts down in front
function blade(ctx: CanvasRenderingContext2D, t: number, color: string, reach: number): void {
  const out = ease(t / 0.28);
  const cut = ease((t - 0.3) / 0.24);
  const fade = 1 - ease((t - 0.78) / 0.22);
  const angle = -2.25 + cut * 2.75;
  const len = (38 + 92 * out) * (0.75 + reach * 0.25);
  ctx.translate(4, -44);
  ctx.globalAlpha *= fade;
  if (cut > 0.02) {
    const r = len + 12;
    const from = Math.max(-2.25, angle - 2.1 * (1 - ease((t - 0.55) / 0.3)));
    for (const [inner, alpha, c] of [[0.35, 0.28, color], [0.72, 0.5, color], [0.93, 0.95, '#ffffff']] as const) {
      ctx.globalAlpha = fade * alpha;
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(0, 0, r, from, angle);
      ctx.arc(0, 0, r * inner, angle, from, true);
      ctx.fill();
    }
    ctx.globalAlpha = fade;
  }
  ctx.rotate(angle);
  const steel = ctx.createLinearGradient(0, -8, 0, 8);
  steel.addColorStop(0, '#f2f8ff');
  steel.addColorStop(0.5, '#8ea4c4');
  steel.addColorStop(1, '#2a3650');
  ctx.fillStyle = steel;
  ctx.beginPath();
  ctx.moveTo(12, -7);
  ctx.lineTo(len - 24, -9);
  ctx.lineTo(len, 3);
  ctx.lineTo(len - 14, 8);
  ctx.lineTo(12, 7);
  ctx.closePath();
  ctx.fill();
  glowLine(ctx, [[14, 7], [len - 14, 8], [len, 3], [len - 24, -9]], color, 2.6);
  ctx.fillStyle = '#131a28';
  ctx.fillRect(-14, -4, 26, 8);
  ctx.fillStyle = color;
  ctx.fillRect(9, -12, 5, 24);
}

// Raised overhead, then slammed: the ground cracks open around it
function hammer(ctx: CanvasRenderingContext2D, t: number, color: string, reach: number): void {
  const lift = ease(t / 0.3);
  const slam = ease((t - 0.34) / 0.13);
  const boom = Math.max(0, (t - 0.46) / 0.54);
  const fade = 1 - ease((t - 0.8) / 0.2);
  if (boom > 0) {
    ctx.save();
    ctx.translate(64, 0);
    for (const [k, w] of [[1, 9], [0.66, 4]] as const) {
      ctx.globalAlpha = (1 - boom) * k;
      ctx.strokeStyle = k === 1 ? color : '#ffffff';
      ctx.lineWidth = w * (1 - boom) + 1;
      ctx.beginPath();
      ctx.ellipse(0, 0, 210 * reach * boom * k + 12, 46 * boom * k + 4, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1 - boom;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.3;
      const r = 130 * reach * Math.min(1, boom * 3);
      glowLine(ctx, [[Math.cos(a) * 14, Math.sin(a) * 4], [Math.cos(a + 0.14) * r * 0.55, Math.sin(a + 0.14) * r * 0.14], [Math.cos(a) * r, Math.sin(a) * r * 0.24]], color, 2);
    }
    ctx.restore();
  }
  ctx.translate(6, -46);
  ctx.globalAlpha *= fade;
  ctx.rotate(-0.5 - 1.35 * lift + slam * 2.45);
  glowLine(ctx, [[-10, 0], [66, 0]], '#8fa2c4', 4);
  const head = ctx.createLinearGradient(0, -32, 0, 32);
  head.addColorStop(0, '#dfe8fa');
  head.addColorStop(0.4, '#48566f');
  head.addColorStop(1, '#141b2a');
  ctx.fillStyle = head;
  ctx.beginPath();
  ctx.roundRect(56, -32, 36, 64, 6);
  ctx.fill();
  glowLine(ctx, [[58, -30], [90, -30], [90, 30], [58, 30]], color, 2.8, true);
  glowLine(ctx, [[74, -18], [74, 18]], '#ffffff', 2);
}

// Square blocks of light roll out to both sides
function wave(ctx: CanvasRenderingContext2D, t: number, color: string, reach: number): void {
  const spread = Math.max(0, (t - 0.28) / 0.62);
  if (spread <= 0) {
    const k = t / 0.28;
    for (let i = 0; i < 10; i++) {
      const a = i * 2.4 + k * 3;
      const r = 70 * (1 - k) + 12;
      ctx.fillStyle = i % 3 ? color : '#ffffff';
      ctx.fillRect(Math.cos(a) * r - 5, -48 + Math.sin(a) * r - 5, 10, 10);
    }
    return;
  }
  const front = 330 * reach * spread;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const at = front - i * 20;
      if (at < 14) break;
      const step = Math.round((Math.sin(i * 1.3 + t * 20) + 1) * 2 + Math.max(0, 5 - i) * 1.3);
      ctx.globalAlpha = Math.max(0, 1 - i / 9) * Math.min(1, (1 - spread) * 2.6);
      for (let n = 0; n < step; n++) {
        ctx.fillStyle = n === step - 1 || i === 0 ? '#ffffff' : color;
        ctx.fillRect(side * at - 8, -16 - n * 17, 15, 15);
      }
    }
  }
}
