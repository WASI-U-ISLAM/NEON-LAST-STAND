export interface ScoreEntry {
  id: number; // one per campaign, so a run improves its own line
  name: string;
  score: number;
  sector: number;
}

export interface RunSave {
  id: number;
  stage: number;
  difficulty: number;
  stats: Record<string, number>;
}

export interface SaveData {
  highScore: number;
  bestStage: number;
  totalDefeated: number;
  scores: ScoreEntry[];
  run: RunSave | null;
  name: string;
  fighter: number;
  options: number[];
}

const STORE = 'neon_last_stand_save_v1';
export const TOP_SCORES = 5;

const num = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

export function loadSave(): SaveData {
  let raw: Partial<SaveData> = {};
  try {
    raw = (JSON.parse(localStorage.getItem(STORE) ?? '{}') ?? {}) as Partial<SaveData>;
  } catch {
  }
  const run = raw.run;
  return {
    highScore: num(raw.highScore),
    bestStage: num(raw.bestStage, 1),
    totalDefeated: num(raw.totalDefeated),
    scores: (Array.isArray(raw.scores) ? raw.scores : [])
      .filter((s) => s && num(s.score) > 0)
      .map((s) => ({ id: num(s.id), name: String(s.name ?? '').slice(0, 12), score: num(s.score), sector: num(s.sector, 1) }))
      .slice(0, TOP_SCORES),
    run:
      run && typeof run.stats === 'object' && run.stats && Number.isInteger(run.stage) && run.stage >= 0 && run.stage < 5
        ? {
            id: num(run.id),
            stage: run.stage,
            difficulty: Math.max(0, Math.min(2, Math.round(num(run.difficulty, 1)))),
            stats: Object.fromEntries(Object.entries(run.stats).filter(([, v]) => Number.isFinite(v))),
          }
        : null,
    name: typeof raw.name === 'string' ? raw.name.slice(0, 12) : '',
    fighter: Math.max(0, Math.min(2, Math.round(num(raw.fighter)))),
    options: [0, 1, 2, 3, 4, 5].map((i) => Math.max(0, Math.round(num(raw.options?.[i])))),
  };
}

export function writeSave(data: SaveData): void {
  try {
    localStorage.setItem(STORE, JSON.stringify(data));
  } catch {
  }
}

export function addScore(data: SaveData, entry: ScoreEntry): void {
  if (entry.score <= 0) return;
  data.highScore = Math.max(data.highScore, entry.score);
  const old = data.scores.find((s) => s.id === entry.id);
  const best = old && old.score > entry.score ? old : entry;
  data.scores = [...data.scores.filter((s) => s.id !== entry.id), best].sort((a, b) => b.score - a.score).slice(0, TOP_SCORES);
}
