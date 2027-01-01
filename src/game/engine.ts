import { soundEngine } from '../audio/soundEngine';
import { addScore, keepRun, loadSave, RunSave, SaveData, SavedSpot, writeSave } from './save';
import { drawSpecial, SPECIAL_LABEL, SPECIAL_TIME } from './specials';
import { InputManager } from './input';
import { PovFight } from './pov';
import {
  Anchor,
  AUTO_STEP,
  blockByLedge,
  drawApronGaps,
  GATE_HALF,
  buildPortals,
  buildRoadChallenges,
  chasmAnchors,
  AMBUSH_TRAVEL,
  barrierHeight,
  buildPatrols,
  drawBlock,
  drawDestination,
  drawFuelCell,
  drawGatePosts,
  drawRoadPortal,
  drawRoadPortalFront,
  traceRoadPortal,
  drawRoadChallenges,
  drawRoadLabel,
  finishLineX,
  gapAt,
  groundHeight,
  isRoadEnd,
  LANES,
  Portal,
  RoadChallenge,
  skywayFuel,
  skywayMines,
  skywayWalls,
  roadToScreen,
  screenToRoad,
} from './road';
import {
  drawClosing,
  drawEnemy,
  drawImpact,
  drawParked,
  drawPickup,
  drawPlayer,
  drawProjectile,
  drawStageBackground,
  playerLook,
  drawRibbon,
  drawTrail,
  TRAIL_TIME,
  TrailPoint,
  drawRope,
  LANDING_TIME,
  RIDE_SCALE,
  BODY_SCALE,
  ROPE_GRIP,
  spriteOptions,
} from './sprites';
import { VARIANTS } from './characters';
import { blockSpan, buildSkyBlocks, drawSkyBlock, POV_FLIGHT, SkyBlock } from './skyway';
import { Controls } from './controls';
import { quality } from './quality';
import { drawSkyAbove, prepareScenery, touchScenery } from './scenery';
import { BIKE_NAMES, CAR_NAMES, JET_NAMES, TURRET_MOUNT } from './vehicles';
import { GAME_TITLE } from './title';
import { FIGHTERS, SHOP_ITEMS, STAGES } from './stages';
import {
  Enemy,
  EnemyKind,
  FighterProfile,
  FloatingText,
  GameScreen,
  Particle,
  Pickup,
  PickupKind,
  Player,
  Projectile,
  Realm,
  StageConfig,
  StageMode,
} from './types';

const H = 540;
const Y_MIN = 278; // fighters use the full width of the road
const Y_MAX = 514;
const MAX_AMMO = 6;
const MAX_DISCS = 2;
const FOE_DAMAGE = 1.5;
const CHAIN_TIME = 3.5; // seconds to keep a kill chain going
const CLOSING = 0.8;
const THUMB_LIFT = 90; // touch: the scene sits above the thumbs
const RUN_STATS = ['maxHp', 'lives', 'score', 'bits', 'xp', 'nextXp', 'level', 'strBonus', 'defBonus', 'spdBonus', 'gp'] as const;
const MEGA_JUMP_COST = 20;
const EVADE_SKILL: Partial<Record<EnemyKind, number>> = {
  byte_punk: 0.3,
  roller_bot: 0.36,
  shield_prog: 0.16,
  cyber_ninja: 0.58,
  drone: 0.35,
  sky_jet: 0.42,
  boss_rex: 0.48,
  boss_katana: 0.54,
  boss_kain: 0.6,
  boss_carrier: 0.45,
};
const ON_FOOT_DAMAGE = 2.2; // facing rival vehicles without your own hurts
const ROPE_REACH = 570;
const ROPE_LENGTH = 180;
const ROPE_ARC = 0.95; // how far a swing carries, radians from straight down
const ROPE_HOLD = 7; // half swings before the grip gives out
const POV_ENTER = 1.9;
const POV_LEAVE = 1.3;
const WIN_TIME = 5;
const DISMOUNT = 0.85;
const BOSS_TALK: Record<number, [string, string]> = {
  1: ['These streets already have an owner.', 'Not after tonight.'],
  3: ['Every signal ends in my furnace.', 'Then I will put out the fire.'],
  5: ['You climbed a long way just to fall.', 'I brought my own wings.'],
};

interface Flight {
  challenge: RoadChallenge;
  taken: Set<number>; // fuel cells collected
}
const ON_SCREEN = [4, 5, 6];
const ATTACKERS = [2, 2, 3];
const ROUNDS = [2, 2, 3]; // how many groups come in one fight
const FIST = 0.46; // share of the full strength a punch or kick lands with
const ZOOM = 1.3;

interface Swing {
  challenge: RoadChallenge;
  anchor: number;
  t: number; // counted in half swings
  fromAngle: number;
  fromLength: number;
  queued: boolean; // rope to the next winch already requested
}
const SKY_Y_MIN = 76;
const SKY_Y_MAX = 468;
const GRID_COLORS = ['#00f5ff', '#ff2bd6', '#6eff3d', '#ff9500', '#ffe600', '#ffffff'];
const DISC_STYLES = ['TRIANGLE', 'ROUND', 'RECTANGLE'];
const GARAGE: { label: string; opt: number; names: readonly string[]; h: number }[] = [
  { label: 'NAME', opt: -1, names: [], h: 34 },
  { label: 'LIGHT COLOR', opt: 0, names: GRID_COLORS, h: 34 },
  { label: 'CHARACTER', opt: 1, names: VARIANTS.map((v) => v.name), h: 104 },
  { label: 'BIKE', opt: 3, names: BIKE_NAMES, h: 78 },
  { label: 'CAR', opt: 4, names: CAR_NAMES, h: 70 },
  { label: 'JET', opt: 5, names: JET_NAMES, h: 58 },
  { label: 'DISC', opt: 2, names: DISC_STYLES, h: 36 },
];

interface ClickRect {
  x: number;
  y: number;
  w: number;
  h: number;
  action: () => void;
}

export class LastStandGame {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private input: InputManager;
  private controls: Controls;
  private inset = { left: 0, right: 0 };
  private fullscreenOnRelease = false;
  private warmUp = false;
  private renderScale = 2;
  private viewW = 1280;
  private ribbons: { x: number; y: number }[][] = [[], []];
  private trails: TrailPoint[][] = [[], []];
  private trailTold = false;
  private trailOn = [false, false];
  private round = 0;
  private showRanks = false;
  private rings: { x: number; y: number; t: number; color: string; size: number }[] = [];
  private povFrom: number[] = [0, 0];
  private page = { left: 0, top: 0, unit: 1 };

  private screen: GameScreen = 'title';
  private twoPlayer = false;
  private titleOption = 0;
  private difficulty = 1;
  private difficultyOption = 1;
  private customizeRow = 0;
  private nameEditing = false;
  private playerNames: [string, string] = ['', ''];
  private customizeOptions = [0, 0, 0, 0, 0, 0];
  private charIndices: [number, number] = [0, 1];
  private charReady: [boolean, boolean] = [false, false];
  private shopIndex = 0;
  private pauseIndex = 0;
  private gameOverIndex = 0;

  private stageIndex = 0;
  private waveIndex = 0;
  private waveSpawned = false;
  private waveCleared = false;
  private skyBlocks: SkyBlock[] = [];
  private patrols: number[] = [];
  private patrolLeft = 0;
  private raceEnemyTimer = 0;
  private raceEnemyCount = 0;
  private camX = 0;
  private goArrowTimer = 0;
  private stageIntroTimer = 0;
  private roadChallenges: RoadChallenge[] = [];
  private roadChallengeIndex = 0;
  private prevRoadX: [number, number] = [0, 0];
  private lastSafeRoadX: [number, number] = [0, 0];
  private swings: [Swing | null, Swing | null] = [null, null];
  private closing: { p: Player; x: number; y: number; t: number }[] = [];
  private raceFinishTimer = 0;
  private shopLockTimer = 0;
  private roadKeyGuardIndex = -1;
  private doorGuardActive = false;
  private doorOpening = false;
  private doorOpenProgress = 0;
  private jumpsUsed: [number, number] = [0, 0];
  private spaceFlipWindow: [number, number] = [0, 0];
  private pov: PovFight | null = null;
  private povPrompt: { kills: number; wave: boolean } | null = null;
  private povWave = false;
  private ambushIndex = 0;
  private realm: Realm = 'grid';
  private portals: Portal[] = [];
  private warp: { t: number; x: number; from: Realm } | null = null;
  private flights: [Flight | null, Flight | null] = [null, null];
  private outOfFuel = [false, false];
  private reserve: Enemy[] = [];
  private reserveTimer = 0;
  private queueTimer = 0;
  private holdTimer = 0;
  private impacts: { x: number; y: number; t: number; color: string; big: boolean }[] = [];
  private zoomed = false;
  private view = { x: 0, y: 0, z: 1 };
  private worldTime = 0;
  private cineT = 0;
  private cineBoss = false;
  private cam = { x: 0, y: 0, z: 1 };
  private parked: { p: Player; x: number; y: number; t: number }[] = [];
  private povShift: { t: number; dir: 1 | -1 } | null = null;
  private camY = 0;
  private savedMark = '';
  private saveNote = { text: '', until: 0 };
  private quitAsked = false;
  private mouseScreen = { x: 0, y: 0, active: false };
  private challengeHintTimer = 0;
  private encounterHeroLine = '';
  private encounterVillainLine = '';

  private players: Player[] = [];
  private enemies: Enemy[] = [];
  private projectiles: Projectile[] = [];
  private pickups: Pickup[] = [];
  private particles: Particle[] = [];
  private floaters: FloatingText[] = [];

  private nextEntityId = 1;
  private time = 0;
  private hitStop = 0;
  private shakeTimer = 0;
  private shakeStrength = 0;
  private bossBannerText = '';
  private bossBannerTimer = 0;
  private bannerIsHint = false;

  private crtEnabled = true;
  private saved: SaveData = loadSave();
  private runId = 0;
  private oldBest = 0;
  private beaten = false;
  private menuFrom: GameScreen = 'playing';
  private chain = { n: 0, t: 0 };
  private waveHurt = false;
  private stageHurt = false;
  private stageTime = 0;
  private saveTimer = 0;
  private bonuses: [string, number][] = [];
  private sessionDefeated = 0;

  private clickZones: ClickRect[] = [];
  private mouseLightQueued = false;
  private mouseHeavyQueued = false;
  private mouseSpecialQueued = false;
  private mouseHeld = false;
  private mouseClick: { x: number; y: number } | null = null;
  private lastTs = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Canvas 2D context unavailable');
    this.ctx = context;
    this.updateViewportSize();
    window.addEventListener('resize', () => this.updateViewportSize());
    document.addEventListener('fullscreenchange', () => this.updateViewportSize());
    window.addEventListener('orientationchange', () => [100, 400, 900].forEach((ms) => window.setTimeout(() => this.updateViewportSize(), ms)));
    window.visualViewport?.addEventListener('resize', () => this.updateViewportSize());
    window.addEventListener('pointerup', () => {
      if (!this.fullscreenOnRelease) return;
      this.fullscreenOnRelease = false;
      this.switchFullscreen();
    });
    for (const type of ['touchend', 'pointerup', 'click']) window.addEventListener(type, () => soundEngine.unlock(), true);
    window.addEventListener('beforeunload', (e) => {
      if (this.screen === 'playing' || this.screen === 'encounter' || this.screen === 'stage_intro') {
        e.preventDefault();
        e.returnValue = '';
      }
    });

    this.input = new InputManager();
    this.controls = new Controls(this.input);
    this.controls.onPause = () => this.pauseGame();
    this.playerNames[0] = this.saved.name;
    this.charIndices[0] = this.saved.fighter;
    this.customizeOptions = this.validOptions(this.saved.options);
    this.difficulty = this.difficultyOption = this.saved.saves[0]?.difficulty ?? 1;
    quality.onChange = () => this.updateViewportSize();
    document.addEventListener('visibilitychange', () => {
      soundEngine.setHidden(document.hidden);
      if (document.hidden) {
        if (['playing', 'encounter', 'cutscene', 'stage_intro'].includes(this.screen)) this.persistSave();
        this.pauseGame();
      }
    });
    this.input.onAnyInteraction = () => {
      soundEngine.unlock();
      if (this.screen === 'title' || this.screen === 'char_select') {
        soundEngine.playMusic('title');
      }
    };

    this.setupPointerEvents();
    this.trackMouse();
  }

  private updateViewportSize(): void {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    this.viewW = Math.round(Math.max(960, Math.min(1440, H * aspect)) / 4) * 4;
    // Squarer screens (tablets) get bars instead of a squeezed picture
    const unit = Math.min(window.innerWidth / this.viewW, window.innerHeight / H);
    const wide = aspect < 960 / H || aspect > 1440 / H;
    this.canvas.style.width = wide ? `${this.viewW * unit}px` : '100%';
    this.canvas.style.height = wide ? `${H * unit}px` : '100%';
    const left = (window.innerWidth - this.viewW * unit) / 2;
    this.page = { left, top: (window.innerHeight - H * unit) / 2, unit };
    const pads = document.getElementById('touch-overlay')?.getBoundingClientRect();
    this.inset = pads
      ? { left: Math.max(0, (pads.left - left) / unit), right: Math.max(0, (window.innerWidth - left - pads.right) / unit) }
      : { left: 0, right: 0 };
    const shown = unit * (window.devicePixelRatio || 1);
    const wanted = Math.min(quality.current.scale, shown * 1.12);
    this.renderScale = [2, 1.5, 1.25, 1].find((k) => k <= wanted) ?? 0.75;
    const w = Math.round(this.viewW * this.renderScale);
    const h = Math.round(H * this.renderScale);
    if (this.canvas.width === w && this.canvas.height === h) return;
    this.canvas.width = w;
    this.canvas.height = h;
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = 'low';
  }

  private setupPointerEvents(): void {
    this.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      soundEngine.unlock();
      const rect = this.canvas.getBoundingClientRect();
      const scaleX = this.viewW / rect.width;
      const scaleY = H / rect.height;
      const px = (e.clientX - rect.left) * scaleX;
      const py = (e.clientY - rect.top) * scaleY;

      for (let i = this.clickZones.length - 1; i >= 0; i--) {
        const z = this.clickZones[i];
        if (px >= z.x && px <= z.x + z.w && py >= z.y && py <= z.y + z.h) {
          z.action();
          return;
        }
      }

      if (this.screen === 'playing' && e.pointerType !== 'touch') {
        this.mouseClick = { x: px, y: py };
        if (e.button === 0) {
          this.mouseHeld = true;
          this.mouseLightQueued = true;
        } else if (e.button === 2) {
          this.mouseHeavyQueued = true;
        } else if (e.button === 1) {
          e.preventDefault();
          this.mouseSpecialQueued = true;
        }
      }
    });
  }

  private trackMouse(): void {
    window.addEventListener('pointerup', () => (this.mouseHeld = false));
    window.addEventListener('blur', () => (this.mouseHeld = false));
    this.canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      const rect = this.canvas.getBoundingClientRect();
      this.mouseScreen = {
        x: ((e.clientX - rect.left) * this.viewW) / rect.width,
        y: ((e.clientY - rect.top) * H) / rect.height,
        active: true,
      };
    });
  }

  public start(): void {
    this.lastTs = performance.now();
    const loop = (ts: number) => {
      if (this.screen === 'playing') quality.frame(ts - this.lastTs);
      const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
      this.lastTs = ts;
      this.update(dt);
      this.render();
      this.input.endFrame();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  private currentStage(): StageConfig {
    return STAGES[this.stageIndex];
  }

  private createPlayer(slot: 0 | 1, profile: FighterProfile): Player {
    return {
      slot,
      profile,
      name: this.playerNames[slot].trim() || profile.name,
      gridColor: GRID_COLORS[(this.customizeOptions[0] + slot) % GRID_COLORS.length],
      costumeStyle: slot === 0 ? this.customizeOptions[1] : Math.max(0, FIGHTERS.indexOf(profile)),
      discStyle: this.customizeOptions[2],
      bikeStyle: this.customizeOptions[3],
      carStyle: this.customizeOptions[4],
      planeStyle: this.customizeOptions[5],
      x: 160 + slot * 48,
      y: 365 + slot * 45,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      facing: 1,
      hp: 120,
      maxHp: 120,
      gp: 50,
      maxGp: 100,
      lives: 3,
      keys: 0,
      score: 0,
      bits: 0,
      xp: 0,
      nextXp: 100,
      level: 1,
      strBonus: 0,
      defBonus: 0,
      spdBonus: 0,
      state: 'idle',
      stateTimer: 0,
      animTime: 0,
      comboWindow: 0,
      queuedCombo: false,
      hitIdsThisSwing: new Set<number>(),
      invulnTimer: 0,
      flashTimer: 0,
      comboHits: 0,
      comboResetTimer: 0,
      batTimer: 0,
      dodgeTimer: 0,
      dodgeRollTimer: 0,
      gunCooldown: 0,
      fallReturnX: 0,
      groundZ: 0,
      tilt: 0,
      weapon: 0,
      ammo: MAX_AMMO,
      reloading: false,
      discs: MAX_DISCS,
      specialTimer: 0,
      specialHits: new Set<number>(),
      aimId: 0,
      boost: 40,
      boosting: false,
      boostSpent: false,
      hurry: false,
      jumpScore: 0,
      bestJump: 0,
      airTime: 0,
      airPeak: 0,
      airFlips: 0,
      landing: 0,
      riding: false,
      stamina: 100,
      winded: false,
      sprinting: false,
      turret: { dir: 1, up: 0, tilt: 0, flash: 0 },
      fuel: 100,
      attackLen: 0.2,
      rope: null,
      ropeTilt: 0,
      fling: 0,
    };
  }

  private openCampaign(id: number): void {
    this.runId = id;
    this.savedMark = '';
    this.sessionDefeated = 0;
    this.oldBest = this.saved.highScore;
    this.beaten = false;
    navigator.storage?.persist?.().catch(() => {});
  }

  private continueRun(run: RunSave): void {
    this.openCampaign(run.id);
    this.twoPlayer = false;
    this.playerNames[0] = run.name;
    this.charIndices[0] = run.fighter;
    this.customizeOptions = this.validOptions(run.options);
    this.difficulty = this.difficultyOption = run.difficulty;
    const p = this.createPlayer(0, FIGHTERS[run.fighter]);
    for (const k of RUN_STATS) if (Number.isFinite(run.stats[k])) p[k] = run.stats[k];
    p.lives = Math.max(1, Math.min(3, p.lives));
    this.players = [p];
    this.beginStage(run.stage);
    if (run.spot) this.returnTo(p, JSON.parse(JSON.stringify(run.spot)) as SavedSpot);
    this.savedMark = this.progressMark();
  }

  private validOptions(options: number[]): number[] {
    return options.map((v, i) => v % (GARAGE.find((row) => row.opt === i)?.names.length ?? 1));
  }

  private returnTo(p: Player, spot: SavedSpot): void {
    const stage = this.currentStage();
    const plane = stage.mode === 'plane';
    this.roadChallenges = spot.challenges;
    this.portals = spot.portals;
    this.patrols = spot.patrols;
    this.skyBlocks = spot.blocks;
    this.realm = spot.realm;
    this.waveIndex = Math.max(0, Math.min(Math.max(0, stage.waves.length - 1), spot.wave));
    this.ambushIndex = spot.ambush;
    this.roadChallengeIndex = spot.next;
    this.stageTime = spot.time;
    this.stageHurt = spot.hurt;
    p.y = spot.y;
    p.hp = spot.hp > 0 ? Math.min(p.maxHp, spot.hp) : p.maxHp;
    p.keys = spot.keys;
    const x = Math.max(60, Math.min(stage.length - 60, spot.x));
    this.camX = Math.max(0, Math.min(stage.length - this.viewW, x - this.leadAt));
    p.x = plane ? x : this.fromRoad(x, p.y);
    if (!plane) for (let i = 0; i < 6; i++) {
      this.camX = Math.max(0, Math.min(stage.length - this.viewW, p.x - this.leadAt));
      p.x = this.fromRoad(x, p.y);
    }
    p.groundZ = plane ? 0 : groundHeight(this.roadChallenges, x);
    p.z = p.groundZ;
    this.prevRoadX[p.slot] = this.lastSafeRoadX[p.slot] = plane ? p.x : x;
  }

  private currentSpot(p: Player): SavedSpot {
    const stage = this.currentStage();
    const plane = stage.mode === 'plane';
    const fighting = this.waveSpawned && !this.waveCleared;
    const wave = stage.waves[this.waveIndex];
    let x = plane ? p.x : this.lastSafeRoadX[p.slot];
    if (fighting && wave) {
      x = Math.min(x, wave.lockX - 90);
      for (const c of this.roadChallenges) if (Math.abs(c.x - x) < c.half + 40 && c.kind !== 'construction') x = c.x - c.half - 60;
    }
    return {
      x,
      y: p.y,
      hp: p.hp,
      keys: p.keys,
      realm: this.realm,
      wave: this.waveIndex,
      ambush: Math.max(0, this.ambushIndex - Number((this.pov || this.povPrompt) && this.racing)),
      next: this.roadChallengeIndex,
      time: this.stageTime,
      hurt: this.stageHurt,
      challenges: this.roadChallenges.map((c, i) => (this.doorOpening && i === this.roadChallengeIndex ? { ...c, cleared: true } : c)),
      portals: this.portals.map((q) => ({ ...q, open: 0 })),
      patrols: this.patrols,
      blocks: this.skyBlocks,
    };
  }

  // Only the player saves a game; scores look after themselves
  private saveGame(): void {
    const p = this.players[0];
    const cleared = this.menuFrom === 'shop' || this.menuFrom === 'cutscene' || this.raceFinishTimer > 0;
    this.persistSave();
    const ok = keepRun(this.saved, {
      id: this.runId,
      name: p.name,
      fighter: this.charIndices[0],
      options: [...this.customizeOptions],
      stage: this.stageIndex + Number(cleared),
      difficulty: this.difficulty,
      stats: Object.fromEntries(RUN_STATS.map((k) => [k, p[k]])),
      spot: cleared ? null : JSON.parse(JSON.stringify(this.currentSpot(p))) as SavedSpot,
    });
    this.savedMark = ok ? this.progressMark() : '';
    this.saveNote = { text: ok ? `SAVED: ${p.name}` : 'THIS BROWSER BLOCKS SAVING', until: this.time + 2.5 };
    soundEngine.playSfx(ok ? 'levelUp' : 'hurt');
  }

  private progressMark(): string {
    const p = this.players[0];
    return p ? [this.runId, this.stageIndex, Math.round(p.x), p.score, p.bits, this.menuFrom === 'shop'].join() : '';
  }

  private startCampaign(): void {
    this.openCampaign(Date.now());
    this.saved.name = this.playerNames[0].trim();
    this.saved.fighter = this.charIndices[0];
    this.saved.options = [...this.customizeOptions];
    this.players = [this.createPlayer(0, FIGHTERS[this.charIndices[0]])];
    if (this.twoPlayer) {
      this.players.push(this.createPlayer(1, FIGHTERS[this.charIndices[1]]));
    }
    this.beginStage(0);
  }

  private beginStage(idx: number): void {
    this.stageIndex = idx;
    const stage = STAGES[idx];
    this.roadChallenges = buildRoadChallenges(stage, this.difficulty);
    this.portals = buildPortals(stage, this.roadChallenges);
    this.patrols = buildPatrols(stage, this.roadChallenges, this.portals);
    this.patrolLeft = 0;
    this.skyBlocks = buildSkyBlocks(stage, this.portals, this.difficulty);
    prepareScenery(stage);
    this.realm = 'grid';
    this.warp = null;
    this.povShift = null;
    this.parked = [];
    this.roadChallengeIndex = 0;
    this.raceFinishTimer = 0;
    this.swings = [null, null];
    this.flights = [null, null];
    this.outOfFuel = [false, false];
    this.reserve = [];
    this.impacts = [];
    this.holdTimer = 0;
    this.closing = [];
    this.chain = { n: 0, t: 0 };
    this.waveHurt = false;
    this.stageHurt = false;
    this.stageTime = 0;
    this.bonuses = [];
    this.roadKeyGuardIndex = -1;
    this.doorGuardActive = false;
    this.doorOpening = false;
    this.doorOpenProgress = 0;
    this.jumpsUsed = [0, 0];
    this.spaceFlipWindow = [0, 0];
    this.pov = null;
    this.povPrompt = null;
    this.ambushIndex = 0;
    this.camY = -this.lift;
    this.challengeHintTimer = 0;
    this.waveIndex = 0;
    this.waveSpawned = false;
    this.waveCleared = false;
    this.raceEnemyTimer = 1.8;
    this.raceEnemyCount = 0;
    this.camX = 0;
    this.enemies = [];
    this.projectiles = [];
    this.pickups = [];
    this.particles = [];
    this.floaters = [];
    this.ribbons = [[], []];
    this.trails = [[], []];
    this.rings = [];
    this.bossBannerTimer = 0;

    const mode = this.currentStage().mode;
    this.players.forEach((p, i) => {
      p.x = 160 + i * 50;
      p.y = mode === 'plane' ? 230 + i * 75 : 360 + i * 50;
      p.z = 0;
      p.groundZ = 0;
      p.tilt = 0;
      p.dodgeTimer = 0;
      p.dodgeRollTimer = 0;
      p.ammo = MAX_AMMO;
      p.reloading = false;
      p.discs = MAX_DISCS;
      p.specialTimer = 0;
      p.aimId = 0;
      p.boost = 40;
      p.boosting = false;
      p.jumpScore = 0;
      p.bestJump = 0;
      p.airTime = 0;
      p.airPeak = 0;
      p.airFlips = 0;
      p.landing = 0;
      p.riding = false;
      p.stamina = 100;
      p.winded = false;
      p.sprinting = false;
      p.turret = { dir: 1, up: 0, tilt: 0, flash: 0 };
      p.rope = null;
      p.fling = 0;
      p.vx = 0;
      p.vy = 0;
      p.vz = 0;
      p.facing = 1;
      this.prevRoadX[p.slot] = this.toRoad(p.x, p.y);
      this.lastSafeRoadX[p.slot] = this.prevRoadX[p.slot];
      p.hp = p.maxHp;
      p.keys = 0;
      p.gp = Math.max(p.gp, 45);
      p.state = 'idle';
      p.invulnTimer = 1.0;
    });

    this.screen = 'stage_intro';
    this.stageIntroTimer = 1.9;
    this.warmUp = true;
    soundEngine.playMusic(this.currentStage().music);
  }

  private hint(keyboard: string, touch: string): string {
    return this.controls.touch ? touch : this.controls.say(keyboard);
  }

  private editName(): void {
    if (this.controls.touch) {
      this.controls.askName(this.playerNames[0], (name) => (this.playerNames[0] = name));
      return;
    }
    this.nameEditing = true;
    this.input.setTextEntryEnabled(true);
  }

  // Thumbs hold the lower part of a touch screen, so the scene moves up there
  private get lift(): number {
    return this.controls.touch && this.currentStage().mode !== 'plane' ? THUMB_LIFT : 0;
  }

  private get leadAt(): number {
    return this.viewW * (this.controls.touch ? 0.41 : 0.32);
  }

  private openSettings(): void {
    if (this.screen === 'paused') this.closeSettings();
    else if (this.screen === 'playing') this.pauseGame();
    else {
      this.input.setTextEntryEnabled(false);
      this.nameEditing = false;
      this.pauseIndex = 0;
      this.quitAsked = false;
      this.menuFrom = this.screen;
      this.screen = 'paused';
      soundEngine.playSfx('menuMove');
    }
  }

  private closeSettings(): void {
    this.screen = this.menuFrom;
    soundEngine.playSfx('menuMove');
  }

  private pauseGame(): void {
    if (this.screen !== 'playing') return;
    this.pauseIndex = 0;
    this.quitAsked = false;
    this.menuFrom = 'playing';
    this.screen = 'paused';
    soundEngine.playSfx('menuMove');
  }

  private syncControls(): void {
    const p = this.players.find((q) => q.hp > 0) ?? this.players[0];
    const playing = this.screen === 'playing' && !this.povPrompt && !this.povShift;
    this.input.remap = !this.twoPlayer;
    this.controls.setContext({
      show: playing,
      back: ['difficulty', 'char_select', 'customize', 'story'].includes(this.screen) && !this.nameEditing,
      mode: this.pov ? (this.currentStage().mode === 'plane' ? 'povjet' : 'pov') : this.currentStage().mode === 'plane' ? 'plane' : p?.riding ? 'ride' : 'foot',
      special: p ? SPECIAL_LABEL[p.profile.id] : 'SPECIAL',
      charged: !!p && p.gp >= p.maxGp,
      act: playing && !!p && !this.pov && (p.state === 'swing' || (this.racing && !p.riding) || !!this.reachableAnchor(p) || !!this.reachableSkyway(p)),
    });
  }

  private update(dt: number): void {
    this.time += dt;
    this.syncControls();
    if (this.controls.editing) return;

    if (this.input.wasPressed('KeyM')) {
      soundEngine.toggleUserMute();
    }
    if (this.input.wasPressed('KeyT')) {
      this.crtEnabled = !this.crtEnabled;
    }
    if (this.input.wasPressed('KeyF') && !this.nameEditing && !this.twoPlayer) {
      this.toggleFullscreen();
    }

    switch (this.screen) {
      case 'title':
        this.updateTitle();
        break;
      case 'difficulty':
        this.updateDifficulty();
        break;
      case 'char_select':
        this.updateCharSelect();
        break;
      case 'customize':
        this.updateCustomize();
        break;
      case 'story':
        if (this.input.anyConfirmPressed()) {
          soundEngine.playSfx('menuConfirm');
          this.startCampaign();
        } else if (this.input.wasPressed('Escape')) {
          this.screen = 'char_select';
        }
        break;
      case 'encounter':
        this.updateEncounter(dt);
        break;
      case 'cutscene':
        this.updateWin(dt);
        break;
      case 'stage_intro':
        this.stageIntroTimer -= dt;
        if (this.stageIntroTimer <= 0 || this.input.menuConfirmPressed()) {
          this.screen = 'playing';
        }
        break;
      case 'playing':
        this.updatePlaying(dt * quality.speedFactor);
        break;
      case 'paused':
        this.updatePaused();
        break;
      case 'shop':
        this.shopLockTimer = Math.max(0, this.shopLockTimer - dt);
        this.updateShop();
        break;
      case 'gameover':
        this.updateGameOver();
        break;
      case 'victory':
        if (this.input.anyConfirmPressed()) {
          soundEngine.playSfx('menuConfirm');
          this.screen = 'title';
          soundEngine.playMusic('title');
        }
        break;
    }
  }

  private titleOptions(): { label: string; note?: string; run: () => void }[] {
    const fresh = () => {
      if (this.controls.touch && document.fullscreenEnabled && !document.fullscreenElement) this.toggleFullscreen();
      this.charReady = [false, false];
      this.screen = 'difficulty';
      soundEngine.playMusic('title');
    };
    const saves = this.saved.saves;
    const ranks = { label: 'TOP RANK', run: () => void (this.showRanks = true) };
    if (!saves.length) return [{ label: 'PLAY', run: fresh }, ranks];
    return [
      ...saves.map((save) => ({
        label: `CONTINUE: ${save.name}`,
        note: `SECTOR 0${save.stage + 1}  //  SCORE ${Math.round(save.stats.score ?? 0).toLocaleString('en-US')}`,
        run: () => {
          if (this.controls.touch && document.fullscreenEnabled && !document.fullscreenElement) this.toggleFullscreen();
          this.continueRun(save);
        },
      })),
      { label: 'NEW GAME', run: fresh },
      ranks,
    ];
  }

  private updateTitle(): void {
    if (this.showRanks) {
      if (this.input.anyConfirmPressed() || this.input.wasPressed('Escape')) {
        this.showRanks = false;
        soundEngine.playSfx('menuMove');
      }
      return;
    }
    const options = this.titleOptions();
    this.titleOption = Math.min(this.titleOption, options.length - 1);
    const step = Number(['ArrowDown', 'KeyS', 'ArrowRight', 'KeyD'].some((k) => this.input.wasPressed(k))) - Number(['ArrowUp', 'KeyW', 'ArrowLeft', 'KeyA'].some((k) => this.input.wasPressed(k)));
    if (step && options.length > 1) {
      this.titleOption = (this.titleOption + step + options.length) % options.length;
      soundEngine.playSfx('menuMove');
    }
    if (this.input.anyConfirmPressed()) {
      soundEngine.playSfx('menuConfirm');
      options[this.titleOption].run();
    }
  }

  private updateDifficulty(): void {
    if (this.input.wasPressed('Escape')) {
      this.screen = 'title';
      soundEngine.playSfx('menuMove');
      return;
    }
    if (this.input.wasPressed('ArrowUp') || this.input.wasPressed('KeyW')) {
      this.difficultyOption = (this.difficultyOption + 2) % 3;
      soundEngine.playSfx('menuMove');
    }
    if (this.input.wasPressed('ArrowDown') || this.input.wasPressed('KeyS')) {
      this.difficultyOption = (this.difficultyOption + 1) % 3;
      soundEngine.playSfx('menuMove');
    }
    if (this.input.anyConfirmPressed()) {
      this.difficulty = this.difficultyOption;
      this.screen = 'char_select';
      soundEngine.playSfx('menuConfirm');
    }
  }

  private updateCharSelect(): void {
    if (this.input.wasPressed('Escape')) {
      this.screen = 'title';
      soundEngine.playSfx('menuMove');
      return;
    }

    const p1 = this.input.getPlayerInput(0, this.twoPlayer);
    if (!this.charReady[0]) {
      if (this.input.wasPressed('KeyA') || (!this.twoPlayer && this.input.wasPressed('ArrowLeft'))) {
        this.charIndices[0] = (this.charIndices[0] + FIGHTERS.length - 1) % FIGHTERS.length;
        soundEngine.playSfx('menuMove');
      }
      if (this.input.wasPressed('KeyD') || (!this.twoPlayer && this.input.wasPressed('ArrowRight'))) {
        this.charIndices[0] = (this.charIndices[0] + 1) % FIGHTERS.length;
        soundEngine.playSfx('menuMove');
      }
      if (p1.lightPressed || this.input.wasPressed('Enter') || this.input.wasPressed('Space')) {
        this.charReady[0] = true;
        soundEngine.playSfx('menuConfirm');
      }
    }

    if (this.twoPlayer && !this.charReady[1]) {
      if (this.input.wasPressed('ArrowLeft')) {
        this.charIndices[1] = (this.charIndices[1] + FIGHTERS.length - 1) % FIGHTERS.length;
        soundEngine.playSfx('menuMove');
      }
      if (this.input.wasPressed('ArrowRight')) {
        this.charIndices[1] = (this.charIndices[1] + 1) % FIGHTERS.length;
        soundEngine.playSfx('menuMove');
      }
      if (this.input.wasPressed('KeyJ') || this.input.wasPressed('Numpad1') || this.input.wasPressed('Enter')) {
        this.charReady[1] = true;
        soundEngine.playSfx('menuConfirm');
      }
    }

    if (this.charReady[0] && (!this.twoPlayer || this.charReady[1])) {
      this.input.setTextEntryEnabled(false);
      this.nameEditing = false;
      this.customizeOptions[1] = this.charIndices[0];
      this.screen = 'customize';
      soundEngine.playMusic('title');
    }
  }

  private updateCustomize(): void {
    if (this.nameEditing) {
      let name = this.playerNames[0];
      for (const character of this.input.consumeTextInput()) {
        if (character === '\b') {
          name = name.slice(0, -1);
        } else if (
          name.length < 12 &&
          (character !== ' ' || (name.length > 0 && !name.endsWith(' ')))
        ) {
          name += character.toUpperCase();
        }
      }
      this.playerNames[0] = name;
      if (this.input.wasPressed('Enter') || this.input.wasPressed('Escape')) {
        this.playerNames[0] = name.trim();
        this.nameEditing = false;
        this.input.setTextEntryEnabled(false);
      }
      return;
    }

    if (this.input.wasPressed('Escape')) {
      this.input.setTextEntryEnabled(false);
      this.charReady = [false, false];
      this.screen = 'char_select';
      return;
    }
    if (this.customizeRow === 0 && this.input.wasPressed('Enter')) {
      this.editName();
      return;
    }
    if (this.input.wasPressed('ArrowUp') || this.input.wasPressed('KeyW')) {
      this.customizeRow = (this.customizeRow + 6) % 7;
      soundEngine.playSfx('menuMove');
    }
    if (this.input.wasPressed('ArrowDown') || this.input.wasPressed('KeyS')) {
      this.customizeRow = (this.customizeRow + 1) % 7;
      soundEngine.playSfx('menuMove');
    }
    if (this.input.wasPressed('ArrowLeft') || this.input.wasPressed('KeyA')) {
      this.cycleCustomization(-1);
    }
    if (this.input.wasPressed('ArrowRight') || this.input.wasPressed('KeyD')) {
      this.cycleCustomization(1);
    }
    if (this.customizeRow !== 0 && this.input.anyConfirmPressed()) {
      this.screen = 'story';
      soundEngine.playSfx('menuConfirm');
    }
  }

  private cycleCustomization(direction: number): void {
    const { opt, names } = GARAGE[this.customizeRow];
    if (opt < 0) return;
    this.customizeOptions[opt] = (this.customizeOptions[opt] + direction + names.length) % names.length;
    soundEngine.playSfx('menuMove');
  }

  private pauseOptions(): { label: string; run: () => void }[] {
    const inGame = !['title', 'difficulty', 'char_select', 'customize', 'story', 'shop'].includes(this.menuFrom);
    const last = this.stageIndex === STAGES.length - 1;
    const canSave =
      (['playing', 'encounter', 'stage_intro', 'shop'].includes(this.menuFrom) || (this.menuFrom === 'cutscene' && !last)) && this.players.some((p) => p.hp > 0 || p.lives > 0);
    const list = [
      { label: inGame ? 'RESUME MISSION' : 'BACK', run: () => this.closeSettings() },
      ...(canSave ? [{ label: this.time < this.saveNote.until ? this.saveNote.text : 'SAVE GAME', run: () => this.saveGame() }] : []),
      { label: soundEngine.isUserMuted() ? 'AUDIO: MUTED' : 'AUDIO: ON', run: () => void soundEngine.toggleUserMute() },
      { label: `GAME SPEED: ${quality.speed}`, run: () => void quality.cycleSpeed() },
      { label: `GRAPHICS: ${quality.graphics}`, run: () => void quality.cycleGraphics() },
      { label: this.controls.touch ? 'CONTROLS: MOVE THE BUTTONS' : 'CONTROLS: CHANGE THE KEYS', run: () => this.controls.openEditor() },
    ];
    if (document.fullscreenEnabled || (this.controls.touch && !this.isStandalone() && window.self === window.top))
      list.push({ label: document.fullscreenElement ? 'EXIT FULL SCREEN' : 'FULL SCREEN', run: () => this.toggleFullscreen() });
    if (inGame)
      list.push({
        label: this.quitAsked ? 'NOT SAVED! QUIT ANYWAY?' : 'QUIT TO TITLE',
        run: () => {
          if (canSave && !this.quitAsked && this.savedMark !== this.progressMark()) {
            this.quitAsked = true;
            return;
          }
          this.persistSave();
          this.screen = 'title';
          soundEngine.playMusic('title');
        },
      });
    return list;
  }

  private updatePaused(): void {
    if (this.input.wasPressed('Escape') || this.input.wasPressed('KeyP')) {
      this.closeSettings();
      return;
    }
    const options = this.pauseOptions();
    const step = Number(this.input.wasPressed('ArrowDown') || this.input.wasPressed('KeyS')) - Number(this.input.wasPressed('ArrowUp') || this.input.wasPressed('KeyW'));
    if (step) {
      this.pauseIndex = (this.pauseIndex + step + options.length) % options.length;
      soundEngine.playSfx('menuMove');
    }
    if (this.input.anyConfirmPressed()) {
      soundEngine.playSfx('menuConfirm');
      options[Math.min(this.pauseIndex, options.length - 1)].run();
    }
  }

  private updateShop(): void {
    const totalOptions = SHOP_ITEMS.length + 1; // items + next stage
    if (this.input.wasPressed('ArrowUp') || this.input.wasPressed('KeyW')) {
      this.shopIndex = (this.shopIndex + totalOptions - 1) % totalOptions;
      soundEngine.playSfx('menuMove');
    }
    if (this.input.wasPressed('ArrowDown') || this.input.wasPressed('KeyS')) {
      this.shopIndex = (this.shopIndex + 1) % totalOptions;
      soundEngine.playSfx('menuMove');
    }
    if (this.input.menuConfirmPressed()) {
      this.activateShopOption(this.shopIndex);
    }
  }

  private activateShopOption(index: number): void {
    if (this.screen !== 'shop' || this.shopLockTimer > 0) return;
    const p1 = this.players[0];
    if (index < SHOP_ITEMS.length) {
      const item = SHOP_ITEMS[index];
      if (p1.bits >= item.cost) {
        p1.bits -= item.cost;
        soundEngine.playSfx('powerup');
        for (const p of this.players) {
          if (item.id === 'ramen') {
            p.maxHp += 25;
            p.hp = p.maxHp;
          } else if (item.id === 'cart') {
            p.strBonus += 4;
          } else if (item.id === 'coffee') {
            p.spdBonus += 18;
          } else if (item.id === 'jacket') {
            p.defBonus += 2;
          } else if (item.id === 'life') {
            p.lives = Math.min(3, p.lives + 1);
          }
        }
      } else {
        soundEngine.playSfx('hurt');
      }
    } else {
      soundEngine.playSfx('menuConfirm');
      this.beginStage(this.stageIndex + 1);
    }
  }

  private updateGameOver(): void {
    if (this.input.wasPressed('ArrowUp') || this.input.wasPressed('KeyW')) {
      this.gameOverIndex = (this.gameOverIndex + 1) % 2;
      soundEngine.playSfx('menuMove');
    }
    if (this.input.wasPressed('ArrowDown') || this.input.wasPressed('KeyS')) {
      this.gameOverIndex = (this.gameOverIndex + 1) % 2;
      soundEngine.playSfx('menuMove');
    }
    if (this.input.anyConfirmPressed()) {
      this.activateGameOverOption(this.gameOverIndex);
    }
  }

  private activateGameOverOption(index: number): void {
    if (index === 0) {
      soundEngine.playSfx('menuConfirm');
      for (const p of this.players) {
        p.lives = 3;
        p.hp = p.maxHp;
      }
      this.beginStage(this.stageIndex);
    } else {
      soundEngine.playSfx('menuMove');
      this.screen = 'title';
      soundEngine.playMusic('title');
    }
  }

  private updatePlaying(dt: number): void {
    if (this.input.wasPressed('Escape') || this.input.wasPressed('KeyP')) {
      this.pauseGame();
      return;
    }

    if (this.input.wasPressed('KeyZ')) {
      this.zoomed = !this.zoomed;
      soundEngine.playSfx('menuMove');
    }
    this.updateView(dt);
    if (this.shakeTimer > 0) this.shakeTimer -= dt;
    this.bossBannerTimer = Math.max(0, this.bossBannerTimer - dt);
    if (this.goArrowTimer > 0) this.goArrowTimer -= dt;
    if (this.challengeHintTimer > 0) this.challengeHintTimer -= dt;
    this.trackScore(dt);

    if (this.hitStop > 0) {
      this.hitStop -= dt;
      dt *= 0.45;
    }

    if (this.povPrompt) {
      if (this.input.wasPressed('KeyV')) this.startPov();
      return;
    }
    if (this.pov) {
      if (this.povShift) this.updatePovShift(dt, this.povShift);
      else this.updatePov(dt, this.pov);
      return;
    }
    this.worldTime += dt;
    this.updatePortals(dt);

    const stage = this.currentStage();
    if (stage.mode === 'cycle' || stage.mode === 'car') {
      this.updateJourney(dt);
      if (this.checkAmbush(stage)) return;
    }
    const activeWave = stage.waves[this.waveIndex];

    const leadX = Math.max(...this.players.map((p) => p.x));
    const leadRoadX = Math.max(...this.players.map((p) => this.toRoad(p.x, p.y)));
    const nextChallenge = this.roadChallenges[this.roadChallengeIndex];

    if (
      activeWave &&
      !this.waveSpawned &&
      !this.doorGuardActive &&
      !this.doorOpening &&
      this.goArrowTimer <= 0 &&
      leadX >= activeWave.lockX
    ) {
      this.spawnWave(activeWave.lockX);
      if (this.povPrompt) return;
    }

    const regularWaveActive = this.waveSpawned && !this.waveCleared;
    if (
      nextChallenge?.kind === 'keyGate' &&
      !regularWaveActive &&
      !this.doorOpening &&
      !nextChallenge.cleared &&
      leadRoadX >= nextChallenge.x - 80 &&
      this.players.every((player) => player.keys === 0) &&
      this.roadKeyGuardIndex !== this.roadChallengeIndex
    ) {
      const baseY = this.players[0].y;
      const offsetsY = [-78, 0, 78];
      const keySlot = Math.floor(Math.random() * 3);
      for (let g = 0; g < 3; g++) {
        const gy = Math.max(Y_MIN + 6, Math.min(Y_MAX - 6, baseY + offsetsY[g]));
        const guard = this.createEnemy('byte_punk', nextChallenge.x - 250 - (g % 2) * 60, gy);
        guard.name = 'GATE GUARD';
        guard.doorGuard = true;
        guard.dropsKey = g === keySlot;
        guard.attackCooldown = 1.6 + g * 0.7;
        this.enemies.push(guard);
      }
      this.doorGuardActive = true;
      this.roadKeyGuardIndex = this.roadChallengeIndex;
      this.bossBannerText = 'ONE GUARD HAS THE KEY // WATCH THEIR BELTS, USE THE GUN';
      this.bossBannerTimer = 4;
      this.bannerIsHint = true;
      soundEngine.playSfx('bossWarn');
    }

    if (this.doorOpening && nextChallenge?.kind === 'keyGate') {
      this.doorOpenProgress = Math.min(1, this.doorOpenProgress + dt * 1.25);
      if (this.doorOpenProgress >= 1) {
        this.doorOpening = false;
        this.doorOpenProgress = 0;
        nextChallenge.cleared = true;
        this.addFloater(
          this.players[0].x,
          this.players[0].y,
          104,
          'DOOR OPEN // MOVE RIGHT!',
          '#6eff3d',
          1
        );
      }
    }

    let targetCamX = Math.max(0, leadX - this.leadAt);
    let lastCam = stage.length - this.viewW;
    let arena = this.camX;
    if (activeWave && this.waveSpawned && !this.waveCleared) {
      const lockCam = Math.max(
        0,
        Math.min(stage.length - this.viewW, activeWave.lockX - this.viewW * 0.5)
      );
      arena = targetCamX = lockCam;
      if (this.controls.touch) {
        // Keep the fight clear of the buttons at both ends of the arena
        arena = lockCam;
        targetCamX += Math.max(-0.12 * this.viewW, Math.min(0.26 * this.viewW, leadX - lockCam - this.viewW * 0.44));
        lastCam += 0.26 * this.viewW;
      }
    }
    targetCamX = Math.max(0, Math.min(lastCam, targetCamX));
    this.camX += (targetCamX - this.camX) * Math.min(1, dt * 6);
    const lead = this.players.find((p) => p.hp > 0) ?? this.players[0];
    const wantY = Math.max(-this.lift, lead.z - (lead.y - 215));
    this.camY += (wantY - this.camY) * Math.min(1, dt * 9);

    const minWalkX = this.waveSpawned && !this.waveCleared ? arena + 34 : 34;
    const maxWalkX =
      this.waveSpawned && !this.waveCleared
        ? arena + this.viewW - 34
        : stage.length - 34;

    for (const p of this.players) {
      this.updatePlayer(p, dt, minWalkX, maxWalkX);
      if (
        (stage.mode === 'cycle' || stage.mode === 'car') &&
        p.state !== 'ko' &&
        p.riding &&
        p.state !== 'fall' &&
        p.hp > 0
      ) {
        const push = Math.abs(p.vx) > 20 && !['hurt', 'dodge'].includes(p.state) ? Math.sign(p.vx) : 0;
        const drive = (stage.mode === 'car' ? 150 : 125) + (p.boosting ? 280 : p.hurry ? 130 : 0);
        p.x = Math.max(34, Math.min(stage.length - 34, p.x + push * drive * dt));
      }
      this.enforceStageChallenges(p);
      if (p.z <= p.groundZ + 5) this.outOfFuel[p.slot] = false;
      if (p.riding) this.trackJump(p, dt);
      else if (stage.mode !== 'plane') this.trackLeap(p, dt);
      this.trackAir(p, dt);
      this.layTrail(p, dt);
      this.updateTurret(p, dt);
      this.updateSpecial(p, dt);
    }
    for (const v of this.closing) v.t += dt / CLOSING;
    this.closing = this.closing.filter((v) => v.t < 1);

    if (stage.mode === 'plane') for (const p of this.players) this.meetSkyBlocks(p);

    this.sendReserve(dt, stage);
    this.queueEnemies(dt);
    for (const e of this.enemies) {
      this.updateEnemy(e, dt);
    }
    this.spreadEnemies(dt);
    const waiting = this.players.some((p) => {
      const x = this.toRoad(p.x, p.y);
      return this.fightNear(p) && this.roadChallenges.some((c) => isRoadEnd(c) && x > c.x - c.half - 260 && x < c.x);
    });
    this.holdTimer = waiting ? this.holdTimer + dt : 0;

    this.updateProjectiles(dt);

    this.updatePickups(dt);

    for (const hit of this.impacts) hit.t += dt * 4.5;
    this.impacts = this.impacts.filter((hit) => hit.t < 1);
    this.updateParticles(dt);
    this.updateFloaters(dt);

    this.enemies = this.enemies.filter((e) => !(e.state === 'dead' && e.stateTimer <= 0) && !(this.racing && e.x < this.camX - 320));

    if (stage.mode === 'cycle' || stage.mode === 'car') {
      if (this.raceFinishTimer > 0) {
        this.raceFinishTimer -= dt;
        if (this.raceFinishTimer <= 0) {
          this.onStageCleared();
          return;
        }
      } else {
        const winner = this.players.find(
          (p) => p.hp > 0 && p.state !== 'fall' && this.toRoad(p.x, p.y) >= finishLineX(stage)
        );
        if (winner) this.startRaceFinish(winner);
      }
    }

    if (this.waveSpawned && !this.waveCleared && this.enemies.length === 0 && this.reserve.length === 0 && activeWave && this.round < this.roundsOf(activeWave)) this.nextRound(activeWave);
    else if (this.waveSpawned && !this.waveCleared && this.enemies.length === 0 && this.reserve.length === 0) {
      this.waveCleared = true;
      const hero = this.players.find((p) => p.hp > 0);
      if (hero && !this.waveHurt) this.award(hero, 800, 'PERFECT WAVE');
      if (this.waveIndex < stage.waves.length - 1) {
        this.waveIndex++;
        this.waveSpawned = false;
        this.waveCleared = false;
        this.goArrowTimer = 3.2;
        soundEngine.playSfx('goArrow');
      } else {
        this.onStageCleared();
      }
    }

    const allDead = this.players.every((p) => p.lives <= 0 && p.hp <= 0);
    if (allDead) {
      this.persistSave();
      this.gameOverIndex = 0;
      this.screen = 'gameover';
      soundEngine.playMusic('none');
    }
  }

  private award(p: Player, points: number, label: string, color = '#ffe600'): void {
    p.score += points;
    this.addFloater(p.x, p.y, p.z + 118, `${label} +${points}`, color, 1.15);
  }

  private trackScore(dt: number): void {
    this.stageTime += dt;
    this.chain.t -= dt;
    if (this.chain.t <= 0) this.chain.n = 0;
    const total = this.players.reduce((sum, p) => sum + p.score, 0);
    if (!this.beaten && this.oldBest > 0 && total > this.oldBest) {
      this.beaten = true;
      this.addFloater(this.players[0].x, this.players[0].y, 150, 'NEW HIGH SCORE!', '#6eff3d', 1.6);
      soundEngine.playSfx('levelUp');
    }
    this.saveTimer -= dt;
    if (this.saveTimer <= 0) {
      this.saveTimer = 10;
      this.persistSave();
    }
  }

  // Quick kills in a row are worth more, and so are stylish ones
  private scoreKill(p: Player, base: number, airborne: boolean): void {
    this.chain.n++;
    this.chain.t = CHAIN_TIME;
    const { n } = this.chain;
    const special = p.specialTimer > 0;
    const points = Math.round(base * Math.min(3, 1 + (n - 1) * 0.25)) + (airborne ? 120 : 0) + (special ? 150 : 0);
    const label = n >= 5 ? 'RAMPAGE' : n === 4 ? 'QUAD KILL' : n === 3 ? 'TRIPLE KILL' : n === 2 ? 'DOUBLE KILL' : special ? 'SPECIAL KILL' : airborne ? 'AIR KILL' : '';
    if (label && !this.pov) this.award(p, points, label);
    else p.score += points;
  }

  private startSpecial(p: Player): boolean {
    if (p.specialTimer > 0) return false;
    if (p.gp < p.maxGp) {
      this.addFloater(p.x, p.y, p.z + 84, `RECHARGING ${Math.floor((p.gp / p.maxGp) * 100)}%`, '#ff9500', 0.85);
      return false;
    }
    p.gp = 0;
    p.specialTimer = SPECIAL_TIME;
    p.specialHits.clear();
    p.invulnTimer = Math.max(p.invulnTimer, SPECIAL_TIME + 0.15);
    soundEngine.playSfx('special');
    this.spawnBurst(p.x, p.y, p.z + 30, p.gridColor, 26);
    this.addFloater(p.x, p.y, p.z + 104, `${p.profile.specialName}!`, p.gridColor, 1.2);
    return true;
  }

  private updateSpecial(p: Player, dt: number): void {
    if (p.specialTimer <= 0) return;
    if (p.state === 'ko' || p.state === 'fall') {
      p.specialTimer = 0;
      return;
    }
    const before = 1 - p.specialTimer / SPECIAL_TIME;
    p.specialTimer = Math.max(0, p.specialTimer - dt);
    const t = 1 - p.specialTimer / SPECIAL_TIME;
    const { id } = p.profile;
    const starts = id === 'nova' ? 0.46 : 0.34;
    if (before < starts && t >= starts) {
      this.shakeTimer = 0.3;
      this.shakeStrength = id === 'nova' ? 11 : 7;
      soundEngine.playSfx('heavyHit');
    }
    if (t < starts || t > 0.95) return;
    const foot = this.modeOf(p) === 'foot';
    const reach = foot ? 1 : 1.6;
    for (const e of this.enemies) {
      if (e.hp <= 0 || e.state === 'dead' || e.state === 'falling' || p.specialHits.has(e.id)) continue;
      const dx = e.x - p.x;
      const ahead = dx * p.facing;
      const dy = Math.abs(e.y - p.y);
      const hit =
        id === 'pixx'
          ? ahead > -40 * reach && ahead < 230 * reach && dy < 92 * reach
          : id === 'nova'
          ? Math.hypot(dx - p.facing * 40, dy * 1.5) < 210 * reach
          : Math.abs(dx) < Math.min(320, 330 * ((t - 0.28) / 0.62)) * reach && dy < 74 * reach;
      if (!hit) continue;
      p.specialHits.add(e.id);
      const share = e.maxHp * (e.isBoss ? 0.45 : 0.52);
      const scale = [1.25, 1, 0.82][this.difficulty];
      this.damageEnemy(e, share / scale, (dx >= 0 ? 1 : -1) * 320, p, true, true);
    }
  }

  // On foot: long jumps give stamina back
  private trackLeap(p: Player, dt: number): void {
    if (['swing', 'jetpack', 'fall', 'ko', 'hurt', 'land', 'mount'].includes(p.state)) {
      p.airTime = 0;
      return;
    }
    if (p.z > p.groundZ + 1) {
      p.airTime += dt;
      return;
    }
    if (p.airTime > 0.9 && p.stamina < 100) {
      p.stamina = Math.min(100, p.stamina + 10 + p.airTime * 14);
      if (p.stamina > 30) p.winded = false;
      this.addFloater(p.x, p.y, p.z + 92, '+STAMINA', '#6eff3d', 0.9);
    }
    p.airTime = 0;
  }

  private trackAir(p: Player, dt: number): void {
    const line = this.ribbons[p.slot];
    p.landing = Math.max(0, p.landing - dt);
    if (p.riding && p.z > p.groundZ + 3) {
      line.push({ x: p.x - 44 * p.facing, y: p.y - p.z - 22 });
      if (line.length > 30) line.shift();
    } else if (line.length) line.splice(0, 2);
  }

  private trailHead(p: Player): { x: number; y: number; z: number; air: boolean } {
    return { x: p.x - p.facing * 34, y: p.y, z: this.currentStage().mode === 'plane' ? 0 : p.z, air: p.z > p.groundZ + 6 };
  }

  private layTrail(p: Player, dt: number): void {
    const line = this.trails[p.slot];
    for (const q of line) q.t -= dt;
    while (line.length && line[0].t <= 0) line.shift();
    const flying = this.currentStage().mode === 'plane';
    const on = p.boosting && (flying || p.riding) && !['ko', 'fall'].includes(p.state);
    if (on) {
      const head = this.trailHead(p);
      const last = line[line.length - 1];
      const fresh = !last || !this.trailOn[p.slot];
      if (fresh || Math.hypot(head.x - last.x, head.y - last.y, head.z - last.z) > 15) line.push({ ...head, t: TRAIL_TIME, cut: fresh });
      if (fresh && !this.trailTold) {
        this.trailTold = true;
        this.addFloater(p.x, p.y, p.z + 110, 'YOUR TRAIL BURNS ENEMIES!', p.gridColor, 1.3);
      }
    }
    this.trailOn[p.slot] = on;
    if (line.length < 2) return;
    for (const e of this.enemies) {
      if (e.burn) e.burn = Math.max(0, e.burn - dt);
      if (e.hp <= 0 || e.state === 'dead' || e.state === 'falling' || e.burn) continue;
      const wide = e.isBoss ? 70 : 24;
      const deep = e.isBoss ? 60 : flying ? 30 : 24;
      const hit = line.some((q, i) => {
        const a = line[i - 1];
        if (!a || q.cut) return false;
        if (e.x < Math.min(a.x, q.x) - wide || e.x > Math.max(a.x, q.x) + wide) return false;
        if (e.y < Math.min(a.y, q.y) - deep || e.y > Math.max(a.y, q.y) + deep) return false;
        return flying || Math.abs(e.z - q.z) < 62;
      });
      if (!hit) continue;
      e.burn = 0.5;
      this.spawnBurst(e.x, e.y, flying ? 0 : e.z + 30, p.gridColor, 20);
      if (!e.isBoss) this.addFloater(e.x, e.y, (flying ? 0 : e.z) + 96, 'TRAIL KILL!', p.gridColor, 1.1);
      this.damageEnemy(e, e.isBoss ? e.maxHp * 0.05 : e.hp * 1.5, 0, p, !e.isBoss);
    }
  }

  private addRing(p: Player, size: number): void {
    this.rings.push({ x: p.x, y: p.y - p.groundZ, t: 0, color: p.gridColor, size });
  }

  private trackJump(p: Player, dt: number): void {
    const height = p.z - p.groundZ;
    if (p.state === 'fall' || p.state === 'ko' || p.state === 'hurt') {
      p.airTime = 0;
      p.airPeak = 0;
      p.airFlips = 0;
      return;
    }
    if (height > 1) {
      if (p.airTime === 0) this.addRing(p, 120);
      p.airTime += dt;
      p.airPeak = Math.max(p.airPeak, height);
      return;
    }
    if (p.airTime > 0.3) {
      const points = Math.round(p.airPeak * 2 + p.airTime * 120 + p.airFlips * 200);
      p.jumpScore += points;
      p.score += points;
      p.bestJump = Math.max(p.bestJump, Math.round(p.airPeak));
      p.boost = Math.min(100, p.boost + 8 + p.airPeak / 14 + p.airFlips * 8);
      const word = p.airPeak > 380 ? 'SKY HIGH' : p.airPeak > 220 ? 'BIG AIR' : 'JUMP';
      this.addFloater(p.x, p.y, p.z + 92, `${word} +${points}`, '#ffe600', p.airPeak > 220 ? 1.4 : 1);
      p.landing = LANDING_TIME;
      this.addRing(p, p.airPeak > 220 ? 260 : 170);
      for (const at of [-40, 44]) this.spawnBurst(p.x + at, p.y, p.z + 2, '#cfd8e6', p.airPeak > 220 ? 9 : 5);
      if (p.airPeak > 220) {
        this.shakeTimer = 0.18;
        this.shakeStrength = 5;
        soundEngine.playSfx('heavyHit');
        this.spawnBurst(p.x, p.y, p.z, p.gridColor, 16);
      }
    }
    p.airTime = 0;
    p.airPeak = 0;
    p.airFlips = 0;
  }

  private checkAmbush(stage: StageConfig): boolean {
    const next = stage.ambushes?.[this.ambushIndex];
    const lead = this.players.find((p) => p.riding && p.hp > 0 && p.state !== 'fall' && p.state !== 'ko');
    if (!next || !lead || this.raceFinishTimer > 0) return false;
    if (lead.x < next.at * finishLineX(stage) || lead.z > lead.groundZ + 1) return false;
    if (this.enemies.some((e) => e.state !== 'dead') || this.patrolLeft > 0 || lead.x > finishLineX(stage) - 1500) return false;
    if (this.roadChallenges.some((c) => c.x + c.half > lead.x - 150 && c.x - c.half < lead.x + 1000)) return false;
    this.ambushIndex++;
    this.povPrompt = { kills: next.kills, wave: false };
    soundEngine.playSfx('bossWarn');
    return true;
  }

  private fightNear(p: Player): boolean {
    return this.enemies.some((e) => e.hp > 0 && e.state !== 'dead' && e.state !== 'falling' && !e.doorGuard && Math.abs(e.x - p.x) < 1100);
  }

  private startPov(): void {
    if (!this.povPrompt) return;
    this.pov = new PovFight(this.currentStage(), this.povPrompt.kills, this.realm, this.difficulty);
    this.pov.hint = this.currentStage().mode === 'plane'
      ? this.hint('CROSSHAIR ON THE ENEMY, THEN [K] | [CTRL] DODGE | [U] SPECIAL', 'AIM WITH THE STICK, HOLD ATK | DODGE SHOTS')
      : this.hint('CROSSHAIR ON THE ENEMY, THEN [K] | [CTRL] DODGE | [SPACE] JUMP BARRIERS', 'AIM WITH THE STICK, HOLD ATK | DODGE SHOTS | JUMP BARRIERS');
    this.povShift = { t: 0, dir: 1 };
    this.povWave = this.povPrompt.wave;
    for (const p of this.players) p.specialTimer = 0;
    this.povPrompt = null;
    this.enemies = [];
    this.projectiles = [];
    this.trails = [[], []];
    this.shakeTimer = 0;
    soundEngine.playSfx('menuConfirm');
  }

  private updatePov(dt: number, fight: PovFight): void {
    for (const p of this.players) {
      p.invulnTimer = Math.max(0, p.invulnTimer - dt);
      p.flashTimer = Math.max(0, p.flashTimer - dt);
      p.gp = Math.min(p.maxGp, p.gp + dt * 2.2);
      p.stateTimer -= dt;
      if (p.stateTimer > 0) continue;
      if (p.state === 'hurt') p.state = 'idle';
      if (p.state === 'ko' && p.lives > 0) {
        p.hp = p.maxHp;
        p.state = 'idle';
        p.invulnTimer = 2.2;
      }
    }
    const pilot = this.players.find((p) => p.lives > 0 || p.hp > 0) ?? this.players[0];
    const inp = this.input.getPlayerInput(pilot.slot, this.twoPlayer);
    const alive = pilot.state !== 'ko';
    if (alive && (inp.specialPressed || this.mouseSpecialQueued)) this.startSpecial(pilot);
    const charge = 1 - pilot.specialTimer / SPECIAL_TIME;
    pilot.specialTimer = Math.max(0, pilot.specialTimer - dt);
    const blast = charge < 0.45 && 1 - pilot.specialTimer / SPECIAL_TIME >= 0.45;
    fight.update(
      dt,
      {
        mx: alive ? inp.mx : 0,
        my: alive ? inp.my : 0,
        fire: alive && (inp.touchLight || inp.heavy || inp.gunPressed || this.mouseLightQueued || this.mouseHeld),
        heavy: alive && (inp.discPressed || this.mouseHeavyQueued),
        dodge:
          alive &&
          (inp.dodgePressed ||
            this.input.wasPressed('ControlLeft') ||
            this.input.wasPressed('ControlRight')),
        jump: alive && inp.jumpPressed,
        blast,
      },
      {
        hurt: (damage) => this.damagePlayer(pilot, damage, 0),
        kill: () => {
          this.scoreKill(pilot, 350, false);
          pilot.gp = Math.min(pilot.maxGp, pilot.gp + 4);
          pilot.boost = Math.min(100, pilot.boost + 8);
          this.sessionDefeated++;
          this.grantXp(pilot, 24);
          p1AddBits(this.players[0], 6);
        },
        dodged: () => (pilot.score += 60),
        sfx: (id) => soundEngine.playSfx(id),
      }
    );
    pilot.ammo = fight.ammoShare * MAX_AMMO;
    pilot.reloading = fight.reloading;
    pilot.discs = fight.discs;
    this.updateFloaters(dt);
    this.mouseLightQueued = false;
    this.mouseHeavyQueued = false;
    this.mouseSpecialQueued = false;

    if (this.players.every((p) => p.lives <= 0 && p.hp <= 0)) {
      this.pov = null;
      this.persistSave();
      this.gameOverIndex = 0;
      this.screen = 'gameover';
      soundEngine.playMusic('none');
      return;
    }
    if (fight.done) {
      this.povShift = { t: 0, dir: -1 };
      this.povFrom = this.players.map((p) => p.x);
      this.particles = [];
      this.floaters = [];
    }
  }

  private updatePovShift(dt: number, shift: { t: number; dir: 1 | -1 }): void {
    shift.t += dt;
    if (shift.dir < 0) this.arriveFromPov(Math.min(1, shift.t / POV_LEAVE));
    if (shift.t < (shift.dir > 0 ? POV_ENTER : POV_LEAVE)) return;
    this.povShift = null;
    if (shift.dir > 0) return;
    for (const p of this.players) {
      p.reloading = false;
      p.specialTimer = 0;
    }

    const pilot = this.players.find((p) => p.lives > 0 || p.hp > 0) ?? this.players[0];
    this.pov = null;
    this.raceEnemyTimer = 2.4;
    for (const p of this.players) p.invulnTimer = Math.max(p.invulnTimer, 1.2);
    soundEngine.playSfx('levelUp');
    this.addFloater(pilot.x, pilot.y, pilot.z + 96, 'AMBUSH CLEARED!', '#6eff3d', 1.2);
    if (this.povWave) {
      this.waveIndex++;
      this.waveSpawned = false;
      this.waveCleared = false;
      this.goArrowTimer = 2;
    }
  }

  // The fight covered ground: come back further down the road, still rolling in
  private arriveFromPov(k: number): void {
    const plane = this.currentStage().mode === 'plane';
    const far = plane ? POV_FLIGHT : AMBUSH_TRAVEL;
    const left = 1 - k;
    for (const p of this.players) {
      p.x = this.povFrom[p.slot] + far - 420 * left - 800 * left * left;
      if (p.hp > 0) p.facing = 1;
    }
    const length = this.currentStage().length;
    this.camX = Math.max(0, Math.min(length - this.viewW, this.players[0].x - this.leadAt));
    for (const p of this.players) this.prevRoadX[p.slot] = this.lastSafeRoadX[p.slot] = this.toRoad(p.x, p.y);
  }

  private startRaceFinish(winner: Player): void {
    this.raceFinishTimer = 1.1;
    for (const p of this.players) p1AddBits(this.players[0], Math.floor(p.jumpScore / 600));
    for (const e of this.enemies) this.spawnBurst(e.x, e.y, 30, e.color, 18);
    this.enemies = [];
    this.projectiles = this.projectiles.filter((pr) => pr.owner === 'player');
    this.spawnBurst(winner.x, winner.y, 40, '#ffe600', 40);
    soundEngine.playSfx('levelUp');
  }

  private updateJourney(dt: number): void {
    if (this.raceFinishTimer > 0) return;
    const player = this.players[0];
    if (!player || player.state === 'swing' || player.state === 'jetpack') return;
    if (this.patrols.length && this.toRoad(player.x, player.y) > this.patrols[0]) {
      this.patrols.shift();
      this.patrolLeft = [6, 8, 10][this.difficulty] + (this.twoPlayer ? 1 : 0);
      this.raceEnemyTimer = 0;
      this.bossBannerText = 'PATROL AHEAD';
      this.bossBannerTimer = 1.6;
      this.bannerIsHint = false;
      soundEngine.playSfx('bossWarn');
    }
    this.raceEnemyTimer -= dt;
    if (this.patrolLeft <= 0 || this.raceEnemyTimer > 0) return;
    if (this.enemies.filter((e) => e.hp > 0).length >= [4, 5, 6][this.difficulty]) return;
    const kind: EnemyKind = this.raceEnemyCount % 2 === 0 ? 'cyber_ninja' : 'roller_bot';
    const ahead = this.patrolLeft % 3 !== 0;
    const x = player.x + (ahead ? 470 : -380);
    if (this.roadChallenges.some((c) => Math.abs(this.toRoad(x, player.y) - c.x) < c.half + 60)) return;
    const y = Math.max(Y_MIN + 10, Math.min(Y_MAX - 10, player.y + (Math.random() - 0.5) * 150));
    const enemy = this.createEnemy(kind, x, y);
    enemy.tactic = 'rush';
    enemy.speed *= 1.55;
    enemy.attackCooldown = ahead ? 1.2 : 0.5;
    this.enemies.push(enemy);
    this.raceEnemyCount++;
    this.patrolLeft--;
    this.raceEnemyTimer = 0.75;
  }

  private modeOf(p: Player): StageMode {
    const mode = this.currentStage().mode;
    return (mode === 'cycle' || mode === 'car') && !p.riding ? 'foot' : mode;
  }

  private get racing(): boolean {
    const mode = this.currentStage().mode;
    return mode === 'cycle' || mode === 'car';
  }

  private startMount(p: Player): void {
    p.state = 'mount';
    p.stateTimer = 0.85;
    p.vz = 0;
    p.sprinting = false;
    p.facing = 1;
    soundEngine.playSfx('powerup');
    this.spawnBurst(p.x, p.y, 10, p.gridColor, 22);
  }

  private reachableAnchor(p: Player): { challenge: RoadChallenge; anchor: number } | null {
    if (this.waitForFight(p)) return null;
    const roadX = this.toRoad(p.x, p.y);
    for (const challenge of this.roadChallenges) {
      if (challenge.kind !== 'chasm' || Math.abs(roadX - challenge.x) > challenge.half + 200) continue;
      const anchor = chasmAnchors(challenge, this.worldTime).findIndex((a) => a.x > roadX + 10 && this.inReach(p, a));
      if (anchor >= 0) return { challenge, anchor };
    }
    return null;
  }

  private inReach(p: Player, a: Anchor): boolean {
    return Math.hypot(a.x - this.toRoad(p.x, p.y), a.z - p.z) <= ROPE_REACH;
  }

  private closeVehicle(p: Player): void {
    if (p.riding) {
      this.closing.push({ p, x: p.x, y: p.y - p.z, t: 0 });
      soundEngine.playSfx('powerup');
    }
    p.riding = false;
  }

  private startSwing(p: Player, challenge: RoadChallenge, anchor: number): void {
    const a = chasmAnchors(challenge, this.worldTime)[anchor];
    const dx = this.toRoad(p.x, p.y) - a.x;
    const dz = a.z - p.z;
    this.swings[p.slot] = {
      challenge,
      anchor,
      t: 0,
      fromAngle: Math.atan2(dx, dz),
      fromLength: Math.hypot(dx, dz),
      queued: false,
    };
    this.closeVehicle(p);
    p.boosting = false;
    p.sprinting = false;
    p.state = 'swing';
    p.rope = a;
    p.facing = 1;
    p.fling = 0;
    p.dodgeRollTimer = 0;
    soundEngine.playSfx('discThrow');
    this.spawnBurst(p.x, p.y, p.z + 60, p.gridColor, 12);
    if (anchor > 0) this.award(p, 100 * anchor, `ROPE CHAIN x${anchor + 1}`, p.gridColor);
  }

  private reachableSkyway(p: Player): RoadChallenge | null {
    if (this.waitForFight(p)) return null;
    const roadX = this.toRoad(p.x, p.y);
    const flying = p.z > p.groundZ + 5;
    if (flying && this.outOfFuel[p.slot]) return null;
    return (
      this.roadChallenges.find(
        (c) => c.kind === 'skyway' && roadX > c.x - c.half - (flying ? 420 : 210) && roadX < (flying ? c.x + c.half - 80 : c.x - c.half + 60)
      ) ?? null
    );
  }

  private waitForFight(p: Player): boolean {
    return p.state !== 'swing' && p.z <= p.groundZ + 5 && this.fightNear(p) && this.holdTimer < 25;
  }

  private startFlight(p: Player, challenge: RoadChallenge): void {
    this.flights[p.slot] = { challenge, taken: new Set() };
    this.closeVehicle(p);
    p.boosting = false;
    p.sprinting = false;
    p.state = 'jetpack';
    p.fuel = 100;
    p.facing = 1;
    const jumped = p.z > p.groundZ + 5;
    p.vz = jumped ? Math.max(-60, Math.min(260, p.vz)) : 300;
    p.vx = jumped ? 380 : 200;
    p.z = Math.max(p.z, p.groundZ + 4);
    p.dodgeRollTimer = 0;
    soundEngine.playSfx('special');
    this.spawnBurst(p.x, p.y, 10, '#ff9500', 24);
  }

  private updateFlight(p: Player, dt: number, mx: number, my: number, climb: boolean, hurry: boolean): void {
    const flight = this.flights[p.slot];
    if (!flight) {
      p.state = 'jump';
      return;
    }
    const c = flight.challenge;
    const speed = 330 + mx * 110 + (hurry ? 110 : 0);
    p.vx += (speed - p.vx) * Math.min(1, dt * 5);
    const lift = my < -0.15 || climb ? 260 * Math.max(-my, climb ? 1 : 0) : my > 0.15 ? -260 * my : Math.sin(this.worldTime * 3) * 18;
    p.vz += (lift - p.vz) * Math.min(1, dt * 6);
    p.z += p.vz * dt;
    if (p.z < 34) {
      p.z = 34;
      p.vz = 0;
    } else if (p.z > 300) {
      p.z = Math.max(300, p.z - (p.z - 300) * Math.min(1, dt * 4) - 40 * dt);
      p.vz = Math.min(0, p.vz);
    }
    p.y += (392 - p.y) * Math.min(1, dt * 5);
    const from = this.toRoad(p.x, p.y);
    let roadX = from + p.vx * dt;
    let crashed = false;
    for (const w of skywayWalls(c)) {
      const edge = w.x - 34;
      const beyond = w.x + 34;
      const level = p.z + 40;
      if (roadX <= edge || roadX >= beyond || level + 26 <= w.from || level - 30 >= w.to) continue;
      if (from <= edge + 1) {
        crashed = p.vx > 120;
        roadX = edge;
        if (crashed) p.vx = -240;
      } else if (from >= beyond - 1) roadX = beyond;
      else {
        p.z = w.from < 0 ? w.to - 10 : w.from - 66;
        p.vz = 0;
      }
    }
    p.x = this.fromRoad(roadX, p.y);
    p.groundZ = 0;
    this.prevRoadX[p.slot] = roadX;
    p.fuel = Math.max(0, p.fuel - (hurry ? 14 : 11) * dt);
    if (Math.random() < dt * 50) this.spawnBurst(p.x - 14, p.y, p.z + 20, Math.random() < 0.5 ? '#ff9500' : '#ffe600', 1);

    const middle = p.z + 40;
    skywayFuel(c).forEach((h, i) => {
      if (flight.taken.has(i) || Math.abs(h.x - roadX) > 34 || Math.abs(h.z - middle) > 52) return;
      flight.taken.add(i);
      p.fuel = Math.min(100, p.fuel + 40);
      p.score += 150;
      soundEngine.playSfx('powerup');
      this.addFloater(p.x, p.y, p.z + 96, '+FUEL', '#6eff3d', 1);
    });
    const mined = skywayMines(c, this.worldTime).some((m) => Math.abs(m.x - roadX) < 32 && Math.abs(m.z - middle) < 50);
    if (p.invulnTimer <= 0 && (mined || crashed)) {
      this.damagePlayer(p, (mined ? 22 : 18) * (this.racing ? 0.6 : 1), 0);
      p.vx = crashed ? -240 : 90;
      if (crashed) this.showChallengeHint(p, 'SOLID WALL // FLY AROUND IT', '#ffe600');
      this.shakeTimer = 0.25;
      this.shakeStrength = 8;
      soundEngine.playSfx('heavyHit');
      this.spawnBurst(p.x, p.y, p.z + 40, '#ff4a3c', 26);
      if ((p.state as string) === 'hurt') p.state = 'jetpack';
    }
    if ((p.state as string) !== 'jetpack') {
      this.flights[p.slot] = null;
      return;
    }
    if (roadX > c.x + c.half + 40) {
      this.flights[p.slot] = null;
      p.state = 'jump';
      p.vz = Math.min(0, p.vz);
      p.fling = 210;
      this.jumpsUsed[p.slot] = 2;
    } else if (p.fuel <= 0) {
      this.flights[p.slot] = null;
      p.state = 'jump';
      p.fling = 0;
      this.outOfFuel[p.slot] = true;
      this.jumpsUsed[p.slot] = 2;
      this.addFloater(p.x, p.y, p.z + 96, 'OUT OF FUEL!', '#ff3b3b', 1.2);
    }
  }

  private updateSwing(p: Player, dt: number, action: boolean): void {
    const swing = this.swings[p.slot];
    if (!swing) {
      p.state = 'jump';
      return;
    }
    const before = Math.floor(swing.t);
    swing.t += dt / 0.95;
    if (action && swing.t > 0.35) swing.queued = true;
    const half = Math.floor(swing.t);
    const ease = (1 - Math.cos(Math.PI * (swing.t - half))) / 2;
    const start = half === 0 ? swing.fromAngle : half % 2 ? ROPE_ARC : -ROPE_ARC;
    const end = half % 2 ? -ROPE_ARC : ROPE_ARC;
    const angle = start + (end - start) * ease;
    const length = swing.fromLength + (ROPE_LENGTH - swing.fromLength) * Math.min(1, swing.t * 2.2);
    const anchors = chasmAnchors(swing.challenge, this.worldTime);
    p.rope = anchors[swing.anchor];
    p.y += (392 - p.y) * Math.min(1, dt * 5);
    const roadX = p.rope.x + Math.sin(angle) * length;
    p.z = Math.max(4, p.rope.z - Math.cos(angle) * length);
    p.x = this.fromRoad(roadX, p.y);
    p.ropeTilt = -angle * 0.75;
    p.groundZ = 0;
    this.prevRoadX[p.slot] = roadX;

    const atPeak = half > before && half % 2 === 1;
    const next = anchors[swing.anchor + 1];
    if (atPeak && swing.queued) {
      if (next && this.inReach(p, next)) {
        this.startSwing(p, swing.challenge, swing.anchor + 1);
        return;
      }
      if (!next) {
        this.releaseRope(p, 380);
        const air = (380 + Math.sqrt(380 * 380 + 2500 * p.z)) / 1250;
        const gap = swing.challenge.x + swing.challenge.half + 75 - roadX;
        p.fling = Math.max(300, Math.min(900, gap / air));
        return;
      }
    }
    if (swing.t >= ROPE_HOLD) {
      this.releaseRope(p, 120);
      this.addFloater(p.x, p.y, p.z + 90, 'GRIP LOST!', '#ff3b3b', 1.1);
    }
  }

  private releaseRope(p: Player, vz: number): void {
    this.swings[p.slot] = null;
    p.rope = null;
    p.ropeTilt = 0;
    p.state = 'jump';
    p.vz = vz;
    this.jumpsUsed[p.slot] = 2;
  }

  private updatePortals(dt: number): void {
    if (this.warp) {
      this.warp.t += dt;
      if (this.warp.t > 1.1) this.warp = null;
    }
    const plane = this.currentStage().mode === 'plane';
    const lead = Math.max(...this.players.map((p) => (plane ? p.x : this.toRoad(p.x, p.y))));
    const busy = (this.waveSpawned && !this.waveCleared) || this.doorGuardActive;
    for (const portal of this.portals) {
      if (portal.used) {
        portal.open = Math.max(0, portal.open - dt * 1.6);
        continue;
      }
      if (busy || lead < portal.x - Math.min(760, this.viewW - this.leadAt - 150)) break; // opens in full view
      if (portal.open === 0) soundEngine.playSfx('special');
      portal.open = Math.min(1, portal.open + dt * 1.5);
      if (plane) {
        for (const p of this.players) {
          if (p.x < portal.x - 340 || p.x > portal.x + 60) continue;
          const y = Math.max(170, Math.min(390, p.y));
          p.y += (y - p.y) * Math.min(1, dt * 9);
        }
      }
      if (lead >= portal.x && portal.open > 0.6) {
        portal.used = true;
        this.warp = { t: 0, x: portal.x, from: this.realm };
        this.realm = portal.to;
        this.shakeTimer = 0.35;
        this.shakeStrength = 6;
        soundEngine.playSfx('levelUp');
      }
      break;
    }
  }

  private updateView(dt: number): void {
    const p = this.players.find((q) => q.hp > 0) ?? this.players[0];
    const far = p.state === 'swing' || p.state === 'jetpack' || p.riding || this.currentStage().mode === 'plane';
    const want = this.zoomed ? (far ? 1.18 : ZOOM) : 1;
    const v = this.view;
    v.z += (want - v.z) * Math.min(1, dt * 5);
    if (Math.abs(v.z - want) < 0.002) v.z = want;
    const halfW = this.viewW / 2 / v.z;
    const halfH = H / 2 / v.z;
    // The closer view stays put and only gives way when the fighter nears its edge
    const px = p.x - this.camX;
    const py = p.y - p.z + this.camY;
    const x = Math.max(px + 190 - halfW, Math.min(px - 190 + halfW, this.viewW * 0.47));
    const y = Math.max(py + 40 - halfH, Math.min(py - 130 + halfH, 300 + Math.min(0, this.camY) * 0.6));
    const k = Math.min(1, dt * 4);
    v.x = Math.max(halfW, Math.min(this.viewW - halfW, v.x + (x - v.x) * k));
    v.y = Math.max(halfH, Math.min(H - halfH, v.y + (y - v.y) * k));
  }

  private unzoom(at: { x: number; y: number }): { x: number; y: number } {
    const { x, y, z } = this.view;
    return z === 1 ? at : { x: x + (at.x - this.viewW / 2) / z, y: y + (at.y - H / 2) / z };
  }

  private stepCamera(dt: number, x: number, y: number, z: number, speed = 5): void {
    const k = Math.min(1, dt * speed);
    this.cam.x += (x - this.cam.x) * k;
    this.cam.y += (y - this.cam.y) * k;
    this.cam.z += (z - this.cam.z) * k;
  }

  private startCine(boss: boolean): void {
    this.cineT = 0;
    this.cineBoss = boss;
    this.cam = { x: this.viewW / 2, y: H / 2, z: 1 };
  }

  private updateEncounter(dt: number): void {
    this.cineT += dt;
    const t = this.cineT;
    const stage = this.currentStage();
    const wave = stage.waves[this.waveIndex];
    if (wave) {
      const lock = Math.max(0, Math.min(stage.length - this.viewW, wave.lockX - this.viewW * 0.5));
      this.camX += (lock - this.camX) * Math.min(1, dt * 6);
    }
    this.camY += (0 - this.camY) * Math.min(1, dt * 9);
    for (const p of this.players) {
      p.animTime += dt;
      if (['ko', 'fall', 'swing', 'jetpack'].includes(p.state)) continue;
      p.z = Math.max(p.groundZ, p.z - 700 * dt);
      p.vz = 0;
      p.sprinting = false;
      p.state = 'ready';
      p.facing = 1;
      this.prevRoadX[p.slot] = this.toRoad(p.x, p.y);
    }
    const boss = this.enemies.find((e) => e.isBoss);
    const hero = this.players.find((p) => p.hp > 0) ?? this.players[0];
    const lift = stage.mode === 'plane' ? 0 : 52;
    for (const e of this.enemies) {
      e.animTime += dt;
      e.facing = e.x > hero.x ? -1 : 1;
      e.taunt = e.isBoss && t > 0.5 && t < 2.1;
    }
    this.updateParticles(dt);
    this.updateFloaters(dt);
    if (this.cineBoss && boss) {
      if (t < 2.4) {
        this.stepCamera(dt, boss.x - this.camX, boss.y - lift, 2.1);
        if (t > 0.5 && t - dt <= 0.5) {
          this.shakeTimer = 0.6;
          this.shakeStrength = 7;
          soundEngine.playSfx('heavyHit');
          this.spawnBurst(boss.x, boss.y, 40, boss.color, 40);
        }
      } else if (t < 4.2) this.stepCamera(dt, hero.x - this.camX, hero.y - lift, 2.1, 7);
      else this.stepCamera(dt, this.viewW / 2, H / 2, 1);
    } else if (t < 0.9) {
      this.stepCamera(dt, hero.x - this.camX, hero.y - lift, 1.5, 6);
    } else {
      this.stepCamera(dt, this.viewW / 2, H / 2, 1, 8);
    }
    if (this.shakeTimer > 0) this.shakeTimer -= dt;
    if (t > (this.cineBoss ? 5.2 : 1.6) || (t > 0.3 && this.input.wasPressed('Enter'))) this.endEncounter();
  }

  private endEncounter(): void {
    for (const p of this.players) if (p.state === 'ready') p.state = 'idle';
    for (const e of this.enemies) e.taunt = false;
    this.mouseLightQueued = false;
    this.screen = 'playing';
    if (!this.cineBoss) soundEngine.playMusic(this.currentStage().music);
  }

  private stageBonus(): void {
    const p = this.players.find((q) => q.hp > 0) ?? this.players[0];
    const quick = Math.max(0, Math.round((420 - this.stageTime) * 10));
    this.bonuses = [['TIME', quick], ['LIVES', Math.max(0, p.lives) * 500]];
    if (!this.stageHurt) this.bonuses.push(['NO DAMAGE', 5000]);
    for (const [, points] of this.bonuses) p.score += points;
  }

  private startWin(): void {
    this.stageBonus();
    this.closing = [];
    soundEngine.playMusic('victory');
    this.screen = 'cutscene';
    this.startCine(false);
    this.enemies = [];
    this.projectiles = [];
    this.floaters = [];
    this.parked = [];
    this.hitStop = 0;
    this.bossBannerTimer = 0;
    this.goArrowTimer = 0;
    this.challengeHintTimer = 0;
    for (const p of this.players) {
      if (p.hp <= 0 && p.lives > 0) p.hp = p.maxHp;
      if (p.hp <= 0) continue;
      p.state = 'idle';
      p.facing = 1;
      p.flashTimer = 0;
      p.invulnTimer = 0;
      p.gunCooldown = 0;
      p.batTimer = 0;
      p.specialTimer = 0;
      p.dodgeRollTimer = 0;
      p.boosting = false;
      p.rope = null;
      p.fling = 0;
      p.turret.up = 0;
      p.vx = 0;
      p.vy = 0;
      this.swings[p.slot] = null;
    }
  }

  private updateWin(dt: number): void {
    this.cineT += dt;
    this.camY += (0 - this.camY) * Math.min(1, dt * 9);
    if (this.shakeTimer > 0) this.shakeTimer -= dt;
    this.updateParticles(dt);
    const mode = this.currentStage().mode;
    for (const p of this.players) {
      if (p.hp <= 0) continue;
      p.animTime += dt;
      const t = this.cineT - p.slot * 0.18;
      if (mode === 'plane') this.flyWin(p, t, dt);
      else this.cheerWin(p, t, dt);
    }
    if (Math.floor(this.cineT / 0.3) !== Math.floor((this.cineT - dt) / 0.3) && this.cineT > 1.6) {
      const color = GRID_COLORS[Math.floor(Math.random() * GRID_COLORS.length)];
      this.spawnBurst(this.camX + this.cam.x + (Math.random() - 0.5) * 460, 392, 110 + Math.random() * 150, color, 26);
    }
    const hero = this.players.find((p) => p.hp > 0) ?? this.players[0];
    if (this.racing) this.camX += Math.max(0, hero.x - this.viewW * 0.5 - this.camX) * Math.min(1, dt * 5);
    const leaving = mode === 'plane' && this.cineT > 2.6;
    const lift = mode === 'plane' ? 0 : 56;
    if (leaving) this.stepCamera(dt, this.viewW / 2, H / 2, 1);
    else this.stepCamera(dt, hero.x - this.camX + (this.twoPlayer ? 20 : 0), hero.y - lift, this.cineT < 0.8 ? 1.25 : mode === 'plane' ? 1.5 : 1.95, 3.6);
    if (this.cineT > WIN_TIME + (this.racing ? DISMOUNT + 0.4 : 0) || (this.cineT > 0.6 && this.input.wasPressed('Enter'))) this.finishStage();
  }

  private cheerWin(p: Player, time: number, dt: number): void {
    let t = time;
    p.groundZ = 0;
    const edge = this.camX + this.viewW - 170;
    if (this.racing && this.parked.every((v) => v.p !== p)) {
      p.z = Math.max(0, p.z - 700 * dt);
      p.x += Math.max(0, 1.1 - t) * 330 * dt;
      p.tilt = -0.34 * Math.sin(Math.PI * Math.max(0, Math.min(1, t / 1.1)));
      if (t < 1.1 && p.riding) return;
      p.tilt = 0;
      p.riding = false;
      this.parked.push({ p, x: p.x, y: p.y, t: 0 });
      soundEngine.playSfx('jump');
    }
    const ride = this.parked.find((v) => v.p === p);
    if (ride && ride.t < DISMOUNT) {
      // Climb out of the seat, then drop down in front of the vehicle
      ride.t += dt;
      const k = Math.min(1, ride.t / DISMOUNT);
      const seat = this.currentStage().mode === 'car' ? 22 : 34;
      const out = Math.max(0, (k - 0.3) / 0.7);
      p.state = 'jump';
      p.sprinting = false;
      p.x = ride.x - 6 + 92 * out;
      p.y = ride.y + 16 * out;
      p.z = k < 0.3 ? seat + 46 * (k / 0.3) : (seat + 46) * (1 - out) + Math.sin(Math.PI * out) * 62;
      if (k >= 1) {
        p.z = 0;
        this.addRing(p, 90);
        soundEngine.playSfx('punch');
      }
      return;
    }
    if (this.racing) t -= 1.1 + DISMOUNT - 0.7;
    if (t < 0.7) {
      p.state = 'walk';
      p.sprinting = true;
      p.z = Math.max(0, p.z - 700 * dt);
      p.x = Math.min(edge, p.x + 250 * dt);
    } else if (t < 1.4) {
      const k = (t - 0.7) / 0.7;
      p.sprinting = false;
      p.state = 'dodge';
      p.dodgeRollTimer = 0.72 * (1 - k);
      p.z = Math.sin(Math.PI * k) * 125;
      p.x = Math.min(edge, p.x + 170 * dt);
    } else if (t < 2.1) {
      if (p.state !== 'land') {
        this.shakeTimer = 0.25;
        this.shakeStrength = 6;
        soundEngine.playSfx('heavyHit');
        this.spawnBurst(p.x, p.y, 4, p.gridColor, 30);
      }
      p.state = 'land';
      p.stateTimer = 2.1 - t;
      p.dodgeRollTimer = 0;
      p.z = 0;
    } else {
      p.state = 'cheer';
      p.invulnTimer = 0;
    }
  }

  private flyWin(p: Player, t: number, dt: number): void {
    const k = Math.min(1, dt * 3);
    p.vy = 0;
    if (t < 2.6) {
      p.x += (this.camX + this.viewW * 0.42 - p.x) * k;
      p.y += (250 + p.slot * 80 + Math.sin(t * 3) * 26 - p.y) * k;
      p.dodgeRollTimer = t > 0.5 && t < 2.1 ? 0.72 * (1 - (((t - 0.5) / 0.8) % 1)) : 0;
    } else {
      p.x += (t - 2.6) * 1500 * dt;
      p.y -= (t - 2.6) * 130 * dt;
      p.boosting = true;
    }
    if (Math.random() < dt * 60) this.spawnBurst(p.x - 40, p.y, 0, p.gridColor, 2);
  }

  private heroLanding(p: Player): void {
    p.fling = 0;
    p.state = 'land';
    p.stateTimer = 0.7;
    p.vx = 0;
    p.score += 300;
    this.shakeTimer = 0.3;
    this.shakeStrength = 9;
    soundEngine.playSfx('heavyHit');
    for (let i = 0; i < 2; i++) this.spawnBurst(p.x, p.y, 4, i ? '#cfd8e6' : p.gridColor, 26);
    this.addFloater(p.x, p.y, p.z + 84, 'HERO LANDING! +300', '#ffe600', 1.2);
  }

  private updateTurret(p: Player, dt: number): void {
    const t = p.turret;
    t.flash = Math.max(0, t.flash - dt * 9);
    const target = p.riding ? this.aimTarget(p) : undefined;
    const near = target && Math.abs(target.x - p.x) < 640 ? target : undefined;
    const want = near ? (near.x >= p.x ? 1 : -1) : t.dir;
    if (!near && p.gunCooldown <= 0) t.up = Math.max(0, t.up - dt * 3);
    else if (want !== t.dir) {
      t.up -= dt * 9;
      if (t.up <= 0) {
        t.up = 0;
        t.dir = want;
      }
    } else t.up = Math.min(1, t.up + dt * 6);
    const aim = near ? Math.atan2(near.y - p.y, Math.abs(near.x - p.x)) : 0;
    t.tilt += (Math.max(-0.5, Math.min(0.5, aim)) - t.tilt) * Math.min(1, dt * 12);
  }

  private fireTurret(p: Player): { x: number; z: number } {
    const t = p.turret;
    t.dir = p.facing;
    t.up = 1;
    t.flash = 1;
    const mount = this.modeOf(p) === 'car' ? TURRET_MOUNT.car : TURRET_MOUNT.bike;
    return {
      x: p.x + ((p.facing > 0 ? mount[0] : mount[1]) + p.facing * 34) * RIDE_SCALE,
      z: p.z + (15 - mount[2]) * RIDE_SCALE,
    };
  }

  private toRoad(x: number, y: number): number {
    return screenToRoad(x - this.camX, y, this.camX, this.viewW);
  }

  private fromRoad(roadX: number, y: number): number {
    return this.camX + roadToScreen(roadX, y, this.camX, this.viewW);
  }

  private enforceStageChallenges(p: Player): void {
    if (p.state === 'fall' || p.state === 'ko' || p.state === 'swing' || p.state === 'jetpack' || this.roadChallenges.length === 0) return;
    const from = this.prevRoadX[p.slot];
    const wanted = this.toRoad(p.x, p.y);
    const airborne = p.z > p.groundZ + 0.5 || p.vz > 0;

    const ledge = blockByLedge(this.roadChallenges, from, wanted, p.z);
    let roadX = ledge.x;
    if (ledge.hit) this.showChallengeHint(p, 'HIGH ROAD // JUMP UP!', '#ffe600');

    for (const c of this.roadChallenges) {
      if (c.kind === 'keyGate' && !c.cleared) {
        const stop = c.x - 24;
        if (from > c.x || roadX < stop) continue;
        if (this.doorOpening) {
          if (this.doorOpenProgress < 0.72) roadX = stop;
        } else if (p.keys > 0) {
          for (const teammate of this.players) teammate.keys = Math.max(0, teammate.keys - 1);
          roadX = stop;
          this.doorOpening = true;
          this.doorOpenProgress = 0;
          this.doorGuardActive = false;
          if (this.bannerIsHint) this.bossBannerTimer = 0;
          this.spawnBurst(p.x, p.y, 48, '#6eff3d', 22);
          this.addFloater(p.x, p.y, 102, 'UNLOCKING DOOR...', '#6eff3d', 1);
          soundEngine.playSfx('powerup');
        } else {
          roadX = stop;
          this.showChallengeHint(p, 'LOCKED DOOR // FIND KEY FROM 3 GUARDS', '#ff3b3b');
        }
      } else if ((c.kind === 'gap' || isRoadEnd(c)) && !airborne) {
        const left = c.x - c.half;
        const right = c.x + c.half;
        if (roadX <= left || roadX >= right) continue;
        if (from <= left || from >= right) {
          roadX = from <= left ? left : right;
          this.showChallengeHint(
            p,
            isRoadEnd(c) ? (this.waitForFight(p) ? 'CLEAR THE ENEMIES FIRST' : 'TOO WIDE TO JUMP // PRESS [G]') : this.racing ? 'BROKEN ROAD // JUMP TWICE OR BOOST + JUMP' : 'BROKEN ROAD // JUMP TWICE OR RUN + JUMP',
            '#ffe600'
          );
        } else if (right - roadX < 14) {
          roadX = right;
        } else if (roadX - left < 14) {
          roadX = left;
        } else {
          p.fallReturnX = this.lastSafeRoadX[p.slot] <= c.x ? left - 28 : right + 28;
          p.state = 'fall';
          p.stateTimer = 0.48;
          p.vx = 0;
          p.vy = 0;
          p.vz = -180;
          p.fling = 0;
          this.showChallengeHint(
            p,
            c.kind === 'chasm' ? 'PRESS [G] WHILE SWINGING FOR THE NEXT ROPE' : c.kind === 'skyway' ? 'PRESS [G] IN THE AIR FOR THE JETPACK' : this.racing ? 'FELL SHORT // JUMP TWICE OR BOOST + JUMP' : 'FELL SHORT // JUMP TWICE OR RUN + JUMP',
            '#ff3b3b'
          );
          this.prevRoadX[p.slot] = p.fallReturnX;
          return;
        }
      } else if (c.kind === 'bar' || c.kind === 'blocks') {
        const tall = barrierHeight(c, p.y);
        const left = c.x - c.half - 16;
        const right = c.x + c.half + 16;
        if (!tall || p.z >= tall - 6 || roadX <= left || roadX >= right) continue;
        const outside = from <= left || from >= right;
        const back = (outside ? from : roadX) < c.x;
        roadX = back ? left - 2 : right + 2;
        if (outside && Math.abs(p.vx) > 60 && p.invulnTimer <= 0) {
          this.damagePlayer(p, p.riding ? 14 : 10, back ? -230 : 230);
          soundEngine.playSfx('heavyHit');
          this.spawnBurst(p.x, p.y, 24, c.kind === 'bar' ? '#ffc21a' : '#ff5a3c', 18);
          this.showChallengeHint(p, c.kind === 'bar' ? 'JUMP OVER IT!' : 'GO ROUND IT OR JUMP HIGH!', '#ffe600');
        }
      } else if (c.kind === 'ramp' && !airborne && p.riding) {
        const lip = c.x + c.half;
        if (from <= lip && roadX > lip && p.z > 20) {
          p.vz = p.boosting ? 1120 : 760;
          p.state = 'jump';
          soundEngine.playSfx('jump');
          this.spawnBurst(p.x, p.y, p.z, p.gridColor, 12);
        }
      }
    }

    if (roadX !== wanted) {
      p.x = this.fromRoad(roadX, p.y);
      p.vx = 0;
    }
    this.prevRoadX[p.slot] = roadX;
    p.groundZ = groundHeight(this.roadChallenges, roadX);
    if (!airborne && p.z > p.groundZ && p.z - p.groundZ < AUTO_STEP) p.z = p.groundZ;
    if (!airborne && !gapAt(this.roadChallenges, roadX)) this.lastSafeRoadX[p.slot] = roadX;

    const onGround = p.vz <= 0 && p.z <= p.groundZ;
    if (onGround) p.z = p.groundZ;
    const slope = groundHeight(this.roadChallenges, roadX + 6) - p.groundZ;
    p.tilt = onGround && slope !== 0 && Math.abs(slope) < 4 ? -p.facing * Math.atan(slope / 6) : 0;

    let next = this.roadChallenges[this.roadChallengeIndex];
    while (next && roadX > next.x + next.half && (next.kind !== 'keyGate' || next.cleared)) {
      this.roadChallengeIndex++;
      if (next.kind === 'gap' || next.kind === 'construction' || next.kind === 'bar' || next.kind === 'blocks' || isRoadEnd(next)) {
        if (next.kind === 'construction') this.award(p, 300, 'HIGH ROAD');
        else this.addFloater(p.x, p.y, p.z + 106, 'CLEARED!', p.gridColor, 1);
      }
      next = this.roadChallenges[this.roadChallengeIndex];
    }
  }

  private showChallengeHint(p: Player, text: string, color: string): void {
    if (this.challengeHintTimer > 0) return;
    this.challengeHintTimer = 1.4;
    this.addFloater(p.x, p.y, 100, this.controls.say(text), color, 0.8);
  }

  private spawnWave(lockX: number): void {
    const stage = this.currentStage();
    const wave = stage.waves[this.waveIndex];
    this.waveSpawned = true;
    this.waveCleared = false;
    this.waveHurt = false;
    this.round = 1;

    if (wave.view === 'pov') {
      this.povPrompt = { kills: wave.povKills ?? 8, wave: true };
      soundEngine.playSfx('bossWarn');
      return;
    }

    const waveCenter = Math.max(
      this.viewW * 0.5,
      Math.min(stage.length - this.viewW * 0.5, lockX)
    );

    const createWaveEnemy = (kind: EnemyKind, x: number, y: number): Enemy => this.waveEnemy(kind, x, y, waveCenter);

    for (const sp of wave.spawns) {
      this.enemies.push(createWaveEnemy(sp.kind, waveCenter + sp.offsetX, sp.y));
      if (!wave.isBossWave && this.difficulty >= 1) {
        const supportKind: EnemyKind =
          this.difficulty === 2 && sp.kind !== 'drone'
            ? 'cyber_ninja'
            : sp.kind === 'byte_punk'
            ? 'roller_bot'
            : sp.kind;
        this.enemies.push(
          createWaveEnemy(
            supportKind,
            waveCenter - sp.offsetX * 0.72,
            Math.max(SKY_Y_MIN, Math.min(SKY_Y_MAX, sp.y + (sp.offsetX % 2 === 0 ? 28 : -28)))
          )
        );
      }
    }

    const kinds = wave.spawns.map((sp) => sp.kind).filter((kind) => !kind.startsWith('boss_'));
    if (!kinds.length) kinds.push(stage.mode === 'plane' ? 'sky_jet' : 'byte_punk');
    const extra = (wave.isBossWave ? [1, 2, 3] : [2, 4, 6])[this.difficulty];
    for (let i = 0; i < extra; i++) {
      const y = stage.mode === 'plane' ? 120 + Math.random() * 280 : Y_MIN + 20 + Math.random() * (Y_MAX - Y_MIN - 40);
      this.enemies.push(createWaveEnemy(kinds[i % kinds.length], waveCenter + (i % 2 ? 1 : -1) * 320, y));
    }

    const room = ON_SCREEN[this.difficulty] + (wave.isBossWave ? 1 : 0) + (this.twoPlayer ? 1 : 0);
    this.enemies.sort((a, b) => Number(b.isBoss) - Number(a.isBoss));
    this.reserve = this.enemies.splice(room);
    this.reserveTimer = 0.8;

    if (wave.isBossWave) {
      this.bossBannerText = wave.bossTitle || 'ROGUE CHAMPION';
      this.bossBannerTimer = 3.0;
      this.bannerIsHint = false;
      [this.encounterVillainLine, this.encounterHeroLine] = BOSS_TALK[stage.id] ?? BOSS_TALK[1];
      soundEngine.playSfx('bossWarn');
      soundEngine.playMusic('boss');
    }
    this.startCine(!!wave.isBossWave);
    this.screen = 'encounter';
  }

  private waveEnemy(kind: EnemyKind, x: number, y: number, waveCenter: number): Enemy {
    const stage = this.currentStage();
    const enemy = this.createEnemy(kind, x, y);
    const hole = stage.mode === 'plane' ? undefined : gapAt(this.roadChallenges, this.toRoad(x, y));
    if (hole) enemy.x = this.fromRoad(hole.x + (this.toRoad(waveCenter, y) < hole.x ? -1 : 1) * (hole.half + 30), y);
    if (enemy.isBoss) {
      enemy.aiPhase = Math.floor(Math.random() * 3);
    } else if (
      kind !== 'drone' &&
      kind !== 'sky_jet' &&
      kind !== 'sky_turret'
    ) {
      const role = Math.random();
      enemy.tactic = role < 0.46 ? 'rush' : role < 0.78 ? 'flank' : 'wait';
    }
    return enemy;
  }

  private roundsOf(wave: { isBossWave?: boolean; view?: string }): number {
    return wave.isBossWave || wave.view === 'pov' ? 1 : ROUNDS[this.difficulty];
  }

  // The next group of the same fight comes in from both ends
  private nextRound(wave: StageConfig['waves'][number]): void {
    this.round++;
    const flying = this.currentStage().mode === 'plane';
    const kinds = wave.spawns.map((sp) => sp.kind);
    const count = wave.spawns.length + [1, 3, 4][this.difficulty] + (this.twoPlayer ? 2 : 0);
    for (let i = 0; i < count; i++) {
      const y = flying ? 120 + Math.random() * 280 : Y_MIN + 20 + Math.random() * (Y_MAX - Y_MIN - 40);
      this.reserve.push(this.waveEnemy(kinds[(i + this.round) % kinds.length], this.camX + this.viewW / 2, y, this.camX + this.viewW / 2));
    }
    this.reserveTimer = 1.5;
    this.bossBannerText = `WAVE ${this.round} OF ${this.roundsOf(wave)}`;
    this.bossBannerTimer = 1.6;
    this.bannerIsHint = false;
    const hero = this.players.find((p) => p.hp > 0);
    if (hero) this.spawnPickup('ramen', this.camX + this.viewW * 0.5, hero.y);
    soundEngine.playSfx('bossWarn');
  }

  private meetSkyBlocks(p: Player): void {
    if (p.state === 'ko') return;
    for (const b of this.skyBlocks) {
      if (b.half === 0 || Math.abs(b.x - p.x) > b.half + 36) continue;
      const [top, bottom] = blockSpan(b, this.worldTime);
      if (p.y + 9 < top || p.y - 9 > bottom) continue;
      b.half = 0;
      for (const at of [0.2, 0.5, 0.8]) {
        this.spawnBurst(b.x, top + (bottom - top) * at, 0, '#ff5a3c', 9);
        this.spawnBurst(b.x, top + (bottom - top) * at, 0, '#55668c', 9);
      }
      this.shakeTimer = 0.2;
      this.shakeStrength = 7;
      soundEngine.playSfx('heavyHit');
      this.damagePlayer(p, 11, p.vx);
    }
    if (this.skyBlocks.some((b) => b.half === 0)) this.skyBlocks = this.skyBlocks.filter((b) => b.half > 0);
  }

  private sendReserve(dt: number, stage: StageConfig): void {
    if (this.reserve.length === 0) return;
    const alive = this.enemies.filter((e) => e.hp > 0).length;
    this.reserveTimer -= dt;
    if (alive >= ON_SCREEN[this.difficulty] + (this.enemies.some((e) => e.isBoss) ? 1 : 0) + (this.twoPlayer ? 1 : 0) || this.reserveTimer > 0) return;
    this.reserveTimer = 0.7;
    const e = this.reserve.shift() as Enemy;
    const right = this.reserve.length % 2 === 0;
    e.x = this.camX + (right ? this.viewW - 30 : 30);
    const hole = stage.mode === 'plane' ? undefined : gapAt(this.roadChallenges, this.toRoad(e.x, e.y));
    if (hole) e.x = this.fromRoad(hole.x + (right ? -1 : 1) * (hole.half + 30), e.y);
    e.attackCooldown = Math.max(e.attackCooldown, 0.8);
    this.enemies.push(e);
    this.spawnBurst(e.x, e.y, 30, e.color, 12);
  }

  private isBrawler(e: Enemy): boolean {
    return !e.isBoss && !e.doorGuard && !['drone', 'sky_jet', 'sky_turret'].includes(e.kind);
  }

  private queueEnemies(dt: number): void {
    this.queueTimer -= dt;
    if (this.queueTimer > 0) return;
    this.queueTimer = 0.45;
    const near = (e: Enemy): number => Math.min(...this.players.map((p) => (p.hp > 0 ? Math.hypot(p.x - e.x, (p.y - e.y) * 1.4) : 9999)));
    this.enemies
      .filter((e) => e.hp > 0 && this.isBrawler(e))
      .map((e) => ({ e, d: near(e) - ((e.slot ?? 9) < ATTACKERS[this.difficulty] ? 90 : 0) }))
      .sort((a, b) => a.d - b.d)
      .forEach(({ e }, i) => (e.slot = i));
  }

  private spreadEnemies(dt: number): void {
    if (this.currentStage().mode === 'plane') return;
    const list = this.enemies.filter((e) => e.hp > 0 && !e.leap && e.kind !== 'drone' && e.state !== 'falling');
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const wide = this.racing ? 120 : 66;
        if (Math.abs(dx) > wide || Math.abs(dy) > 34) continue;
        const push = 95 * dt;
        const sx = dx >= 0 ? 1 : -1;
        const sy = dy >= 0 ? 1 : -1;
        if (!a.isBoss) a.y = Math.max(Y_MIN, Math.min(Y_MAX, a.y - sy * push));
        if (!b.isBoss) b.y = Math.max(Y_MIN, Math.min(Y_MAX, b.y + sy * push));
        if (!a.isBoss) a.x -= sx * push * 0.6;
        if (!b.isBoss) b.x += sx * push * 0.6;
      }
    }
  }

  private createEnemy(kind: EnemyKind, x: number, y: number): Enemy {
    const id = this.nextEntityId++;
    const stageMult = 1 + this.stageIndex * 0.28;
    const coopMult = this.twoPlayer ? 1.35 : 1;
    const difficultyMult = [0.83, 1.15, 1.7][this.difficulty];
    const m = stageMult * coopMult * difficultyMult;
    const bossMult = coopMult * [0.8, 1, 1.3][this.difficulty]; // per life layer

    const layers = kind.startsWith('boss_') ? 2 : 1;
    switch (kind) {
      case 'byte_punk':
        return {
          id,
          kind,
          name: 'BYTE PUNK',
          isBoss: false,
          x,
          y,
          z: 0,
          groundZ: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          facing: -1,
          hp: Math.round(44 * m),
          maxHp: Math.round(44 * m),
          speed: 115,
          damage: 10,
          color: '#ff3b3b',
          accent: '#ffe600',
          scale: 1,
          state: 'chase',
          stateTimer: 0,
          animTime: Math.random() * 5,
          attackCooldown: 0.7,
          hitPlayerThisSwing: false,
          flashTimer: 0,
          aiPhase: Math.random() * 10,
        };
      case 'roller_bot':
        return {
          id,
          kind,
          name: 'ROLLER BOT',
          isBoss: false,
          x,
          y,
          z: 0,
          groundZ: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          facing: -1,
          hp: Math.round(52 * m),
          maxHp: Math.round(52 * m),
          speed: 175,
          damage: 13,
          color: '#ff9500',
          accent: '#00f5ff',
          scale: 1,
          state: 'chase',
          stateTimer: 0,
          animTime: Math.random() * 5,
          attackCooldown: 1.1,
          hitPlayerThisSwing: false,
          flashTimer: 0,
          aiPhase: Math.random() * 10,
        };
      case 'shield_prog':
        return {
          id,
          kind,
          name: 'FIREWALL GUARD',
          isBoss: false,
          x,
          y,
          z: 0,
          groundZ: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          facing: -1,
          hp: Math.round(92 * m),
          maxHp: Math.round(92 * m),
          speed: 88,
          damage: 15,
          color: '#00a8ff',
          accent: '#ffffff',
          scale: 1.12,
          state: 'chase',
          stateTimer: 0,
          animTime: 0,
          attackCooldown: 1.0,
          hitPlayerThisSwing: false,
          flashTimer: 0,
          aiPhase: 0,
          shielded: true,
        };
      case 'cyber_ninja':
        return {
          id,
          kind,
          name: 'NEON NINJA',
          isBoss: false,
          x,
          y,
          z: 0,
          groundZ: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          facing: -1,
          hp: Math.round(64 * m),
          maxHp: Math.round(64 * m),
          speed: 168,
          damage: 14,
          color: '#c83bff',
          accent: '#6eff3d',
          scale: 1,
          state: 'chase',
          stateTimer: 0,
          animTime: 0,
          attackCooldown: 0.65,
          hitPlayerThisSwing: false,
          flashTimer: 0,
          aiPhase: 0,
        };
      case 'drone':
        return {
          id,
          kind,
          name: 'WATCHER DRONE',
          isBoss: false,
          x,
          y,
          z: 18,
          groundZ: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          facing: -1,
          hp: Math.round(38 * m),
          maxHp: Math.round(38 * m),
          speed: 110,
          damage: 11,
          color: '#ffe600',
          accent: '#ff2bd6',
          scale: 1,
          state: 'chase',
          stateTimer: 0,
          animTime: 0,
          attackCooldown: 1.6,
          hitPlayerThisSwing: false,
          flashTimer: 0,
          aiPhase: 0,
        };
      case 'boss_rex':
        return {
          id,
          kind,
          name: 'VX-01: REX BLADERUSH',
          isBoss: true,
          layers,
          x,
          y,
          z: 0,
          groundZ: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          facing: -1,
          hp: Math.round(520 * bossMult),
          maxHp: Math.round(520 * bossMult),
          speed: 165,
          damage: 32,
          color: '#00f5ff',
          accent: '#ff7b3b',
          scale: 1.32,
          state: 'chase',
          stateTimer: 0,
          animTime: 0,
          attackCooldown: 1.1,
          hitPlayerThisSwing: false,
          flashTimer: 0,
          aiPhase: 0,
        };
      case 'boss_katana':
        return {
          id,
          kind,
          name: 'VX-02: KATANA RONIN',
          isBoss: true,
          layers,
          x,
          y,
          z: 0,
          groundZ: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          facing: -1,
          hp: Math.round(640 * bossMult),
          maxHp: Math.round(640 * bossMult),
          speed: 185,
          damage: 38,
          color: '#ff2bd6',
          accent: '#ffe600',
          scale: 1.34,
          state: 'chase',
          stateTimer: 0,
          animTime: 0,
          attackCooldown: 0.95,
          hitPlayerThisSwing: false,
          flashTimer: 0,
          aiPhase: 0,
        };
      case 'boss_kain':
        return {
          id,
          kind,
          name: 'VX-03: OVERLORD KAIN',
          isBoss: true,
          layers,
          x,
          y,
          z: 0,
          groundZ: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          facing: -1,
          hp: Math.round(860 * bossMult),
          maxHp: Math.round(860 * bossMult),
          speed: 155,
          damage: 46,
          color: '#ff3b3b',
          accent: '#00f5ff',
          scale: 1.45,
          state: 'chase',
          stateTimer: 0,
          animTime: 0,
          attackCooldown: 0.9,
          hitPlayerThisSwing: false,
          flashTimer: 0,
          aiPhase: 0,
        };
      case 'sky_jet':
        return {
          id,
          kind,
          name: 'GRID INTERCEPTOR',
          isBoss: false,
          x,
          y,
          z: 0,
          groundZ: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          facing: -1,
          hp: Math.round(52 * m),
          maxHp: Math.round(52 * m),
          speed: 175,
          damage: 13,
          color: '#ff2bd6',
          accent: '#ffe600',
          scale: 1.05,
          state: 'chase',
          stateTimer: 0,
          animTime: Math.random() * 4,
          attackCooldown: 1.25,
          hitPlayerThisSwing: false,
          flashTimer: 0,
          aiPhase: Math.random() * 6,
        };
      case 'sky_turret':
        return {
          id,
          kind,
          name: 'ORBITAL POD',
          isBoss: false,
          x,
          y,
          z: 0,
          groundZ: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          facing: -1,
          hp: Math.round(74 * m),
          maxHp: Math.round(74 * m),
          speed: 95,
          damage: 15,
          color: '#ffe600',
          accent: '#ff3b3b',
          scale: 1.1,
          state: 'chase',
          stateTimer: 0,
          animTime: Math.random() * 4,
          attackCooldown: 1.4,
          hitPlayerThisSwing: false,
          flashTimer: 0,
          aiPhase: 0,
        };
      case 'boss_carrier':
        return {
          id,
          kind,
          name: 'VX-05: SKYBREAKER MOTHERSHIP',
          isBoss: true,
          layers,
          x,
          y,
          z: 0,
          groundZ: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          facing: -1,
          hp: Math.round(1600 * bossMult),
          maxHp: Math.round(1600 * bossMult),
          speed: 135,
          damage: 52,
          color: '#ff3b3b',
          accent: '#6eff3d',
          scale: 1.6,
          state: 'chase',
          stateTimer: 0,
          animTime: 0,
          attackCooldown: 0.95,
          hitPlayerThisSwing: false,
          flashTimer: 0,
          aiPhase: 0,
        };
    }
  }

  private updatePlayer(p: Player, dt: number, minX: number, maxX: number): void {
    if (![p.x, p.y, p.z].every(Number.isFinite)) {
      p.y = 392;
      p.z = 0;
      p.vx = p.vy = p.vz = 0;
      if (!Number.isFinite(this.camX)) this.camX = Math.max(0, this.lastSafeRoadX[p.slot] - this.leadAt || 0);
      p.x = this.camX + this.leadAt;
      this.prevRoadX[p.slot] = this.lastSafeRoadX[p.slot] = this.toRoad(p.x, p.y);
    }
    p.animTime += dt;
    if (p.dodgeTimer > 0) p.dodgeTimer -= dt;
    if (p.dodgeRollTimer > 0) p.dodgeRollTimer = Math.max(0, p.dodgeRollTimer - dt);
    if (p.gunCooldown > 0) p.gunCooldown -= dt;
    if (p.invulnTimer > 0) p.invulnTimer -= dt;
    if (p.flashTimer > 0) p.flashTimer -= dt;
    if (p.comboWindow > 0) p.comboWindow -= dt;
    if (p.batTimer > 0) p.batTimer -= dt;
    if (p.comboResetTimer > 0) {
      p.comboResetTimer -= dt;
      if (p.comboResetTimer <= 0) p.comboHits = 0;
    }

    p.gp = Math.min(p.maxGp, p.gp + dt * 2.2);

    if (p.state === 'ko') {
      p.stateTimer -= dt;
      if (p.stateTimer <= 0 && p.lives > 0) {
        p.hp = p.maxHp;
        p.gp = Math.max(p.gp, 50);
        p.state = 'idle';
        p.invulnTimer = 2.2;
        p.z = this.currentStage().mode === 'plane' ? 0 : p.groundZ + 120;
        p.vz = 0;
        this.spawnBurst(p.x, p.y, 20, p.gridColor, 18);
      }
      return;
    }

    if (p.state === 'fall') {
      p.stateTimer -= dt;
      p.z += p.vz * dt;
      p.vz -= 1200 * dt;
      if (p.stateTimer <= 0) {
        p.x = this.fromRoad(p.fallReturnX, p.y);
        p.groundZ = groundHeight(this.roadChallenges, p.fallReturnX);
        p.z = p.groundZ;
        p.vz = 0;
        p.state = 'idle';
        p.invulnTimer = 0;
        this.damagePlayer(p, this.racing && !p.riding ? 14 : 28, -p.facing * 80);
      }
      return;
    }

    const inp = this.input.getPlayerInput(p.slot, this.twoPlayer);
    if (p.state === 'swing') {
      this.updateSwing(p, dt, inp.actionPressed || inp.jumpPressed);
      return;
    }
    if (p.state === 'jetpack') {
      this.updateFlight(p, dt, inp.mx, inp.my, inp.jump, inp.boost);
      return;
    }
    if (p.state === 'land') {
      p.stateTimer -= dt;
      if (p.stateTimer <= 0) {
        p.state = 'idle';
        p.invulnTimer = Math.max(p.invulnTimer, 0.6);
      }
      return;
    }
    if (p.state === 'mount') {
      p.stateTimer -= dt;
      p.z = p.groundZ + Math.sin((Math.PI * Math.max(0, p.stateTimer)) / 0.85) * 66;
      if (p.stateTimer <= 0) {
        p.z = p.groundZ;
        p.riding = true;
        p.state = 'idle';
        p.invulnTimer = Math.max(p.invulnTimer, 0.8);
        p.boost = Math.max(p.boost, 40);
        this.shakeTimer = 0.15;
        this.shakeStrength = 4;
      }
      return;
    }
    if (inp.actionPressed && p.state !== 'hurt') {
      const hook = this.reachableAnchor(p);
      if (hook) {
        this.startSwing(p, hook.challenge, hook.anchor);
        return;
      }
      const sky = this.reachableSkyway(p);
      if (sky) {
        this.startFlight(p, sky);
        return;
      }
      if (this.racing && !p.riding && p.z <= p.groundZ) {
        this.startMount(p);
        return;
      }
    }
    const mode = this.modeOf(p);
    if (this.spaceFlipWindow[p.slot] > 0) {
      this.spaceFlipWindow[p.slot] = Math.max(0, this.spaceFlipWindow[p.slot] - dt);
    }

    const racing = mode === 'cycle' || mode === 'car';
    const ctrlPressed =
      this.input.wasPressed('ControlLeft') ||
      this.input.wasPressed('ControlRight');

    p.ammo = Math.min(MAX_AMMO, p.ammo + dt * (p.reloading ? 3.4 : 0.9));
    if (p.ammo >= MAX_AMMO) p.reloading = false;
    const out = this.projectiles.filter((pr) => pr.kind === 'disc' && pr.ownerSlot === p.slot).length;
    if (p.discs < MAX_DISCS - out) p.discs = Math.min(MAX_DISCS - out, p.discs + dt * 0.55);
    if (inp.swapPressed) {
      p.weapon = p.weapon === 0 ? 1 : 0;
      soundEngine.playSfx('menuMove');
      this.addFloater(p.x, p.y, p.z + 112, p.weapon ? 'GUN' : 'DISC', p.gridColor, 1);
    }
    if (inp.aimPressed) this.cycleAim(p);
    p.hurry = inp.boost;
    if (racing || mode === 'plane') {
      if (p.boost <= 0) p.boostSpent = true;
      else if (p.boost > 25) p.boostSpent = false;
      p.boosting = inp.boost && !p.boostSpent && p.state !== 'hurt';
      p.boost = Math.max(0, Math.min(100, p.boost + (p.boosting ? -26 : mode === 'plane' ? 11 : 5) * dt));
    } else {
      p.boosting = false;
    }
    this.updateSprint(p, dt, mode === 'foot' && inp.boost && Math.abs(inp.mx) + Math.abs(inp.my) > 0.1);
    const flipTriggered =
      inp.dodgePressed ||
      ctrlPressed;

    if (mode === 'plane') {
      if ((inp.jumpPressed || flipTriggered) && p.dodgeTimer <= 0 && p.state !== 'hurt') {
        p.dodgeTimer = 1;
        p.dodgeRollTimer = 0.72;
        p.invulnTimer = Math.max(p.invulnTimer, 0.75);
        soundEngine.playSfx('jump');
        this.spawnBurst(p.x, p.y, 0, p.gridColor, 10);
      }
    } else if (flipTriggered && p.dodgeTimer <= 0) {
      p.dodgeTimer = 0.65;
      p.state = 'dodge';
      p.stateTimer = 0.72;
      p.dodgeRollTimer = 0.72;
      if (p.airFlips === 0) p.vz = Math.max(p.vz, 430);
      p.airFlips++;
      p.z = Math.max(p.z, p.groundZ + 2);
      p.invulnTimer = Math.max(p.invulnTimer, 0.75);
      this.spaceFlipWindow[p.slot] = 0;
      if (inp.mx !== 0) p.facing = inp.mx > 0 ? 1 : -1;
      soundEngine.playSfx('jump');
      this.spawnBurst(p.x, p.y, p.z + 12, p.profile.accent, 14);
      this.addFloater(p.x, p.y, p.z + 82, 'FLIP!', p.gridColor, 1.0);
    }

    let lightPressed = inp.lightPressed;
    let heavyPressed = inp.heavyPressed;
    let specialPressed = inp.specialPressed;
    if (p.slot === 0) {
      if (this.mouseLightQueued) {
        if (p.weapon === 1) heavyPressed = true;
        else lightPressed = true;
        this.mouseLightQueued = false;
      }
      if (this.mouseHeavyQueued) {
        heavyPressed = true;
        this.mouseHeavyQueued = false;
      }
      if (this.mouseSpecialQueued) {
        specialPressed = true;
        this.mouseSpecialQueued = false;
      }
      if ((lightPressed || heavyPressed) && this.mouseClick !== null) {
        const click = this.unzoom(this.mouseClick);
        const worldClickX = this.camX + click.x;
        if (Math.abs(worldClickX - p.x) > 8) p.facing = worldClickX >= p.x ? 1 : -1;
        if (p.weapon === 1) this.aimAtCursor(p, click);
      }
      this.mouseClick = null;
    }

    const minY = mode === 'plane' ? SKY_Y_MIN : Y_MIN;
    const maxY = mode === 'plane' ? SKY_Y_MAX : Y_MAX;

    if (p.z > p.groundZ || p.vz > 0) {
      p.z += p.vz * dt;
      p.vz -= (racing && Math.abs(p.vz) < 220 ? 850 : 1250) * dt; // vehicles hang a little at the top
      if (p.vz <= 0 && p.z <= p.groundZ) {
        p.z = p.groundZ;
        p.vz = 0;
        this.jumpsUsed[p.slot] = 0;
        if (!racing) p.airFlips = 0;
        if (p.fling > 0) {
          const roadX = this.toRoad(p.x, p.y);
          if (!gapAt(this.roadChallenges, roadX)) {
            this.prevRoadX[p.slot] = roadX;
            this.heroLanding(p);
            return;
          }
        }
        if (p.state === 'jump' || p.state === 'airkick' || p.state === 'dodge') {
          p.state = 'idle';
          p.stateTimer = 0;
        }
      }
    }

    const grounded = p.z <= p.groundZ && p.vz <= 0;

    if (p.state === 'hurt') {
      p.x += p.vx * dt;
      p.vx *= 0.88;
      p.stateTimer -= dt;
      if (p.stateTimer <= 0) {
        p.state = 'idle';
      }
      p.x = Math.max(minX, Math.min(maxX, p.x));
      p.y = Math.max(minY, Math.min(maxY, p.y));
      return;
    }

    const isAttacking =
      p.state === 'attack1' ||
      p.state === 'attack2' ||
      p.state === 'attack3' ||
      p.state === 'heavy' ||
      p.state === 'special';

    if (
      mode !== 'plane' &&
      mode !== 'car' &&
      (p.state === 'attack1' || p.state === 'attack2') &&
      lightPressed
    ) {
      p.queuedCombo = true;
    }

    if (isAttacking) {
      p.stateTimer -= dt;
      p.x += (p.vx + (p.state === 'dodge' ? p.facing * 160 : 0)) * dt;
      p.vx *= 0.85;

      if (mode !== 'plane' && mode !== 'car' && p.state !== 'heavy' && p.state !== 'special') {
        this.checkPlayerMeleeHits(p);
      }

      if (p.stateTimer <= 0) {
        if (mode !== 'plane' && mode !== 'car' && p.queuedCombo && p.state === 'attack1') {
          this.startPlayerAttack(p, 'attack2');
        } else if (mode !== 'plane' && mode !== 'car' && p.queuedCombo && p.state === 'attack2') {
          this.startPlayerAttack(p, 'attack3');
        } else {
          p.state = grounded ? 'idle' : 'jump';
          p.comboWindow = 0.28;
        }
        p.queuedCombo = false;
      }
      p.x = Math.max(minX, Math.min(maxX, p.x));
      p.y = Math.max(minY, Math.min(maxY, p.y));
      return;
    }

    const speedMult =
      mode === 'cycle' ? 0.78 : mode === 'car' ? 1.55 : mode === 'plane' ? 1.28 : 1.32;
    const moveSpeed = (p.profile.speed + p.spdBonus) * speedMult * (p.sprinting ? 1.55 : p.hurry && mode === 'foot' ? 1.2 : 1);
    const flipCarry = p.state === 'dodge' ? p.facing * 240 : 0;
    const jet = mode === 'plane' && p.boosting;
    const thrust = jet ? (Math.abs(inp.mx) > 0.1 ? Math.sign(inp.mx) : p.facing) * 2.1 : inp.mx;
    p.vx = p.fling > 0 ? p.fling + inp.mx * 60 : thrust * moveSpeed + flipCarry;
    p.vy = inp.my * (moveSpeed * (mode === 'plane' ? 0.92 : 0.68));

    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.x = Math.max(minX, Math.min(maxX, p.x));
    p.y = Math.max(minY, Math.min(maxY, p.y));

    const combatPressed = lightPressed || heavyPressed || specialPressed || inp.discPressed;
    if (Math.abs(inp.mx) > 0.1 && !combatPressed) {
      p.facing = inp.mx > 0 ? 1 : -1;
    }

    if ((inp.gunPressed || (heavyPressed && p.weapon === 1)) && p.gunCooldown <= 0) {
      if (!p.reloading && p.ammo >= 1) {
        p.ammo -= 1;
        this.spawnPlayerGunShot(p);
        p.gunCooldown = 0.26;
        if (p.ammo < 1) p.reloading = true;
      } else {
        this.addFloater(p.x, p.y, p.z + 104, 'RECHARGING', '#ff9500', 0.8);
        p.gunCooldown = 0.45;
      }
    }
    if (p.weapon === 1) heavyPressed = false;
    if (inp.discPressed) {
      p.weapon = 0;
      heavyPressed = true;
    }

    if (grounded) {
      p.state = Math.abs(inp.mx) > 0.1 || Math.abs(inp.my) > 0.1 ? 'walk' : 'idle';
    } else if (p.state === 'airkick' && mode !== 'plane') {
      this.checkPlayerMeleeHits(p);
    }

    if (inp.jumpPressed && mode !== 'plane') {
      if (grounded) {
        const mega = racing && p.boosting && p.boost >= MEGA_JUMP_COST;
        if (mega) p.boost -= MEGA_JUMP_COST;
        p.vz = mega ? 1020 : racing ? 600 : p.sprinting ? 560 : 500;
        p.z = p.groundZ + 1;
        p.state = 'jump';
        this.jumpsUsed[p.slot] = 1;
        this.spaceFlipWindow[p.slot] = 0.55;
        soundEngine.playSfx('jump');
      } else if (this.jumpsUsed[p.slot] < 2) {
        p.vz = racing ? Math.max(p.vz, 560) : 490;
        p.state = 'jump';
        this.jumpsUsed[p.slot] = 2;
        this.spaceFlipWindow[p.slot] = 0.55;
        soundEngine.playSfx('jump');
        this.spawnBurst(p.x, p.y, p.z, p.gridColor, 12);
        this.addFloater(p.x, p.y, p.z + 78, 'DOUBLE JUMP!', p.gridColor, 0.95);
      }
    }

    if (lightPressed) {
      this.faceNearestEnemy(p);
      if (mode === 'plane' || mode === 'car') {
        this.spawnPlayerPlaneLasers(p);
        p.state = 'attack1';
        p.stateTimer = 0.09;
        p.vx = 0;
        soundEngine.playSfx('discThrow');
      } else if (p.z > p.groundZ + 8) {
        p.state = 'airkick';
        p.hitIdsThisSwing.clear();
        soundEngine.playSfx('punch');
      } else if (p.comboWindow > 0) {
        this.startPlayerAttack(p, 'attack2');
      } else {
        this.startPlayerAttack(p, 'attack1');
      }
    }

    if (heavyPressed && p.discs < 1) this.addFloater(p.x, p.y, p.z + 104, 'DISCS RECHARGING', '#ff9500', 0.8);
    else if (heavyPressed) {
      this.faceNearestEnemy(p);
      p.discs -= 1;
      this.startPlayerAttack(p, 'heavy');
      this.spawnPlayerDisc(p, mode === 'plane');
    }

    if (specialPressed) {
      this.faceNearestEnemy(p);
      if (this.startSpecial(p) && mode === 'foot') this.startPlayerAttack(p, 'special');
    }
  }

  private updateSprint(p: Player, dt: number, wanted: boolean): void {
    if (p.sprinting && p.z > p.groundZ + 1 && p.state !== 'hurt') return; // a running jump keeps its speed
    p.sprinting = wanted && !p.winded && p.stamina > 0 && p.state !== 'hurt';
    if (p.sprinting && p.z > p.groundZ + 1) return;
    if (p.sprinting) {
      p.stamina = Math.max(0, p.stamina - 26 * dt);
      if (p.stamina === 0) p.winded = true;
    } else {
      p.stamina = Math.min(100, p.stamina + 20 * dt);
      if (p.stamina > 30) p.winded = false;
    }
  }

  private faceNearestEnemy(p: Player): void {
    if (p.riding) p.facing = 1;
    let nearest: Enemy | null = null;
    let nearestDistance = Infinity;
    for (const enemy of this.enemies) {
      if (enemy.state === 'dead' || enemy.hp <= 0) continue;
      const distance = Math.hypot(enemy.x - p.x, enemy.y - p.y);
      if (distance < nearestDistance) {
        nearest = enemy;
        nearestDistance = distance;
      }
    }
    if (nearest && Math.abs(nearest.x - p.x) > 8) {
      p.facing = nearest.x >= p.x ? 1 : -1;
    }
  }

  private startPlayerAttack(
    p: Player,
    kind: 'attack1' | 'attack2' | 'attack3' | 'heavy' | 'special'
  ): void {
    p.state = kind;
    p.queuedCombo = false;
    p.hitIdsThisSwing.clear();

    if (kind === 'attack1') {
      p.stateTimer = 0.21;
      p.vx = p.facing * 55;
      soundEngine.playSfx('punch');
    } else if (kind === 'attack2') {
      p.stateTimer = 0.24;
      p.vx = p.facing * 75;
      soundEngine.playSfx('punch');
    } else if (kind === 'attack3') {
      p.stateTimer = 0.36;
      p.vx = p.facing * 125;
      soundEngine.playSfx('heavyHit');
    } else if (kind === 'heavy') {
      p.stateTimer = 0.24;
      p.vx = p.facing * 35;
      soundEngine.playSfx('discThrow');
    } else if (kind === 'special') {
      p.stateTimer = SPECIAL_TIME * 0.9;
      p.vx = 0;
    }
    p.attackLen = p.stateTimer;
  }

  private spawnPlayerPlaneLasers(p: Player): void {
    const muzzle = p.riding ? this.fireTurret(p) : null;
    for (const oy of [-10, 10]) {
      this.projectiles.push({
        id: this.nextEntityId++,
        owner: 'player',
        ownerSlot: p.slot,
        kind: 'player_laser',
        x: muzzle ? muzzle.x : p.x + p.facing * 50,
        y: p.y + oy,
        z: muzzle ? muzzle.z : 0,
        vx: p.facing * 680,
        vy: 0,
        damage: Math.round((p.profile.power + p.strBonus) * 0.72),
        color: p.gridColor,
        radius: 10,
        life: 1.5,
        maxLife: 1.5,
        bounces: 0,
        hitIds: new Set<number>(),
      });
    }
  }

  private aimable(): Enemy[] {
    return this.enemies.filter(
      (e) =>
        e.hp > 0 &&
        e.state !== 'dead' &&
        e.state !== 'falling' &&
        e.x > this.camX &&
        e.x < this.camX + this.viewW
    );
  }

  private aimTarget(p: Player): Enemy | undefined {
    const list = this.aimable();
    const locked = list.find((e) => e.id === p.aimId);
    if (locked) return locked;
    return list.sort(
      (a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y)
    )[0];
  }

  private cycleAim(p: Player): void {
    const list = this.aimable().sort((a, b) => a.x - b.x || a.y - b.y);
    if (list.length === 0) return;
    const current = list.findIndex((e) => e === this.aimTarget(p));
    p.aimId = list[(current + 1) % list.length].id;
    p.weapon = 1;
    soundEngine.playSfx('menuMove');
  }

  private aimAtCursor(p: Player, at: { x: number; y: number }): void {
    const x = at.x + this.camX;
    const y = at.y - this.camY;
    const best = this.aimable()
      .map((e) => ({ e, d: Math.hypot(e.x - x, (e.y - e.z - 48 - y) * 0.7) }))
      .sort((a, b) => a.d - b.d)[0];
    if (best && best.d < 70) p.aimId = best.e.id;
  }

  private spawnPlayerGunShot(p: Player): void {
    const target = this.aimTarget(p);
    if (target && Math.abs(target.x - p.x) > 6) p.facing = target.x >= p.x ? 1 : -1;
    else if (!target && p.riding) p.facing = 1;
    const plane = this.currentStage().mode === 'plane';
    const muzzle = p.riding ? this.fireTurret(p) : null;
    const x = muzzle ? muzzle.x : p.x + p.facing * (plane ? 46 : 32);
    const angle = target ? Math.atan2(target.y - p.y, target.x - x) : p.facing > 0 ? 0 : Math.PI;
    this.projectiles.push({
      id: this.nextEntityId++,
      owner: 'player',
      ownerSlot: p.slot,
      kind: 'player_laser',
      x,
      y: p.y,
      z: plane ? 0 : muzzle ? muzzle.z : p.z + 53,
      vx: Math.cos(angle) * 860,
      vy: Math.sin(angle) * 860,
      damage: p.profile.power + p.strBonus + 8,
      color: p.gridColor,
      radius: 8,
      life: 1.25,
      maxLife: 1.25,
      bounces: 0,
      hitIds: new Set<number>(),
      targetId: target?.id,
    });
    soundEngine.playSfx('discThrow');
  }

  private spawnPlayerDisc(p: Player, mega = false): void {
    this.projectiles.push({
      id: this.nextEntityId++,
      owner: 'player',
      ownerSlot: p.slot,
      kind: 'disc',
      x: p.x + p.facing * 24,
      y: p.y,
      z: this.currentStage().mode === 'plane' ? 0 : Math.max(24, p.z + 40),
      vx: p.facing * (mega ? 620 : 560),
      vy: 0,
      damage: Math.max(
        1,
        Math.round((p.profile.power + p.strBonus + (mega ? 16 : 6)) * (mega ? 0.42 : 0.36))
      ),
      color: p.gridColor,
      radius: mega ? 17 : 13,
      shape: p.discStyle,
      life: 1.05,
      maxLife: 1.05,
      returning: false,
      bounces: 0,
      hitIds: new Set<number>(),
    });
  }

  private checkPlayerMeleeHits(p: Player): void {
    const isCycle = this.modeOf(p) === 'cycle';
    const baseReach = p.batTimer > 0 ? 84 : isCycle ? 88 : 58;
    const reachX = p.state === 'attack3' ? baseReach + 16 : baseReach;
    const reachY = isCycle ? 44 : 36;
    const batBonus = p.batTimer > 0 ? 10 : 0;

    let dmg = p.profile.power + p.strBonus * (isCycle ? 1 : 0.7) + batBonus;
    let knock = 95;
    if (p.state === 'attack2') dmg += 3;
    if (p.state === 'attack3') {
      dmg += 10;
      knock = 280;
    } else if (p.state === 'airkick') {
      dmg += 6;
      knock = 190;
    }
    const fist = isCycle ? 1 : FIST;

    for (const e of this.enemies) {
      if (e.isBoss && e.state === 'evade') continue;
      if (e.state === 'dead' || e.state === 'falling' || p.hitIdsThisSwing.has(e.id)) continue;
      const dx = e.x - p.x;
      const dy = Math.abs(e.y - p.y);
      const inFront = dx * p.facing > -14;
      if (inFront && Math.abs(dx) <= reachX && dy <= reachY && Math.abs(e.z - p.z) < 60) {
        p.hitIdsThisSwing.add(e.id);
        const dir = dx >= 0 ? 1 : -1;
        this.damageEnemy(
          e,
          e.isBoss ? dmg : dmg * fist,
          dir * knock,
          p,
          p.state === 'attack3'
        );
      }
    }
  }

  private damageEnemy(
    e: Enemy,
    dmg: number,
    knockVx: number,
    attacker: Player,
    heavy: boolean,
    gun = false
  ): void {
    if (e.state === 'falling') return;
    if ((e.armorTimer ?? 0) > 0) {
      soundEngine.playSfx('discBounce');
      return;
    }
    if (e.doorGuard && !this.hitGuard(e, attacker, gun)) return;
    const difficultyDamage = this.difficulty === 0 ? 1.25 : this.difficulty === 2 ? 0.82 : 1;
    dmg = Math.max(1, Math.round(dmg * difficultyDamage));

    const hitFromFront = (attacker.x - e.x) * e.facing > 0;
    if (e.shielded && hitFromFront && !heavy) {
      dmg = Math.max(3, Math.floor(dmg * 0.35));
      this.addFloater(e.x, e.y, 70, 'BLOCKED!', '#00f5ff', 0.85);
      soundEngine.playSfx('discBounce');
    } else if (e.shielded && heavy) {
      e.shielded = false;
      this.addFloater(e.x, e.y, 82, 'SHIELD BREAK!', '#ffe600', 1.0);
    }

    e.hp -= dmg;
    e.flashTimer = 0.12;
    attacker.gp = Math.min(attacker.maxGp, attacker.gp + 2);
    attacker.comboHits += 1;
    attacker.comboResetTimer = 2.0;
    attacker.score += dmg * 10;

    this.hitStop = heavy ? 0.055 : 0.028;
    if (heavy) {
      this.shakeTimer = 0.16;
      this.shakeStrength = 5;
      soundEngine.playSfx('heavyHit');
    } else {
      soundEngine.playSfx('punch');
    }

    this.spawnBurst(e.x, e.y, e.z + 34, attacker.profile.color, heavy ? 12 : 5);
    this.impacts.push({ x: e.x + (attacker.x < e.x ? -10 : 10), y: e.y - e.z - 44, t: 0, color: attacker.gridColor, big: heavy });

    const word = heavy ? `${dmg}! POW!` : `${dmg}`;
    this.addFloater(
      e.x,
      e.y,
      e.z + 64,
      word,
      heavy ? '#ffe600' : '#ffffff',
      heavy ? 1.15 : 0.9
    );

    if (e.hp <= 0 && (e.layers ?? 1) > 1) {
      this.breakBossLayer(e, attacker);
      return;
    }
    if (e.hp <= 0) {
      e.hp = 0;
      e.state = 'dead';
      e.stateTimer = 0.45;
      e.vx = knockVx * 1.1;
      e.vz = 170;
      this.sessionDefeated += 1;
      soundEngine.playSfx('shatter');
      this.spawnBurst(e.x, e.y, 35, e.color, 26);
      this.addFloater(e.x, e.y, 75, 'SHATTERED!', e.color, 1.1);
      this.grantXp(attacker, e.isBoss ? 140 : 32);
      this.scoreKill(attacker, e.isBoss ? 2500 : 250, attacker.z > attacker.groundZ + 24);
      attacker.boost = Math.min(100, attacker.boost + 10);
      this.dropLoot(e);
    } else if (e.isBoss) {
      e.poise = (e.poise ?? 0) + dmg;
      if (e.poise >= e.maxHp * 0.25) {
        e.poise = 0;
        e.state = 'knockdown';
        e.stateTimer = 0.5;
        e.vx = knockVx;
        e.vz = 140;
      }
    } else {
      e.state = heavy ? 'knockdown' : 'hurt';
      e.stateTimer = heavy ? 0.55 : 0.22;
      e.vx = knockVx;
      if (heavy) e.vz = 140;
    }
  }

  private breakBossLayer(e: Enemy, attacker: Player): void {
    e.layers = (e.layers ?? 1) - 1;
    e.hp = e.maxHp;
    e.armorTimer = 1.3;
    e.enraged = true;
    e.speed *= 1.2;
    e.poise = 0;
    e.state = 'evade';
    e.stateTimer = 0.3;
    e.vx = (e.x >= attacker.x ? 1 : -1) * 420;
    e.vy = 0;
    e.attackCooldown = 0.9;
    this.shakeTimer = 0.45;
    this.shakeStrength = 10;
    soundEngine.playSfx('bossWarn');
    this.spawnBurst(e.x, e.y, 44, e.color, 44);
    this.addFloater(e.x, e.y, 120, 'LAYER 1 BROKEN! HE IS ANGRY NOW', '#ff3b3b', 1.2);
  }

  private hitGuard(e: Enemy, attacker: Player, gun: boolean): boolean {
    if (!gun) {
      e.state = 'hurt';
      e.stateTimer = 0.3;
      e.vx = (e.x >= attacker.x ? 1 : -1) * 170;
      e.flashTimer = 0.1;
      soundEngine.playSfx('discBounce');
      this.addFloater(e.x, e.y, 112, 'ARMORED // USE GUN [Q]', '#00f5ff', 0.85);
      return false;
    }
    e.hp = 1;
    if (!e.dropsKey) {
      this.addFloater(e.x, e.y, 128, 'WRONG GUARD!', '#ff3b3b', 1.2);
      for (const other of this.enemies) {
        if (!other.doorGuard || other === e || other.enraged) continue;
        other.enraged = true;
        other.speed *= 1.35;
        other.attackCooldown = Math.min(other.attackCooldown, 0.3);
      }
    }
    return true;
  }

  private grantXp(p: Player, amount: number): void {
    p.xp += amount;
    while (p.xp >= p.nextXp) {
      p.xp -= p.nextXp;
      p.level += 1;
      p.nextXp = Math.round(p.nextXp * 1.35);
      p.maxHp += 15;
      p.hp = p.maxHp;
      p.strBonus += 3;
      soundEngine.playSfx('levelUp');
      this.addFloater(p.x, p.y, 92, `LEVEL ${p.level}!`, '#6eff3d', 1.25);
      this.spawnBurst(p.x, p.y, 40, '#6eff3d', 22);
    }
  }

  private dropLoot(e: Enemy): void {
    if (e.dropsKey) {
      this.spawnPickup('key', e.x, e.y - 20);
      this.doorGuardActive = false;
      if (this.bannerIsHint) this.bossBannerTimer = 0;
      for (const other of this.enemies) {
        if (other.id !== e.id && other.doorGuard && other.state !== 'dead') {
          other.hp = 0;
          other.state = 'dead';
          other.stateTimer = 0.45;
          other.vx = (other.x >= e.x ? 1 : -1) * 140;
          other.vz = 150;
          this.spawnBurst(other.x, other.y, 35, other.color, 26);
          this.addFloater(other.x, other.y, 82, 'DESTROYED!', '#ff9500', 1.05);
          soundEngine.playSfx('shatter');
        }
      }
    }
    if (e.isBoss) {
      for (let i = 0; i < 6; i++) {
        this.spawnPickup('big_bit', e.x + (i - 2.5) * 24, e.y + (Math.random() - 0.5) * 30);
      }
      this.spawnPickup('ramen', e.x, e.y);
      return;
    }

    const r = Math.random();
    if (r < 0.62) {
      this.spawnPickup(Math.random() < 0.25 ? 'big_bit' : 'bit', e.x, e.y);
    } else if (r < 0.78) {
      this.spawnPickup('ramen', e.x, e.y);
    } else if (r < 0.9) {
      this.spawnPickup('cell', e.x, e.y);
    } else {
      this.spawnPickup('bat', e.x, e.y);
    }
  }

  private spawnPickup(kind: PickupKind, x: number, y: number): void {
    const mode = this.currentStage().mode;
    const minY = mode === 'plane' ? SKY_Y_MIN : Y_MIN;
    const maxY = mode === 'plane' ? SKY_Y_MAX : Y_MAX;
    y = Math.max(minY, Math.min(maxY, y));
    const gap = gapAt(this.roadChallenges, this.toRoad(x, y));
    if (gap) {
      const side = this.toRoad(x, y) < gap.x ? -1 : 1;
      x = this.fromRoad(gap.x + side * (gap.half + 26), y);
    }
    const floor = groundHeight(this.roadChallenges, this.toRoad(x, y));
    this.pickups.push({
      id: this.nextEntityId++,
      kind,
      x,
      y,
      floor,
      z: mode === 'plane' ? 0 : floor + 24,
      vz: mode === 'plane' ? 0 : 140,
      life: kind === 'key' ? 60 : 14,
      bobOffset: Math.random() * 6,
    });
  }

  private updateEnemy(e: Enemy, dt: number): void {
    if (e.leap) {
      this.updateLeap(e, e.leap, dt);
      return;
    }
    const from = this.toRoad(e.x, e.y);
    this.runEnemy(e, dt);
    this.mindTheGap(e, from);
  }

  private mindTheGap(e: Enemy, from: number): void {
    if (this.currentStage().mode === 'plane' || e.kind === 'drone' || e.state === 'dead' || e.state === 'falling') return;
    const now = this.toRoad(e.x, e.y);
    const barrier = this.roadChallenges.find(
      (c) => barrierHeight(c, e.y) > 0 && Math.min(from, now) < c.x + c.half + 14 && Math.max(from, now) > c.x - c.half - 14
    );
    if (barrier) {
      const dir = from < barrier.x ? 1 : -1;
      const at = barrier.x - dir * (barrier.half + 18);
      if (['chase', 'attack', 'dash'].includes(e.state) && (now - from) * dir > 0) {
        e.leap = { dir, from: at, to: barrier.x + dir * (barrier.half + 22), at, pit: false };
        e.state = 'chase';
        e.vx = 0;
        e.vy = 0;
      } else if (Math.abs(now - barrier.x) < barrier.half + 14) {
        e.x = this.fromRoad(at, e.y);
        e.vx = 0;
      }
      return;
    }
    const gap =
      gapAt(this.roadChallenges, now) ??
      this.roadChallenges.find((c) => c.kind === 'gap' && (from - c.x) * (now - c.x) < 0 && Math.abs(from - c.x) < 800);
    if (!gap) return;
    const outside = Math.abs(from - gap.x) >= gap.half;
    const side = (outside ? from : now) < gap.x ? -1 : 1;
    const target = this.players
      .filter((p) => p.hp > 0 && p.state !== 'ko')
      .sort((a, b) => Math.abs(a.x - e.x) - Math.abs(b.x - e.x))[0];
    const across = !!target && (this.toRoad(target.x, target.y) - gap.x) * side < -gap.half * 0.6;
    if (gap.kind === 'gap' && across && ['chase', 'attack', 'dash'].includes(e.state)) {
      const at = gap.x + side * (gap.half + 4);
      e.leap = { dir: side < 0 ? 1 : -1, from: at, to: gap.x - side * (gap.half + 14), at, pit: true };
      e.state = 'chase';
      e.vx = 0;
      e.vy = 0;
      return;
    }
    if (isRoadEnd(gap) && across && !e.doorGuard && this.waveSpawned && !this.waveCleared) {
      e.x = this.fromRoad(gap.x - side * (gap.half + 30), e.y);
      this.spawnBurst(e.x, e.y, 30, e.color, 16);
      return;
    }
    e.x = this.fromRoad(gap.x + side * (gap.half + 8), e.y);
    if (e.state === 'hurt' || e.state === 'knockdown' || e.state === 'evade') e.vx = 0;
  }

  private updateLeap(e: Enemy, leap: NonNullable<Enemy['leap']>, dt: number): void {
    e.animTime += dt;
    e.flashTimer -= dt;
    e.attackCooldown = Math.max(0.25, e.attackCooldown - dt);
    leap.at += leap.dir * (this.racing ? 640 : 330) * dt;
    const t = Math.min(1, (leap.at - leap.from) / (leap.to - leap.from));
    e.x = this.fromRoad(leap.at, e.y);
    e.groundZ = 0;
    e.z = Math.sin(Math.PI * t) * (leap.pit ? 105 : 118);
    e.vz = 0;
    e.facing = leap.dir;
    if (t < 1) return;
    e.leap = undefined;
    e.z = 0;
  }

  private runEnemy(e: Enemy, dt: number): void {
    e.animTime += dt;
    if (e.flashTimer > 0) e.flashTimer -= dt;
    if (e.attackCooldown > 0) e.attackCooldown -= dt;
    if (e.armorTimer) e.armorTimer = Math.max(0, e.armorTimer - dt);

    const mode = this.currentStage().mode;
    const minY = mode === 'plane' ? SKY_Y_MIN : Y_MIN;
    const maxY = mode === 'plane' ? SKY_Y_MAX : Y_MAX;

    if (mode !== 'plane') {
      const roadX = this.toRoad(e.x, e.y);
      e.groundZ = groundHeight(this.roadChallenges, roadX);
    }
    const floorZ =
      mode === 'plane' || e.state === 'falling' ? -999 : e.groundZ + (e.kind === 'drone' && e.state !== 'dead' ? 18 : 0);
    if (e.z < floorZ) e.z = Math.min(floorZ, e.z + 420 * dt);
    if (mode !== 'plane' && e.state !== 'falling' && (e.z > floorZ || e.vz > 0)) {
      e.z += e.vz * dt;
      e.vz -= 980 * dt;
      if (e.z <= floorZ) {
        e.z = floorZ;
        e.vz = 0;
      }
    }

    if (e.state === 'falling') {
      e.vz -= 900 * dt;
      e.z += e.vz * dt;
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) e.state = 'dead';
      return;
    }

    if (e.state === 'dead') {
      e.x += e.vx * dt;
      e.vx *= 0.9;
      e.stateTimer -= dt;
      return;
    }

    if (e.state === 'hurt' || e.state === 'knockdown') {
      e.x += e.vx * dt;
      e.vx *= 0.88;
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.state = 'chase';
      }
      return;
    }

    const living = this.players.filter((p) => p.state !== 'ko' && p.hp > 0);
    if (living.length === 0) return;

    let target = living[0];
    let bestDist = Infinity;
    for (const p of living) {
      const d = Math.hypot(p.x - e.x, p.y - e.y);
      if (d < bestDist) {
        bestDist = d;
        target = p;
      }
    }

    const dx = target.x - e.x;
    const dy = target.y - e.y;
    e.moving = false;

    if (e.state === 'evade') {
      e.x += e.vx * dt;
      e.y = Math.max(minY, Math.min(maxY, e.y + e.vy * dt));
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) e.state = 'chase';
      return;
    }
    if ((e.state === 'chase' || e.state === 'windup') && this.tryEvade(e, dt, minY, maxY)) return;

    if (e.state === 'windup') {
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        this.executeEnemyAttack(e, target);
      }
      return;
    }

    if (e.state === 'attack' || e.state === 'dash') {
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.x = Math.max(this.camX + 20, Math.min(this.camX + this.viewW - 20, e.x));
      e.y = Math.max(minY, Math.min(maxY, e.y));

      if (!e.hitPlayerThisSwing) {
        for (const p of living) {
          if (
            Math.abs(p.x - e.x) < 46 * e.scale &&
            Math.abs(p.y - e.y) < 30 &&
            Math.abs(p.z - e.z) < 50
          ) {
            e.hitPlayerThisSwing = true;
            this.damagePlayer(p, e.damage * FOE_DAMAGE, mode === 'cycle' ? -250 : e.facing * 150);
          }
        }
      }

      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.state = 'chase';
        e.vx = 0;
        e.vy = 0;
        e.attackCooldown = e.isBoss ? (e.enraged ? 0.5 : 0.85) : e.doorGuard && !e.enraged ? 3 : 0.85;
      }
      return;
    }

    e.facing = dx >= 0 ? 1 : -1;

    if (e.kind === 'drone' || e.kind === 'sky_jet' || e.kind === 'sky_turret' || e.kind === 'boss_carrier') {
      const standOff = e.kind === 'boss_carrier' ? 320 : e.kind === 'sky_turret' ? 270 : 225;
      const idealX = target.x + (e.x > target.x ? standOff : -standOff);
      const waveY =
        e.kind === 'sky_jet'
          ? Math.sin(this.time * 3 + e.id) * 65
          : e.kind === 'boss_carrier'
          ? Math.sin(this.time * 1.4) * 90
          : 0;
      const ddx = idealX - e.x;
      const ddy = target.y + waveY - e.y;
      const len = Math.hypot(ddx, ddy) || 1;
      const difficultySpeed = this.difficulty === 0 ? 0.86 : this.difficulty === 2 ? 1.18 : 1;
      if (len > 18) {
        e.x += (ddx / len) * e.speed * difficultySpeed * dt;
        e.y += (ddy / len) * e.speed * difficultySpeed * 0.82 * dt;
      }
      e.x = Math.max(this.camX + 24, Math.min(this.camX + this.viewW - 24, e.x));
      e.y = Math.max(minY, Math.min(maxY, e.y));
      if (e.attackCooldown <= 0 && Math.abs(dy) < (e.isBoss ? 140 : 48)) {
        e.state = 'windup';
        e.stateTimer = e.isBoss ? 0.62 : 0.48;
      }
      return;
    }

    if (e.doorGuard) {
      this.updateGuard(e, target, dt);
      return;
    }
    e.moving = true;

    const difficultySpeed = this.difficulty === 0 ? 0.86 : this.difficulty === 2 ? 1.18 : 1;
    const chaseSpeed =
      (mode === 'cycle' || mode === 'car' ? e.speed * 1.25 : e.speed) * difficultySpeed;
    if (e.isBoss && e.attackCooldown <= 0 && Math.abs(dx) > 160) {
      e.aiPhase = 1;
      e.state = 'windup';
      e.stateTimer = 0.62;
      return;
    }

    const line = ATTACKERS[this.difficulty] + (this.twoPlayer ? 1 : 0);
    if (!this.racing && this.isBrawler(e) && (e.slot ?? 0) >= line) {
      const place = (e.slot ?? 0) - line;
      const side = place % 2 ? -1 : 1;
      const holdX = target.x + side * (215 + Math.floor(place / 2) * 90);
      const lane = [-70, 74, 6, -30][place % 4];
      const holdY = Math.max(minY + 12, Math.min(maxY - 12, target.y + lane + Math.sin(this.time * 1.6 + e.id) * 10));
      const hx = holdX - e.x;
      const hy = holdY - e.y;
      const holdDist = Math.hypot(hx, hy) || 1;
      e.moving = holdDist > 22;
      if (e.moving) {
        e.x += (hx / holdDist) * chaseSpeed * 0.7 * dt;
        e.y += (hy / holdDist) * chaseSpeed * 0.55 * dt;
      }
      e.x = Math.max(this.camX + 24, Math.min(this.camX + this.viewW - 24, e.x));
      e.y = Math.max(minY, Math.min(maxY, e.y));
      return;
    }

    e.ranged = false;
    if (
      (e.kind === 'byte_punk' || e.kind === 'cyber_ninja') &&
      e.attackCooldown <= 0 &&
      Math.abs(dx) > 170 &&
      Math.abs(dx) < 380 &&
      Math.abs(dy) < 26 &&
      Math.random() < [0.4, 0.8, 1.3][this.difficulty] * dt
    ) {
      e.ranged = true;
      e.state = 'windup';
      e.stateTimer = 0.45;
      return;
    }

    if (!e.isBoss && e.tactic === 'flank') {
      const flankX = target.x + (e.x < target.x ? 88 : -88);
      const flankY = target.y + Math.sin(this.time * 2.8 + e.id) * 54;
      const fx = flankX - e.x;
      const fy = flankY - e.y;
      const flankDist = Math.hypot(fx, fy) || 1;
      if (flankDist > 22) {
        e.x += (fx / flankDist) * chaseSpeed * 1.12 * dt;
        e.y += (fy / flankDist) * chaseSpeed * 0.82 * dt;
      } else if (e.attackCooldown <= 0) {
        e.state = 'windup';
        e.stateTimer = 0.42;
        return;
      }
      e.x = Math.max(this.camX + 16, Math.min(this.camX + this.viewW - 16, e.x));
      e.y = Math.max(minY, Math.min(maxY, e.y));
      return;
    }

    const goalX = this.racing ? target.x + (e.tactic === 'rush' ? 0 : e.id % 2 === 0 ? 44 : -44) : target.x + (e.x < target.x ? -48 : 48) * Math.max(1, e.scale);
    const gx = goalX - e.x;
    const gy = target.y - e.y;
    const dist = Math.hypot(gx, gy) || 1;

    if (Math.abs(dx) <= 56 * e.scale && Math.abs(dy) <= 24) {
      if (e.attackCooldown <= 0) {
        e.state = 'windup';
        e.stateTimer = e.isBoss ? 0.28 : 0.36;
      }
    } else {
      e.x += (gx / dist) * chaseSpeed * dt;
      e.y += (gy / dist) * chaseSpeed * 0.75 * dt;
    }

    e.x = Math.max(this.camX + 16, Math.min(this.camX + this.viewW - 16, e.x));
    e.y = Math.max(minY, Math.min(maxY, e.y));
  }

  private canFall(e: Enemy): boolean {
    return !e.isBoss && !e.doorGuard && e.kind !== 'drone';
  }

  private dropIntoGap(e: Enemy): void {
    e.leap = undefined;
    e.state = 'falling';
    e.stateTimer = 0.9;
    e.hp = 0;
    e.vz = 60;
    this.sessionDefeated++;
    const p = this.players.find((q) => q.hp > 0) ?? this.players[0];
    p.score += 200;
    this.grantXp(p, 20);
    soundEngine.playSfx('shatter');
    this.addFloater(e.x, e.y, 70, 'SHOT DOWN!', '#ff9500', 1.1);
  }

  private tryEvade(e: Enemy, dt: number, minY: number, maxY: number): boolean {
    e.evadeCooldown = Math.max(0, (e.evadeCooldown ?? 0) - dt);
    const skill = EVADE_SKILL[e.kind];
    if (!skill || e.doorGuard || e.evadeCooldown > 0) return false;
    const shot = this.projectiles.find(
      (pr) =>
        pr.owner === 'player' &&
        pr.id !== e.threatId &&
        (e.x - pr.x) * pr.vx > 0 &&
        Math.abs(e.x - pr.x) < 190 &&
        Math.abs(e.y - pr.y) < 34
    );
    const striker = this.players.find(
      (p) =>
        (p.state === 'attack1' || p.state === 'attack3' || p.state === 'airkick') &&
        -(p.slot + 1) * 1000 - Math.floor(p.animTime * 2) !== e.threatId &&
        (e.x - p.x) * p.facing > 0 &&
        Math.abs(e.x - p.x) < 100 &&
        Math.abs(e.y - p.y) < 40
    );
    if (!shot && !striker) return false;
    e.threatId = shot ? shot.id : -(striker!.slot + 1) * 1000 - Math.floor(striker!.animTime * 2);
    if (Math.random() > Math.min(0.85, skill * [0.6, 1, 1.35][this.difficulty] + (e.isBoss && e.enraged ? 0.12 : 0))) return false;

    e.state = 'evade';
    e.evadeCooldown = e.isBoss ? 0.8 : 1.3;
    if (e.isBoss) e.attackCooldown = Math.min(e.attackCooldown, 0.2);
    e.vx = 0;
    e.vy = 0;
    if (shot) {
      const flying = e.kind === 'boss_carrier' || e.kind === 'sky_jet' || e.kind === 'drone';
      if (!flying && Math.random() < 0.4) {
        e.stateTimer = 0.55;
        e.vz = 330;
      } else {
        e.stateTimer = 0.26;
        const room = e.y - minY < 70 ? 1 : maxY - e.y < 70 ? -1 : e.y >= shot.y ? 1 : -1;
        e.vy = room * 330;
      }
    } else {
      e.stateTimer = 0.24;
      e.vx = striker!.facing * 390;
    }
    this.addFloater(e.x, e.y, e.z + 112, 'EVADED', '#9aa6d8', 0.75);
    return true;
  }

  private updateGuard(e: Enemy, target: Player, dt: number): void {
    const guards = this.enemies.filter((g) => g.doorGuard && g.hp > 0);
    const place = guards.indexOf(e);
    const busy = guards.some((g) => g !== e && (g.state === 'windup' || g.state === 'attack'));
    const side = e.x < target.x ? -1 : 1;
    const strike = e.attackCooldown <= 0 && !busy;
    const goalX = target.x + side * (strike ? 40 : 165 + place * 26);
    const goalY = strike
      ? target.y
      : Math.max(Y_MIN + 8, Math.min(Y_MAX - 8, target.y + (place - (guards.length - 1) / 2) * 76));
    const dx = goalX - e.x;
    const dy = goalY - e.y;
    const dist = Math.hypot(dx, dy);
    if (strike && Math.abs(target.x - e.x) < 58 && Math.abs(target.y - e.y) < 24) {
      e.ranged = false;
      e.state = 'windup';
      e.stateTimer = 0.42;
    } else if (dist > 10) {
      e.moving = true;
      const step = Math.min(dist, e.speed * dt);
      e.x += (dx / dist) * step;
      e.y += (dy / dist) * step;
    }
    e.x = Math.max(this.camX + 24, Math.min(this.camX + this.viewW - 24, e.x));
    e.y = Math.max(Y_MIN, Math.min(Y_MAX, e.y));
  }

  private fireEnemyProjectile(
    e: Enemy,
    target: Player,
    kind: Projectile['kind'],
    angleOffset: number,
    speed: number,
    radius: number
  ): void {
    const aimX = target.x + target.vx * 0.22;
    const aimY = target.y + target.vy * 0.22;
    const angle = Math.atan2(aimY - e.y, aimX - e.x) + angleOffset;
    this.projectiles.push({
      id: this.nextEntityId++,
      owner: 'enemy',
      kind,
      x: e.x + Math.cos(angle) * 28,
      y: e.y + Math.sin(angle) * 18,
      z: this.currentStage().mode === 'plane' ? 0 : e.z + 40,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      damage: e.damage,
      color: e.color,
      radius,
      life: 2.2,
      maxLife: 2.2,
      bounces: 0,
      hitIds: new Set<number>(),
    });
  }

  private executeEnemyAttack(e: Enemy, target: Player): void {
    e.hitPlayerThisSwing = false;
    e.facing = target.x >= e.x ? 1 : -1;

    if (e.kind === 'drone' || e.kind === 'sky_jet' || e.kind === 'sky_turret') {
      e.state = 'attack';
      e.stateTimer = 0.22;
      e.vx = 0;
      e.vy = 0;
      const spread = e.kind === 'sky_turret' ? [-0.2, 0, 0.2] : [0];
      for (const ang of spread) {
        this.fireEnemyProjectile(
          e,
          target,
          e.kind === 'sky_turret' ? 'orb' : 'laser',
          ang,
          390,
          e.kind === 'sky_turret' ? 10 : 8
        );
      }
      soundEngine.playSfx('discThrow');
      return;
    }

    if (e.isBoss) {
      e.aiPhase = (e.aiPhase + 1) % 3;
      if (e.kind === 'boss_carrier') {
        e.state = 'attack';
        e.stateTimer = 0.35;
        e.vx = 0;
        e.vy = 0;
        const angles = [-0.34, -0.17, 0, 0.17, 0.34];
        for (const ang of angles) {
          this.fireEnemyProjectile(e, target, 'orb', ang, 360, 12);
        }
        if (e.aiPhase === 2 && this.enemies.length < 4) {
          this.enemies.push(this.createEnemy('sky_jet', e.x - e.facing * 50, e.y));
        }
        soundEngine.playSfx('special');
        return;
      }
      if (e.kind === 'boss_rex' && e.aiPhase === 1) {
        e.state = 'dash';
        e.stateTimer = 0.45;
        e.vx = e.facing * 430;
        e.vy = 0;
        soundEngine.playSfx('special');
        return;
      }
      if (e.kind === 'boss_katana' && e.aiPhase === 1) {
        this.spawnBurst(e.x, e.y, 32, '#ff2bd6', 14);
        e.x = Math.max(
          this.camX + 40,
          Math.min(this.camX + this.viewW - 40, target.x - e.facing * 72)
        );
        e.y = target.y;
        e.facing = target.x >= e.x ? 1 : -1;
        this.spawnBurst(e.x, e.y, 32, '#ffe600', 14);
      }
      if (e.aiPhase === 2) {
        e.state = 'attack';
        e.stateTimer = 0.3;
        e.vx = 0;
        e.vy = 0;
        const angles = e.kind === 'boss_kain' ? [-0.18, 0, 0.18] : [0];
        for (const ang of angles) {
          this.fireEnemyProjectile(
            e,
            target,
            e.kind === 'boss_kain' ? 'laser' : 'enemy_disc',
            ang,
            350,
            12
          );
        }
        if (e.kind === 'boss_kain' && this.enemies.length < 4) {
          this.enemies.push(this.createEnemy('drone', e.x - e.facing * 90, e.y));
        }
        soundEngine.playSfx('discThrow');
        return;
      }
    }

    if (e.ranged) {
      e.state = 'attack';
      e.stateTimer = 0.3;
      e.vx = 0;
      e.vy = 0;
      e.hitPlayerThisSwing = true;
      this.fireEnemyProjectile(e, target, 'laser', 0, 420, 7);
      soundEngine.playSfx('discThrow');
      return;
    }

    if (e.kind === 'roller_bot') {
      e.state = 'dash';
      e.stateTimer = 0.36;
      e.vx = e.facing * 320;
      e.vy = 0;
    } else {
      e.state = 'attack';
      e.stateTimer = 0.25;
      e.vx = e.facing * 60;
      e.vy = 0;
    }
  }

  private damagePlayer(p: Player, rawDmg: number, knockVx: number): void {
    if (p.invulnTimer > 0 || ['ko', 'swing', 'land', 'mount'].includes(p.state)) return;
    if (this.racing && !p.riding && p.state !== 'fall') rawDmg *= ON_FOOT_DAMAGE;

    const difficultyDamage = this.difficulty === 0 ? 0.65 : this.difficulty === 2 ? 1.38 : 1;
    const dmg = Math.max(3, Math.round(rawDmg * difficultyDamage) - p.defBonus - p.profile.defense);
    p.hp -= dmg;
    this.waveHurt = true;
    this.stageHurt = true;
    p.flashTimer = 0.16;
    p.invulnTimer = 0.75;
    p.comboHits = 0;
    p.state = 'hurt';
    p.stateTimer = 0.25;
    p.vx = knockVx;
    this.shakeTimer = 0.14;
    this.shakeStrength = 5;

    soundEngine.playSfx('hurt');
    this.addFloater(p.x, p.y, 70, `-${dmg}`, '#ff3b3b', 1.0);

    if (p.hp <= 0) {
      p.hp = 0;
      p.lives -= 1;
      p.state = 'ko';
      p.stateTimer = 1.4;
      soundEngine.playSfx('shatter');
      this.addFloater(p.x, p.y, 82, p.lives > 0 ? 'K.O.!' : 'SYSTEM DOWN', '#ff3b3b', 1.2);
    }
  }

  private updateProjectiles(dt: number): void {
    const mode = this.currentStage().mode;
    for (const pr of this.projectiles) {
      pr.life -= dt;

      if (pr.owner === 'player' && pr.kind === 'disc' && !pr.returning && pr.life < pr.maxLife * 0.52) {
        pr.returning = true;
        pr.hitIds.clear();
        pr.damage = Math.max(1, Math.round(pr.damage * 0.55));
        soundEngine.playSfx('discBounce');
      }
      if (pr.returning && pr.ownerSlot !== undefined) {
        const owner = this.players[pr.ownerSlot];
        if (owner) {
          const dx = owner.x - pr.x;
          const dy = owner.y - pr.y;
          const dist = Math.hypot(dx, dy) || 1;
          pr.vx = (dx / dist) * 580;
          pr.vy = (dy / dist) * 320;
          if (dist < 28) {
            pr.life = 0;
            owner.discs = Math.min(MAX_DISCS, owner.discs + 1);
          }
        }
      }

      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;

      if (pr.owner === 'player') {
        const attacker = this.players[pr.ownerSlot ?? 0] ?? this.players[0];
        for (const e of this.enemies) {
          if (e.state === 'dead' || e.state === 'falling' || pr.hitIds.has(e.id)) continue;
          if (e.doorGuard && pr.targetId !== undefined && pr.targetId !== e.id) continue;
          if (e.state === 'evade' && (e.isBoss || e.z - e.groundZ > 26)) continue;
          if (
            Math.abs(e.x - pr.x) <
              pr.radius + (e.kind === 'boss_carrier' || e.kind === 'sky_jet' || (mode === 'car' && e.kind !== 'drone') ? 50 : 24) * e.scale &&
            Math.abs(e.y - pr.y) < 34 * e.scale
          ) {
            pr.hitIds.add(e.id);
            if (e.leap?.pit && this.canFall(e) && Math.random() < 0.75) {
              this.spawnBurst(e.x, e.y, e.z + 34, pr.color, 14);
              this.dropIntoGap(e);
              if (pr.kind === 'player_laser') {
                pr.life = 0;
                break;
              }
              continue;
            }
            this.damageEnemy(
              e,
              pr.damage,
              (pr.vx >= 0 ? 1 : -1) * (pr.kind === 'player_laser' ? 35 : 140),
              attacker,
              pr.kind !== 'player_laser',
              pr.kind === 'player_laser' && pr.targetId !== undefined
            );
            if (pr.kind === 'player_laser') {
              pr.life = 0;
              break;
            }
          }
        }
      } else {
        for (const p of this.players) {
          if (p.state === 'ko') continue;
          if (p.invulnTimer > 0) {
            if (
              p.dodgeRollTimer > 0 &&
              !pr.hitIds.has(p.slot) &&
              Math.abs(p.x - pr.x) < 60 &&
              Math.abs(p.y - pr.y) < 28
            ) {
              pr.hitIds.add(p.slot);
              this.award(p, 60, 'CLOSE CALL', '#6eff3d');
            }
            continue;
          }
          if (
            Math.abs(p.x - pr.x) < pr.radius + (mode === 'plane' ? 32 : this.modeOf(p) === 'car' ? 40 : 18) &&
            Math.abs(p.y - pr.y) < (mode === 'plane' ? 18 : 28) &&
            Math.abs(p.z - pr.z) < 46
          ) {
            this.damagePlayer(p, pr.damage * FOE_DAMAGE, (pr.vx >= 0 ? 1 : -1) * 130);
            pr.life = 0;
          }
        }
      }
    }

    this.projectiles = this.projectiles.filter((pr) => pr.life > 0);
  }

  private updatePickups(dt: number): void {
    for (const pk of this.pickups) {
      pk.life -= dt;
      if (pk.z > pk.floor || pk.vz > 0) {
        pk.z += pk.vz * dt;
        pk.vz -= 780 * dt;
        if (pk.z <= pk.floor) {
          pk.z = pk.floor;
          pk.vz = 0;
        }
      }

      for (const p of this.players) {
        if (p.state === 'ko') continue;
        if (Math.abs(p.x - pk.x) < 32 && Math.abs(p.y - pk.y) < 28) {
          pk.life = 0;
          if (pk.kind === 'bit' || pk.kind === 'big_bit') {
            const val = pk.kind === 'big_bit' ? 25 : 10;
            p1AddBits(this.players[0], val);
            p.score += val * 15;
            soundEngine.playSfx('coin');
            this.addFloater(pk.x, pk.y, 45, `+${val} BITS`, '#ffe600', 0.9);
          } else if (pk.kind === 'ramen') {
            p.hp = Math.min(p.maxHp, p.hp + 45);
            soundEngine.playSfx('powerup');
            this.addFloater(pk.x, pk.y, 45, '+45 HP!', '#00f5ff', 0.95);
          } else if (pk.kind === 'cell') {
            p.gp = Math.min(p.maxGp, p.gp + 30);
            soundEngine.playSfx('powerup');
            this.addFloater(pk.x, pk.y, 45, '+30 CHARGE!', '#6eff3d', 0.95);
          } else if (pk.kind === 'bat') {
            p.batTimer = 12;
            soundEngine.playSfx('levelUp');
            this.addFloater(pk.x, pk.y, 50, 'NEON BAT!', '#ffe600', 1.05);
          } else if (pk.kind === 'key') {
            for (const teammate of this.players) teammate.keys = Math.max(teammate.keys, 1);
            soundEngine.playSfx('powerup');
            this.addFloater(pk.x, pk.y, 54, 'GATE KEY!', '#ffe600', 1.05);
          }
          break;
        }
      }
    }
    this.pickups = this.pickups.filter((pk) => pk.life > 0);
  }

  private onStageCleared(): void {
    this.startWin();
  }

  private finishStage(): void {
    this.particles = [];
    this.parked = [];
    this.persistSave();

    if (this.stageIndex < STAGES.length - 1) {
      this.shopIndex = 0;
      this.shopLockTimer = 0.8;
      this.screen = 'shop';
      soundEngine.playMusic('shop');
    } else {
      this.titleOption = 0;
      this.screen = 'victory';
      soundEngine.playMusic('victory');
    }
  }

  private persistSave(): void {
    const totalScore = this.players.reduce((sum, p) => sum + p.score, 0);
    addScore(this.saved, { name: this.players[0].name, score: totalScore, sector: this.stageIndex + 1 });
    this.saved.bestStage = Math.max(this.saved.bestStage, this.stageIndex + 1);
    this.saved.totalDefeated += this.sessionDefeated;
    this.sessionDefeated = 0;
    writeSave(this.saved);
  }

  private spawnBurst(x: number, y: number, z: number, color: string, count: number): void {
    const room = Math.max(0, 260 - this.particles.length);
    for (let i = 0; i < Math.min(count, room); i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 210;
      this.particles.push({
        x,
        y,
        z,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * 40,
        vz: 80 + Math.random() * 190,
        size: 3 + Math.floor(Math.random() * 4),
        color: i % 4 === 0 ? '#ffffff' : color,
        life: 0.3 + Math.random() * 0.35,
        maxLife: 0.65,
        gravity: 650,
      });
    }
  }

  private addFloater(
    x: number,
    y: number,
    z: number,
    text: string,
    color: string,
    scale: number
  ): void {
    if (this.floaters.length > 7) this.floaters.shift();
    this.floaters.push({
      x,
      y,
      z,
      vy: 42,
      text,
      color,
      scale,
      life: 0.85,
      maxLife: 0.85,
    });
  }

  private updateParticles(dt: number): void {
    for (const pt of this.particles) {
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z = Math.max(0, pt.z + pt.vz * dt);
      pt.vz -= pt.gravity * dt;
    }
    this.particles = this.particles.filter((pt) => pt.life > 0);
    for (const r of this.rings) r.t += dt * 2.6;
    if (this.rings.length) this.rings = this.rings.filter((r) => r.t < 1);
  }

  private updateFloaters(dt: number): void {
    for (const f of this.floaters) {
      f.life -= dt;
      f.z += f.vy * dt;
    }
    this.floaters = this.floaters.filter((f) => f.life > 0);
  }

  // What the settings menu was opened over
  private get stageScreen(): GameScreen {
    return this.screen === 'paused' ? this.menuFrom : this.screen;
  }

  private render(): void {
    this.clickZones = [];
    this.canvas.style.cursor =
      this.screen === 'playing' || this.screen === 'cutscene' || this.screen === 'encounter' || this.screen === 'stage_intro' ? 'none' : 'default';
    const ctx = this.ctx;
    ctx.setTransform(this.renderScale, 0, 0, this.renderScale, 0, 0);
    ctx.clearRect(0, 0, this.viewW, H);

    const scene = this.stageScreen;
    ctx.save();
    if (this.shakeTimer > 0) {
      const sx = (Math.random() - 0.5) * this.shakeStrength * 2;
      const sy = (Math.random() - 0.5) * this.shakeStrength * 2;
      ctx.translate(sx, sy);
    }

    if (scene === 'title') {
      this.renderTitle(ctx);
    } else if (scene === 'difficulty') {
      this.renderDifficulty(ctx);
    } else if (scene === 'char_select') {
      this.renderCharSelect(ctx);
    } else if (scene === 'customize') {
      this.renderCustomize(ctx);
    } else if (scene === 'story') {
      this.renderStory(ctx);
    } else if (scene === 'shop') {
      this.renderShop(ctx);
    } else if (scene === 'victory') {
      this.renderVictory(ctx);
    } else {
      this.renderGameplay(ctx);
      if (scene === 'stage_intro') this.renderStageIntro(ctx);
      if (this.warmUp) {
        this.warmUp = false;
        touchScenery(ctx, this.currentStage());
      }
      if (scene === 'encounter') this.renderEncounterOverlay(ctx);
      if (scene === 'cutscene') this.renderWinOverlay(ctx);
      if (scene === 'gameover') this.renderGameOverOverlay(ctx);
    }

    if (this.screen === 'paused') this.renderPauseOverlay(ctx);
    ctx.restore();

    this.renderTopRightControls(ctx);
    this.renderControlsButton(ctx);

    if (this.crtEnabled && quality.current.crt) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.07)';
      const step = Math.max(3, Math.round(3 * this.renderScale));
      for (let y = 0; y < this.canvas.height; y += step) ctx.fillRect(0, y, this.canvas.width, 1);
      ctx.restore();
    }
  }

  private renderTopRightControls(ctx: CanvasRenderingContext2D): void {
    if (this.screen === 'gameover' || this.screen === 'victory') return;
    const open = this.screen === 'paused';
    const x = this.viewW - 32 - this.inset.right;
    const y = 30;
    ctx.save();
    ctx.fillStyle = 'rgba(8, 12, 28, 0.82)';
    ctx.strokeStyle = open ? '#ffe600' : '#00f5ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x - 22, y - 20, 44, 40, 8);
    ctx.fill();
    ctx.stroke();
    ctx.translate(x, y);
    ctx.fillStyle = open ? '#ffe600' : '#00f5ff';
    ctx.beginPath();
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      const r = i % 4 < 2 ? 13 : 9.5;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.moveTo(4.2, 0);
    ctx.arc(0, 0, 4.2, 0, Math.PI * 2, true);
    ctx.fill();
    ctx.restore();
    this.clickZones.push({ x: x - 34, y: 0, w: 66 + this.inset.right, h: 62, action: () => this.openSettings() });
  }

  private renderControlsButton(ctx: CanvasRenderingContext2D): void {
    if (this.screen !== 'title') return;
    const x = this.viewW - 148 - this.inset.right;
    ctx.save();
    ctx.fillStyle = 'rgba(8, 12, 28, 0.78)';
    ctx.strokeStyle = '#ffe600';
    ctx.lineWidth = 1.5;
    ctx.fillRect(x, 74, 136, 32);
    ctx.strokeRect(x, 74, 136, 32);
    ctx.fillStyle = '#ffe600';
    ctx.font = 'bold 13px NeonStand, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CONTROLS', x + 68, 95);
    ctx.restore();
    this.clickZones.push({ x, y: 74, w: 136, h: 32, action: () => this.controls.openEditor() });
  }

  private isStandalone(): boolean {
    return window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || !!(navigator as unknown as { standalone?: boolean }).standalone;
  }

  private toggleFullscreen(): void {
    if (!document.fullscreenEnabled) {
      this.pauseGame();
      this.controls.showFullScreenHelp();
      return;
    }
    if (this.controls.touch) this.fullscreenOnRelease = true;
    else this.switchFullscreen();
  }

  private switchFullscreen(): void {
    const shell = document.getElementById('game-shell') || document.documentElement;
    if (document.fullscreenElement) {
      (navigator as unknown as { keyboard?: { unlock?: () => void } }).keyboard?.unlock?.();
      document.exitFullscreen().catch(() => {});
    } else {
      shell
        .requestFullscreen?.()
        .then(() => {
          if (this.controls.touch) (screen.orientation as unknown as { lock?: (o: string) => Promise<void> })?.lock?.('landscape')?.catch(() => {});
          (
            navigator as unknown as { keyboard?: { lock?: (keys: string[]) => Promise<void> } }
          ).keyboard
            ?.lock?.(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR', 'KeyT'])
            ?.catch(() => {});
        })
        .catch(() => {});
    }
  }

  private renderPovPrompt(ctx: CanvasRenderingContext2D): void {
    const W = this.viewW;
    ctx.save();
    ctx.fillStyle = 'rgba(3, 5, 15, 0.7)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff3b3b';
    ctx.font = '900 32px NeonStand, sans-serif';
    ctx.fillText('ENEMIES AHEAD!', W / 2, 200);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px NeonStand, sans-serif';
    ctx.fillText('They are shooting back from the front.', W / 2, 232);
    const pulse = 1 + Math.sin(this.time * 7) * 0.05;
    ctx.save();
    ctx.translate(W / 2, 294);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = '#ffe600';
    ctx.fillRect(-170, -28, 340, 56);
    ctx.fillStyle = '#05070f';
    ctx.font = '900 24px NeonStand, sans-serif';
    ctx.fillText(this.controls.touch ? 'TAP FOR POV' : this.controls.say('PRESS [V] FOR POV'), 0, 9);
    ctx.restore();
    ctx.fillStyle = '#cfd8ff';
    ctx.font = 'bold 14px NeonStand, sans-serif';
    ctx.fillText('SHOTS FLY STRAIGHT: PUT THE CROSSHAIR ON THE ENEMY FIRST', W / 2, 356);
    ctx.fillText(
      this.currentStage().mode === 'plane'
        ? this.hint('[W] [A] [S] [D]: FLY AND AIM   |   [K] / CLICK: GUN   |   [CTRL]: DODGE SHOTS   |   [U]: SPECIAL', 'STICK FLIES AND AIMS   |   HOLD ATK TO SHOOT   |   DODGE SHOTS')
        : this.hint('[A] [D]: AIM   |   [K] / CLICK: GUN   |   [CTRL]: DODGE SHOTS   |   [SPACE]: JUMP BARRIERS', 'STICK AIMS   |   HOLD ATK TO SHOOT   |   DODGE SHOTS   |   JUMP BARRIERS'),
      W / 2,
      382
    );
    ctx.restore();
    this.clickZones.push({ x: W / 2 - 180, y: 262, w: 360, h: 64, action: () => this.startPov() });
  }

  private renderTitle(ctx: CanvasRenderingContext2D): void {
    const W = this.viewW;
    drawStageBackground(ctx, STAGES[0], this.time * 48, this.time, W, H);

    ctx.fillStyle = 'rgba(5, 7, 18, 0.55)';
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.textAlign = 'center';
    ctx.shadowColor = '#ff2bd6';
    ctx.shadowBlur = 22;
    ctx.fillStyle = '#ff2bd6';
    ctx.font = '900 64px NeonStand, sans-serif';
    ctx.fillText(GAME_TITLE, W / 2 + 4, 152 + 4);

    ctx.shadowColor = '#00f5ff';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#00f5ff';
    ctx.fillText(GAME_TITLE, W / 2, 152);

    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffe600';
    ctx.font = 'bold 18px NeonStand, sans-serif';
    ctx.fillText('5 SECTORS: ON-FOOT  //  BIKE  //  MAINFRAME  //  CAR  //  JET', W / 2, 192);
    ctx.restore();

    const options = this.titleOptions();
    options.forEach(({ label, note, run }, idx) => {
      const selected = this.titleOption === idx;
      const saves = options.length - 2;
      const pair = idx - saves; // the last two share a row
      const bw = pair < 0 ? 440 : 214;
      const bh = 50;
      const mid = W / 2 + (pair < 0 ? 0 : pair ? 113 : -113);
      const bx = mid - bw / 2;
      const by = (saves ? 218 : 262) + Math.min(idx, saves) * 57;

      ctx.save();
      ctx.fillStyle = selected ? 'rgba(0, 245, 255, 0.2)' : 'rgba(10, 14, 34, 0.8)';
      ctx.strokeStyle = selected ? '#00f5ff' : '#3a426e';
      ctx.lineWidth = selected ? 3 : 2;
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeRect(bx, by, bw, bh);

      ctx.fillStyle = selected ? '#ffffff' : '#8e98c4';
      ctx.font = 'bold 20px NeonStand, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText((selected ? '> ' : '') + label, mid, by + (note ? 23 : 32), bw - 20);
      if (note) {
        ctx.fillStyle = '#6eff3d';
        ctx.font = 'bold 12px NeonStand, sans-serif';
        ctx.fillText(note, mid, by + 41);
      }
      ctx.restore();

      this.clickZones.push({
        x: bx,
        y: by,
        w: bw,
        h: bh,
        action: () => {
          this.titleOption = idx;
          soundEngine.playSfx('menuConfirm');
          run();
        },
      });
    });

    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#b4c0ec';
    ctx.font = '13px NeonStand, sans-serif';
    ctx.fillText(
      this.hint(
        '[W] [A] [S] [D] Move | [J] Punch | [Q] Disc/Gun | [K] Fire | [SPACE] Jump | [SHIFT] Sprint/Boost | [CTRL] Dodge | [G] Vehicle/Rope/Jetpack | [U] Special | [Z] Zoom',
        'Stick moves  |  Hold RUN / BOOST to go faster  |  ACT calls the vehicle and shoots the rope'
      ),
      W / 2,
      492,
      W - 40
    );

    if (Math.floor(this.time * 2.5) % 2 === 0) {
      ctx.fillStyle = '#ffe600';
      ctx.font = 'bold 15px NeonStand, sans-serif';
      ctx.fillText(this.hint('PRESS ENTER OR CLICK TO START', 'TAP TO START'), W / 2, 520);
    }
    ctx.restore();
    if (this.showRanks) this.renderRanks(ctx);
  }

  private renderRanks(ctx: CanvasRenderingContext2D): void {
    const W = this.viewW;
    const list = this.saved.scores;
    const close = () => {
      this.showRanks = false;
      soundEngine.playSfx('menuMove');
    };
    this.clickZones.length = 0;
    this.clickZones.push({ x: 0, y: 0, w: W, h: H, action: close });
    const x = W / 2;
    ctx.save();
    ctx.fillStyle = 'rgba(3, 5, 15, 0.82)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(6, 10, 26, 0.96)';
    ctx.strokeStyle = '#00f5ff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(x - 290, 64, 580, 412, 10);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#00f5ff';
    ctx.font = '900 32px NeonStand, sans-serif';
    ctx.fillText('TOP RANK', x, 112);
    ctx.fillStyle = '#b4c0ec';
    ctx.font = 'bold 13px NeonStand, sans-serif';
    ctx.fillText('BEST SCORE OF EACH PLAYER', x, 136);
    if (!list.length) {
      ctx.fillStyle = '#ffe600';
      ctx.font = 'bold 20px NeonStand, sans-serif';
      ctx.fillText('NO SCORES YET. PLAY TO GET ON THE LIST!', x, 270, 540);
    }
    list.forEach((s, i) => {
      const y = 158 + i * 47;
      const color = ['#ffe600', '#cfe6ff', '#ffb15a'][i] ?? '#8e98c4';
      ctx.fillStyle = i ? 'rgba(20, 28, 58, 0.8)' : 'rgba(255, 230, 0, 0.13)';
      ctx.fillRect(x - 266, y, 532, 40);
      ctx.fillStyle = color;
      ctx.fillRect(x - 266, y, 4, 40);
      ctx.textAlign = 'left';
      ctx.font = '900 20px NeonStand, sans-serif';
      ctx.fillText(`${i + 1}`, x - 246, y + 27);
      ctx.font = 'bold 18px NeonStand, sans-serif';
      ctx.fillText(s.name, x - 206, y + 26, 196);
      ctx.fillStyle = '#9aa6d8';
      ctx.font = 'bold 13px NeonStand, sans-serif';
      ctx.fillText(`SECTOR 0${s.sector}`, x + 8, y + 25);
      ctx.textAlign = 'right';
      ctx.fillStyle = color;
      ctx.font = '900 19px NeonStand, sans-serif';
      ctx.fillText(s.score.toLocaleString('en-US'), x + 250, y + 27);
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = '#6eff3d';
    ctx.font = 'bold 13px NeonStand, sans-serif';
    ctx.fillText(`ENEMIES DEFEATED: ${this.saved.totalDefeated}`, x, 416);
    ctx.fillStyle = '#ffe600';
    ctx.font = 'bold 15px NeonStand, sans-serif';
    ctx.fillText(this.hint('PRESS ENTER OR CLICK TO CLOSE', 'TAP TO CLOSE'), x, 452);
    ctx.restore();
  }

  private renderDifficulty(ctx: CanvasRenderingContext2D): void {
    const W = this.viewW;
    drawStageBackground(ctx, STAGES[0], this.time * 20, this.time, W, H);
    ctx.fillStyle = 'rgba(5, 7, 18, 0.78)';
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#00f5ff';
    ctx.font = '900 42px NeonStand, sans-serif';
    ctx.fillText('CHOOSE DIFFICULTY', W / 2, 112);
    ctx.fillStyle = '#9aa6d8';
    ctx.font = 'bold 14px NeonStand, sans-serif';
    ctx.fillText('MORE RESISTANCE  //  SMARTER ENEMY ATTACKS  //  STRONGER BOSSES', W / 2, 144);

    const modes = [
      ['EASY', 'FOR NEW PILOTS', '#6eff3d'],
      ['MEDIUM', 'BALANCED RUN', '#ffe600'],
      ['HARD', 'NO MERCY MODE', '#ff3b3b'],
    ] as const;

    modes.forEach(([label, detail, color], idx) => {
      const bw = 520;
      const bh = 92;
      const bx = W / 2 - bw / 2;
      const by = 190 + idx * 112;
      const selected = this.difficultyOption === idx;
      ctx.fillStyle = selected ? 'rgba(18, 26, 58, 0.96)' : 'rgba(8, 11, 28, 0.88)';
      ctx.strokeStyle = selected ? color : '#323a64';
      ctx.lineWidth = selected ? 4 : 2;
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeRect(bx, by, bw, bh);
      ctx.fillStyle = selected ? color : '#b4c0ec';
      ctx.font = '900 26px NeonStand, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText((selected ? '> ' : '  ') + label, bx + 28, by + 40);
      ctx.fillStyle = '#9aa6d8';
      ctx.font = 'bold 13px NeonStand, sans-serif';
      ctx.fillText(detail, bx + 28, by + 68);

      this.clickZones.push({
        x: bx,
        y: by,
        w: bw,
        h: bh,
        action: () => {
          this.difficultyOption = idx;
          this.difficulty = idx;
          this.screen = 'char_select';
          soundEngine.playSfx('menuConfirm');
        },
      });
    });

    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#b4c0ec';
    ctx.font = 'bold 14px NeonStand, sans-serif';
    ctx.fillText(this.hint('W/S OR UP/DOWN TO SELECT  //  ENTER/CLICK TO CONFIRM  //  ESC TO GO BACK', 'TAP A DIFFICULTY'), W / 2, 530);
    ctx.restore();
  }

  private renderStory(ctx: CanvasRenderingContext2D): void {
    const W = this.viewW;
    drawStageBackground(ctx, STAGES[0], this.time * 12, this.time, W, H);
    ctx.fillStyle = 'rgba(4, 6, 18, 0.88)';
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#00f5ff';
    ctx.shadowColor = '#00f5ff';
    ctx.shadowBlur = 18;
    ctx.font = '900 38px NeonStand, sans-serif';
    ctx.fillText(GAME_TITLE, W / 2, 88);
    ctx.shadowBlur = 0;

    const lines = [
      'THE CITY HAS BEEN FRACTURED INTO FIVE HOSTILE SECTORS.',
      'A rogue intelligence called THE CORE is rewriting every citizen',
      'into a combat machine. PIXX was never meant to survive its purge.',
      '',
      'Take back the streets. Cross the Sunset Highway and its racing tunnels.',
      'Escape the Night Drive, breach the carrier fleet, and reach the CORE.',
      'Fall, and you rise where you fell. Lose all three lives: restart the sector.',
    ];
    ctx.textAlign = 'left';
    ctx.fillStyle = '#dbe5ff';
    ctx.font = 'bold 16px NeonStand, sans-serif';
    lines.forEach((line, i) => {
      ctx.fillText(line, W / 2 - 430, 150 + i * 38);
    });

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe600';
    ctx.font = '900 18px NeonStand, sans-serif';
    ctx.fillText(this.hint('PRESS ENTER OR CLICK TO BEGIN THE HUNT', 'TAP TO BEGIN THE HUNT'), W / 2, 478);
    ctx.restore();

    this.clickZones.push({
      x: W / 2 - 220,
      y: 448,
      w: 440,
      h: 52,
      action: () => {
        soundEngine.playSfx('menuConfirm');
        this.startCampaign();
      },
    });
  }

  private renderCustomize(ctx: CanvasRenderingContext2D): void {
    const W = this.viewW;
    const profile = FIGHTERS[this.charIndices[0]];
    drawStageBackground(ctx, STAGES[0], this.time * 14, this.time, W, H);
    ctx.fillStyle = 'rgba(4, 6, 18, 0.86)';
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#00f5ff';
    ctx.font = '900 26px NeonStand, sans-serif';
    ctx.fillText('CHOOSE YOUR VARIANTS', W / 2, 38);

    const light = GRID_COLORS[this.customizeOptions[0]];
    const x0 = 28;
    const labelW = 128;
    const rowW = W - x0 * 2;
    let y = 56;
    spriteOptions.tags = false;
    GARAGE.forEach(({ label, opt, names, h }, row) => {
      const active = this.customizeRow === row;
      ctx.fillStyle = active ? 'rgba(0, 245, 255, 0.1)' : 'rgba(10, 14, 34, 0.7)';
      ctx.fillRect(x0, y, rowW, h);
      ctx.textAlign = 'left';
      ctx.fillStyle = active ? '#ffffff' : '#9aa6d8';
      ctx.font = 'bold 14px NeonStand, sans-serif';
      ctx.fillText(`${active ? '>' : ' '}${label}`, x0 + 8, y + h / 2 + 5);

      if (opt < 0) {
        ctx.fillStyle = light;
        ctx.fillText(this.nameEditing ? `${this.playerNames[0]}_` : this.playerNames[0] || profile.name, x0 + labelW, y + h / 2 + 5);
        this.clickZones.push({
          x: x0,
          y,
          w: rowW,
          h,
          action: () => {
            this.customizeRow = row;
            this.editName();
          },
        });
      }
      const gap = 6;
      const tileW = (rowW - labelW - gap * (names.length - 1)) / Math.max(1, names.length);
      names.forEach((name, i) => {
        const x = x0 + labelW + i * (tileW + gap);
        const chosen = this.customizeOptions[opt] === i;
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, tileW, h);
        ctx.fillStyle = chosen ? 'rgba(30, 48, 92, 0.95)' : 'rgba(12, 17, 38, 0.9)';
        ctx.fill();
        ctx.clip();
        if (opt === 0) {
          ctx.fillStyle = name;
          ctx.fillRect(x + 10, y + 9, tileW - 20, h - 18);
        } else {
          this.drawVariant(ctx, profile, opt, i, x + (opt === 1 ? 52 : tileW - 72), y, h, chosen && active);
          ctx.textAlign = 'left';
          ctx.fillStyle = chosen ? '#ffffff' : '#8f9bcb';
          ctx.font = 'bold 13px NeonStand, sans-serif';
          ctx.fillText(name, opt === 1 ? x + 98 : x + 8, y + (opt === 1 ? 44 : 17), tileW - 16);
          if (opt === 1) {
            ctx.fillStyle = chosen ? light : '#6d78a6';
            ctx.font = 'bold 10px NeonStand, sans-serif';
            VARIANTS[i].style.toUpperCase().split(' / ').forEach((line, n) => ctx.fillText(line, x + 98, y + 60 + n * 13, tileW - 102));
          }
        }
        ctx.restore();
        ctx.strokeStyle = chosen ? light : '#2c3560';
        ctx.lineWidth = chosen ? 2.5 : 1;
        ctx.strokeRect(x, y, tileW, h);
        this.clickZones.push({
          x,
          y,
          w: tileW,
          h,
          action: () => {
            this.nameEditing = false;
            this.input.setTextEntryEnabled(false);
            this.customizeRow = row;
            this.customizeOptions[opt] = i;
            soundEngine.playSfx('menuMove');
          },
        });
      });
      y += h + 4;
    });
    spriteOptions.tags = true;

    ctx.fillStyle = 'rgba(255, 230, 0, 0.14)';
    ctx.fillRect(W / 2 - 330, 502, 660, 28);
    ctx.fillStyle = '#ffe600';
    ctx.textAlign = 'center';
    ctx.font = 'bold 14px NeonStand, sans-serif';
    ctx.fillText(
      this.nameEditing
        ? 'TYPE YOUR NAME  //  BACKSPACE ERASES  //  ENTER SAVES'
        : this.hint('W/S ROW  //  A/D VARIANT  //  ENTER OR CLICK HERE: CONTINUE', 'TAP A PICTURE TO CHOOSE IT  //  TAP HERE TO CONTINUE'),
      W / 2,
      521
    );
    ctx.restore();

    this.clickZones.push({
      x: W / 2 - 330,
      y: 502,
      w: 660,
      h: 28,
      action: () => {
        this.nameEditing = false;
        this.input.setTextEntryEnabled(false);
        this.screen = 'story';
        soundEngine.playSfx('menuConfirm');
      },
    });
  }

  private drawVariant(ctx: CanvasRenderingContext2D, profile: FighterProfile, opt: number, index: number, x: number, y: number, h: number, live: boolean): void {
    const sample = this.createPlayer(0, profile);
    sample.x = 0;
    sample.y = 0;
    sample.animTime = this.time;
    ctx.save();
    if (opt === 1) {
      sample.costumeStyle = index;
      const act = live ? Math.floor(this.time / 1.4) % 4 : 0;
      sample.state = (['idle', 'walk', 'swing', 'cheer'] as const)[act];
      sample.sprinting = act === 1;
      ctx.translate(x, y + h - 9);
      drawPlayer(ctx, sample, 0, this.time);
    } else if (opt === 2) {
      ctx.translate(x + 30, y + h / 2);
      ctx.rotate(this.time * (live ? 4 : 0));
      ctx.strokeStyle = sample.gridColor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      if (index === 0) {
        for (const [dx, dy] of [[0, -11], [11, 8], [-11, 8]]) ctx.lineTo(dx, dy);
        ctx.closePath();
      } else if (index === 1) ctx.arc(0, 0, 11, 0, Math.PI * 2);
      else ctx.rect(-12, -8, 24, 16);
      ctx.stroke();
    } else {
      sample.riding = true;
      sample.costumeStyle = this.customizeOptions[1];
      sample.bikeStyle = index;
      sample.carStyle = index;
      sample.planeStyle = index;
      const [mode, drop, scale] = ({ 3: ['cycle', 6, 0.86], 4: ['car', 7, 0.98], 5: ['plane', h / 2 - 9, 0.9] } as const)[opt as 3 | 4 | 5];
      ctx.translate(x, y + h - drop);
      ctx.scale(scale, scale);
      const clock = live ? this.time : 0;
      drawPlayer(ctx, sample, 0, clock, mode);
    }
    ctx.restore();
  }

  private renderCharSelect(ctx: CanvasRenderingContext2D): void {
    const W = this.viewW;
    drawStageBackground(ctx, STAGES[1], this.time * 30, this.time, W, H);
    ctx.fillStyle = 'rgba(5, 7, 18, 0.72)';
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#00f5ff';
    ctx.font = 'bold 34px NeonStand, sans-serif';
    ctx.fillText('SELECT YOUR CYBER-FIGHTER', W / 2, 68);
    ctx.fillStyle = '#ffe600';
    ctx.font = 'bold 14px NeonStand, sans-serif';
    ctx.fillText(
      this.twoPlayer
        ? 'P1: A/D + F/ENTER   |   P2: LEFT/RIGHT + J/NUM1/ENTER'
        : this.hint('CLICK A FIGHTER OR PRESS A/D + ENTER TO DEPLOY', 'TAP A FIGHTER'),
      W / 2,
      98
    );
    ctx.restore();

    FIGHTERS.forEach((f, idx) => {
      const cardW = 260;
      const cardH = 320;
      const totalRowW = FIGHTERS.length * cardW + (FIGHTERS.length - 1) * 24;
      const cx = (W - totalRowW) / 2 + idx * (cardW + 24);
      const cy = 128;
      const isP1 = this.charIndices[0] === idx;
      const isP2 = this.twoPlayer && this.charIndices[1] === idx;

      ctx.save();
      ctx.fillStyle = isP1 || isP2 ? 'rgba(18, 24, 52, 0.92)' : 'rgba(10, 12, 28, 0.8)';
      ctx.strokeStyle = isP1 ? '#00f5ff' : isP2 ? '#ff2bd6' : '#323a64';
      ctx.lineWidth = isP1 || isP2 ? 3 : 1.5;
      ctx.fillRect(cx, cy, cardW, cardH);
      ctx.strokeRect(cx, cy, cardW, cardH);

      const mockPlayer: Player = this.createPlayer(0, f);
      mockPlayer.costumeStyle = idx;
      mockPlayer.gridColor = f.color;
      mockPlayer.x = cx + cardW / 2;
      mockPlayer.y = cy + 148;
      mockPlayer.animTime = this.time;
      mockPlayer.state = isP1 || isP2 ? 'walk' : 'idle';
      ctx.save();
      ctx.translate(mockPlayer.x, mockPlayer.y);
      ctx.scale(1.3, 1.3);
      mockPlayer.x = 0;
      mockPlayer.y = 0;
      drawPlayer(ctx, mockPlayer, 0, this.time);
      ctx.restore();

      ctx.textAlign = 'center';
      ctx.fillStyle = f.color;
      ctx.font = 'bold 24px NeonStand, sans-serif';
      ctx.fillText(f.name, cx + cardW / 2, cy + 190);
      ctx.fillStyle = '#cfd8ff';
      ctx.font = 'bold 12px NeonStand, sans-serif';
      ctx.fillText(`${f.subtitle} // ${VARIANTS[idx].name}`, cx + cardW / 2, cy + 210);

      const stats = [
        ['SPD', Math.round((f.speed - 170) / 10)],
        ['STR', Math.round((f.power - 10) / 1.5)],
        ['DEF', f.defense * 2],
      ] as const;
      stats.forEach(([label, val], sIdx) => {
        const sy = cy + 228 + sIdx * 20;
        ctx.textAlign = 'left';
        ctx.fillStyle = '#9aa6d8';
        ctx.font = 'bold 11px NeonStand, sans-serif';
        ctx.fillText(label, cx + 22, sy + 10);
        for (let b = 0; b < 8; b++) {
          ctx.fillStyle = b < val ? f.color : '#1f2647';
          ctx.fillRect(cx + 62 + b * 21, sy + 2, 16, 10);
        }
      });

      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffe600';
      ctx.font = 'bold 11px NeonStand, sans-serif';
      ctx.fillText(`SPECIAL: ${f.specialName}`, cx + cardW / 2, cy + 302);

      if (isP1) {
        ctx.fillStyle = '#00f5ff';
        ctx.fillRect(cx + 8, cy + 8, 52, 20);
        ctx.fillStyle = '#050814';
        ctx.font = 'bold 12px NeonStand, sans-serif';
        ctx.fillText(this.charReady[0] ? 'P1 OK' : 'P1', cx + 34, cy + 22);
      }
      if (isP2) {
        ctx.fillStyle = '#ff2bd6';
        ctx.fillRect(cx + cardW - 60, cy + 8, 52, 20);
        ctx.fillStyle = '#050814';
        ctx.font = 'bold 12px NeonStand, sans-serif';
        ctx.fillText(this.charReady[1] ? 'P2 OK' : 'P2', cx + cardW - 34, cy + 22);
      }
      ctx.restore();

      this.clickZones.push({
        x: cx,
        y: cy,
        w: cardW,
        h: cardH,
        action: () => {
          this.charIndices[0] = idx;
          this.charReady[0] = true;
          if (this.twoPlayer) {
            this.charIndices[1] = (idx + 1) % FIGHTERS.length;
            this.charReady[1] = true;
          }
          soundEngine.playSfx('menuConfirm');
          this.customizeOptions[1] = idx;
          this.screen = 'customize';
        },
      });
    });
  }

  private renderGameplay(ctx: CanvasRenderingContext2D): void {
    if (this.pov) {
      this.renderPov(ctx, this.pov);
      this.renderHud(ctx);
      return;
    }
    this.renderWorld(ctx);
    if (this.stageScreen === 'encounter' || this.stageScreen === 'cutscene') return;
    this.renderBanners(ctx);
  }

  // Front face of the road deck, where the thumbs rest
  private drawApron(ctx: CanvasRenderingContext2D, deep: number): void {
    const W = this.viewW;
    const color = this.currentStage().primaryColor;
    const face = ctx.createLinearGradient(0, H, 0, H + deep);
    face.addColorStop(0, '#111b31');
    face.addColorStop(1, '#03050c');
    ctx.fillStyle = face;
    ctx.fillRect(0, H - 1, W, deep + 2);
    ctx.fillStyle = color;
    ctx.fillRect(0, H - 1, W, 2.5);
    ctx.globalAlpha = 0.22;
    ctx.fillRect(0, H + 1, W, 7);
    ctx.globalAlpha = 0.3;
    ctx.fillRect(0, H + deep * 0.55, W, 1.5);
    const step = 150;
    const scale = 1.45;
    for (let x = -((this.camX * scale) % step) - step; x < W + step; x += step) {
      ctx.fillRect(x, H + 8, 1.5, deep);
      ctx.fillRect(x + 24, H + 18, 46, 3);
    }
    ctx.globalAlpha = 1;
  }

  // The folded vehicle flies back to its owner as a spark
  private drawFolding(ctx: CanvasRenderingContext2D): void {
    for (const v of this.closing) {
      const k = (v.t - 0.5) / 0.5;
      if (k <= 0) continue;
      const fromX = v.x - this.camX - 100 * (1 - k);
      const toX = v.p.x - this.camX;
      const x = fromX + (toX - fromX) * k * k;
      const y = v.y - 34 + (v.p.y - v.p.z - 50 - v.y + 34) * k * k - Math.sin(Math.PI * k) * 46;
      const r = 26 - 12 * k;
      const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
      glow.addColorStop(0, '#ffffff');
      glow.addColorStop(0.3, v.p.gridColor);
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }

  private renderPov(ctx: CanvasRenderingContext2D, fight: PovFight): void {
    const W = this.viewW;
    const p = this.players[0];
    const look = playerLook(p);
    const mode = fight.stage.mode;
    const mount = {
      paint: p.gridColor,
      accent: p.profile.accent,
      style: mode === 'car' ? p.carStyle : mode === 'cycle' ? p.bikeStyle : p.planeStyle,
    };
    const shift = this.povShift;
    if (!shift) {
      fight.render(ctx, W, H, this.time, look, mount);
      if (p.specialTimer > 0) {
        ctx.save();
        ctx.translate(W / 2 - (p.profile.id === 'pixx' ? 90 : 0), H * 0.86);
        ctx.scale(2.3, 2.3);
        drawSpecial(ctx, p.profile.id, 1 - p.specialTimer / SPECIAL_TIME, p.gridColor, 1);
        ctx.restore();
      }
      return;
    }
    const smooth = (a: number, b: number, v: number): number => {
      const k = Math.max(0, Math.min(1, (v - a) / (b - a)));
      return k * k * (3 - 2 * k);
    };
    const q = shift.dir > 0 ? shift.t / POV_ENTER : 1 - shift.t / POV_LEAVE;
    const zoom = 1 + 0.7 * smooth(0, 0.34, q);
    const whip = smooth(0.2, 0.52, q);
    const chase = 1 - smooth(0.55, 1, q);
    if (whip < 1) {
      const fx = p.x - this.camX;
      const fy = p.y - p.z - 30 + this.camY;
      ctx.save();
      ctx.translate(-W * whip * 1.02, 0);
      ctx.scale(1 + whip * 0.7, 1);
      ctx.translate(fx + (W / 2 - fx) * (zoom - 1), fy + (H * 0.6 - fy) * (zoom - 1));
      ctx.scale(zoom, zoom);
      ctx.translate(-Math.max(fx, 0), -fy);
      this.renderWorld(ctx);
      ctx.restore();
    }
    if (whip > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(W * (1 - whip), 0, W, H);
      ctx.clip();
      ctx.translate(W * (1 - whip), 0);
      ctx.scale(1 + (1 - whip) * 0.7, 1);
      fight.render(ctx, W, H, this.time, look, mount, Math.max(0.001, chase));
      ctx.restore();
      const blur = Math.sin(Math.PI * whip);
      const seamX = W * (1 - whip);
      const g = ctx.createLinearGradient(seamX - 170, 0, seamX + 170, 0);
      g.addColorStop(0, 'rgba(214, 232, 255, 0)');
      g.addColorStop(0.5, `rgba(214, 232, 255, ${0.8 * blur})`);
      g.addColorStop(1, 'rgba(214, 232, 255, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(seamX - 170, 0, 340, H);
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 34; i++) {
        ctx.globalAlpha = blur * (0.08 + (i % 4) * 0.05);
        ctx.fillRect(((i * 331 + whip * 2600) % (W + 500)) - 500, (i * 67) % H, 420, 1 + (i % 3) * 2);
      }
      ctx.globalAlpha = 1;
    }
  }

  private renderBackdrop(ctx: CanvasRenderingContext2D, realm: Realm): void {
    drawStageBackground(ctx, this.currentStage(), this.camX, this.time, this.viewW, H, realm);
  }

  private traceWarp(ctx: CanvasRenderingContext2D, x: number, k: number): void {
    traceRoadPortal(ctx, x, this.camX, 1 + k * 2, this.currentStage().mode !== 'plane', GATE_HALF + k * k * this.viewW * 1.7);
  }

  private renderWorld(ctx: CanvasRenderingContext2D): void {
    const W = this.viewW;
    const stage = this.currentStage();
    ctx.save();
    const scene = this.stageScreen;
    if (scene === 'encounter' || scene === 'cutscene') {
      const { z } = this.cam;
      const fx = Math.max(W / 2 / z, Math.min(W - W / 2 / z, this.cam.x));
      const fy = Math.max(H / 2 / z, Math.min(H - H / 2 / z, this.cam.y));
      ctx.translate(W / 2, H / 2);
      ctx.scale(z, z);
      ctx.translate(-fx, -fy);
    } else if (!this.pov && this.view.z !== 1 && scene !== 'stage_intro') {
      const { x, y, z } = this.view;
      ctx.translate(W / 2, H / 2);
      ctx.scale(z, z);
      ctx.translate(-x, -y);
    }
    ctx.save();
    if (Math.abs(this.camY) > 0.5) ctx.translate(0, this.camY);
    if (this.camY > 0.5) drawSkyAbove(ctx, stage, this.camX, this.time, W, this.camY, this.realm);
    if (this.warp) {
      this.renderBackdrop(ctx, this.warp.from);
      const k = this.warp.t / 1.1;
      ctx.save();
      this.traceWarp(ctx, this.warp.x, k);
      ctx.clip();
      this.renderBackdrop(ctx, this.realm);
      ctx.restore();
      ctx.save();
      this.traceWarp(ctx, this.warp.x, k);
      ctx.strokeStyle = this.realm === 'earth' ? '#ffb45e' : '#52dcff';
      ctx.globalAlpha = 0.9 * (1 - k);
      ctx.lineWidth = 16;
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.restore();
    } else {
      this.renderBackdrop(ctx, this.realm);
    }
    if (stage.mode === 'cycle' || stage.mode === 'car') drawDestination(ctx, stage, this.camX, W, this.time);
    const pilot = this.players.find((p) => p.hp > 0) ?? this.players[0];
    const lead = stage.mode === 'plane' ? pilot.x : this.toRoad(pilot.x, pilot.y);
    drawRoadChallenges(
      ctx,
      stage,
      this.roadChallenges,
      this.roadChallengeIndex,
      this.doorOpening ? this.doorOpenProgress : 0,
      this.camX,
      W,
      this.realm,
      this.worldTime,
      lead
    );
    for (const f of this.flights) {
      if (!f) continue;
      skywayFuel(f.challenge).forEach((h, i) => !f.taken.has(i) && drawFuelCell(ctx, h, this.camX, W, this.worldTime));
    }
    for (const c of this.roadChallenges) {
      if (c.kind === 'skyway' && !this.flights.some((f) => f?.challenge === c)) for (const h of skywayFuel(c)) drawFuelCell(ctx, h, this.camX, W, this.worldTime);
    }
    for (const v of this.closing) drawClosing(ctx, v.p, v.x - this.camX, v.y, v.t, this.time, stage.mode);
    for (const v of this.parked) drawParked(ctx, v.p, v.x - this.camX, v.y, this.time, stage.mode, Math.sin(Math.PI * Math.min(1, v.t / DISMOUNT)));
    this.renderEnemyAimWarnings(ctx);

    type RenderItem = { y: number; fn: () => void };
    const items: RenderItem[] = [];

    for (const pk of this.pickups) {
      items.push({ y: pk.y, fn: () => drawPickup(ctx, pk, this.camX, this.time) });
    }
    for (const e of this.enemies) {
      items.push({ y: e.y, fn: () => drawEnemy(ctx, e, this.camX, this.time, stage.mode) });
    }
    for (const p of this.players) {
      items.push({ y: p.y, fn: () => this.drawFighter(ctx, p) });
    }
    for (const portal of this.portals) {
      if (portal.used || portal.open <= 0 || Math.abs(portal.x - this.camX - W / 2) > W) continue;
      const inside = () => this.renderBackdrop(ctx, portal.to);
      items.push({ y: 0, fn: () => drawRoadPortal(ctx, portal, this.camX, W, this.time, stage.mode !== 'plane', inside) });
      items.push({ y: 9999, fn: () => drawRoadPortalFront(ctx, portal, this.camX, stage.mode !== 'plane') });
    }
    for (const b of this.skyBlocks) items.push({ y: 0, fn: () => drawSkyBlock(ctx, b, this.camX, W, this.worldTime, lead) });
    for (const c of this.roadChallenges) {
      for (const lane of c.lanes ?? []) items.push({ y: LANES[lane][1] - 8, fn: () => drawBlock(ctx, c, lane, this.camX, W, this.worldTime, lead) });
    }
    for (const pr of this.projectiles) {
      items.push({ y: pr.y + 1, fn: () => drawProjectile(ctx, pr, this.camX, this.time) });
    }

    for (const r of this.rings) {
      const k = 1 - r.t;
      ctx.globalAlpha = k;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 1 + 5 * k;
      ctx.beginPath();
      ctx.ellipse(r.x - this.camX, r.y, r.size * (0.3 + r.t), r.size * 0.22 * (0.3 + r.t), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const p of this.players) drawRibbon(ctx, this.ribbons[p.slot], this.camX, p.gridColor);
    for (const p of this.players) {
      const head = p.boosting && p.state !== 'ko' && p.state !== 'fall' ? this.trailHead(p) : null;
      items.push({ y: p.y - 1, fn: () => drawTrail(ctx, this.trails[p.slot], head, this.camX, W, p.gridColor, this.time, stage.mode === 'plane') });
    }

    items.sort((a, b) => a.y - b.y);
    for (const it of items) it.fn();
    drawGatePosts(ctx, this.roadChallenges, this.camX, W);
    if (this.camY < -0.5) {
      this.drawApron(ctx, -this.camY);
      drawApronGaps(ctx, this.roadChallenges, this.camX, W, -this.camY);
    }
    this.drawFolding(ctx);
    if (!this.bossBannerTimer) {
      const { x: cx, y: cy, z } = this.view;
      const { left, top, unit } = this.page;
      drawRoadLabel(ctx, this.roadChallenges[this.roadChallengeIndex], this.doorOpening ? this.doorOpenProgress : 0, this.camX, W, (x, y, half) =>
        this.controls.covers(left + ((x - cx) * z + W / 2) * unit, top + ((y + this.camY - cy) * z + H / 2) * unit, half * z * unit)
      );
    }

    for (const pt of this.particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, pt.life / pt.maxLife));
      ctx.fillStyle = pt.color;
      ctx.fillRect(
        pt.x - this.camX - pt.size / 2,
        pt.y - pt.z - pt.size / 2,
        pt.size,
        pt.size
      );
    }
    ctx.globalAlpha = 1;

    for (const hit of this.impacts) drawImpact(ctx, hit.x - this.camX, hit.y, hit.t, hit.color, hit.big);

    for (const f of this.floaters) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, f.life * 1.8);
      ctx.font = `900 ${Math.round(15 * f.scale)}px NeonStand, sans-serif`;
      ctx.textAlign = 'center';
      const fx = f.x - this.camX;
      const fy = f.y - f.z;
      ctx.fillStyle = '#050814';
      ctx.fillText(f.text, fx + 2, fy + 2);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, fx, fy);
      ctx.restore();
    }

    if (scene !== 'encounter' && scene !== 'cutscene' && !this.pov) this.renderAim(ctx);
    ctx.restore();
    ctx.restore();
  }

  private renderBanners(ctx: CanvasRenderingContext2D): void {
    const W = this.viewW;
    const stage = this.currentStage();
    if (this.warp) {
      const k = this.warp.t / 1.1;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 0.75 - k * 2.4);
      ctx.fillStyle = this.realm === 'earth' ? '#fff0d6' : '#d6f7ff';
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = Math.sin(Math.PI * Math.min(1, k));
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 40px NeonStand, sans-serif';
      ctx.fillText(this.realm === 'earth' ? 'EARTH' : 'THE GRID', W / 2, 190);
      ctx.restore();
    }

    if (this.goArrowTimer > 0 && !(this.controls.touch && this.bossBannerTimer) && Math.floor(this.time * 6) % 2 === 0) {
      ctx.save();
      ctx.fillStyle = '#6eff3d';
      ctx.font = '900 32px NeonStand, sans-serif';
      ctx.textAlign = this.controls.touch ? 'center' : 'right';
      ctx.fillText('GO  ==>', this.controls.touch ? W / 2 : W - 36, this.controls.touch ? 164 : 175);
      ctx.restore();
    }

    const nextAmbush = stage.ambushes?.[this.ambushIndex];
    if (nextAmbush && this.enemies.length && this.players[0].x > nextAmbush.at * finishLineX(stage)) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffe600';
      ctx.font = 'bold 15px NeonStand, sans-serif';
      ctx.fillText('AMBUSH AHEAD - CLEAR THE PATROL FIRST', W / 2, 130);
      ctx.restore();
    }

    if (this.bossBannerTimer > 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(255, 43, 214, 0.22)';
      const touch = this.controls.touch;
      if (touch) ctx.fillRect(0, 98, W, 34);
      else ctx.fillRect(0, 185, W, 68);
      ctx.fillStyle = '#ffe600';
      ctx.font = `900 ${this.bannerIsHint ? 20 : touch ? 24 : 28}px NeonStand, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(`${this.bannerIsHint ? '' : 'WARNING // '}${this.bossBannerText}`, W / 2, touch ? 122 : 228, touch ? W - 480 : W - 60);
      ctx.restore();
    }

    if (this.raceFinishTimer > 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(5, 7, 18, 0.72)';
      ctx.fillRect(0, 150, W, 92);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffe600';
      ctx.font = '900 42px NeonStand, sans-serif';
      ctx.fillText(`${stage.destination ?? 'DESTINATION'} REACHED!`, W / 2, 196, W - 60);
      ctx.fillStyle = '#6eff3d';
      ctx.font = 'bold 16px NeonStand, sans-serif';
      ctx.fillText(
        `SECTOR 0${stage.id} COMPLETE  //  JUMP SCORE ${this.players.reduce((n, p) => n + p.jumpScore, 0)}  //  BEST ${Math.max(...this.players.map((p) => p.bestJump))}`,
        W / 2,
        224
      );
      ctx.restore();
    }

    this.renderHud(ctx);
    this.renderActionPrompt(ctx);
    if (this.povPrompt && this.screen === 'playing') this.renderPovPrompt(ctx);
  }

  private drawFighter(ctx: CanvasRenderingContext2D, p: Player): void {
    const mode = this.currentStage().mode;
    if (p.rope) {
      const y = 392 - p.rope.z + 6;
      drawRope(
        ctx,
        p.x - this.camX + ROPE_GRIP[0] * BODY_SCALE,
        p.y - p.z + ROPE_GRIP[1] * BODY_SCALE,
        roadToScreen(p.rope.x, 392, this.camX, this.viewW),
        y,
        p.gridColor
      );
    }
    if (this.stageScreen === 'stage_intro') {
      this.drawArrival(ctx, p);
      return;
    }
    const ride = this.parked.find((v) => v.p === p);
    const inside = mode === 'car' && ((ride && ride.t < DISMOUNT * 0.42) || (p.state === 'mount' && p.stateTimer < 0.2));
    ctx.save();
    if (inside) {
      // Still behind the bodywork: show only what is above the roof line
      ctx.beginPath();
      ctx.rect(p.x - this.camX - 90, -2000, 180, 2000 + (ride ? ride.y : p.y - p.groundZ) - 58 * RIDE_SCALE);
      ctx.clip();
    }
    drawPlayer(ctx, p, this.camX, this.time, p.state === 'mount' ? mode : this.modeOf(p));
    ctx.restore();
    if (p.state === 'land') {
      const t = 1 - p.stateTimer / 0.7;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - t * 1.3);
      ctx.strokeStyle = p.gridColor;
      ctx.lineWidth = 4 * (1 - t) + 1;
      ctx.beginPath();
      ctx.ellipse(p.x - this.camX, p.y - p.z, 24 + t * 130, 7 + t * 34, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawArrival(ctx: CanvasRenderingContext2D, p: Player): void {
    const t = Math.max(0, Math.min(1, (1.9 - this.stageIntroTimer) / 1.2 - p.slot * 0.15));
    const mode = this.modeOf(p);
    ctx.save();
    if (mode === 'plane') {
      ctx.translate(-Math.pow(1 - t, 2) * 420, Math.pow(1 - t, 2) * 90);
      drawPlayer(ctx, p, this.camX, this.time, mode);
      ctx.restore();
      return;
    }
    const x = p.x - this.camX;
    const top = p.y - 100 * t;
    const beam = ctx.createLinearGradient(x - 34, 0, x + 34, 0);
    beam.addColorStop(0, 'rgba(255, 255, 255, 0)');
    beam.addColorStop(0.5, p.gridColor);
    beam.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.globalAlpha = 0.6 * (1 - t);
    ctx.fillStyle = beam;
    ctx.fillRect(x - 34, 0, 68, p.y);
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.rect(x - 80, top, 160, 140 + 100 * t);
    ctx.clip();
    drawPlayer(ctx, { ...p, invulnTimer: 0 }, this.camX, this.time, mode);
    ctx.fillStyle = '#ffffff';
    if (t < 1) ctx.fillRect(x - 26, top, 52, 2.5);
    ctx.restore();
  }

  private renderActionPrompt(ctx: CanvasRenderingContext2D): void {
    if (this.screen !== 'playing' || this.pov || this.povPrompt || this.raceFinishTimer > 0) return;
    const p = this.players.find((q) => q.hp > 0);
    if (!p || ['ko', 'fall', 'land', 'mount'].includes(p.state)) return;
    const roadX = this.toRoad(p.x, p.y);
    const chasm = this.roadChallenges.find(
      (c) => isRoadEnd(c) && roadX > c.x - c.half - 420 && roadX < c.x + c.half
    );
    let title = '';
    let detail = '';
    if (p.state === 'jetpack') {
      this.renderFuel(ctx, p);
      return;
    }
    if (chasm && this.waitForFight(p)) {
      title = 'CLEAR THE ENEMIES FIRST';
      detail = 'THEN YOU CAN CROSS';
    } else if (chasm?.kind === 'skyway') {
      if (p.z > p.groundZ + 5 && !this.reachableSkyway(p)) return;
      title = p.z > p.groundZ + 5 ? 'PRESS [G] - JETPACK ON!' : 'PRESS [G] FOR THE JETPACK';
      detail = this.hint('[W] [S]: UP / DOWN  -  DODGE THE MINES, GRAB THE FUEL', 'STICK UP / DOWN STEERS  -  DODGE THE MINES, GRAB THE FUEL');
    } else if (p.state === 'swing' || (chasm && p.z > 60)) {
      const swing = this.swings[p.slot];
      const last = swing && swing.anchor + 1 >= chasmAnchors(swing.challenge, 0).length;
      if (!swing && !this.reachableAnchor(p)) return;
      title = swing?.queued ? (last ? 'JUMP READY!' : 'ROPE READY!') : last ? 'PRESS [G] TO LEAP OFF' : 'PRESS [G] FOR THE NEXT ROPE';
      detail = swing ? 'THE WINCHES MOVE - YOUR GRIP HOLDS FOR THREE SWINGS' : '';
    } else if (chasm) {
      title = 'PRESS [G] TO SHOOT ROPE';
      detail = 'THE ROAD ENDS HERE - SWING ACROSS';
    } else if (this.racing && !p.riding) {
      title = `GO WITH PRESSING [G]`;
      detail = `Summons your ${this.currentStage().mode === 'car' ? 'car' : 'bike'}. On foot, enemy vehicles hit more than twice as hard!`;
    } else return;
    const W = this.viewW;
    const y = p.state === 'swing' ? 462 : 168;
    const pulse = 1 + Math.sin(this.time * 7) * 0.035;
    ctx.save();
    ctx.translate(W / 2, y);
    ctx.scale(pulse, pulse);
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(5, 8, 18, 0.86)';
    ctx.fillRect(-300, -32, 600, detail ? 68 : 46);
    ctx.fillStyle = '#ffe600';
    ctx.font = '900 25px NeonStand, sans-serif';
    ctx.fillText(this.controls.say(title), 0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px NeonStand, sans-serif';
    ctx.fillText(detail, 0, 24);
    ctx.restore();
    this.clickZones.push({ x: W / 2 - 300, y: y - 32, w: 600, h: 68, action: () => this.input.tapAction() });
  }

  private renderFuel(ctx: CanvasRenderingContext2D, p: Player): void {
    const w = 300;
    const x = this.viewW / 2 - w / 2;
    const low = p.fuel < 30 && Math.floor(this.time * 8) % 2 === 0;
    ctx.save();
    ctx.fillStyle = 'rgba(5, 8, 18, 0.86)';
    ctx.fillRect(x - 12, 478, w + 24, 44);
    ctx.fillStyle = low ? '#ff3b3b' : '#ffffff';
    ctx.font = 'bold 12px NeonStand, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('JETPACK FUEL', this.viewW / 2, 493);
    ctx.fillStyle = '#1b1f3a';
    ctx.fillRect(x, 500, w, 13);
    ctx.fillStyle = low ? '#ff3b3b' : p.fuel < 45 ? '#ff9500' : '#6eff3d';
    ctx.fillRect(x, 500, (w * p.fuel) / 100, 13);
    ctx.restore();
  }

  private renderAim(ctx: CanvasRenderingContext2D): void {
    for (const p of this.players) {
      if (p.weapon !== 1 || p.state === 'ko') continue;
      const target = this.aimTarget(p);
      if (!target) continue;
      const mode = this.currentStage().mode;
      const cy = target.y - target.z - (mode === 'plane' ? 0 : mode === 'car' ? 26 : 50);
      const r = 30 * target.scale + Math.sin(this.time * 6) * 2;
      ctx.save();
      ctx.strokeStyle = p.gridColor;
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const a = this.time * 1.2 + (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.arc(target.x - this.camX, cy, r, a, a + 0.75);
        ctx.stroke();
      }
      ctx.restore();
    }
    const p1 = this.players[0];
    if (this.mouseScreen.active && p1?.weapon === 1 && this.screen === 'playing') {
      const { x, y } = this.unzoom(this.mouseScreen);
      ctx.save();
      ctx.translate(x, y - this.camY);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        ctx.moveTo(dx * 5, dy * 5);
        ctx.lineTo(dx * 13, dy * 13);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  private renderEnemyAimWarnings(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 7]);
    for (const enemy of this.enemies) {
      if (enemy.state !== 'windup') continue;
      if (!enemy.isBoss && !['drone', 'sky_jet', 'sky_turret', 'boss_carrier'].includes(enemy.kind)) {
        continue;
      }
      const target = this.players
        .filter((player) => player.hp > 0 && player.state !== 'ko')
        .sort(
          (a, b) =>
            Math.hypot(a.x - enemy.x, a.y - enemy.y) -
            Math.hypot(b.x - enemy.x, b.y - enemy.y)
        )[0];
      if (!target) continue;

      const sx = enemy.x - this.camX;
      const sy = enemy.y - enemy.z;
      const tx = target.x + target.vx * 0.22 - this.camX;
      const ty = target.y + target.vy * 0.22 - target.z;
      ctx.strokeStyle = 'rgba(255, 59, 59, 0.62)';
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#ff3b3b';
      ctx.beginPath();
      ctx.arc(tx, ty, 15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([8, 7]);
    }
    ctx.restore();
  }

  private renderLetterbox(ctx: CanvasRenderingContext2D, k: number): void {
    const bar = 58 * Math.min(1, k);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, this.viewW, bar);
    ctx.fillRect(0, H - bar, this.viewW, bar);
  }

  private renderEncounterOverlay(ctx: CanvasRenderingContext2D): void {
    const W = this.viewW;
    const t = this.cineT;
    ctx.save();
    const total = this.cineBoss ? 5.2 : 1.6;
    this.renderLetterbox(ctx, Math.min(t * 4, (total - t) * 4));
    if (this.cineBoss) {
      const boss = this.enemies.find((e) => e.isBoss);
      const villain = t < 2.4;
      const start = villain ? 0.35 : 2.55;
      const k = Math.max(0, Math.min(1, (t - start) * 5));
      if (k > 0 && t < 4.3) {
        const slide = Math.pow(1 - k, 2) * 260 * (villain ? 1 : -1);
        ctx.globalAlpha = k;
        const color = villain ? boss?.color ?? '#ff3b3b' : this.players[0].gridColor;
        const name = villain ? this.bossBannerText : this.players[0].name;
        const strip = ctx.createLinearGradient(villain ? W : 0, 0, villain ? W - 640 : 640, 0);
        strip.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
        strip.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = strip;
        ctx.fillRect(villain ? W - 640 : 0, 340, 640, 108);
        ctx.textAlign = villain ? 'right' : 'left';
        const x = (villain ? W - 44 : 44) + slide;
        ctx.fillStyle = color;
        ctx.fillRect(villain ? x + 10 : x - 14, 348, 5, 92);
        ctx.shadowColor = '#000000';
        ctx.shadowBlur = 10;
        ctx.font = '900 34px NeonStand, sans-serif';
        ctx.fillText(name, x, 382);
        const line = villain ? this.encounterVillainLine : this.encounterHeroLine;
        const typed = line.slice(0, Math.floor((t - start) * 34));
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 21px NeonStand, sans-serif';
        ctx.fillText(typed, x, 420);
      }
      if (t >= 4.3) {
        ctx.globalAlpha = Math.min(1, (5.2 - t) * 3);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffe600';
        ctx.font = `900 ${Math.round(64 + Math.max(0, 0.25 - (t - 4.3)) * 240)}px NeonStand, sans-serif`;
        ctx.fillText('FIGHT!', W / 2, 240);
      }
    } else {
      ctx.globalAlpha = Math.max(0, Math.min(1, t * 5, (1.6 - t) * 4));
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffe600';
      ctx.font = '900 24px NeonStand, sans-serif';
      ctx.fillText('ENEMIES INCOMING', W / 2, H - 22);
    }
    ctx.restore();
    if (t > (this.cineBoss ? 1.2 : 0.4)) this.clickZones.push({ x: 0, y: 0, w: W, h: H, action: () => this.endEncounter() });
  }

  private renderWinOverlay(ctx: CanvasRenderingContext2D): void {
    const W = this.viewW;
    const t = this.cineT;
    ctx.save();
    this.renderLetterbox(ctx, t * 3);
    const k = Math.max(0, Math.min(1, (t - 2) * 4));
    if (k > 0) {
      ctx.globalAlpha = k;
      ctx.textAlign = 'center';
      ctx.shadowColor = '#000000';
      ctx.shadowBlur = 14;
      ctx.fillStyle = this.players[0].gridColor;
      ctx.font = `900 ${Math.round(46 + (1 - k) * 50)}px NeonStand, sans-serif`;
      ctx.fillText(`SECTOR 0${this.currentStage().id} CLEAR`, W / 2, 122);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 17px NeonStand, sans-serif';
      ctx.fillText(this.players.map((p) => `${p.name}  LV.${p.level}  ${p.score.toLocaleString()} PTS`).join('   //   '), W / 2, 154);
      ctx.fillStyle = '#ffe600';
      ctx.fillText(this.bonuses.map(([label, points]) => `${label} +${points.toLocaleString('en-US')}`).join('   '), W / 2, 180);
      if (this.beaten) {
        ctx.fillStyle = '#6eff3d';
        ctx.fillText('NEW HIGH SCORE!', W / 2, 206);
      }
    }
    ctx.globalAlpha = 0.7;
    ctx.shadowBlur = 0;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px NeonStand, sans-serif';
    ctx.fillText(this.hint('ENTER: SKIP', 'TAP: SKIP'), W - 24, H - 22);
    const fade = Math.max(0, (t - (WIN_TIME - 0.45)) / 0.45);
    ctx.globalAlpha = Math.min(1, fade);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    if (t > 2.4) this.clickZones.push({ x: 0, y: 0, w: W, h: H, action: () => this.finishStage() });
  }

  private renderScore(ctx: CanvasRenderingContext2D): void {
    const x = this.viewW / 2;
    const y = this.twoPlayer ? (this.pov ? 160 : 102) : 8;
    const total = this.players.reduce((sum, p) => sum + p.score, 0);
    const color = this.beaten ? '#6eff3d' : '#ffe600';
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x - 92, y);
    ctx.lineTo(x + 92, y);
    ctx.lineTo(x + 76, y + 46);
    ctx.lineTo(x - 76, y + 46);
    ctx.closePath();
    ctx.fillStyle = 'rgba(7, 10, 26, 0.84)';
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#9aa6d8';
    ctx.font = 'bold 10px NeonStand, sans-serif';
    ctx.fillText(this.beaten ? 'NEW HIGH SCORE' : 'SCORE', x, y + 14);
    ctx.fillStyle = color;
    ctx.font = '900 24px NeonStand, sans-serif';
    ctx.fillText(Math.round(total).toString().padStart(6, '0'), x, y + 38, 140);
    ctx.restore();
  }

  private renderHud(ctx: CanvasRenderingContext2D): void {
    const W = this.viewW;
    this.renderScore(ctx);
    this.players.forEach((p, idx) => {
      const hx = 14 + this.inset.left + idx * 305;
      const hy = 12;

      ctx.save();
      ctx.fillStyle = 'rgba(7, 10, 26, 0.84)';
      ctx.strokeStyle = p.gridColor;
      ctx.lineWidth = 2;
      ctx.fillRect(hx, hy, 286, 84);
      ctx.strokeRect(hx, hy, 286, 84);

      ctx.fillStyle = p.gridColor;
      ctx.font = 'bold 13px NeonStand, sans-serif';
      ctx.fillText(
        `P${idx + 1} ${p.name} LV.${p.level}  x${Math.max(0, p.lives)}`,
        hx + 10,
        hy + 18
      );

      if (this.twoPlayer) {
        ctx.fillStyle = '#ffe600';
        ctx.textAlign = 'right';
        ctx.fillText(`${p.score.toString().padStart(6, '0')}`, hx + 276, hy + 18);
        ctx.textAlign = 'left';
      }

      ctx.fillStyle = '#1b1f3a';
      ctx.fillRect(hx + 10, hy + 25, 266, 12);
      ctx.fillStyle = p.hp / p.maxHp > 0.3 ? '#00f5ff' : '#ff3b3b';
      ctx.fillRect(hx + 10, hy + 25, Math.max(0, (266 * p.hp) / p.maxHp), 12);

      ctx.fillStyle = '#1b1f3a';
      ctx.fillRect(hx + 10, hy + 42, 116, 8);
      const charged = p.gp >= p.maxGp;
      ctx.fillStyle = charged ? '#6eff3d' : '#ff9500';
      ctx.fillRect(hx + 10, hy + 42, (116 * p.gp) / p.maxGp, 8);
      ctx.font = 'bold 11px NeonStand, sans-serif';
      ctx.fillText(charged ? 'READY!' : 'SPECIAL', hx + 133, hy + 50);

      ctx.fillStyle = '#ffe600';
      ctx.font = 'bold 11px NeonStand, sans-serif';
      ctx.fillText(`B:${this.players[0].bits} K:${p.keys}`, hx + 200, hy + 50);

      const mode = this.currentStage().mode;
      ctx.font = 'bold 11px NeonStand, sans-serif';
      ctx.fillStyle = p.weapon === 1 ? '#ffffff' : '#9aa6d8';
      ctx.fillText(`${idx === 0 ? this.hint('[Q]', 'TAP') : '[NUM5]'} ${p.weapon === 1 ? 'GUN ' : 'DISC'}`, hx + 10, hy + 72);
      for (let i = 0; i < MAX_AMMO; i++) {
        ctx.fillStyle = p.ammo >= i + 1 ? (p.reloading ? '#ff9500' : p.gridColor) : '#1b1f3a';
        ctx.fillRect(hx + 66 + i * 6, hy + 63, 4.5, 10);
      }
      for (let i = 0; i < MAX_DISCS; i++) {
        ctx.strokeStyle = p.discs >= i + 1 ? p.gridColor : '#3a426e';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(hx + 110 + i * 13, hy + 68, 4, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (mode !== 'plane' && !p.riding) {
        ctx.fillStyle = p.winded ? '#ff3b3b' : '#9aa6d8';
        ctx.fillText(p.winded ? 'TIRED' : 'STAMINA', hx + 141, hy + 72);
        ctx.fillStyle = '#1b1f3a';
        ctx.fillRect(hx + 204, hy + 63, 72, 10);
        ctx.fillStyle = p.winded ? '#ff3b3b' : p.sprinting ? '#ffffff' : '#6eff3d';
        ctx.fillRect(hx + 204, hy + 63, (72 * p.stamina) / 100, 10);
      }
      if (mode === 'plane' || ((mode === 'cycle' || mode === 'car') && p.riding)) {
        ctx.fillStyle = '#9aa6d8';
        ctx.fillText('BOOST', hx + 141, hy + 72);
        ctx.fillStyle = '#1b1f3a';
        ctx.fillRect(hx + 192, hy + 63, 84, 10);
        ctx.fillStyle = p.boosting ? '#ffffff' : '#ff9500';
        ctx.fillRect(hx + 192, hy + 63, (84 * p.boost) / 100, 10);
        if (!this.pov && mode !== 'plane') {
          ctx.fillStyle = 'rgba(7, 10, 26, 0.8)';
          ctx.fillRect(hx, hy + (p.comboHits >= 2 ? 113 : 89), 286, 21);
          ctx.fillStyle = '#ffe600';
          ctx.font = 'bold 14px NeonStand, sans-serif';
          ctx.fillText(`JUMP SCORE ${p.jumpScore}   BEST ${p.bestJump}`, hx + 10, hy + (p.comboHits >= 2 ? 128 : 104));
        }
      }
      this.clickZones.push({
        x: hx,
        y: hy,
        w: 286,
        h: 84,
        action: () => {
          p.weapon = p.weapon === 0 ? 1 : 0;
        },
      });

      if (p.comboHits >= 2) {
        ctx.fillStyle = '#ff2bd6';
        ctx.font = '900 18px NeonStand, sans-serif';
        ctx.fillText(`${p.comboHits} HIT COMBO!${this.chain.n > 1 ? `  x${Math.min(3, 1 + (this.chain.n - 1) * 0.25)}` : ''}`, hx + 8, hy + 106);
      }
      ctx.restore();
    });

    ctx.save();
    ctx.fillStyle = '#cfd8ff';
    ctx.font = 'bold 12px NeonStand, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(this.currentStage().name, W - 64 - this.inset.right, 27);
    ctx.fillStyle = this.realm === 'earth' ? '#ffb45e' : '#52dcff';
    ctx.fillText(this.realm === 'earth' ? 'WORLD: EARTH' : 'WORLD: THE GRID', W - 64 - this.inset.right, 45);
    ctx.restore();

    if (!this.pov && (this.currentStage().mode === 'cycle' || this.currentStage().mode === 'car')) {
      const st = this.currentStage();
      const goal = finishLineX(st);
      const done = Math.max(0, Math.min(1, this.players[0].x / goal));
      const x0 = this.inset.left + 24;
      const x1 = W - this.inset.right - 24;
      ctx.save();
      ctx.fillStyle = 'rgba(4, 6, 16, 0.82)';
      ctx.fillRect(0, H - 30, W, 30);
      ctx.fillStyle = '#26304e';
      ctx.fillRect(x0, H - 9, x1 - x0, 4);
      ctx.fillStyle = st.primaryColor;
      ctx.fillRect(x0, H - 9, (x1 - x0) * done, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x0 + (x1 - x0) * done - 3, H - 13, 6, 12);
      ctx.font = 'bold 12px NeonStand, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#cfd8ff';
      ctx.fillText(this.hint('[SPACE] JUMP  [SHIFT] BOOST  BOTH: MEGA JUMP', 'BOOST + JUMP: MEGA JUMP'), x0, H - 17);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffe600';
      ctx.fillText(`${st.destination}  ${((goal * (1 - done)) / 1000).toFixed(1)} KM`, x1, H - 17);
      ctx.restore();
    }

    const boss = this.enemies.find((e) => e.isBoss && e.hp > 0);
    if (boss) {
      const bw = 540;
      const bx = W / 2 - bw / 2;
      const by = H - 38;
      ctx.save();
      ctx.fillStyle = 'rgba(7, 10, 26, 0.9)';
      ctx.strokeStyle = boss.color;
      ctx.lineWidth = 2;
      ctx.fillRect(bx - 8, by - 20, bw + 16, 42);
      ctx.strokeRect(bx - 8, by - 20, bw + 16, 42);

      ctx.fillStyle = '#ffe600';
      ctx.font = 'bold 13px NeonStand, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${boss.name}  //  LAYER ${boss.layers ?? 1} OF 2`, W / 2, by - 4);

      ctx.fillStyle = (boss.layers ?? 1) > 1 ? '#ff9500' : '#24122e';
      ctx.fillRect(bx, by + 3, bw, 13);
      ctx.fillStyle = (boss.layers ?? 1) > 1 ? boss.color : '#ff9500';
      ctx.fillRect(bx, by + 3, Math.max(0, (bw * boss.hp) / boss.maxHp), 13);
      ctx.restore();
    }
  }

  private renderStageIntro(ctx: CanvasRenderingContext2D): void {
    const W = this.viewW;
    const st = this.currentStage();
    ctx.save();
    ctx.translate(0, -72);
    ctx.fillStyle = 'rgba(5, 7, 18, 0.72)';
    ctx.fillRect(0, 175, W, 170);
    ctx.strokeStyle = st.primaryColor;
    ctx.lineWidth = 3;
    ctx.strokeRect(0, 175, W, 170);

    ctx.textAlign = 'center';
    ctx.fillStyle = st.primaryColor;
    ctx.font = '900 36px NeonStand, sans-serif';
    ctx.fillText(st.name, W / 2, 232);
    ctx.fillStyle = '#ffe600';
    ctx.font = 'bold 18px NeonStand, sans-serif';
    ctx.fillText(st.subtitle, W / 2, 268);
    ctx.fillStyle = '#6eff3d';
    ctx.font = 'bold 14px NeonStand, sans-serif';
    const modeHint =
      st.mode === 'cycle'
        ? 'BIKE: [G] SUMMON  |  [SPACE] JUMP  |  [SHIFT] BOOST  |  [K] WEAPON  |  [U] SPECIAL'
        : st.mode === 'car'
        ? 'CAR: [G] SUMMON  |  [SPACE] JUMP  |  [SHIFT] BOOST  |  [K] WEAPON  |  [U] SPECIAL'
        : st.mode === 'plane'
        ? 'JET: [J] CANNONS  |  [B] GUN  |  [K] DISC  |  [SPACE] BARREL ROLL (DODGES SHOTS)'
        : '[J] COMBO  |  [Q] DISC/GUN  |  [K] FIRE  |  [E] TARGET  |  [SHIFT] SPRINT  |  [CTRL] DODGE  |  [G] ROPE';
    ctx.fillText(
      this.hint(modeHint, st.mode === 'plane' ? 'ATK: CANNONS  |  GUN  |  DISC  |  DODGE: BARREL ROLL' : 'ACT: VEHICLE AND ROPE  |  JUMP TWICE FOR A DOUBLE JUMP  |  DODGE AVOIDS HITS'),
      W / 2,
      298
    );
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px NeonStand, sans-serif';
    ctx.fillText('GET READY... FIGHT!', W / 2, 328);
    ctx.restore();
  }

  private renderShop(ctx: CanvasRenderingContext2D): void {
    const W = this.viewW;
    drawStageBackground(ctx, this.currentStage(), this.time * 18, this.time, W, H);
    ctx.fillStyle = 'rgba(6, 8, 22, 0.84)';
    ctx.fillRect(0, 0, W, H);

    const p1 = this.players[0];

    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#00f5ff';
    ctx.font = '900 34px NeonStand, sans-serif';
    ctx.fillText('CHEAP BYTES // UPGRADE SHOP', W / 2, 54);

    ctx.fillStyle = '#ffe600';
    ctx.font = 'bold 18px NeonStand, sans-serif';
    ctx.fillText(
      `SECTOR CLEARED!   |   AVAILABLE BITS: ${p1.bits}   |   LV.${p1.level}  STR+${p1.strBonus}  DEF+${p1.defBonus}`,
      W / 2,
      86
    );
    ctx.restore();

    SHOP_ITEMS.forEach((item, idx) => {
      const selected = this.shopIndex === idx;
      const affordable = p1.bits >= item.cost;
      const bw = 700;
      const bx = (W - bw) / 2;
      const by = 112 + idx * 54;
      const bh = 44;

      ctx.save();
      ctx.fillStyle = selected ? 'rgba(0, 245, 255, 0.18)' : 'rgba(12, 16, 38, 0.85)';
      ctx.strokeStyle = selected ? '#00f5ff' : '#2e3868';
      ctx.lineWidth = selected ? 2.5 : 1.5;
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeRect(bx, by, bw, bh);

      ctx.fillStyle = item.color;
      ctx.font = 'bold 17px NeonStand, sans-serif';
      ctx.fillText((selected ? '> ' : '  ') + item.name, bx + 16, by + 27);

      ctx.fillStyle = '#c4cff7';
      ctx.font = '14px NeonStand, sans-serif';
      ctx.fillText(item.desc, bx + 260, by + 27);

      ctx.textAlign = 'right';
      ctx.fillStyle = affordable ? '#ffe600' : '#ff3b3b';
      ctx.font = 'bold 16px NeonStand, sans-serif';
      ctx.fillText(`${item.cost} BITS`, bx + bw - 20, by + 27);
      ctx.restore();

      this.clickZones.push({
        x: bx,
        y: by,
        w: bw,
        h: bh,
        action: () => {
          this.shopIndex = idx;
          this.activateShopOption(idx);
        },
      });
    });

    const footerButtons = [
      {
        label: `ENTER SECTOR 0${this.stageIndex + 2} ==>`,
        color: '#ff2bd6',
        idx: SHOP_ITEMS.length,
        y: 420,
      },
    ];

    for (const fb of footerButtons) {
      const selected = this.shopIndex === fb.idx;
      const bw = 520;
      const bx = (W - bw) / 2;
      const bh = 44;
      ctx.save();
      ctx.fillStyle = selected ? 'rgba(255, 43, 214, 0.22)' : 'rgba(12, 16, 38, 0.9)';
      ctx.strokeStyle = fb.color;
      ctx.lineWidth = selected ? 3 : 1.5;
      ctx.fillRect(bx, fb.y, bw, bh);
      ctx.strokeRect(bx, fb.y, bw, bh);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 17px NeonStand, sans-serif';
      ctx.fillText((selected ? '> ' : '') + fb.label, W / 2, fb.y + 28);
      ctx.restore();

      this.clickZones.push({
        x: bx,
        y: fb.y,
        w: bw,
        h: bh,
        action: () => {
          this.shopIndex = fb.idx;
          this.activateShopOption(fb.idx);
        },
      });
    }
  }

  private renderPauseOverlay(ctx: CanvasRenderingContext2D): void {
    const W = this.viewW;
    ctx.save();
    ctx.fillStyle = 'rgba(4, 6, 18, 0.78)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#00f5ff';
    ctx.font = '900 40px NeonStand, sans-serif';
    ctx.fillText('SETTINGS', W / 2, 92);
    ctx.restore();
    if (!['title', 'difficulty', 'char_select', 'customize', 'story'].includes(this.menuFrom)) this.renderScore(ctx);

    this.clickZones = [];
    const opts = this.pauseOptions();
    opts.forEach(({ label: lbl, run }, i) => {
      const bx = W / 2 - 190;
      const by = 110 + i * (opts.length > 7 ? 52 : 57);
      const bw = 380;
      const bh = opts.length > 7 ? 43 : 46;
      const sel = this.pauseIndex === i;

      ctx.save();
      ctx.fillStyle = sel ? 'rgba(0, 245, 255, 0.2)' : 'rgba(12, 16, 38, 0.9)';
      ctx.strokeStyle = sel ? '#00f5ff' : '#3d4878';
      ctx.lineWidth = 2;
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeRect(bx, by, bw, bh);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 18px NeonStand, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText((sel ? '> ' : '') + lbl, W / 2, by + 28, bw - 16);
      ctx.restore();

      this.clickZones.push({
        x: bx,
        y: by,
        w: bw,
        h: bh,
        action: () => {
          soundEngine.playSfx('menuConfirm');
          this.pauseIndex = i;
          run();
        },
      });
    });
  }

  private renderGameOverOverlay(ctx: CanvasRenderingContext2D): void {
    const W = this.viewW;
    ctx.save();
    ctx.fillStyle = 'rgba(16, 4, 14, 0.85)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff3b3b';
    ctx.font = '900 54px NeonStand, sans-serif';
    ctx.fillText('SIGNAL LOST', W / 2, 145);

    const total = this.players.reduce((s, p) => s + p.score, 0);
    ctx.fillStyle = '#ffe600';
    ctx.font = 'bold 20px NeonStand, sans-serif';
    ctx.fillText(`FINAL SCORE: ${total.toLocaleString()}`, W / 2, 188);
    ctx.restore();

    const opts = [`RESTART SECTOR 0${this.stageIndex + 1}`, 'RETURN TO TITLE'];
    opts.forEach((lbl, i) => {
      const bx = W / 2 - 210;
      const by = 225 + i * 62;
      const bw = 420;
      const bh = 46;
      const sel = this.gameOverIndex === i;

      ctx.save();
      ctx.fillStyle = sel ? 'rgba(255, 43, 214, 0.24)' : 'rgba(12, 16, 38, 0.9)';
      ctx.strokeStyle = i === 0 ? '#6eff3d' : sel ? '#ff2bd6' : '#3d4878';
      ctx.lineWidth = 2;
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeRect(bx, by, bw, bh);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 17px NeonStand, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText((sel ? '> ' : '') + lbl, W / 2, by + 29);
      ctx.restore();

      this.clickZones.push({
        x: bx,
        y: by,
        w: bw,
        h: bh,
        action: () => {
          this.gameOverIndex = i;
          this.activateGameOverOption(i);
        },
      });
    });
  }

  private renderVictory(ctx: CanvasRenderingContext2D): void {
    const W = this.viewW;
    drawStageBackground(ctx, STAGES[0], this.time * 55, this.time, W, H);
    ctx.fillStyle = 'rgba(6, 10, 28, 0.72)';
    ctx.fillRect(0, 0, W, H);

    const total = this.players.reduce((s, p) => s + p.score, 0);

    ctx.save();
    ctx.textAlign = 'center';
    ctx.shadowColor = '#6eff3d';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#6eff3d';
    ctx.font = '900 50px NeonStand, sans-serif';
    ctx.fillText('ALL VX CHAMPIONS DEFEATED!', W / 2, 155);

    ctx.shadowBlur = 0;
    ctx.fillStyle = '#00f5ff';
    ctx.font = 'bold 24px NeonStand, sans-serif';
    ctx.fillText('THE CITY IS FREE - YOU MADE YOUR STAND!', W / 2, 205);

    ctx.fillStyle = '#ffe600';
    ctx.font = 'bold 26px NeonStand, sans-serif';
    ctx.fillText(`TOTAL SCORE: ${total.toLocaleString()}`, W / 2, 270);

    ctx.fillStyle = '#ff2bd6';
    ctx.font = 'bold 18px NeonStand, sans-serif';
    ctx.fillText(`HIGH SCORE: ${this.saved.highScore.toLocaleString('en-US')}`, W / 2, 310);

    const bx = W / 2 - 160;
    const by = 370;
    ctx.fillStyle = 'rgba(0, 245, 255, 0.2)';
    ctx.strokeStyle = '#00f5ff';
    ctx.lineWidth = 2.5;
    ctx.fillRect(bx, by, 320, 50);
    ctx.strokeRect(bx, by, 320, 50);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px NeonStand, sans-serif';
    ctx.fillText(this.hint('PLAY AGAIN [ENTER]', 'PLAY AGAIN'), W / 2, by + 31);
    ctx.restore();

    this.clickZones.push({
      x: bx,
      y: by,
      w: 320,
      h: 50,
      action: () => {
        soundEngine.playSfx('menuConfirm');
        this.screen = 'title';
        soundEngine.playMusic('title');
      },
    });
  }
}

function p1AddBits(p1: Player, amount: number): void {
  p1.bits += amount;
}
