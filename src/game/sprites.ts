import { drawRoadSurface, drawScenery } from './scenery';
import { Enemy, Pickup, Player, Projectile, Realm, StageConfig, StageMode } from './types';
import { halo } from './paint';
import { drawSpecial, SPECIAL_TIME } from './specials';
import { Action, drawFigure, FighterLook, glowLine, handOf, poseFor, drawTurningFigure, StrikeFrame, strikeFrame } from './characters';
import { drawBike, drawFighterJet, drawSportsCar, groundGlow, JET_CARRIER, JET_CLAW, Turret } from './vehicles';

export const BODY_SCALE = 0.74;
export const RIDE_SCALE = 0.86;

function px(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function drawEnergyDisc(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  shape: number,
  rotation: number
): void {
  const trace = (scale: number) => {
    ctx.beginPath();
    if (shape === 1) {
      ctx.arc(0, 0, radius * scale, 0, Math.PI * 2);
    } else if (shape === 2) {
      ctx.rect(-radius * scale, -radius * scale * 0.62, radius * 2 * scale, radius * 1.24 * scale);
    } else {
      ctx.moveTo(0, -radius * scale);
      ctx.lineTo(radius * 0.92 * scale, radius * 0.72 * scale);
      ctx.lineTo(-radius * 0.92 * scale, radius * 0.72 * scale);
      ctx.closePath();
    }
  };

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.22;
  trace(1);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.5, radius * 0.25);
  trace(1);
  ctx.stroke();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1, radius * 0.1);
  trace(0.55);
  ctx.stroke();
  ctx.restore();
}

export function drawStageBackground(
  ctx: CanvasRenderingContext2D,
  stage: StageConfig,
  camX: number,
  time: number,
  width: number,
  height: number,
  realm: Realm = 'grid'
): void {
  drawScenery(ctx, stage, camX, time, width, height, realm);
  if (stage.mode !== 'plane') drawRoadSurface(ctx, stage, camX, width, height, realm);
}

export const ROPE_GRIP = [11, -97] as const;

export function drawPlayer(
  ctx: CanvasRenderingContext2D,
  p: Player,
  camX: number,
  time: number,
  mode: StageMode = 'foot'
): void {
  ctx.save();
  if (
    p.invulnTimer > 0 &&
    Math.floor(time * 24) % 2 === 0 &&
    p.state !== 'ko' &&
    !['dodge', 'swing', 'land', 'mount', 'cheer', 'ready'].includes(p.state) &&
    p.dodgeRollTimer <= 0
  ) {
    ctx.globalAlpha *= 0.45;
  }
  paintPlayer(ctx, p, camX, time, mode);
  ctx.restore();
  if (p.specialTimer <= 0 || p.state === 'ko') return;
  const reach = mode === 'foot' ? 1 : 1.6;
  ctx.save();
  ctx.translate(p.x - camX, p.y - p.z + (mode === 'plane' ? 34 : mode === 'foot' ? 0 : -14));
  ctx.scale(p.facing * 0.9, 0.9);
  drawSpecial(ctx, p.profile.id, 1 - p.specialTimer / SPECIAL_TIME, p.gridColor, reach);
  ctx.restore();
}

function paintPlayer(ctx: CanvasRenderingContext2D, p: Player, camX: number, time: number, mode: StageMode): void {
  if (p.state === 'mount' && mode !== 'plane') {
    drawMounting(ctx, p, camX, time, mode);
    mode = 'foot';
  }
  if (mode === 'cycle') {
    drawPlayerCycle(ctx, p, camX, time);
    return;
  }
  if (mode === 'car') {
    drawPlayerCar(ctx, p, camX, time);
    return;
  }
  if (mode === 'plane') {
    drawPlayerPlane(ctx, p, camX, time);
    return;
  }

  const sx = p.x - camX;
  const sy = p.y;
  const drawY = sy - p.z;

  if (p.z - p.groundZ > 2) {
    const k = Math.max(0.45, 1 - (p.z - p.groundZ) / 180);
    ctx.save();
    ctx.fillStyle = p.gridColor;
    ctx.globalAlpha *= 0.35 * k;
    ctx.beginPath();
    ctx.ellipse(sx, sy - p.groundZ, 22 * k, 7 * k, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(sx, drawY);
  if (p.sprinting) drawSpeedTrail(ctx, p);
  ctx.scale(p.facing * BODY_SCALE, BODY_SCALE);
  if (p.state === 'swing') {
    const [hx, hy] = handOf(poseFor('swing', p.animTime, false, p.costumeStyle), playerLook(p).bulk);
    ctx.translate(ROPE_GRIP[0], ROPE_GRIP[1]);
    ctx.rotate(p.ropeTilt);
    ctx.translate(-hx, -hy);
  }
  if (p.dodgeRollTimer > 0) spinAbout(ctx, -46, getDodgeRollAngle(p));
  else if (p.state === 'fall') spinAbout(ctx, -46, 1.1);
  if (p.state === 'ko') {
    ctx.translate(30, -8);
    ctx.rotate(-Math.PI / 2);
  }

  const armed = p.weapon === 1 && p.batTimer <= 0;
  const aiming = p.gunCooldown > 0;
  const actions: Partial<Record<Player['state'], Action>> = {
    walk: p.sprinting ? 'sprint' : 'run',
    swing: 'swing',
    jetpack: 'fly',
    land: 'land',
    mount: 'air',
    ready: 'ready',
    cheer: 'cheer',
    dodge: 'tuck',
    attack1: 'jab',
    attack2: 'cross',
    attack3: 'kick',
    heavy: 'throw',
    jump: 'air',
    airkick: 'flykick',
    special: 'surge',
    fall: 'air',
    hurt: 'hurt',
    ko: 'hurt',
  };
  const action: Action =
    p.dodgeRollTimer > 0 ? 'tuck' : aiming && !['hurt', 'swing', 'land', 'mount', 'jetpack'].includes(p.state) ? 'aim' : actions[p.state] ?? 'idle';
  const look = playerLook(p);
  if (p.specialTimer > 0) look.held = 'none';
  else if (p.batTimer > 0) look.held = 'bat';
  else if ((armed || aiming) && p.state !== 'swing' && p.state !== 'land') look.held = 'gun';
  look.jetpack = p.state === 'jetpack';
  const combo = ['attack1', 'attack2', 'attack3'].indexOf(p.state);
  if (combo >= 0 && p.dodgeRollTimer <= 0) {
    drawStrike(ctx, p, look, combo);
    ctx.restore();
    playerTag(ctx, p, sx, drawY - 82);
    return;
  }
  const swung = p.specialTimer < SPECIAL_TIME * 0.66;
  const pose = poseFor(action === 'surge' && p.profile.id !== 'kira' ? (swung ? 'lunge' : 'windup') : action, p.animTime, look.held === 'gun', p.costumeStyle);
  if (action === 'aim' && p.state === 'walk') {
    const run = poseFor('run', p.animTime, true, p.costumeStyle);
    pose.nearLeg = run.nearLeg;
    pose.farLeg = run.farLeg;
    pose.drop = run.drop;
  }
  drawFigure(ctx, pose, look, (x, y) => {
    if (p.state !== 'heavy' && p.specialTimer <= 0 && p.discs >= 1) drawEnergyDisc(ctx, x, y, 7.5, look.glow, p.discStyle, 0);
  });
  ctx.restore();

  playerTag(ctx, p, sx, drawY - 82);
}

function drawStrike(ctx: CanvasRenderingContext2D, p: Player, look: FighterLook, stage: number): void {
  const t = Math.max(0, Math.min(1, 1 - p.stateTimer / Math.max(0.05, p.attackLen)));
  const v = p.costumeStyle;
  const place = (f: StrikeFrame) => {
    ctx.translate(f.dx, f.dy);
    if (f.spin) spinAbout(ctx, -46, f.spin);
  };
  const body = (f: StrikeFrame, solid: boolean) => {
    if (Math.abs(Math.sin(f.turn)) > 0.1 || Math.cos(f.turn) < 0) {
      drawTurningFigure(ctx, f.pose, look, f.turn, solid ? (x, y, squash) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(squash, 1);
        drawEnergyDisc(ctx, 0, 0, 7.5, look.glow, p.discStyle, 0);
        ctx.restore();
      } : undefined);
    } else drawFigure(ctx, f.pose, look, solid ? (x, y) => drawEnergyDisc(ctx, x, y, 7.5, look.glow, p.discStyle, 0) : undefined);
  };
  if (stage > 0) {
    for (const back of [0.2, 0.1]) {
      if (t - back < 0.1) continue;
      const f = strikeFrame(stage, t - back, v);
      ctx.save();
      ctx.globalAlpha *= 0.3 - back;
      place(f);
      body(f, false);
      ctx.restore();
    }
  }
  const frame = strikeFrame(stage, t, v);
  ctx.save();
  place(frame);
  body(frame, true);
  ctx.restore();

  const s = (t - 0.3) / 0.6;
  if (s <= 0 || s >= 1) return;
  const [cy, r, from, to] = [
    [[-66, 38, -0.9, 0.5], [-62, 46, 2.4, -0.5], [-48, 56, 1.5, -2.4]],
    [[-54, 46, -1.6, 0.6], [-12, 48, 2.6, 0.1], [-46, 74, -2.2, 0.35]],
    [[-62, 46, -2.0, 0.6], [-54, 50, 1.4, -1.5], [-44, 66, -2.0, 1.2]],
    [[-50, 48, 1.2, -0.3], [-54, 54, 2.5, -0.4], [-66, 58, 1.5, -1.6]],
  ][v % 4][stage] as [number, number, number, number];
  const head = from + (to - from) * Math.min(1, s * 1.9);
  const tail = from + (to - from) * Math.max(0, s * 1.5 - 0.5);
  const cx = 8 + frame.dx * 0.7;
  ctx.save();
  ctx.globalAlpha *= 1 - s;
  for (const [w, color, a] of [[stage === 2 ? 17 : 11, look.glow, 0.3], [stage === 2 ? 8 : 5, look.glow, 0.9], [2, '#ffffff', 1]] as const) {
    ctx.beginPath();
    for (let i = 0; i <= 14; i++) {
      const ang = tail + ((head - tail) * i) / 14;
      ctx.lineTo(cx + Math.cos(ang) * r, cy + frame.dy * 0.6 + Math.sin(ang) * r);
    }
    for (let i = 14; i >= 0; i--) {
      const ang = tail + ((head - tail) * i) / 14;
      const thin = r - (w * i) / 14;
      ctx.lineTo(cx + Math.cos(ang) * thin, cy + frame.dy * 0.6 + Math.sin(ang) * thin);
    }
    ctx.globalAlpha = (1 - s) * a;
    ctx.fillStyle = color;
    ctx.fill();
  }
  ctx.restore();
  if (v === 2 && stage === 2) {
    ctx.save();
    ctx.globalAlpha *= 1 - s;
    ctx.strokeStyle = look.glow;
    ctx.lineWidth = 5 * (1 - s) + 1;
    ctx.beginPath();
    ctx.ellipse(34, 0, 20 + s * 80, 5 + s * 18, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

export function drawImpact(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, color: string, big: boolean): void {
  const r = (big ? 58 : 34) * (0.35 + t * 0.9);
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = 1 - t;
  ctx.rotate(x * 0.7);
  for (const [k, c] of [[1, color], [0.6, '#ffffff']] as const) {
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const q = (i % 2 ? 0.3 : i % 4 ? 0.7 : 1) * r * k * (1 - t * 0.5);
      ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q);
    }
    ctx.closePath();
    ctx.fillStyle = c;
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.strokeStyle = color;
  ctx.lineWidth = (big ? 5 : 3) * (1 - t);
  ctx.stroke();
  ctx.restore();
}

function drawSpeedTrail(ctx: CanvasRenderingContext2D, p: Player): void {
  const look = playerLook(p);
  ctx.save();
  for (let i = 3; i >= 1; i--) {
    ctx.save();
    ctx.globalAlpha = 0.2 - i * 0.045;
    ctx.translate(-p.facing * i * 15, 0);
    ctx.scale(p.facing * BODY_SCALE, BODY_SCALE);
    drawFigure(ctx, poseFor('sprint', p.animTime - i * 0.035, false, p.costumeStyle), look);
    ctx.restore();
  }
  ctx.fillStyle = p.gridColor;
  for (let i = 0; i < 5; i++) {
    const len = 26 + ((p.animTime * 400 + i * 37) % 44);
    ctx.globalAlpha = 0.35;
    ctx.fillRect(p.facing > 0 ? -20 - len : 20, -68 + i * 14, len, 1.4);
  }
  ctx.restore();
}

function drawMounting(ctx: CanvasRenderingContext2D, p: Player, camX: number, time: number, mode: StageMode): void {
  const t = 1 - Math.max(0, p.stateTimer) / 0.85;
  const edge = -112 + 226 * Math.min(1, t * 1.15);
  const paint = { paint: p.gridColor, accent: p.profile.accent, hit: false };
  const draw = () =>
    mode === 'car'
      ? drawSportsCar(ctx, { ...paint, style: p.carStyle }, time)
      : drawBike(ctx, { ...paint, style: p.bikeStyle }, null, time, false, false);
  ctx.save();
  ctx.translate((p.x - camX), (p.y - p.groundZ));
  ctx.scale(RIDE_SCALE, RIDE_SCALE);
  ctx.globalAlpha = 0.16 + 0.1 * Math.sin(time * 40);
  draw();
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.rect(-130, -110, edge + 130, 130);
  ctx.clip();
  draw();
  ctx.restore();
  ctx.save();
  ctx.translate((p.x - camX) + edge * RIDE_SCALE, (p.y - p.groundZ));
  glowLine(ctx, [[0, -58], [0, 4]], p.gridColor, 3);
  for (let i = 0; i < 6; i++) {
    const a = time * 30 + i * 2.1;
    glowLine(ctx, [[0, -8 - i * 8], [Math.cos(a) * 14, -8 - i * 8 + Math.sin(a) * 9]], '#ffffff', 1);
  }
  ctx.restore();
}

export function drawParked(ctx: CanvasRenderingContext2D, p: Player, x: number, y: number, time: number, mode: StageMode, open = 0): void {
  const paint = { paint: p.gridColor, accent: p.profile.accent, hit: false };
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(RIDE_SCALE, RIDE_SCALE);
  if (mode === 'car') drawSportsCar(ctx, { ...paint, style: p.carStyle }, time * 0.02, false, undefined, null, open);
  else drawBike(ctx, { ...paint, style: p.bikeStyle }, null, time * 0.02, false, false);
  ctx.restore();
}

// The vehicle shuts down and folds into light. t runs 0..1.
export function drawClosing(ctx: CanvasRenderingContext2D, p: Player, x: number, y: number, t: number, time: number, mode: StageMode): void {
  const paint = { paint: p.gridColor, accent: p.profile.accent, hit: false };
  const k = Math.max(0, Math.min(1, (t - 0.22) / 0.6));
  const edge = 118 - 236 * k * k * (3 - 2 * k);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(RIDE_SCALE, RIDE_SCALE);
  if (t < 0.9) {
    const draw = () =>
      mode === 'car'
        ? drawSportsCar(ctx, { ...paint, style: p.carStyle }, time, false, undefined, null, Math.max(0, 1 - t / 0.22))
        : drawBike(ctx, { ...paint, style: p.bikeStyle }, null, time, false, false);
    ctx.save();
    ctx.beginPath();
    ctx.rect(-130, -130, edge + 130, 150);
    ctx.clip();
    draw();
    ctx.restore();
  }
  if (k > 0 && k < 1) {
    glowLine(ctx, [[edge, -74], [edge, 4]], p.gridColor, 4);
    ctx.fillStyle = p.gridColor;
    for (let i = 0; i < 12; i++) {
      const fly = (time * 2.2 + i * 0.173) % 1;
      ctx.globalAlpha = 1 - fly;
      const size = 7 - fly * 4;
      ctx.fillRect(edge + 8 + fly * 46, -6 - ((i * 29) % 62) - fly * 26, size, size);
    }
  }
  ctx.restore();
}

export function drawRope(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, color: string): void {
  glowLine(ctx, [[x0, y0], [x1, y1]], color, 2);
}

export const spriteOptions = { tags: true };

function playerTag(ctx: CanvasRenderingContext2D, p: Player, x: number, y: number): void {
  if (!spriteOptions.tags) return;
  ctx.save();
  ctx.fillStyle = p.gridColor;
  ctx.font = 'bold 10px NeonStand, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`P${p.slot + 1}`, x, y);
  ctx.restore();
}

function spinAbout(ctx: CanvasRenderingContext2D, cy: number, angle: number): void {
  ctx.translate(0, cy);
  ctx.rotate(angle);
  ctx.translate(0, -cy);
}

export function playerLook(p: Player): FighterLook {
  return {
    glow: p.gridColor,
    accent: p.profile.accent,
    helmet: p.profile.id === 'pixx' ? 'crest' : p.profile.id === 'nova' ? 'sweep' : 'ridge',
    armor: [0, 0, 2, 1][p.costumeStyle],
    bulk: (p.profile.id === 'kira' ? 1.08 : p.profile.id === 'nova' ? 0.95 : 1) * [1, 0.95, 1.2, 1][p.costumeStyle],
    variant: p.costumeStyle,
    coat: p.costumeStyle === 1,
    flow: p.sprinting || p.riding || ['swing', 'jump', 'dodge', 'airkick', 'mount', 'jetpack', 'attack2', 'attack3'].includes(p.state) ? 1 : p.state === 'walk' ? 0.65 : 0.08,
    t: p.animTime,
    held: 'none',
    hit: p.flashTimer > 0,
  };
}

function getDodgeRollAngle(p: Player): number {
  return ((0.72 - p.dodgeRollTimer) / 0.72) * Math.PI * 2;
}

const shrink = (lift: number, reach: number): number => Math.max(0.28, 1 - lift / reach);

function placeVehicle(ctx: CanvasRenderingContext2D, p: Player, camX: number, cy: number, half: number): void {
  const sx = p.x - camX;
  const lift = p.z - p.groundZ;
  const air = lift > 2;
  if (air) {
    const k = shrink(lift, 420) * RIDE_SCALE;
    ctx.save();
    ctx.globalAlpha *= 0.45 + 0.55 * k;
    ctx.translate(sx, p.y - p.groundZ);
    ctx.scale(k, k);
    groundGlow(ctx, half, p.gridColor);
    ctx.restore();
  }
  ctx.translate(sx, (p.y - p.z));
  ctx.scale(RIDE_SCALE, RIDE_SCALE);
  if (p.dodgeRollTimer > 0) spinAbout(ctx, cy, -getDodgeRollAngle(p));
  else if (p.state === 'fall') spinAbout(ctx, cy, 0.9);
  else if (p.tilt !== 0) ctx.rotate(p.tilt);
  else if (air) spinAbout(ctx, cy, Math.max(-0.5, Math.min(0.34, -p.vz * 0.0008)) * Math.min(1, 0.25 + p.airTime * 5));
  else if (p.landing > 0) {
    const t = 1 - p.landing / LANDING_TIME;
    const dip = Math.sin(t * Math.PI * 2.4) * (1 - t);
    ctx.scale(1 + dip * 0.07, 1 - dip * 0.17);
    ctx.rotate(-dip * 0.07);
  }
  if (p.state === 'ko') spinAbout(ctx, cy, 0.5);
  if (!air || p.vz < 60) return;
  const len = 16 + Math.min(46, p.vz * 0.06) + Math.sin(p.animTime * 60) * 5;
  for (const x of [-46, 50]) {
    for (const [w, k, color] of [[8, 1, p.gridColor], [4, 0.6, '#ffffff']] as const) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x - w, -4);
      ctx.lineTo(x - len * k * 0.35, -4 + len * k);
      ctx.lineTo(x + w, -4);
      ctx.fill();
    }
  }
}

export const LANDING_TIME = 0.42;

export interface TrailPoint {
  x: number;
  y: number;
  z: number;
  t: number; // seconds left
  cut: boolean; // a new trail starts here
  air: boolean; // laid in a jump: a beam, not a wall
}
export const TRAIL_TIME = 2.6;

// The straight wall of light a boosting machine leaves behind
export function drawTrail(ctx: CanvasRenderingContext2D, points: TrailPoint[], head: { x: number; y: number; z: number; air: boolean } | null, camX: number, viewW: number, color: string, time: number, flying: boolean): void {
  if (!points.length) return;
  const tall = flying ? 9 : 40;
  const all = head ? [...points, { ...head, t: TRAIL_TIME, cut: false }] : points;
  const at = (p: { x: number; y: number; z: number }, h: number): [number, number] => [p.x - camX, p.y - p.z - h];
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';
  for (let from = 0; from < all.length - 1; ) {
    // Short runs of the same strength are drawn in one go
    let to = from + 1;
    while (to < all.length - 1 && to - from < 6 && !all[to].cut && all[to].air === all[from + 1].air) to++;
    if (all[to].cut) to--;
    if (to <= from) {
      from++;
      continue;
    }
    const run = all.slice(from, to + 1);
    from = to;
    if (run.every((p) => p.x < camX - 40) || run.every((p) => p.x > camX + viewW + 40)) continue;
    const k = Math.min(1, run[0].t / 0.7);
    const trace = (h: number): void => {
      ctx.beginPath();
      run.forEach((p, i) => (i ? ctx.lineTo(...at(p, h)) : ctx.moveTo(...at(p, h))));
    };
    if (flying || run[1].air) {
      for (const [w, c, a] of [[30, color, 0.16], [17, color, 0.5], [9, color, 1], [3.6, '#ffffff', 1]] as const) {
        ctx.globalAlpha = a * k;
        ctx.strokeStyle = c;
        ctx.lineWidth = w * (0.5 + 0.5 * k);
        trace(flying ? -3 : tall * 0.5);
        ctx.stroke();
      }
      continue;
    }
    ctx.globalAlpha = 0.2 * k;
    ctx.strokeStyle = color;
    ctx.lineWidth = 15;
    trace(0);
    ctx.stroke();
    const h = tall * (0.35 + 0.65 * k);
    ctx.beginPath();
    run.forEach((p, i) => (i ? ctx.lineTo(...at(p, h)) : ctx.moveTo(...at(p, h))));
    for (let i = run.length - 1; i >= 0; i--) ctx.lineTo(...at(run[i], 2));
    ctx.closePath();
    ctx.globalAlpha = 0.62 * k;
    ctx.fillStyle = color;
    ctx.fill();
    for (const [y, w, c, a] of [[h, 8, color, 0.35], [h, 3.4, '#ffffff', 0.95], [h * 0.5, 9, '#ffffff', 0.28], [3, 3, color, 1]] as const) {
      ctx.globalAlpha = a * k;
      ctx.strokeStyle = c;
      ctx.lineWidth = w;
      trace(y);
      ctx.stroke();
    }
  }
  if (head) {
    const last = points[points.length - 1];
    const dir = Math.sign(head.x - last.x) || 1;
    const [x, y] = at(head, flying ? -3 : tall * 0.5);
    for (let i = 0; i < 7; i++) {
      const q = (time * 5 + i / 7) % 1;
      const r = (flying ? 13 : 23) * (1 - q * 0.7);
      ctx.globalAlpha = 0.5 * (1 - q);
      ctx.fillStyle = i % 2 ? '#ffffff' : color;
      ctx.beginPath();
      ctx.ellipse(x - dir * q * 130, y + Math.sin(i * 2.3 + time * 31) * 5, r * 1.9, r * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// Light ribbon a vehicle leaves behind in the air
export function drawRibbon(ctx: CanvasRenderingContext2D, points: { x: number; y: number }[], camX: number, color: string): void {
  if (points.length < 3) return;
  const last = points.length - 1;
  ctx.save();
  ctx.lineCap = 'round';
  for (const [width, c, a] of [[13, color, 0.22], [5, color, 0.7], [1.6, '#ffffff', 0.9]] as const) {
    ctx.strokeStyle = c;
    for (let part = 0; part < 4; part++) {
      const from = Math.floor((last * part) / 4);
      const to = Math.floor((last * (part + 1)) / 4);
      if (to <= from) continue;
      ctx.globalAlpha = (a * (part + 1)) / 4;
      ctx.lineWidth = (width * (part + 2)) / 5;
      ctx.beginPath();
      for (let i = from; i <= to; i++) ctx.lineTo(points[i].x - camX, points[i].y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawPlayerCycle(ctx: CanvasRenderingContext2D, p: Player, camX: number, time: number): void {
  const surge = p.state === 'special';
  const strike = p.state === 'attack1' || p.state === 'attack2' || p.state === 'attack3';
  ctx.save();
  placeVehicle(ctx, p, camX, -34, 76);
  const len = surge ? 230 : p.boosting ? 170 : 90;
  for (const y of [-40, -12]) {
    const g = ctx.createLinearGradient(-50 - len, 0, -50, 0);
    g.addColorStop(0, 'rgba(0, 0, 0, 0)');
    g.addColorStop(1, p.gridColor);
    ctx.fillStyle = g;
    ctx.globalAlpha = 0.8;
    ctx.fillRect(-50 - len, y, len, surge ? 9 : 3);
  }
  ctx.globalAlpha = 1;
  const rider = playerLook(p);
  drawBike(
    ctx,
    { paint: p.gridColor, accent: p.profile.accent, style: p.bikeStyle, hit: p.flashTimer > 0, airborne: p.z - p.groundZ > 2 },
    rider,
    time,
    p.boosting,
    strike,
    p.turret
  );
  if (strike || surge) {
    glowArc(ctx, 34 * p.facing, -50, surge ? 60 : 42, p.facing, p.gridColor);
  }
  ctx.restore();
  playerTag(ctx, p, (p.x - camX), p.y - p.z - 89);
}

function glowArc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, dir: number, color: string): void {
  const pts: [number, number][] = [];
  for (let i = -5; i <= 5; i++) {
    const a = (i / 5) * 0.9;
    pts.push([x + Math.cos(a) * r * dir, y + Math.sin(a) * r]);
  }
  glowLine(ctx, pts, color, 3);
}

function drawPlayerCar(ctx: CanvasRenderingContext2D, p: Player, camX: number, time: number): void {
  ctx.save();
  placeVehicle(ctx, p, camX, -24, 98);
  drawSportsCar(
    ctx,
    { paint: p.gridColor, accent: p.profile.accent, style: p.carStyle, hit: p.flashTimer > 0, airborne: p.z - p.groundZ > 2 },
    time,
    p.boosting,
    p.turret,
    playerLook(p)
  );
  ctx.restore();
  playerTag(ctx, p, (p.x - camX), p.y - p.z - 62);
}

function drawPlayerPlane(ctx: CanvasRenderingContext2D, p: Player, camX: number, time: number): void {
  const sx = p.x - camX;
  const sy = p.y;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(p.facing, 1);
  if (p.state === 'fall' || p.state === 'ko') ctx.rotate(0.6);
  const roll =
    p.dodgeRollTimer > 0 ? getDodgeRollAngle(p) : Math.max(-0.45, Math.min(0.45, p.vy * 0.0016));
  drawFighterJet(
    ctx,
    { paint: p.gridColor, accent: p.profile.accent, style: p.planeStyle, hit: p.flashTimer > 0 },
    roll,
    time,
    { boost: p.boosting }
  );
  ctx.restore();
  playerTag(ctx, p, sx, sy - 34);
}

export function enemyLook(e: Enemy): FighterLook {
  const base = { glow: e.color, accent: e.accent, armor: 0, bulk: 1, held: 'none', hit: e.flashTimer > 0 } as const;
  switch (e.kind) {
    case 'roller_bot':
      return { ...base, helmet: 'skater', wheels: true };
    case 'shield_prog':
      return { ...base, helmet: 'bastion', armor: 2, bulk: 1.16, held: e.shielded ? 'shield' : 'none' };
    case 'cyber_ninja':
      return { ...base, helmet: 'fang', bulk: 0.94, held: 'blade' };
    case 'boss_rex':
      return { ...base, helmet: 'crown', armor: 2, bulk: 1.15, wheels: true };
    case 'boss_katana':
      return { ...base, helmet: 'fang', armor: 1, held: 'blade', coat: true };
    case 'boss_kain':
      return { ...base, helmet: 'crown', armor: 2, bulk: 1.2, coat: true };
    default:
      return { ...base, helmet: 'slit' };
  }
}

function guardBelt(e: Enemy): string {
  const glint = (e.animTime + e.id * 1.37) % 2.9 < 0.24;
  return glint ? (e.dropsKey ? '#ffd84a' : '#ffffff') : '#2a3448';
}

function enemyTurret(e: Enemy): Turret | undefined {
  if (!e.ranged || (e.state !== 'windup' && e.state !== 'attack')) return undefined;
  return { dir: e.facing, up: 1, tilt: 0, flash: e.state === 'attack' ? Math.max(0, e.stateTimer / 0.3) : 0 };
}

export function drawEnemy(
  ctx: CanvasRenderingContext2D,
  e: Enemy,
  camX: number,
  time: number,
  mode: StageMode = 'foot'
): void {
  const sx = e.x - camX;
  const sy = e.y;
  const drawY = sy - e.z;

  if (mode !== 'plane' && e.z - e.groundZ > 3) {
    ctx.save();
    ctx.fillStyle = e.color;
    const k = shrink(Math.max(0, e.z - e.groundZ), mode === 'foot' ? 180 : 420) * e.scale;
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.ellipse(sx, sy - e.groundZ, (mode === 'cycle' ? 34 : mode === 'car' ? 48 : 15) * k, 6 * k, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(sx, drawY);
  if ((e.armorTimer ?? 0) > 0) {
    ctx.beginPath();
    ctx.ellipse(0, mode === 'plane' ? 0 : -44, 54 * e.scale, 62 * e.scale, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 255, 255, ${0.12 + 0.1 * Math.sin(time * 30)})`;
    ctx.fill();
    ctx.strokeStyle = e.color;
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  const racing = (mode === 'cycle' || mode === 'car') && e.kind !== 'drone';
  const size = e.scale * (racing ? RIDE_SCALE : mode === 'plane' || e.kind === 'drone' ? 1 : BODY_SCALE);
  ctx.scale((racing ? 1 : e.facing) * size, size);
  if (e.state === 'falling') {
    ctx.globalAlpha = Math.max(0, Math.min(1, e.stateTimer / 0.5));
    ctx.rotate((0.9 - e.stateTimer) * 2.4);
  }

  if (e.state === 'knockdown' || e.state === 'dead') {
    if (mode === 'foot') {
      ctx.translate(-34, -8);
      ctx.rotate(-Math.PI / 2);
    } else {
      ctx.rotate(0.5);
    }
  }

  const isHit = e.flashTimer > 0;
  const body = isHit ? '#ffffff' : '#161228';
  const neon = isHit ? '#ffffff' : e.color;
  const accent = isHit ? '#ffffff' : e.accent;

  if (e.state === 'windup' && Math.floor(time * 20) % 2 === 0) {
    halo(ctx, 0, mode === 'plane' ? 0 : -44, 58, 66, '#ffe600', 0.7);
  }

  if (e.kind === 'sky_jet') {
    drawFighterJet(
      ctx,
      { paint: e.color, accent: e.accent, style: JET_CLAW, hit: isHit },
      Math.sin(e.animTime * 1.7) * 0.35,
      e.animTime
    );
  } else if (e.kind === 'sky_turret') {
    ctx.fillStyle = body;
    ctx.strokeStyle = neon;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    px(ctx, -6, -6, 12, 12, accent);
    px(ctx, 12, -3, 12, 6, neon);
  } else if (e.kind === 'boss_carrier') {
    drawFighterJet(
      ctx,
      { paint: e.color, accent: e.accent, style: JET_CARRIER, hit: isHit },
      Math.sin(e.animTime * 0.8) * 0.12,
      e.animTime,
      { scale: 0.62 }
    );
  } else if (mode === 'cycle' && e.kind !== 'drone') {
    drawBike(
      ctx,
      { paint: e.color, accent: e.accent, style: e.id % 4, hit: isHit, airborne: e.z - e.groundZ > 2 },
      { ...enemyLook(e), held: 'none' },
      time,
      false,
      (e.state === 'attack' || e.state === 'dash') && !e.ranged,
      enemyTurret(e)
    );
  } else if (mode === 'car' && e.kind !== 'drone') {
    drawSportsCar(ctx, { paint: e.color, accent: e.accent, style: e.id % 4, hit: isHit, airborne: e.z - e.groundZ > 2 }, time, false, enemyTurret(e), enemyLook(e));
  } else if (e.kind === 'drone') {
    const hover = Math.sin(e.animTime * 6) * 5;
    ctx.strokeStyle = neon;
    ctx.lineWidth = 3;
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(0, -56 + hover);
    ctx.lineTo(18, -32 + hover);
    ctx.lineTo(0, -18 + hover);
    ctx.lineTo(-18, -32 + hover);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    px(ctx, -5, -40 + hover, 10, 10, accent);
  } else {
    const look = enemyLook(e);
    if (e.doorGuard) look.belt = guardBelt(e);
    const shooting = e.state === 'attack' && e.ranged;
    if (shooting) look.held = 'gun';
    const action: Action =
      e.leap
        ? 'air'
        : e.taunt
        ? 'surge'
        : e.state === 'windup'
        ? e.ranged ? 'aim' : 'windup'
        : e.state === 'attack'
        ? shooting ? 'aim' : 'lunge'
        : e.state === 'dash'
        ? look.wheels ? 'skate' : 'lunge'
        : e.state === 'evade' || e.state === 'falling'
        ? 'air'
        : e.state === 'chase'
        ? look.wheels ? 'skate' : e.moving ? 'run' : 'idle'
        : e.state === 'idle'
        ? 'idle'
        : 'hurt';
    drawFigure(ctx, poseFor(action, e.animTime, false), look);
  }

  ctx.restore();

  if (!e.isBoss && e.hp < e.maxHp && e.hp > 0) {
    const bw = 34;
    const bx = sx - bw / 2;
    const by = drawY - (mode === 'plane' ? 34 : mode === 'car' ? 62 : mode === 'cycle' ? 86 : 82) * e.scale;
    px(ctx, bx - 1, by - 1, bw + 2, 6, '#050814');
    px(ctx, bx, by, Math.max(1, (bw * e.hp) / e.maxHp), 4, e.color);
  }

}

export function drawProjectile(
  ctx: CanvasRenderingContext2D,
  proj: Projectile,
  camX: number,
  time: number
): void {
  const sx = proj.x - camX;
  const sy = proj.y - proj.z;

  ctx.save();
  halo(ctx, sx, sy, proj.radius * 2.4 + 6, proj.radius * 2.4 + 6, proj.color, 0.7);

  if (proj.kind === 'disc' || proj.kind === 'enemy_disc') {
    if (proj.owner === 'player' && proj.kind === 'disc') {
      drawEnergyDisc(ctx, sx, sy, proj.radius, proj.color, proj.shape ?? 0, time * 18);
    } else {
      ctx.translate(sx, sy);
      ctx.rotate(time * 18);
      ctx.strokeStyle = proj.color;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, proj.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, proj.radius * 0.52, 0, Math.PI * 1.4);
      ctx.stroke();
    }
  } else if (proj.kind === 'player_laser' || proj.kind === 'mega_laser') {
    const len = proj.kind === 'mega_laser' ? 42 : 22;
    const h = proj.kind === 'mega_laser' ? 10 : 4;
    ctx.fillStyle = proj.color;
    ctx.fillRect(sx - len / 2, sy - h / 2, len, h);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(sx - len / 2 + 3, sy - h / 4, len - 6, h / 2);
  } else {
    ctx.fillStyle = proj.color;
    ctx.beginPath();
    ctx.arc(sx, sy, proj.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(sx, sy, proj.radius * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export function drawPickup(
  ctx: CanvasRenderingContext2D,
  pk: Pickup,
  camX: number,
  time: number
): void {
  const sx = pk.x - camX;
  const sy = pk.y;
  const bob = Math.sin(time * 6 + pk.bobOffset) * 3;
  const drawY = sy - pk.z + bob;

  ctx.save();
  ctx.fillStyle = '#00f5ff';
  ctx.globalAlpha = 0.25;
  ctx.beginPath();
  ctx.ellipse(sx, sy - pk.floor, 10, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  if (pk.kind === 'bit' || pk.kind === 'big_bit') {
    const col = pk.kind === 'big_bit' ? '#ff2bd6' : '#ffe600';
    const r = pk.kind === 'big_bit' ? 9 : 7;
    halo(ctx, sx, drawY - 10, 24, 24, col, 0.6);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(sx, drawY - r - 6);
    ctx.lineTo(sx + r, drawY - 6);
    ctx.lineTo(sx, drawY + r - 6);
    ctx.lineTo(sx - r, drawY - 6);
    ctx.closePath();
    ctx.fill();
    px(ctx, sx - 2, drawY - 8, 4, 4, '#ffffff');
  } else if (pk.kind === 'ramen') {
    halo(ctx, sx, drawY - 10, 24, 24, '#00f5ff', 0.6);
    px(ctx, sx - 10, drawY - 12, 20, 10, '#00f5ff');
    px(ctx, sx - 8, drawY - 15, 16, 4, '#ffe600');
    px(ctx, sx - 4, drawY - 21, 2, 6, '#ffffff');
    px(ctx, sx + 2, drawY - 21, 2, 6, '#ffffff');
  } else if (pk.kind === 'cell') {
    halo(ctx, sx, drawY - 10, 24, 24, '#6eff3d', 0.6);
    px(ctx, sx - 7, drawY - 18, 14, 16, '#14261a');
    px(ctx, sx - 5, drawY - 16, 10, 12, '#6eff3d');
    px(ctx, sx - 3, drawY - 21, 6, 3, '#ffffff');
  } else if (pk.kind === 'bat') {
    halo(ctx, sx, drawY - 10, 24, 24, '#ffe600', 0.6);
    ctx.translate(sx, drawY - 10);
    ctx.rotate(-0.5);
    px(ctx, -3, -14, 6, 26, '#ffe600');
    px(ctx, -1, -12, 2, 22, '#ffffff');
  } else if (pk.kind === 'key') {
    halo(ctx, sx, drawY - 10, 24, 24, '#ffe600', 0.6);
    ctx.strokeStyle = '#ffe600';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(sx - 3, drawY - 13, 7, 0, Math.PI * 2);
    ctx.moveTo(sx + 4, drawY - 13);
    ctx.lineTo(sx + 12, drawY - 13);
    ctx.lineTo(sx + 12, drawY - 8);
    ctx.moveTo(sx + 8, drawY - 13);
    ctx.lineTo(sx + 8, drawY - 9);
    ctx.stroke();
  }
  ctx.restore();
}
