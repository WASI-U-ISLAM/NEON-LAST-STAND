import { Realm, StageConfig } from './types';

export const ROAD_TOP = 268;
export const ROAD_BOTTOM = 524;
const ROAD_MID = 392;
const HORIZON_Y = 267;
const FLOOR_Y = 540;
const SPREAD = 0.9;

const depthScale = (y: number): number =>
  1 + (SPREAD * (y - HORIZON_Y)) / (FLOOR_Y - HORIZON_Y);

export function roadScale(y: number): number {
  return depthScale(y) / depthScale(ROAD_MID);
}

export function roadToScreen(roadX: number, y: number, camX: number, viewW: number): number {
  return viewW / 2 + (roadX - camX - viewW / 2) * roadScale(y);
}

export function screenToRoad(screenX: number, y: number, camX: number, viewW: number): number {
  return camX + viewW / 2 + (screenX - viewW / 2) / roadScale(y);
}

export type RoadChallengeKind = 'construction' | 'gap' | 'keyGate' | 'ramp' | 'chasm' | 'skyway' | 'bar' | 'blocks';

export const isRoadEnd = (c: RoadChallenge): boolean => c.kind === 'chasm' || c.kind === 'skyway';

export interface RoadChallenge {
  x: number; // centre, in road space
  half: number;
  kind: RoadChallengeKind;
  lanes?: number[];
  cleared: boolean; // key gates only: door has been unlocked
}

export const AUTO_STEP = 14;
const ANCHOR_Z = 290;
const ANCHOR_FIRST = 190;
const ANCHOR_STEP = 400;
const ANCHOR_LAST = 320;
const chasmHalf = (anchors: number): number =>
  (ANCHOR_FIRST + ANCHOR_STEP * (anchors - 1) + ANCHOR_LAST) / 2;

export interface Anchor {
  x: number; // road space
  z: number;
}

const anchorCount = (c: RoadChallenge): number =>
  Math.round((c.half * 2 - ANCHOR_FIRST - ANCHOR_LAST) / ANCHOR_STEP) + 1;

function anchorAt(c: RoadChallenge, i: number, time: number): Anchor {
  const x = c.x - c.half + ANCHOR_FIRST + i * ANCHOR_STEP;
  const kind = (Math.round(c.x) + i) % 4;
  const t = time * (1.05 + (i % 3) * 0.14) + i * 1.9 + (c.x % 7);
  const reach = i === 0 ? 70 : 105;
  if (kind === 0) return { x: x + Math.sin(t) * reach, z: ANCHOR_Z };
  if (kind === 1) return { x, z: ANCHOR_Z + Math.sin(t) * 48 };
  if (kind === 2) return { x: x + Math.cos(t) * reach * 0.8, z: ANCHOR_Z + Math.sin(t) * 40 };
  return { x: x + Math.sin(t) * reach * 0.75, z: ANCHOR_Z - Math.sin(t) * 42 };
}

export function chasmAnchors(c: RoadChallenge, time: number): Anchor[] {
  return Array.from({ length: anchorCount(c) }, (_, i) => anchorAt(c, i, time));
}

export interface Portal {
  x: number; // road space
  to: Realm;
  open: number; // 0 closed .. 1 fully open
  used: boolean;
}

const portalWaves = (stage: StageConfig): number[] =>
  stage.mode === 'plane' ? [3, 6] : [2, 5];
const PORTAL_AFTER_ARENA = 830; // out of sight of the fight before it

export function buildPortals(stage: StageConfig, challenges: RoadChallenge[]): Portal[] {
  let spots: number[];
  if (isRaceStage(stage)) {
    const finish = finishLineX(stage);
    const gaps: number[] = [];
    for (let i = 1; i < challenges.length; i++) {
      const a = challenges[i - 1].x + challenges[i - 1].half;
      const b = challenges[i].x - challenges[i].half;
      if (b - a > 420) gaps.push((a + b) / 2);
    }
    spots = [0.36, 0.67].map((at) =>
      gaps
        .filter((x) => !(stage.ambushes ?? []).some((m) => x > m.at * finish - 700 && x < m.at * finish + AMBUSH_CLEAR + 200))
        .reduce((best, x) => (Math.abs(x - at * finish) < Math.abs(best - at * finish) ? x : best), Infinity)
    );
  } else if (stage.mode === 'plane') {
    spots = portalWaves(stage).map((w) => (stage.waves[w - 1].lockX + stage.waves[w].lockX) / 2 + 160);
  } else {
    spots = portalWaves(stage).map((w) => stage.waves[w - 1].lockX + PORTAL_AFTER_ARENA);
  }
  return spots.map((x, i) => ({ x, to: i ? 'grid' : 'earth', open: 0, used: false }));
}

export const AMBUSH_TRAVEL = 3600; // road covered during a first-person fight
const AMBUSH_CLEAR = AMBUSH_TRAVEL + 1000;

const DECK = 24; // thickness of the upper road
const RAMP_HEIGHT = 46;
const NEEDS = { keyGate: 880, construction: 850, gap: 850, ramp: 850, chasm: 880, skyway: 880, bar: 850, blocks: 850 };
const ARENA_CLEARANCE = 330; // keep obstacles out of the wave arenas

interface Segment {
  x0: number;
  x1: number;
  h0: number;
  h1: number;
  solid?: boolean; // stands on the lower road instead of on pillars
}

const isRaceStage = (stage: StageConfig): boolean =>
  stage.mode === 'cycle' || stage.mode === 'car';

// Length, height at each end, and whether the piece stretches to fill the rest.
// Up with jumps, a long way at different heights, then down a ramp.
type DeckPart = [number, number, number, boolean?];
const FOOT_DECK: DeckPart[] = [
  [90, 42, 42], [100, 84, 84], [300, 130, 130, true], [300, 180, 180, true], [230, 180, 112], [300, 112, 112, true], [340, 112, 0],
];
const RIDE_DECK: DeckPart[] = [
  [150, 44, 44], [420, 44, 150], [400, 150, 150, true], [320, 150, 96], [300, 96, 96, true], [340, 96, 185], [300, 185, 185, true], [640, 185, 0],
];

function segmentsOf(c: RoadChallenge): Segment[] {
  const start = c.x - c.half;
  const end = c.x + c.half;
  if (c.kind === 'ramp') return [{ x0: start, x1: end, h0: 0, h1: RAMP_HEIGHT }];
  if (c.kind !== 'construction') return [];
  const parts = c.half > 1200 ? RIDE_DECK : FOOT_DECK;
  const stretch = (end - start - parts.reduce((sum, p) => sum + p[0], 0)) / parts.filter((p) => p[3]).length;
  const list: Segment[] = [];
  let x = start;
  for (const [long, h0, h1, grows] of parts) {
    const x1 = x + long + (grows ? stretch : 0);
    list.push({ x0: x, x1, h0, h1, solid: Math.max(h0, h1) < 100 });
    x = x1;
  }
  return list;
}

export function groundHeight(challenges: RoadChallenge[], roadX: number): number {
  for (const c of challenges) {
    if (Math.abs(roadX - c.x) > c.half) continue;
    for (const s of segmentsOf(c)) {
      if (roadX >= s.x0 && roadX <= s.x1) {
        return s.h0 + ((s.h1 - s.h0) * (roadX - s.x0)) / (s.x1 - s.x0);
      }
    }
  }
  return 0;
}

export function gapAt(challenges: RoadChallenge[], roadX: number): RoadChallenge | undefined {
  return challenges.find((c) => (c.kind === 'gap' || isRoadEnd(c)) && Math.abs(roadX - c.x) < c.half);
}

export function blockByLedge(
  challenges: RoadChallenge[],
  from: number,
  to: number,
  z: number
): { x: number; hit?: RoadChallenge } {
  const dir = to >= from ? 1 : -1;
  let best = to;
  let hit: RoadChallenge | undefined;
  for (const c of challenges) {
    if (c.x + c.half < Math.min(from, to) - 2 || c.x - c.half > Math.max(from, to) + 2) continue;
    const segs = segmentsOf(c);
    for (let i = 0; i <= segs.length && segs.length > 0; i++) {
      const edge = i < segs.length ? segs[i].x0 : segs[i - 1].x1;
      const leftH = i > 0 ? segs[i - 1].h1 : 0;
      const rightH = i < segs.length ? segs[i].h0 : 0;
      const wall = dir > 0 ? rightH : leftH;
      const crosses = dir > 0 ? from <= edge && to >= edge : from >= edge && to <= edge;
      if (!crosses || wall <= z + AUTO_STEP) continue;
      if (dir > 0 ? edge - 1 < best : edge + 1 > best) {
        best = edge - dir;
        hit = c;
      }
    }
  }
  return { x: best, hit };
}

export function finishLineX(stage: StageConfig): number {
  return stage.length - 420;
}

function shuffle<T>(list: T[]): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

const SKYWAY_HALF = 1950;
const BAR_HALF = 20;
const BLOCK_HALF = 40;
export const BAR_HEIGHT = 34;
export const BLOCK_HEIGHT = 92;
export const LANES: [number, number][] = [[268, 352], [352, 437], [437, 524]];
const someLanes = (): number[] => [[0, 1], [1, 2], [0, 2], [1]][Math.floor(Math.random() * 4)];

export function barrierHeight(c: RoadChallenge, y: number): number {
  if (c.kind === 'bar') return BAR_HEIGHT;
  if (c.kind !== 'blocks') return 0;
  return (c.lanes ?? []).some((l) => y > LANES[l][0] - 6 && y < LANES[l][1] + 6) ? BLOCK_HEIGHT : 0;
}

// Barriers build themselves up in front of the player: 0 = flat, 1 = full size
export function riseOf(x: number, lead: number, near = 400, far = 800): number {
  const t = Math.max(0, Math.min(1, (far - (x - lead)) / (far - near)));
  const s = t - 1;
  return t === 0 ? 0 : 1 + 2.4 * s * s * s + 1.4 * s * s;
}
const WIDE: RoadChallengeKind[] = ['chasm', 'skyway'];

export interface Hazard {
  x: number;
  z: number;
}

const SKY_WALLS = [900, 1680, 2460, 3240];
export function skywayMines(c: RoadChallenge, time: number): Hazard[] {
  return [500, 1160, 1420, 1940, 2200, 2720, 2980, 3520].map((at, i) => ({
    x: c.x - c.half + at,
    z: 165 + Math.sin(time * (1 + (i % 2) * 0.35) + i * 2.1 + (c.x % 5)) * 105,
  }));
}
export function skywayFuel(c: RoadChallenge): Hazard[] {
  return [700, 1290, 2070, 2850, 3390].map((at, i) => ({ x: c.x - c.half + at, z: Math.round(c.x + i) % 2 ? 90 : 235 }));
}

export function skywayWalls(c: RoadChallenge): { x: number; from: number; to: number }[] {
  return SKY_WALLS.map((at, i) => {
    const low = (Math.round(c.x) + i) % 2 === 0;
    return { x: c.x - c.half + at, from: low ? -60 : 190, to: low ? 175 : 430 };
  });
}

export function buildRoadChallenges(stage: StageConfig, difficulty: number): RoadChallenge[] {
  if (stage.mode === 'plane') return [];

  if (isRaceStage(stage)) {
    const isCar = stage.mode === 'car';
    const start = 1000;
    const end = finishLineX(stage) - 800;
    const count = Math.floor((end - start) / (isCar ? 4200 : 3400));
    const mixed = shuffle(
      Array.from({ length: count }, (_, i) => (['construction', 'bar', 'gap', 'blocks', 'ramp'] as const)[i % 5])
    );
    const finish = finishLineX(stage);
    const build = (shift: number): RoadChallenge[] => {
      const kinds: RoadChallengeKind[] = mixed.map((kind, i) =>
        (i + shift) % 5 !== 3 ? kind : (i + shift) % 10 === 3 ? 'chasm' : 'skyway'
      );
      const slots = kinds.map((kind) => (kind === 'skyway' ? 2.5 : kind === 'chasm' ? 1.7 : kind === 'construction' ? 2.1 : 1));
      const unit = (end - start) / slots.reduce((a, b) => a + b, 0);
      let cursor = start;
      return kinds
        .map((kind, i): RoadChallenge => {
          const x = cursor + (slots[i] * unit) / 2;
          cursor += slots[i] * unit;
          const halves = { chasm: chasmHalf(4), skyway: SKYWAY_HALF, construction: isCar ? 1900 : 1500, gap: isCar ? 310 : 215, bar: BAR_HALF, blocks: BLOCK_HALF, ramp: 104, keyGate: 14 };
          return { x, kind, half: halves[kind], lanes: kind === 'blocks' ? someLanes() : undefined, cleared: false };
        })
        .filter((c) =>
          (stage.ambushes ?? []).every(
            (m) => c.x + c.half < m.at * finish - 350 || c.x - c.half > m.at * finish + AMBUSH_CLEAR
          )
        );
    };
    const ends = (list: RoadChallenge[]): number => {
      const ropes = list.filter((c) => c.kind === 'chasm').length;
      const flights = list.filter((c) => c.kind === 'skyway').length;
      return Math.min(ropes, flights) * 10 + ropes + flights;
    };
    return shuffle(Array.from({ length: 10 }, (_, i) => build(i))).sort((a, b) => ends(b) - ends(a))[0];
  }

  const zones = stage.waves
    .map((wave, i) => ({
      start:
        i === 0
          ? 330
          : stage.waves[i - 1].lockX + (portalWaves(stage).includes(i) ? PORTAL_AFTER_ARENA + 130 : ARENA_CLEARANCE),
      end: wave.lockX - 700,
      used: 0,
      items: [] as { kind: RoadChallengeKind; half: number }[],
    }))
    .filter((zone) => zone.end > zone.start);
  const count = [12, 14, 16][difficulty];
  const halves = { keyGate: 14, construction: 1100, gap: 145, ramp: 104, chasm: chasmHalf(3), skyway: SKYWAY_HALF, bar: BAR_HALF, blocks: BLOCK_HALF };
  for (const kind of ['chasm', 'skyway', 'keyGate', 'bar', 'blocks', 'construction', 'gap'] as const) {
    const amount =
      kind === 'chasm'
        ? 2
        : kind === 'skyway'
        ? 2
        : kind === 'bar' || kind === 'blocks'
        ? 4 + difficulty
        : Array.from({ length: count }, (_, i) => i % 3).filter(
            (n) => n === { construction: 0, gap: 1, keyGate: 2 }[kind]
          ).length;
    const width = halves[kind] * 2 + NEEDS[kind];
    for (let n = 0; n < amount; n++) {
      const target = shuffle([...zones])
        .filter((z) => z.end - z.start - z.used >= width)
        .filter((z) => (kind !== 'keyGate' || !z.items.some((item) => item.kind === kind)) &&
          (!WIDE.includes(kind) || !z.items.some((item) => WIDE.includes(item.kind))))
        .sort((a, b) => b.end - b.start - b.used - (a.end - a.start - a.used))[0];
      if (!target) break;
      target.used += width;
      target.items.push({ kind, half: halves[kind] });
    }
  }
  const result: RoadChallenge[] = [];
  for (const zone of zones) {
    const items = [
      ...shuffle(zone.items.filter((item) => item.kind !== 'keyGate')),
      ...zone.items.filter((item) => item.kind === 'keyGate'),
    ];
    const needs = items.map((item) => NEEDS[item.kind]);
    const widths = items.reduce((sum, item, i) => sum + item.half * 2 + needs[i], 0);
    const spare = (zone.end - zone.start - widths) / Math.max(1, items.length);
    let cursor = zone.start;
    for (const [i, item] of items.entries()) {
      cursor += needs[i] + spare;
      result.push({ ...item, x: cursor + item.half, lanes: item.kind === 'blocks' ? someLanes() : undefined, cleared: false });
      cursor += item.half * 2;
    }
  }
  stage.waves.forEach((wave, i) => {
    if (i % 2 === 0 && !wave.isBossWave) {
      result.push({ kind: 'gap', half: 112, x: wave.lockX + 205, cleared: false });
    }
  });
  return result.sort((a, b) => a.x - b.x);
}

type Pt = [number, number];

function poly(ctx: CanvasRenderingContext2D, pts: Pt[], fill?: string | CanvasGradient): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
}

function line(ctx: CanvasRenderingContext2D, pts: Pt[], color: string, width: number): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function wallPoint(roadX: number, camX: number, viewW: number, u: number, v: number): Pt {
  const y = ROAD_TOP + (ROAD_BOTTOM - ROAD_TOP) * u;
  return [roadToScreen(roadX, y, camX, viewW), y - 150 * roadScale(y) * v];
}

const TONES = {
  earth: { riser: '#626977', top: ['#565d6a', '#3b414d'], high: ['#454b57', '#2b2f39'], side: ['#4d535f', '#1a1d24'], slab: '#4a4f5a', wall: '#5c6170', ramp: '#4a505c', rampSide: '#23262e' },
  grid: { riser: '#1b2947', top: ['#1a2744', '#0c1322'], high: ['#142038', '#080d19'], side: ['#1c2a4a', '#060912'], slab: '#16213a', wall: '#1d2a48', ramp: '#142038', rampSide: '#0a101e' },
};
let tone = TONES.earth;

function drawRaisedRoad(
  ctx: CanvasRenderingContext2D,
  c: RoadChallenge,
  stage: StageConfig,
  camX: number,
  viewW: number
): void {
  const P = (rx: number, y: number, z: number): Pt => [roadToScreen(rx, y, camX, viewW), y - z];
  const segs = segmentsOf(c);
  const order = segs.map((_, i) => i).sort((a, b) => segs[a].h1 - segs[b].h1);
  const edge = stage.primaryColor;

  for (const i of order) {
    const { x0, x1, h0, h1 } = segs[i];
    const leftH = i > 0 ? segs[i - 1].h1 : 0;
    const rightH = i < segs.length - 1 ? segs[i + 1].h0 : 0;

    const riser = (x: number, low: number, high: number) => {
      const pts = [P(x, ROAD_TOP, low), P(x, ROAD_BOTTOM, low), P(x, ROAD_BOTTOM, high), P(x, ROAD_TOP, high)];
      poly(ctx, pts, tone.riser);
      line(ctx, [...pts, pts[0]], edge, 2);
    };
    if (h0 > leftH && x0 > camX + viewW / 2) riser(x0, leftH, h0);
    if (h1 > rightH && x1 < camX + viewW / 2) riser(x1, rightH, h1);

    const view0 = Math.max(x0, camX - viewW * 0.5);
    const view1 = Math.min(x1, camX + viewW * 1.5);
    const at = (rx: number): number => h0 + ((h1 - h0) * (rx - x0)) / (x1 - x0);
    const high = Math.max(h0, h1) > 40;
    const top = ctx.createLinearGradient(0, ROAD_TOP - h1, 0, ROAD_BOTTOM - h1);
    top.addColorStop(0, (high ? tone.high : tone.top)[0]);
    top.addColorStop(1, (high ? tone.high : tone.top)[1]);
    if (!segs[i].solid) drawUnderDeck(ctx, view0, view1, at, edge, P);
    poly(ctx, [P(x0, ROAD_TOP, h0), P(x1, ROAD_TOP, h1), P(x1, ROAD_BOTTOM, h1), P(x0, ROAD_BOTTOM, h0)], top);

    const foot = (h: number): number => (segs[i].solid ? 0 : Math.max(0, h - DECK));
    const side = ctx.createLinearGradient(0, ROAD_BOTTOM - h1, 0, ROAD_BOTTOM + 4 - foot(h1));
    side.addColorStop(0, tone.side[0]);
    side.addColorStop(1, tone.side[1]);
    const face = h0 > DECK && h1 < DECK && !segs[i].solid ? [P(x0 + ((x1 - x0) * (h0 - DECK)) / (h0 - h1), ROAD_BOTTOM, 0)] : [];
    poly(ctx, [P(x0, ROAD_BOTTOM, h0), P(x1, ROAD_BOTTOM, h1), P(x1, ROAD_BOTTOM, foot(h1)), ...face, P(x0, ROAD_BOTTOM, foot(h0))], side);

    line(ctx, [P(x0, ROAD_TOP, h0), P(x1, ROAD_TOP, h1)], edge, 2);
    line(ctx, [P(x0, ROAD_BOTTOM, h0), P(x1, ROAD_BOTTOM, h1)], edge, 3);
    if (h0 !== leftH) line(ctx, [P(x0, ROAD_TOP, h0), P(x0, ROAD_BOTTOM, h0)], h0 > leftH ? '#ffe600' : edge, h0 > leftH ? 4 : 1.5);
    if (h1 !== rightH) line(ctx, [P(x1, ROAD_TOP, h1), P(x1, ROAD_BOTTOM, h1)], edge, h1 > rightH ? 2.5 : 1);

    if (high) {
      ctx.globalAlpha = 0.2;
      for (let d = Math.ceil(view0 / 130) * 130; d < view1; d += 130) line(ctx, [P(d, ROAD_TOP, at(d)), P(d, ROAD_BOTTOM, at(d))], edge, 1.3);
      for (const y of [318, 460]) line(ctx, [P(view0, y, at(view0)), P(view1, y, at(view1))], edge, 1.3);
      ctx.globalAlpha = 0.55;
      const first = Math.ceil((view0 - x0) / 78) * 78 + x0 + 14;
      for (let d = first; d + 40 < view1; d += 78) line(ctx, [P(d, 396, at(d)), P(d + 40, 396, at(d + 40))], stage.secondaryColor, 3);
      ctx.globalAlpha = 1;
    }
    if (!segs[i].solid) {
      line(ctx, [P(view0, ROAD_BOTTOM, at(view0) - DECK * 0.55), P(view1, ROAD_BOTTOM, at(view1) - DECK * 0.55)], stage.secondaryColor, 1.5);
      const rail = (d: number, up: number): Pt => P(d, ROAD_TOP, at(d) + up);
      ctx.globalAlpha = 0.8;
      for (let d = Math.ceil(view0 / 90) * 90; d < view1; d += 90) line(ctx, [rail(d, 0), rail(d, 26)], edge, 2);
      line(ctx, [rail(view0, 26), rail(view1, 26)], edge, 2.5);
      line(ctx, [rail(view0, 14), rail(view1, 14)], stage.secondaryColor, 1.2);
      ctx.globalAlpha = 1;
    }
  }
}

// The lower road lies in the shade between the pillars, broken and closed
function drawUnderDeck(
  ctx: CanvasRenderingContext2D,
  from: number,
  to: number,
  at: (rx: number) => number,
  edge: string,
  P: (rx: number, y: number, z: number) => Pt
): void {
  if (to <= from) return;
  const low = (rx: number): number => Math.max(0, at(rx) - DECK);
  poly(ctx, [P(from, ROAD_BOTTOM, low(from)), P(to, ROAD_BOTTOM, low(to)), P(to, ROAD_BOTTOM, 0), P(from, ROAD_BOTTOM, 0)], 'rgba(2, 4, 12, 0.74)');
  for (let d = Math.ceil((from - 200) / 700) * 700; d < to; d += 700) {
    const hole: Pt[] = [];
    for (let n = 0; n < 12; n++) {
      const a = (n / 12) * Math.PI * 2;
      const r = 0.72 + 0.28 * noise(d + n * 7.7);
      hole.push([d + 130 + Math.cos(a) * 125 * r, 486 + Math.sin(a) * 30 * r]);
    }
    if (hole.some(([x]) => x < from || x > to || low(x) < 82)) continue;
    const pts = hole.map(([x, y]) => P(x, y, 0));
    poly(ctx, pts, '#010208');
    line(ctx, [...pts, pts[0]], '#ff5a3c', 1.5);
  }
  for (const [y, wide, fill] of [[330, 20, '#0b1222'], [ROAD_BOTTOM - 4, 30, tone.side[0]]] as const) {
    for (let d = Math.ceil(from / 420) * 420; d < to; d += 420) {
      const h = low(d);
      if (h < 30) continue;
      if (y < 400 && (y > ROAD_BOTTOM - h || d - from < 240 || to - d < 240)) continue;
      const [x, base] = P(d, y, 0);
      const head = base - h - (y < 400 ? 0 : 2);
      ctx.fillStyle = fill;
      ctx.fillRect(x - wide / 2, head, wide, base - head);
      ctx.fillStyle = edge;
      ctx.fillRect(x - wide / 2, head, 2, base - head);
      ctx.fillRect(x + wide / 2 - 2, head, 2, base - head);
      ctx.fillRect(x - wide / 2 - 5, base - 5, wide + 10, 5);
    }
  }
}

const noise = (n: number): number => {
  const s = Math.sin(n * 12.9898) * 43758.5453;
  return s - Math.floor(s);
};

function drawRamp(
  ctx: CanvasRenderingContext2D,
  c: RoadChallenge,
  stage: StageConfig,
  camX: number,
  viewW: number
): void {
  const P = (rx: number, y: number, z: number): Pt => [roadToScreen(rx, y, camX, viewW), y - z];
  const x0 = c.x - c.half;
  const x1 = c.x + c.half;
  const h = RAMP_HEIGHT;
  if (x1 < camX + viewW / 2) {
    poly(ctx, [P(x1, ROAD_TOP, 0), P(x1, ROAD_BOTTOM, 0), P(x1, ROAD_BOTTOM, h), P(x1, ROAD_TOP, h)], tone.riser);
  }
  const surface = [P(x0, ROAD_TOP, 0), P(x1, ROAD_TOP, h), P(x1, ROAD_BOTTOM, h), P(x0, ROAD_BOTTOM, 0)];
  poly(ctx, surface, tone.ramp);
  for (let n = 0; n < 3; n++) {
    const at = 0.18 + n * 0.27;
    const cx = (t: number, y: number): Pt => P(x0 + (x1 - x0) * t, y, h * t);
    ctx.globalAlpha = 0.5 + n * 0.2;
    line(ctx, [cx(at, 320), cx(at + 0.16, 396), cx(at, 472)], stage.secondaryColor, 6);
  }
  ctx.globalAlpha = 1;
  poly(ctx, [P(x0, ROAD_BOTTOM, 0), P(x1, ROAD_BOTTOM, h), P(x1, ROAD_BOTTOM, 0)], tone.rampSide);
  line(ctx, [...surface, surface[0]], stage.primaryColor, 2.5);
  line(ctx, [P(x1, ROAD_BOTTOM, h), P(x1, ROAD_BOTTOM, 0)], stage.primaryColor, 2.5);
}

function drawGap(
  ctx: CanvasRenderingContext2D,
  c: RoadChallenge,
  camX: number,
  viewW: number
): void {
  const P = (rx: number, y: number, z = 0): Pt => [roadToScreen(rx, y, camX, viewW), y - z];
  const x0 = c.x - c.half;
  const x1 = c.x + c.half;
  const mid = camX + viewW / 2;
  const left = tornEdge(c, -1).map(([rx, y]) => P(rx, y));
  const right = tornEdge(c, 1).map(([rx, y]) => P(rx, y));
  const hole = [...left, ...[...right].reverse()];
  drawCracks(ctx, c, P);
  ctx.save();
  poly(ctx, hole, '#010208');
  ctx.clip();
  if (isRoadEnd(c)) {
    const haze = ctx.createLinearGradient(0, ROAD_TOP, 0, 540);
    haze.addColorStop(0, '#05070d');
    haze.addColorStop(1, '#1b2436');
    poly(ctx, hole, haze);
    for (let i = 0; i < 90; i++) {
      const rx = x0 + ((i * 97.3) % (c.half * 2));
      const y = 330 + ((i * 53.7) % 200);
      ctx.globalAlpha = 0.18 + ((i * 7) % 10) * 0.05;
      ctx.fillStyle = tone === TONES.grid ? (i % 4 ? '#35d6ff' : '#ff6ad5') : i % 4 ? '#ffcf8a' : '#9fc4ff';
      ctx.fillRect(roadToScreen(rx - (rx - mid) * 0.45, y, camX, viewW), y, 2 + (y - 330) / 90, 1.6);
    }
    ctx.globalAlpha = 1;
  }
  poly(ctx, [P(x0, ROAD_TOP), P(x1, ROAD_TOP), P(x1, ROAD_TOP, -34), P(x0, ROAD_TOP, -34)], tone.slab);
  line(ctx, [P(x0, ROAD_TOP, -34), P(x1, ROAD_TOP, -34)], '#ff3b3b', 1.5);
  for (const side of [left, right]) {
    const down = (by: number): Pt[] => side.map(([x, y]) => [x, y + by]);
    poly(ctx, [...side, ...down(46).reverse()], tone.wall);
    poly(ctx, [...side, ...down(13).reverse()], tone.slab);
    line(ctx, down(13), 'rgba(0, 0, 0, 0.55)', 2);
    line(ctx, down(46), '#ff3b3b', 1.5);
    const into = side === left ? 1 : -1;
    for (let n = 1; n < side.length - 1; n += 2) {
      const [x, y] = side[n];
      const long = 12 + noise(c.x + n * 3.1 + into) * 26;
      line(ctx, [[x - into * 4, y + 20], [x + into * long * 0.6, y + 21], [x + into * long, y + 30 + noise(n + c.x) * 12]], '#b98a5a', 2.2);
    }
  }
  drawRubble(ctx, c, P);
  const glow = ctx.createLinearGradient(0, 400, 0, 540);
  glow.addColorStop(0, 'rgba(255, 59, 59, 0)');
  glow.addColorStop(1, 'rgba(255, 59, 59, 0.28)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 400, viewW, 140);
  ctx.restore();
  for (const side of [left, right]) {
    ctx.globalAlpha = 0.28;
    line(ctx, side, '#ff5a3c', 10);
    ctx.globalAlpha = 1;
    line(ctx, side, '#ff5a3c', 3.4);
    line(ctx, side, '#ffd9b0', 1.1);
  }
}

// Where the road tore off, from the far side to the near one
function tornEdge(c: RoadChallenge, side: -1 | 1): Pt[] {
  const pts: Pt[] = [];
  for (let n = 0; n <= 13; n++) {
    const y = ROAD_TOP + ((FLOOR_Y - ROAD_TOP) * n) / 13;
    const bite = (n % 2 ? 6 : -4) + noise(c.x * 0.37 + n * 5.3 + side * 11) * (n % 2 ? 22 : 9);
    pts.push([c.x + side * (c.half - bite), y]);
  }
  return pts;
}

function drawCracks(ctx: CanvasRenderingContext2D, c: RoadChallenge, P: (rx: number, y: number, z?: number) => Pt): void {
  for (const side of [-1, 1] as const) {
    const torn = tornEdge(c, side);
    for (const n of [1, 3, 5, 8, 10, 12]) {
      let [x, y] = torn[n];
      const pts: Pt[] = [P(x, y)];
      const steps = 3 + Math.floor(noise(c.x + n * side) * 3);
      for (let k = 0; k < steps; k++) {
        x += side * (10 + noise(c.x + n * 9 + k * 3 + side) * 20);
        y = Math.max(ROAD_TOP + 3, Math.min(ROAD_BOTTOM, y + (noise(c.x + n * 5 + k * 7 - side) - 0.5) * 34));
        pts.push(P(x, y));
      }
      line(ctx, pts, 'rgba(0, 0, 0, 0.85)', 4);
      ctx.globalAlpha = 0.55;
      line(ctx, pts, '#ff5a3c', 1.2);
      ctx.globalAlpha = 1;
    }
  }
}

// Pieces of the road that are still falling
function drawRubble(ctx: CanvasRenderingContext2D, c: RoadChallenge, P: (rx: number, y: number, z?: number) => Pt): void {
  const count = Math.min(14, Math.round(c.half / 22));
  const reach = Math.min(c.half, 340);
  for (let n = 0; n < count; n++) {
    const r = (k: number): number => noise(c.x * 0.71 + n * 17.3 + k);
    const side = n % 2 ? 1 : -1;
    const rx = c.x + side * (c.half - 34 - r(1) * (reach - 50));
    const [x, y] = P(rx, 300 + r(2) * 200, -46 - r(3) * 60);
    const size = (9 + r(4) * 17) * roadScale(Math.min(y, 540));
    const turn = r(5) * 3;
    const pts: Pt[] = [0, 1, 2, 3, 4].map((k) => {
      const a = turn + (k / 5) * Math.PI * 2;
      const d = size * (0.65 + 0.35 * r(6 + k));
      return [x + Math.cos(a) * d * 1.35, y + Math.sin(a) * d * 0.62];
    });
    poly(ctx, [...pts.map(([px, py]): Pt => [px, py + size * 0.5])], tone.side[1]);
    poly(ctx, pts, tone.slab);
    ctx.globalAlpha = 0.6;
    line(ctx, [...pts, pts[0]], '#ff5a3c', 1.1);
    ctx.globalAlpha = 1;
  }
}

// On phones the road has a front side: it is torn away at a gap too
export function drawApronGaps(ctx: CanvasRenderingContext2D, challenges: RoadChallenge[], camX: number, viewW: number, deep: number): void {
  for (const c of challenges) {
    if ((c.kind !== 'gap' && !isRoadEnd(c)) || !visible(c, camX, viewW)) continue;
    const x0 = roadToScreen(tornEdge(c, -1)[13][0], FLOOR_Y, camX, viewW);
    const x1 = roadToScreen(tornEdge(c, 1)[13][0], FLOOR_Y, camX, viewW);
    if (x1 < 0 || x0 > viewW) continue;
    const left: Pt[] = [];
    const right: Pt[] = [];
    for (let n = 0; n <= 5; n++) {
      const y = FLOOR_Y - 1 + ((deep + 3) * n) / 5;
      left.push([x0 - n * 5 - (n ? noise(c.x + n * 4.1) * 14 : 0), y]);
      right.push([x1 + n * 5 + (n ? noise(c.x + n * 6.7) * 14 : 0), y]);
    }
    const fade = ctx.createLinearGradient(0, FLOOR_Y, 0, FLOOR_Y + deep);
    fade.addColorStop(0, '#1d0a12');
    fade.addColorStop(1, '#010208');
    poly(ctx, [...left, ...right.reverse()], fade);
    line(ctx, left, '#ff5a3c', 2.4);
    line(ctx, right, '#ff5a3c', 2.4);
  }
}

function drawGate(
  ctx: CanvasRenderingContext2D,
  c: RoadChallenge,
  stage: StageConfig,
  camX: number,
  viewW: number,
  open: number
): void {
  const W = (u: number, v: number): Pt => wallPoint(c.x, camX, viewW, u, v);
  const color = open > 0 ? '#6eff3d' : '#ff3b3b';
  const P = (rx: number, y: number): Pt => [roadToScreen(rx, y, camX, viewW), y];

  poly(ctx, [P(c.x - 14, ROAD_TOP), P(c.x + 14, ROAD_TOP), P(c.x + 14, ROAD_BOTTOM), P(c.x - 14, ROAD_BOTTOM)], '#1b2546');
  line(ctx, [P(c.x - 14, ROAD_TOP), P(c.x - 14, ROAD_BOTTOM)], color, 1.5);
  line(ctx, [P(c.x + 14, ROAD_TOP), P(c.x + 14, ROAD_BOTTOM)], color, 1.5);

  poly(ctx, [W(0, 1), W(1, 1), W(1, 3.6), W(0, 3.6)], 'rgba(7, 11, 28, 0.93)');
  const trace = (pts: Pt[]) => line(ctx, pts.map(([u, v]) => W(u, v)), stage.primaryColor, 2);
  trace([[0.1, 3.6], [0.1, 1.5], [0.36, 1.3], [0.36, 1]]);
  trace([[0.9, 3.6], [0.9, 1.5], [0.64, 1.3], [0.64, 1]]);
  trace([[0.27, 3.6], [0.27, 1.75], [0.5, 1.58], [0.73, 1.75], [0.73, 3.6]]);
  trace([[0.5, 1.58], [0.5, 1]]);

  if (open < 1) {
    ctx.save();
    poly(ctx, [W(0, 0), W(1, 0), W(1, 1), W(0, 1)]);
    ctx.clip();
    for (const side of [-1, 1]) {
      const shift = side * 0.5 * open;
      const L = (u: number, v: number): Pt => W((side < 0 ? 0.5 - u * 0.5 : 0.5 + u * 0.5) + shift, v);
      poly(ctx, [L(0, 0), L(1, 0), L(1, 1), L(0, 1)], '#17203f');
      line(ctx, [L(0, 0), L(0, 1)], color, 2);
      line(ctx, [L(0.78, 0.86), L(0.6, 0.86), L(0.6, 0.72), L(0.3, 0.62)], stage.primaryColor, 2);
      line(ctx, [L(0.78, 0.12), L(0.6, 0.12), L(0.6, 0.28), L(0.3, 0.38)], stage.primaryColor, 2);
      const ring: Pt[] = [];
      for (let a = 0; a <= 12; a++) {
        const t = -Math.PI / 2 + (a / 12) * Math.PI;
        ring.push(L(Math.cos(t) * 0.26, 0.5 + Math.sin(t) * 0.2));
      }
      line(ctx, ring, '#ffe600', 3);
    }
    ctx.restore();
  }

  line(ctx, [W(0, 1), W(1, 1)], color, 3);
  line(ctx, [W(0, 0), W(0, 3.6)], color, 3);
  line(ctx, [W(0.07, 0), W(0.07, 1)], color, 1.5);
  line(ctx, [W(0.93, 0), W(0.93, 1)], color, 1.5);
}

export function buildPatrols(stage: StageConfig, challenges: RoadChallenge[], portals: Portal[]): number[] {
  if (!isRaceStage(stage)) return [];
  const finish = finishLineX(stage);
  const spots: number[] = [];
  for (let i = 1; i < challenges.length; i++) {
    const a = challenges[i - 1].x + challenges[i - 1].half;
    const b = challenges[i].x - challenges[i].half;
    const x = a + (b - a) * 0.42;
    if (b - a < 1500 || x - (spots[spots.length - 1] ?? 0) < 3800) continue;
    if (portals.some((p) => Math.abs(p.x - x) < 1000)) continue;
    if ((stage.ambushes ?? []).some((m) => x > m.at * finish - 3200 && x < m.at * finish + AMBUSH_CLEAR)) continue;
    spots.push(x);
  }
  return spots;
}

function visible(c: RoadChallenge, camX: number, viewW: number): boolean {
  const reach = viewW * 0.72 + c.half;
  return Math.abs(c.x - camX - viewW / 2) < reach;
}

function drawRoadWarnings(ctx: CanvasRenderingContext2D, stage: StageConfig, challenges: RoadChallenge[], camX: number, viewW: number): void {
  const mid = camX + viewW / 2;
  const y = 408;
  const race = isRaceStage(stage);
  challenges.forEach((c, i) => {
    const word = c.kind === 'gap' ? 'JUMP x2' : c.kind === 'chasm' ? 'ROPE' : c.kind === 'skyway' ? 'FLY' : ['construction', 'bar'].includes(c.kind) ? 'JUMP' : c.kind === 'blocks' ? 'DODGE' : '';
    if (!word || c.x + c.half < camX - 200) return;
    const edge = c.x - c.half;
    const before = i > 0 ? challenges[i - 1].x + challenges[i - 1].half : -Infinity;
    for (const x of race ? [edge - 140, edge - 520] : [edge - 105]) {
      const reach = race ? 125 : 95;
      if (Math.abs(x - mid) > viewW * 0.8 || x - reach < before) continue;
      ctx.save();
      const shear = ((x - mid) * (roadScale(y + 10) - roadScale(y - 10))) / 20;
      ctx.transform(1, 0, shear, 1, roadToScreen(x, y, camX, viewW), y);
      const k = race ? 1.3 : 1;
      ctx.scale(k, k * 1.15);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 56px NeonStand, sans-serif';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillText(word, -8, 3, 150);
      ctx.fillStyle = '#ffe600';
      ctx.fillText(word, -10, 0, 150);
      ctx.beginPath();
      for (const s of [0, 16]) {
        ctx.moveTo(68 + s, -20);
        ctx.lineTo(80 + s, 0);
        ctx.lineTo(68 + s, 20);
      }
      ctx.strokeStyle = '#ffe600';
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.restore();
    }
  });
}

export function drawRoadChallenges(
  ctx: CanvasRenderingContext2D,
  stage: StageConfig,
  challenges: RoadChallenge[],
  nextIndex: number,
  doorProgress: number,
  camX: number,
  viewW: number,
  realm: Realm,
  time: number,
  lead: number
): void {
  tone = TONES[realm];
  const mid = camX + viewW / 2;
  const shown = challenges
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => visible(c, camX, viewW))
    .sort((a, b) => Math.abs(b.c.x - mid) - Math.abs(a.c.x - mid));
  ctx.save();
  ctx.lineJoin = 'round';
  drawRoadWarnings(ctx, stage, challenges, camX, viewW);
  for (const { c, i } of shown) {
    if (c.kind === 'construction') drawRaisedRoad(ctx, c, stage, camX, viewW);
    else if (c.kind === 'ramp') drawRamp(ctx, c, stage, camX, viewW);
    else if (c.kind === 'gap') drawGap(ctx, c, camX, viewW);
    else if (c.kind === 'bar') drawBarrier(ctx, c.x - c.half, c.x + c.half, ROAD_TOP + 2, ROAD_BOTTOM, BAR_HEIGHT, riseOf(c.x, lead), '#ffc21a', camX, viewW, time);
    else if (c.kind === 'blocks') continue;
    else if (c.kind === 'skyway') {
      drawGap(ctx, c, camX, viewW);
      drawSkyway(ctx, c, camX, viewW, time, lead);
    } else if (c.kind === 'chasm') {
      drawGap(ctx, c, camX, viewW);
      drawAnchors(ctx, c, camX, viewW, time);
    }
    else drawGate(ctx, c, stage, camX, viewW, c.cleared ? 1 : i === nextIndex ? doorProgress : 0);
  }
  ctx.restore();
}

export function drawRoadLabel(
  ctx: CanvasRenderingContext2D,
  c: RoadChallenge | undefined,
  doorProgress: number,
  camX: number,
  viewW: number,
  covered: (x: number, y: number, half: number) => boolean
): void {
  if (!c || c.cleared || c.kind === 'blocks' || !visible(c, camX, viewW)) return;
  const label =
    isRoadEnd(c)
      ? 'ROAD ENDS HERE'
      : c.kind === 'gap'
      ? 'BROKEN ROAD // JUMP TWICE!'
      : c.kind === 'ramp'
      ? 'BOOST RAMP!'
      : c.kind === 'bar'
      ? 'BARRIER // JUMP!'
      : c.kind === 'construction'
      ? 'HIGH ROAD // JUMP UP!'
      : doorProgress > 0
      ? 'DOOR OPENING...'
      : 'LOCKED // GET THE KEY';
  const at = c.kind === 'construction' ? c.x - c.half + 60 : isRoadEnd(c) ? c.x - c.half : c.x;
  const x = roadToScreen(at, ROAD_TOP, camX, viewW);
  ctx.save();
  ctx.font = 'bold 12px NeonStand, sans-serif';
  ctx.textAlign = 'center';
  const labelY = c.kind === 'keyGate' ? 112 : ROAD_TOP - (c.kind === 'gap' || isRoadEnd(c) ? 14 : 74);
  const half = ctx.measureText(label).width / 2 + 7;
  if (!covered(x, labelY - 4, half)) {
    ctx.fillStyle = 'rgba(5, 8, 18, 0.7)';
    ctx.fillRect(x - half, labelY - 13, half * 2, 18);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, x, labelY);
  }
  ctx.restore();
}

type Face = (along: number, up: number) => Pt;

// One side of an energy barrier: dark core, lit frame, light bars and a scan line
function energyFace(ctx: CanvasRenderingContext2D, at: Face, color: string, bars: number, time: number, scan: boolean): void {
  poly(ctx, [at(0, 0), at(1, 0), at(1, 1), at(0, 1)], '#10182a');
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha = alpha * 0.16;
  ctx.fillStyle = color;
  ctx.fill();
  ctx.globalAlpha = alpha * 0.6;
  ctx.beginPath();
  for (let i = 1; i < bars; i++) {
    const a = i / bars;
    ctx.moveTo(...at(a, 0.16));
    ctx.lineTo(...at(a, i % 2 ? 0.84 : 0.58));
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke();
  if (scan) {
    const v = (time * 0.9) % 1;
    ctx.globalAlpha = alpha * (1 - v) * 0.9;
    line(ctx, [at(0, v), at(1, v)], '#ffffff', 1.6);
  }
  ctx.globalAlpha = alpha;
}

function drawBarrier(
  ctx: CanvasRenderingContext2D, x0: number, x1: number, y0: number, y1: number, full: number, rise: number, color: string, camX: number, viewW: number, time: number
): void {
  const P = (rx: number, y: number, z: number): Pt => [roadToScreen(rx, y, camX, viewW), y - z * roadScale(y)];
  const plate = (grow: number): Pt[] => [P(x0 - grow, y0, 0), P(x1 + grow, y0, 0), P(x1 + grow, y1, 0), P(x0 - grow, y1, 0)];
  const alpha = ctx.globalAlpha;
  poly(ctx, plate(8), 'rgba(0, 0, 0, 0.5)');
  ctx.globalAlpha = alpha * (rise < 1 ? 0.3 + 0.25 * Math.sin(time * 22) : 0.16);
  poly(ctx, plate(8 + (1 - Math.min(1, rise)) * 26), color);
  ctx.globalAlpha = alpha;
  line(ctx, [...plate(4), plate(4)[0]], color, 1.5);
  const h = full * rise;
  if (h < 1) return;
  const mid = camX + viewW / 2;
  const long = Math.max(3, Math.round((y1 - y0) / 22));
  const side = (rx: number) => energyFace(ctx, (t, v) => P(rx, y0 + (y1 - y0) * t, h * v), color, long, time, true);
  if (x0 > mid) side(x0);
  if (x1 < mid) side(x1);
  poly(ctx, [P(x0, y0, h), P(x1, y0, h), P(x1, y1, h), P(x0, y1, h)], '#2a3550');
  energyFace(ctx, (t, v) => P(x0 + (x1 - x0) * t, y1, h * v), color, 3, time, false);
  const frames: Pt[][] = [
    [P(x0, y0, h), P(x1, y0, h), P(x1, y1, h), P(x0, y1, h), P(x0, y0, h)],
    [P(x0, y1, h), P(x0, y1, 0), P(x1, y1, 0), P(x1, y1, h)],
  ];
  ctx.globalAlpha = alpha * 0.25;
  for (const pts of frames) line(ctx, pts, color, 7);
  ctx.globalAlpha = alpha;
  for (const pts of frames) line(ctx, pts, color, 2.4);
  line(ctx, [P(x0, y1, h), P(x0, y0, h)], '#ffffff', 1);
}

export function drawBlock(ctx: CanvasRenderingContext2D, c: RoadChallenge, lane: number, camX: number, viewW: number, time: number, lead: number): void {
  if (!visible(c, camX, viewW)) return;
  const [y0, y1] = LANES[lane];
  drawBarrier(ctx, c.x - c.half, c.x + c.half, y0 + 6, y1 - 6, BLOCK_HEIGHT, riseOf(c.x, lead), '#ff5a3c', camX, viewW, time);
}

function drawSkyway(ctx: CanvasRenderingContext2D, c: RoadChallenge, camX: number, viewW: number, time: number, lead: number): void {
  for (const [end, dir] of [[c.x - c.half, -1], [c.x + c.half, 1]]) {
    const P = (dx: number, y: number): Pt => [roadToScreen(end + dir * dx, y, camX, viewW), y];
    poly(ctx, [P(14, 340), P(120, 340), P(120, 446), P(14, 446)], 'rgba(0, 0, 0, 0.45)');
    ctx.globalAlpha = 0.55 + 0.35 * Math.sin(time * 5);
    line(ctx, [P(14, 340), P(120, 340), P(120, 446), P(14, 446), P(14, 340)], '#ffe600', 3);
    for (const dx of [34, 62, 90]) line(ctx, [P(dx + 12 * -dir * dir, 362), P(dx + (dir < 0 ? -12 : 12), 393), P(dx - 12, 424)], '#ffe600', 4);
    ctx.globalAlpha = 1;
  }
  for (const w of skywayWalls(c)) {
    const x = roadToScreen(w.x, 392, camX, viewW);
    if (x < -60 || x > viewW + 60) continue;
    const rise = riseOf(w.x, lead);
    const low = w.from < 0;
    const tall = (w.to - w.from) * rise;
    const top = low ? 392 - w.from - tall : 392 - w.to;
    const tip = low ? top : top + tall;
    if (tall > 2) {
      ctx.fillStyle = '#10182a';
      ctx.fillRect(x - 20, top, 40, tall);
      ctx.fillStyle = 'rgba(255, 90, 60, 0.16)';
      ctx.fillRect(x - 20, top, 40, tall);
      ctx.fillStyle = 'rgba(255, 138, 112, 0.75)';
      for (let n = 0; n < 5; n++) {
        const run = tall * (0.3 + ((n * 37) % 50) / 100);
        ctx.fillRect(x - 15 + n * 7, low ? tip + 14 : tip - 14 - run, 2, run);
      }
      const scan = (time * 90) % tall;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.fillRect(x - 20, low ? tip + scan : tip - scan, 40, 2);
      ctx.strokeStyle = 'rgba(255, 90, 60, 0.3)';
      ctx.lineWidth = 8;
      ctx.strokeRect(x - 20, top, 40, tall);
      ctx.strokeStyle = '#ff8a70';
      ctx.lineWidth = 2.4;
      ctx.strokeRect(x - 20, top, 40, tall);
    }
    ctx.fillStyle = rise < 1 || Math.sin(time * 8) > 0 ? '#ffe600' : '#7a6a1c';
    ctx.fillRect(x - 27, tip - 4, 54, 8);
  }
  const at = (h: Hazard): Pt => [roadToScreen(h.x, 392, camX, viewW), 392 - h.z];
  for (const m of skywayMines(c, time)) {
    const [x, y] = at(m);
    if (x < -60 || x > viewW + 60) continue;
    const rise = riseOf(m.x, lead);
    if (rise < 0.03) continue;
    const pulse = 0.5 + 0.5 * Math.sin(time * 9 + m.x);
    const g = ctx.createRadialGradient(x, y, 2, x, y, 44);
    g.addColorStop(0, `rgba(255, 70, 60, ${0.45 + pulse * 0.4})`);
    g.addColorStop(1, 'rgba(255, 70, 60, 0)');
    ctx.fillStyle = g;
    if (rise > 0.8) ctx.fillRect(x - 44, y - 44, 88, 88);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rise, rise);
    ctx.rotate(time * 0.9);
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      poly(ctx, [[-4, -14], [0, -25], [4, -14]], '#8b98b3');
    }
    const shell = ctx.createRadialGradient(-5, -6, 1, 0, 0, 16);
    shell.addColorStop(0, '#6d7b98');
    shell.addColorStop(1, '#0d1220');
    ctx.fillStyle = shell;
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pulse > 0.5 ? '#ffffff' : '#ff4a3c';
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

export function drawFuelCell(ctx: CanvasRenderingContext2D, h: Hazard, camX: number, viewW: number, time: number): void {
  const x = roadToScreen(h.x, 392, camX, viewW);
  const y = 392 - h.z + Math.sin(time * 4 + h.x) * 4;
  if (x < -40 || x > viewW + 40) return;
  ctx.save();
  ctx.fillStyle = 'rgba(110, 255, 61, 0.22)';
  ctx.beginPath();
  ctx.arc(x, y, 25, 0, Math.PI * 2);
  ctx.fill();
  poly(ctx, [[x - 9, y - 14], [x + 9, y - 14], [x + 9, y + 14], [x - 9, y + 14]], '#10261a');
  poly(ctx, [[x - 6, y - 9], [x + 6, y - 9], [x + 6, y + 11], [x - 6, y + 11]], '#6eff3d');
  poly(ctx, [[x - 4, y - 18], [x + 4, y - 18], [x + 4, y - 14], [x - 4, y - 14]], '#ffffff');
  ctx.restore();
}

function drawAnchors(ctx: CanvasRenderingContext2D, c: RoadChallenge, camX: number, viewW: number, time: number): void {
  const t = time;
  const mid = camX + viewW / 2;
  for (const [i, { x: ax, z }] of chasmAnchors(c, time).entries()) {
    if (Math.abs(ax - mid) > viewW / 2 + 220) continue;
    ctx.beginPath();
    for (let n = 0; n <= 24; n++) {
      const a = anchorAt(c, i, (n / 24) * 7);
      const px = roadToScreen(a.x, 392, camX, viewW);
      if (n) ctx.lineTo(px, 392 - a.z);
      else ctx.moveTo(px, 392 - a.z);
    }
    ctx.strokeStyle = 'rgba(255, 230, 0, 0.22)';
    ctx.lineWidth = 2;
    ctx.stroke();
    const x = roadToScreen(ax, 392, camX, viewW);
    const y = 392 - z;
    for (const s of [-1, 1]) {
      ctx.fillStyle = 'rgba(200, 215, 240, 0.22)';
      ctx.beginPath();
      ctx.ellipse(x + s * 30, y - 20, 17, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      line(ctx, [[x + s * 10, y - 12], [x + s * 30, y - 19]], '#4c5668', 4);
    }
    const body = ctx.createLinearGradient(0, y - 24, 0, y - 4);
    body.addColorStop(0, '#8390a8');
    body.addColorStop(1, '#262d3b');
    poly(ctx, [[x - 15, y - 21], [x + 15, y - 21], [x + 20, y - 11], [x + 10, y - 4], [x - 10, y - 4], [x - 20, y - 11]], body);
    ctx.fillStyle = Math.sin(t * 6) > 0 ? '#ffe600' : '#7a6a1c';
    ctx.fillRect(x - 3, y - 17, 6, 4);
    ctx.beginPath();
    ctx.arc(x, y + 4, 8, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffe600';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
}

const GATE_HEX: Pt[] = [[1, 0.5], [0.75, 1], [0.25, 1], [0, 0.5], [0.25, 0], [0.75, 0]];
export const GATE_HALF = 64; // half its length along the road
const GATE_TALL = 300;
const GATE_ACROSS: Pt = [150, 216]; // its foot crosses the road, from the far side to the near one
const GATE_FLOOR = 396;
const INNER = 0.87; // inner edge of the double frame

// u runs across the road, v upwards, x along the road
function gatePoint(x: number, camX: number, u: number, v: number, size: number, onRoad: boolean): Pt {
  const a = (u - 0.5) * size;
  const near = 1 + a * 0.16;
  return [x - camX + a * GATE_ACROSS[0], GATE_FLOOR + (onRoad ? 0 : 34) + a * GATE_ACROSS[1] - v * size * GATE_TALL * near];
}

function traceHex(ctx: CanvasRenderingContext2D, at: (u: number, v: number) => Pt, k = 1, reverse = false): void {
  const pts = GATE_HEX.map(([u, v]) => at(0.5 + (u - 0.5) * k, 0.5 + (v - 0.5) * k));
  (reverse ? pts.reverse() : pts).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

export function traceRoadPortal(ctx: CanvasRenderingContext2D, x: number, camX: number, size: number, onRoad: boolean, half = GATE_HALF): void {
  const mouth = (rx: number) => GATE_HEX.map(([u, v]) => gatePoint(rx, camX, u, v, size, onRoad));
  const a = mouth(x - half);
  const b = mouth(x + half);
  ctx.beginPath();
  const parts: Pt[][] = [a, b, ...a.map((p, i): Pt[] => [p, a[(i + 1) % 6], b[(i + 1) % 6], b[i]])];
  for (const part of parts) {
    let area = 0;
    part.forEach(([px, py], i) => {
      const [qx, qy] = part[(i + 1) % part.length];
      area += px * qy - qx * py;
    });
    (area < 0 ? [...part].reverse() : part).forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.closePath();
  }
}

function neonStroke(ctx: CanvasRenderingContext2D, color: string, width: number): void {
  const alpha = ctx.globalAlpha;
  for (const [w, a, c] of [[4.5, 0.18, color], [1, 1, color], [0.35, 0.95, '#ffffff']] as const) {
    ctx.globalAlpha = alpha * a;
    ctx.strokeStyle = c;
    ctx.lineWidth = width * w;
    ctx.stroke();
  }
  ctx.globalAlpha = alpha;
}

const portalColors = (p: Portal): [string, string] => (p.to === 'earth' ? ['#ffd9a0', '#ff8a2b'] : ['#b8f6ff', '#22c8ff']);

export function drawRoadPortal(ctx: CanvasRenderingContext2D, p: Portal, camX: number, viewW: number, time: number, onRoad: boolean, inside: () => void): void {
  if (p.open <= 0.01) return;
  const e = 1 - Math.pow(1 - p.open, 3);
  const [hot, rim] = portalColors(p);
  const at = (rx: number, u: number, v: number): Pt => gatePoint(rx, camX, u, v, e, onRoad);
  const near = p.x - GATE_HALF;
  const far = p.x + GATE_HALF;
  ctx.save();
  ctx.lineJoin = 'round';

  const [left] = at(p.x - 230, 0.5, 0);
  const [right] = at(p.x + 230, 0.5, 0);
  const spill = ctx.createLinearGradient(left, 0, right, 0);
  spill.addColorStop(0, 'rgba(0, 0, 0, 0)');
  spill.addColorStop(0.5, rim);
  spill.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.globalAlpha = onRoad ? 0.4 * e : 0;
  poly(ctx, [at(p.x - 230, 0.14, 0), at(p.x + 230, 0.14, 0), at(p.x + 230, 0.86, 0), at(p.x - 230, 0.86, 0)], spill);
  ctx.globalAlpha = 1;

  ctx.save();
  traceRoadPortal(ctx, p.x, camX, e, onRoad);
  ctx.clip();
  inside();
  ctx.globalAlpha = 0.14;
  ctx.fillStyle = rim;
  ctx.fillRect(0, 0, viewW, 540);
  ctx.restore();

  for (let i = 0; i < 6; i++) {
    if (i === 4 && onRoad) continue;
    const [u0, v0] = GATE_HEX[i];
    const [u1, v1] = GATE_HEX[(i + 1) % 6];
    ctx.beginPath();
    for (let row = 0; row < 2; row++) {
      for (let col = -2; col <= 2; col++) {
        const cx = col * 35 + (row % 2 ? 17.5 : 0);
        if (Math.abs(cx) > GATE_HALF - 14) continue;
        for (let k = 0; k < 6; k++) {
          const a = Math.PI / 6 + (k * Math.PI) / 3;
          const t = (row + 0.5) / 2 + Math.sin(a) * 0.27;
          const [x, y] = at(p.x + cx + Math.cos(a) * 18.5, u0 + (u1 - u0) * t, v0 + (v1 - v0) * t);
          if (k) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        }
        ctx.closePath();
      }
    }
    const pulse = 0.5 + 0.5 * Math.sin(time * 3 - i);
    ctx.globalAlpha = 0.05 + 0.08 * pulse;
    ctx.fillStyle = rim;
    ctx.fill();
    ctx.globalAlpha = 0.28 + 0.3 * pulse;
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  ctx.globalAlpha = 0.6;
  ctx.beginPath();
  traceHex(ctx, (u, v) => at(far, u, v));
  neonStroke(ctx, rim, 2.4);
  for (const [u, v] of GATE_HEX) {
    ctx.beginPath();
    ctx.moveTo(...at(near, u, v));
    ctx.lineTo(...at(far, u, v));
    neonStroke(ctx, rim, 1.8);
  }
  ctx.globalAlpha = 1;

  drawMesh(ctx, (u, v) => at(near, u, v), rim, time);
  drawGateFrame(ctx, (u, v) => at(near, u, v), rim, hot);
  ctx.fillStyle = '#ffffff';
  for (let n = 0; n < 12; n++) {
    const s = (n / 2 + time * 0.8) % 6;
    const i = Math.floor(s);
    const [u0, v0] = GATE_HEX[i];
    const [u1, v1] = GATE_HEX[(i + 1) % 6];
    const [x, y] = at(near, u0 + (u1 - u0) * (s - i), v0 + (v1 - v0) * (s - i));
    ctx.beginPath();
    ctx.arc(x, y, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Honeycomb stretched over the mouth
function drawMesh(ctx: CanvasRenderingContext2D, at: (u: number, v: number) => Pt, rim: string, time: number): void {
  const cell = 0.075;
  ctx.save();
  ctx.beginPath();
  traceHex(ctx, at, INNER);
  ctx.clip();
  for (const lit of [false, true]) {
    ctx.beginPath();
    for (let col = -4; col <= 4; col++) {
      for (let row = -4; row <= 4; row++) {
        const glow = Math.sin(col * 12.9 + row * 78.2 + Math.floor(time * 1.4 + col * 0.37) * 3.1) > 0.72;
        if (glow !== lit) continue;
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3;
          const [x, y] = at(0.5 + (col * 1.5 + Math.cos(a) * 0.95) * cell, 0.5 + ((row + (col & 1 ? 0.5 : 0)) * 1.732 + Math.sin(a) * 0.95) * cell * 1.155);
          if (k) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        }
        ctx.closePath();
      }
    }
    if (lit) {
      ctx.globalAlpha = 0.24;
      ctx.fillStyle = rim;
      ctx.fill();
    }
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }
  ctx.restore();
}

// Thin outer line, lit band, thick inner line
function drawGateFrame(ctx: CanvasRenderingContext2D, at: (u: number, v: number) => Pt, rim: string, hot: string): void {
  ctx.globalAlpha = 1;
  ctx.beginPath();
  traceHex(ctx, at);
  traceHex(ctx, at, INNER, true);
  ctx.fillStyle = '#0b0e1a';
  ctx.fill();
  ctx.globalAlpha = 0.42;
  ctx.fillStyle = rim;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.beginPath();
  traceHex(ctx, at);
  neonStroke(ctx, rim, 3.4);
  ctx.beginPath();
  traceHex(ctx, at, INNER);
  neonStroke(ctx, rim, 6.5);
  ctx.strokeStyle = hot;
  ctx.lineWidth = 3.4;
  ctx.stroke();
}

// The near side of the frame passes in front of whoever goes through
export function drawRoadPortalFront(ctx: CanvasRenderingContext2D, p: Portal, camX: number, onRoad: boolean): void {
  if (p.open <= 0.01) return;
  const e = 1 - Math.pow(1 - p.open, 3);
  const [hot, rim] = portalColors(p);
  const at = (rx: number, u: number, v: number): Pt => gatePoint(rx, camX, u, v, e, onRoad);
  const near = p.x - GATE_HALF;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(...at(p.x + GATE_HALF, 0.75, 0));
  ctx.lineTo(...at(p.x + GATE_HALF, 1, 0.5));
  ctx.lineTo(...at(p.x + GATE_HALF, 0.75, 1));
  neonStroke(ctx, rim, 2.4);
  ctx.beginPath();
  ctx.moveTo(...at(near, 1, 0.5));
  ctx.lineTo(...at(p.x + GATE_HALF, 1, 0.5));
  neonStroke(ctx, rim, 2.4);
  ctx.beginPath();
  ctx.rect(at(near, 0.76, 0)[0], -400, 400, 1400);
  ctx.clip();
  drawGateFrame(ctx, (u, v) => at(near, u, v), rim, hot);
  ctx.restore();
}

export function drawGatePosts(
  ctx: CanvasRenderingContext2D,
  challenges: RoadChallenge[],
  camX: number,
  viewW: number
): void {
  ctx.save();
  for (const c of challenges) {
    if (c.kind !== 'keyGate' || !visible(c, camX, viewW)) continue;
    const [x, y] = wallPoint(c.x, camX, viewW, 1, 0);
    ctx.fillStyle = '#0c1430';
    ctx.strokeStyle = c.cleared ? '#6eff3d' : '#ff3b3b';
    ctx.lineWidth = 2;
    ctx.fillRect(x - 6, -4, 12, y + 4);
    ctx.strokeRect(x - 6, -4, 12, y + 4);
  }
  ctx.restore();
}

export function drawDestination(
  ctx: CanvasRenderingContext2D,
  stage: StageConfig,
  camX: number,
  viewW: number,
  time: number
): void {
  const fx = finishLineX(stage);
  if (Math.abs(fx - camX - viewW / 2) > viewW * 0.95) return;
  const P = (rx: number, y: number, z = 0): Pt => [roadToScreen(rx, y, camX, viewW), y - z * roadScale(y)];
  ctx.save();
  const plate = ctx.createLinearGradient(0, ROAD_TOP, 0, ROAD_BOTTOM);
  plate.addColorStop(0, '#1d2b49');
  plate.addColorStop(1, '#0b1224');
  poly(ctx, [P(fx, ROAD_TOP), P(fx + 1900, ROAD_TOP), P(fx + 1900, ROAD_BOTTOM), P(fx, ROAD_BOTTOM)], plate);
  for (let i = 0; i < 6; i++) {
    ctx.globalAlpha = 0.25 + 0.6 * Math.max(0, Math.sin(time * 4 - i));
    line(ctx, [P(fx + 30 + i * 70, ROAD_TOP + 10), P(fx + 80 + i * 70, 396), P(fx + 30 + i * 70, ROAD_BOTTOM - 10)], stage.secondaryColor, 5);
  }
  ctx.globalAlpha = 1;
  const [tx, ty] = P(fx + 210, ROAD_TOP);
  const sweep = Math.sin(time * 0.9) * 0.5;
  const beam = ctx.createLinearGradient(tx, ty - 250, tx + Math.sin(sweep) * 500, ty - 250 - 380);
  beam.addColorStop(0, stage.secondaryColor);
  beam.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.globalAlpha = 0.4;
  poly(ctx, [[tx - 6, ty - 236], [tx + 6, ty - 236], [tx + Math.sin(sweep + 0.12) * 560, ty - 236 - Math.cos(sweep + 0.12) * 420], [tx + Math.sin(sweep - 0.12) * 560, ty - 236 - Math.cos(sweep - 0.12) * 420]], beam);
  ctx.globalAlpha = 1;
  const wall = ctx.createLinearGradient(tx - 60, 0, tx + 60, 0);
  wall.addColorStop(0, '#0b1120');
  wall.addColorStop(0.4, '#33425f');
  wall.addColorStop(1, '#070b14');
  poly(ctx, [[tx - 64, ty], [tx - 30, ty - 170], [tx - 22, ty - 236], [tx + 22, ty - 236], [tx + 30, ty - 170], [tx + 64, ty]], wall);
  for (const [y, w] of [[40, 56], [90, 46], [140, 36], [190, 27]]) line(ctx, [[tx - w, ty - y], [tx + w, ty - y]], stage.primaryColor, 3);
  line(ctx, [[tx - 64, ty], [tx - 30, ty - 170], [tx - 22, ty - 236], [tx + 22, ty - 236], [tx + 30, ty - 170], [tx + 64, ty]], stage.primaryColor, 2);
  for (const [y, h] of [[ROAD_TOP, 190], [ROAD_BOTTOM, 190]]) {
    const [ax, ay] = P(fx, y);
    const [, by] = P(fx, y, h);
    ctx.fillStyle = '#141d33';
    ctx.fillRect(ax - 9, by, 18, ay - by);
    ctx.strokeStyle = stage.primaryColor;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(ax - 9, by, 18, ay - by);
  }
  line(ctx, [P(fx, ROAD_TOP, 190), P(fx, ROAD_BOTTOM, 190)], stage.primaryColor, 7);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 20px NeonStand, sans-serif';
  ctx.textAlign = 'center';
  const name = stage.destination ?? '';
  const wide = ctx.measureText(name).width + 24;
  ctx.fillStyle = 'rgba(5, 8, 18, 0.9)';
  ctx.fillRect(tx - wide / 2, ty - 122, wide, 32);
  ctx.strokeStyle = stage.secondaryColor;
  ctx.lineWidth = 2;
  ctx.strokeRect(tx - wide / 2, ty - 122, wide, 32);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(name, tx, ty - 99);
  ctx.restore();
}
