export interface QualityLevel {
  scale: number; // canvas pixels per game unit
  glow: 1 | 2 | 3; // strokes per neon line
  crt: boolean;
}

export const LEVELS: QualityLevel[] = [
  { scale: 0.75, glow: 1, crt: false },
  { scale: 1, glow: 1, crt: false },
  { scale: 1.5, glow: 2, crt: false },
  { scale: 2, glow: 3, crt: true },
];
export type GraphicsChoice = 'AUTO' | 'LOW' | 'MEDIUM' | 'HIGH';
export type SpeedChoice = 'SLOW' | 'NORMAL' | 'FAST';
export const GRAPHICS: GraphicsChoice[] = ['AUTO', 'LOW', 'MEDIUM', 'HIGH'];
export const SPEEDS: SpeedChoice[] = ['SLOW', 'NORMAL', 'FAST'];
const SPEED_FACTOR: Record<SpeedChoice, number> = { SLOW: 0.68, NORMAL: 0.82, FAST: 1 };

const handheld =
  /iPhone|iPod|iPad|Android/i.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ||
  (navigator.maxTouchPoints > 0 && window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(any-pointer: fine)').matches);
export const isHandheld = (): boolean => handheld;

const STORE = 'last_stand_settings_v1';

class Quality {
  public level = isHandheld() ? 1 : 3;
  public graphics: GraphicsChoice = 'AUTO';
  public speed: SpeedChoice = 'NORMAL';
  public onChange?: () => void;
  private total = 0;
  private frames = 0;
  private slowWindows = 0;
  private before = 0;
  private settled = false;

  constructor() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? '{}') as { graphics?: GraphicsChoice; speed?: SpeedChoice };
      if (saved.speed && SPEEDS.includes(saved.speed)) this.speed = saved.speed;
      if (saved.graphics && GRAPHICS.includes(saved.graphics)) this.graphics = saved.graphics;
    } catch {
    }
    this.applyChoice();
  }

  public get current(): QualityLevel {
    return LEVELS[this.level];
  }

  public get speedFactor(): number {
    return SPEED_FACTOR[this.speed];
  }

  public cycleGraphics(): void {
    this.graphics = GRAPHICS[(GRAPHICS.indexOf(this.graphics) + 1) % GRAPHICS.length];
    this.applyChoice();
    this.save();
  }

  public cycleSpeed(): void {
    this.speed = SPEEDS[(SPEEDS.indexOf(this.speed) + 1) % SPEEDS.length];
    this.save();
  }

  private applyChoice(): void {
    this.level = { AUTO: isHandheld() ? 1 : 3, LOW: 0, MEDIUM: 2, HIGH: 3 }[this.graphics];
    this.slowWindows = 0;
    this.before = 0;
    this.settled = false;
    this.onChange?.();
  }

  private save(): void {
    try {
      localStorage.setItem(STORE, JSON.stringify({ graphics: this.graphics, speed: this.speed }));
    } catch {
    }
  }

  public frame(ms: number): void {
    if (this.graphics !== 'AUTO' || this.settled || ms > 250) return;
    this.total += ms;
    this.frames++;
    if (this.total < 1200) return;
    const average = this.total / this.frames;
    this.total = 0;
    this.frames = 0;
    this.slowWindows = average > 18.4 ? this.slowWindows + 1 : 0;
    if (this.slowWindows < 2) return;
    this.slowWindows = 0;
    if (this.before && average > this.before * 0.92) {
      this.settled = true;
      this.level++;
      this.onChange?.();
      return;
    }
    if (this.level === 0) {
      this.settled = true;
      return;
    }
    this.before = average;
    this.level--;
    this.onChange?.();
  }
}

export const quality = new Quality();
