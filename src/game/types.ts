export type FighterId = 'pixx' | 'nova' | 'kira';

export interface FighterProfile {
  id: FighterId;
  name: string;
  subtitle: string;
  color: string;
  accent: string;
  hairColor: string;
  skinColor: string;
  speed: number;
  power: number;
  defense: number;
  specialName: string;
}

export type PlayerActionState =
  | 'idle'
  | 'walk'
  | 'dodge'
  | 'attack1'
  | 'attack2'
  | 'attack3'
  | 'heavy'
  | 'jump'
  | 'airkick'
  | 'special'
  | 'fall'
  | 'swing'
  | 'jetpack'
  | 'land'
  | 'mount'
  | 'ready'
  | 'cheer'
  | 'hurt'
  | 'ko';

export interface Player {
  slot: 0 | 1;
  profile: FighterProfile;
  name: string;
  gridColor: string;
  costumeStyle: number;
  discStyle: number;
  bikeStyle: number;
  carStyle: number;
  planeStyle: number;
  x: number;
  y: number; // ground depth (280..505)
  z: number; // height above ground (>= 0)
  vx: number;
  vy: number;
  vz: number;
  facing: 1 | -1;

  hp: number;
  maxHp: number;
  gp: number; // Grid Power (0..100)
  maxGp: number;
  lives: number;
  keys: number;
  score: number;
  bits: number; // Currency for Cheap Bytes shop
  xp: number;
  nextXp: number;
  level: number;

  strBonus: number;
  defBonus: number;
  spdBonus: number;

  state: PlayerActionState;
  stateTimer: number;
  animTime: number;
  comboWindow: number;
  queuedCombo: boolean;
  hitIdsThisSwing: Set<number>;
  invulnTimer: number;
  flashTimer: number;
  comboHits: number;
  comboResetTimer: number;
  batTimer: number; // temporary neon bat weapon pickup
  dodgeTimer: number;
  dodgeRollTimer: number;
  gunCooldown: number;
  fallReturnX: number; // road-space x to come back to after falling into a pit
  groundZ: number; // road height under the fighter
  tilt: number; // lean on slopes (radians)
  weapon: 0 | 1; // 0 = disc, 1 = gun
  ammo: number; // gun charge, 0..MAX_AMMO, refills by itself
  reloading: boolean; // emptied: no shots until it is full again
  discs: number; // discs in hand, 0..2
  specialTimer: number; // counts down while the special weapon is out
  specialHits: Set<number>;
  aimId: number; // enemy the gun is locked on, 0 = none
  boost: number; // race boost, 0..100
  boosting: boolean;
  boostSpent: boolean;
  hurry: boolean; // the run / boost control is being held
  jumpScore: number;
  bestJump: number;
  airTime: number;
  airPeak: number;
  airFlips: number;
  landing: number; // counts down while the vehicle settles after a jump
  riding: boolean; // race stages: on the vehicle, or still on foot
  stamina: number; // sprint energy on foot, 0..100
  winded: boolean; // ran out: must recover before sprinting again
  sprinting: boolean;
  turret: { dir: 1 | -1; up: number; tilt: number; flash: number };
  rope: { x: number; z: number } | null; // anchor the rope is tied to (road space)
  fuel: number; // jetpack, 0..100
  attackLen: number; // full length of the current strike, for its animation
  ropeTilt: number; // lean of the body along the rope
  fling: number; // forward speed carried out of a rope swing
}

export type EnemyKind =
  | 'byte_punk'
  | 'roller_bot'
  | 'shield_prog'
  | 'cyber_ninja'
  | 'drone'
  | 'sky_jet'
  | 'sky_turret'
  | 'boss_rex'
  | 'boss_katana'
  | 'boss_kain'
  | 'boss_carrier';

export type EnemyState =
  | 'idle'
  | 'chase'
  | 'windup'
  | 'attack'
  | 'dash'
  | 'evade'
  | 'falling'
  | 'hurt'
  | 'knockdown'
  | 'dead';

export interface Enemy {
  id: number;
  kind: EnemyKind;
  name: string;
  isBoss: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facing: 1 | -1;

  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  color: string;
  accent: string;
  scale: number;

  state: EnemyState;
  stateTimer: number;
  animTime: number;
  attackCooldown: number;
  hitPlayerThisSwing: boolean;
  slot?: number;
  flashTimer: number;
  aiPhase: number;
  tactic?: 'rush' | 'flank' | 'wait';
  groundZ: number;
  dropsKey?: boolean;
  doorGuard?: boolean;
  shielded?: boolean;
  evadeCooldown?: number;
  threatId?: number; // last attack this enemy has already reacted to
  ranged?: boolean; // current attack is a shot, not a swing
  moving?: boolean;
  leap?: { dir: 1 | -1; from: number; to: number; at: number; pit: boolean }; // jumping a broken road, in road space
  enraged?: boolean;
  burn?: number; // seconds until a light trail hurts it again
  layers?: number; // boss life bars left, including the current one
  armorTimer?: number; // untouchable while a new layer powers up
  taunt?: boolean; // showing off in a cutscene
  poise?: number; // damage soaked since the last stagger
}

export interface Projectile {
  id: number;
  owner: 'player' | 'enemy';
  ownerSlot?: 0 | 1;
  kind: 'disc' | 'enemy_disc' | 'laser' | 'orb' | 'player_laser' | 'mega_laser';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  damage: number;
  color: string;
  radius: number;
  shape?: number;
  life: number;
  maxLife: number;
  returning?: boolean;
  targetId?: number; // aimed gun shots ignore other door guards
  bounces: number;
  hitIds: Set<number>;
}

export type PickupKind = 'bit' | 'big_bit' | 'ramen' | 'cell' | 'bat' | 'key';

export interface Pickup {
  id: number;
  kind: PickupKind;
  x: number;
  y: number;
  z: number;
  floor: number; // road height it rests on
  vz: number;
  life: number;
  bobOffset: number;
}

export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
}

export interface FloatingText {
  x: number;
  y: number;
  z: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

export interface WaveSpawn {
  kind: EnemyKind;
  offsetX: number; // relative to wave center
  y: number;
}

export interface StageWave {
  lockX: number;
  spawns: WaveSpawn[];
  view?: '2d' | 'pov';
  povKills?: number;
  isBossWave?: boolean;
  bossTitle?: string;
  bossSubtitle?: string;
}

export type Realm = 'grid' | 'earth';

export type StageMode = 'foot' | 'cycle' | 'car' | 'plane';

export interface StageConfig {
  id: number;
  name: string;
  subtitle: string;
  destination?: string; // where the bike and car journeys lead
  mode: StageMode;
  length: number;
  primaryColor: string;
  secondaryColor: string;
  skyTop: string;
  skyBottom: string;
  music: 'stage1' | 'stage2' | 'stage3' | 'stage4' | 'stage5';
  waves: StageWave[];
  ambushes?: { at: number; kills: number }[]; // race stages: first-person fights, by track fraction
}

export interface ShopItem {
  id: string;
  name: string;
  desc: string;
  cost: number;
  color: string;
  icon: 'ramen' | 'coffee' | 'cart' | 'jacket' | 'life';
}

export type GameScreen =
  | 'title'
  | 'difficulty'
  | 'story'
  | 'customize'
  | 'char_select'
  | 'stage_intro'
  | 'playing'
  | 'encounter'
  | 'cutscene'
  | 'paused'
  | 'shop'
  | 'gameover'
  | 'victory';
