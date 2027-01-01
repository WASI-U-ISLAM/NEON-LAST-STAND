import { Portal, RoadChallenge } from './road';
import { SkyBlock } from './skyway';
import { Realm } from './types';

export interface ScoreEntry {
  name: string;
  score: number;
  sector: number;
}

// Where in the sector the game was saved
export interface SavedSpot {
  x: number; // road space
  y: number;
  hp: number;
  keys: number;
  realm: Realm;
  wave: number;
  ambush: number;
  next: number;
  time: number;
  hurt: boolean;
  challenges: RoadChallenge[];
  portals: Portal[];
  patrols: number[];
  blocks: SkyBlock[];
}

export interface RunSave {
  id: number;
  name: string;
  fighter: number;
  options: number[];
  stage: number;
  difficulty: number;
  stats: Record<string, number>;
  spot: SavedSpot | null;
}

export interface SaveData {
  highScore: number;
  bestStage: number;
  totalDefeated: number;
  scores: ScoreEntry[];
  saves: RunSave[]; // newest first, one per player name
  name: string;
  fighter: number;
  options: number[];
}

const STORE = 'neon_last_stand_save_v1';
export const TOP_SCORES = 5;
export const MAX_SAVES = 3;

const num = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

const same = (a: string, b: string): boolean => a.trim().toUpperCase() === b.trim().toUpperCase();
const allNumbers = (list: unknown, keys: string[]): boolean =>
  Array.isArray(list) && list.every((o) => o && keys.every((k) => Number.isFinite((o as Record<string, unknown>)[k])));

function readSpot(raw: SavedSpot | null | undefined): SavedSpot | null {
  if (!raw || typeof raw !== 'object') return null;
  const fine =
    [raw.x, raw.y, raw.hp, raw.keys, raw.wave, raw.ambush, raw.next, raw.time].every(Number.isFinite) &&
    allNumbers(raw.challenges, ['x', 'half']) &&
    allNumbers(raw.portals, ['x']) &&
    allNumbers(raw.blocks, ['x', 'half', 'top', 'bottom']) &&
    Array.isArray(raw.patrols) &&
    raw.patrols.every(Number.isFinite);
  return fine ? { ...raw, realm: raw.realm === 'earth' ? 'earth' : 'grid', hurt: !!raw.hurt } : null;
}

const readOptions = (raw: unknown): number[] => [0, 1, 2, 3, 4, 5].map((i) => Math.max(0, Math.round(num(Array.isArray(raw) ? raw[i] : 0))));
const readFighter = (raw: unknown): number => Math.max(0, Math.min(2, Math.round(num(raw))));

function readRun(run: Partial<RunSave> | null): RunSave[] {
  if (!run || typeof run.stats !== 'object' || !run.stats || typeof run.name !== 'string') return [];
  if (!Number.isInteger(run.stage) || (run.stage as number) < 0 || (run.stage as number) > 4) return [];
  return [
    {
      id: num(run.id),
      name: run.name.slice(0, 12),
      fighter: readFighter(run.fighter),
      options: readOptions(run.options),
      stage: run.stage as number,
      difficulty: Math.max(0, Math.min(2, Math.round(num(run.difficulty, 1)))),
      stats: Object.fromEntries(Object.entries(run.stats).filter(([, v]) => Number.isFinite(v))),
      spot: readSpot(run.spot),
    },
  ];
}

// Every player keeps one line: the best score under that name
function bestOfEach(list: ScoreEntry[]): ScoreEntry[] {
  const sorted = [...list].sort((a, b) => b.score - a.score);
  return sorted.filter((s, i) => sorted.findIndex((o) => same(o.name, s.name)) === i).slice(0, TOP_SCORES);
}

export function loadSave(): SaveData {
  let raw: Partial<SaveData> = {};
  try {
    raw = (JSON.parse(localStorage.getItem(STORE) ?? '{}') ?? {}) as Partial<SaveData>;
  } catch {
  }
  return {
    highScore: num(raw.highScore),
    bestStage: num(raw.bestStage, 1),
    totalDefeated: num(raw.totalDefeated),
    scores: bestOfEach(
      (Array.isArray(raw.scores) ? raw.scores : [])
        .filter((s) => s && num(s.score) > 0)
        .map((s) => ({ name: String(s.name ?? '').slice(0, 12), score: num(s.score), sector: num(s.sector, 1) }))
    ),
    saves: (Array.isArray(raw.saves) ? raw.saves : []).flatMap(readRun).slice(0, MAX_SAVES),
    name: typeof raw.name === 'string' ? raw.name.slice(0, 12) : '',
    fighter: readFighter(raw.fighter),
    options: readOptions(raw.options),
  };
}

export function writeSave(data: SaveData): boolean {
  try {
    localStorage.setItem(STORE, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function keepRun(data: SaveData, run: RunSave): boolean {
  data.saves = [run, ...data.saves.filter((s) => !same(s.name, run.name))].slice(0, MAX_SAVES);
  return writeSave(data);
}

export function addScore(data: SaveData, entry: ScoreEntry): void {
  if (entry.score <= 0) return;
  data.highScore = Math.max(data.highScore, entry.score);
  data.scores = bestOfEach([...data.scores, entry]);
}
