import { FighterProfile, ShopItem, StageConfig } from './types';

export const FIGHTERS: FighterProfile[] = [
  {
    id: 'pixx',
    name: 'PIXX',
    subtitle: 'CYAN STRIKER',
    color: '#00f5ff',
    accent: '#ffffff',
    hairColor: '#ff7b3b',
    skinColor: '#ffd7b8',
    speed: 225,
    power: 16,
    defense: 2,
    specialName: 'SPINE BLADE',
  },
  {
    id: 'nova',
    name: 'NOVA',
    subtitle: 'MAGENTA BLADE',
    color: '#ff2bd6',
    accent: '#88f7ff',
    hairColor: '#ff2bd6',
    skinColor: '#ffe0c8',
    speed: 245,
    power: 15,
    defense: 1,
    specialName: 'SHOCK HAMMER',
  },
  {
    id: 'kira',
    name: 'KIRA',
    subtitle: 'LIME SHREDDER',
    color: '#6eff3d',
    accent: '#ffe600',
    hairColor: '#19223b',
    skinColor: '#f5cfa8',
    speed: 205,
    power: 20,
    defense: 4,
    specialName: '8-BIT SHOCKWAVE',
  },
];

export const SHOP_ITEMS: ShopItem[] = [
  {
    id: 'ramen',
    name: 'NEON RAMEN',
    desc: '+25 MAX HP & FULL HEAL',
    cost: 40,
    color: '#00f5ff',
    icon: 'ramen',
  },
  {
    id: 'cart',
    name: '8-BIT CARTRIDGE',
    desc: '+4 ATTACK POWER (STR)',
    cost: 55,
    color: '#ff2bd6',
    icon: 'cart',
  },
  {
    id: 'coffee',
    name: 'CYBER ESPRESSO',
    desc: '+18 MOVE SPEED (SPD)',
    cost: 45,
    color: '#ffe600',
    icon: 'coffee',
  },
  {
    id: 'jacket',
    name: 'FIREWALL JACKET',
    desc: '+2 ARMOR DEFENSE (DEF)',
    cost: 50,
    color: '#6eff3d',
    icon: 'jacket',
  },
  {
    id: 'life',
    name: '1-UP BACKUP',
    desc: 'RESTORE 1 HEART (MAX 3)',
    cost: 75,
    color: '#ff7b3b',
    icon: 'life',
  },
];

const STAGE_CONFIGS: StageConfig[] = [
  {
    id: 1,
    name: 'SECTOR 01: RAINFALL DISTRICT',
    subtitle: 'ON-FOOT BEAT EM UP // VS REX BLADERUSH',
    mode: 'foot',
    length: 6320,
    primaryColor: '#00f5ff',
    secondaryColor: '#ff2bd6',
    skyTop: '#07091b',
    skyBottom: '#1a0b2e',
    music: 'stage1',
    waves: [
      {
        lockX: 480,
        spawns: [
          { kind: 'byte_punk', offsetX: 340, y: 340 },
          { kind: 'byte_punk', offsetX: 400, y: 420 },
          { kind: 'byte_punk', offsetX: -360, y: 380 },
        ],
      },
      {
        lockX: 1120,
        spawns: [
          { kind: 'byte_punk', offsetX: 360, y: 330 },
          { kind: 'roller_bot', offsetX: 420, y: 410 },
          { kind: 'byte_punk', offsetX: -370, y: 450 },
          { kind: 'roller_bot', offsetX: -410, y: 340 },
        ],
      },
      {
        lockX: 1750,
        spawns: [
          { kind: 'shield_prog', offsetX: 350, y: 390 },
          { kind: 'byte_punk', offsetX: 410, y: 320 },
          { kind: 'drone', offsetX: 320, y: 450 },
          { kind: 'byte_punk', offsetX: -360, y: 370 },
        ],
      },
      {
        lockX: 2400,
        spawns: [
          { kind: 'roller_bot', offsetX: 350, y: 320 },
          { kind: 'roller_bot', offsetX: -360, y: 440 },
          { kind: 'byte_punk', offsetX: 400, y: 390 },
          { kind: 'byte_punk', offsetX: -400, y: 340 },
        ],
      },
      {
        lockX: 3060,
        spawns: [
          { kind: 'shield_prog', offsetX: 340, y: 350 },
          { kind: 'cyber_ninja', offsetX: 400, y: 440 },
          { kind: 'byte_punk', offsetX: -360, y: 390 },
          { kind: 'roller_bot', offsetX: -410, y: 320 },
        ],
      },
      {
        lockX: 3720,
        spawns: [
          { kind: 'cyber_ninja', offsetX: 350, y: 340 },
          { kind: 'roller_bot', offsetX: -370, y: 430 },
          { kind: 'drone', offsetX: 390, y: 440 },
          { kind: 'byte_punk', offsetX: -400, y: 350 },
        ],
      },
      {
        lockX: 4380,
        spawns: [
          { kind: 'shield_prog', offsetX: 350, y: 390 },
          { kind: 'cyber_ninja', offsetX: -360, y: 330 },
          { kind: 'roller_bot', offsetX: 410, y: 450 },
          { kind: 'roller_bot', offsetX: -400, y: 440 },
        ],
      },
      {
        lockX: 5040,
        isBossWave: true,
        bossTitle: 'VX-01: REX BLADERUSH',
        bossSubtitle: 'NEON BLADE CHAMPION',
        spawns: [
          { kind: 'boss_rex', offsetX: 330, y: 390 },
          { kind: 'byte_punk', offsetX: -360, y: 340 },
          { kind: 'roller_bot', offsetX: 390, y: 450 },
        ],
      },
    ],
  },
  {
    id: 2,
    name: 'SECTOR 02: SUNSET HIGHWAY',
    subtitle: 'BY BIKE TO THE LIGHTHOUSE // BREAK THROUGH THE PATROLS',
    destination: 'THE OLD LIGHTHOUSE',
    mode: 'cycle',
    length: 116000,
    primaryColor: '#ff2bd6',
    secondaryColor: '#ffe600',
    skyTop: '#120624',
    skyBottom: '#2d0b3a',
    music: 'stage2',
    waves: [],
    ambushes: [
      { at: 0.24, kills: 6 },
      { at: 0.52, kills: 8 },
      { at: 0.8, kills: 10 },
    ],
  },
  {
    id: 3,
    name: 'SECTOR 03: IRON WORKS',
    subtitle: 'STORM THE FACTORY // VS OVERLORD KAIN',
    mode: 'foot',
    length: 7180,
    primaryColor: '#ff3b3b',
    secondaryColor: '#00f5ff',
    skyTop: '#16040d',
    skyBottom: '#09152f',
    music: 'stage3',
    waves: [
      {
        lockX: 520,
        spawns: [
          { kind: 'shield_prog', offsetX: 350, y: 350 },
          { kind: 'cyber_ninja', offsetX: 400, y: 430 },
          { kind: 'drone', offsetX: -360, y: 340 },
          { kind: 'byte_punk', offsetX: -390, y: 430 },
        ],
      },
      {
        lockX: 1260,
        spawns: [
          { kind: 'cyber_ninja', offsetX: 340, y: 330 },
          { kind: 'cyber_ninja', offsetX: -350, y: 420 },
          { kind: 'shield_prog', offsetX: 410, y: 410 },
          { kind: 'roller_bot', offsetX: -390, y: 340 },
          { kind: 'drone', offsetX: 360, y: 470 },
        ],
      },
      {
        lockX: 2020,
        spawns: [
          { kind: 'shield_prog', offsetX: 340, y: 350 },
          { kind: 'shield_prog', offsetX: -340, y: 430 },
          { kind: 'cyber_ninja', offsetX: 400, y: 440 },
          { kind: 'roller_bot', offsetX: 390, y: 320 },
        ],
      },
      {
        lockX: 2780,
        spawns: [
          { kind: 'cyber_ninja', offsetX: 350, y: 330 },
          { kind: 'cyber_ninja', offsetX: -360, y: 440 },
          { kind: 'byte_punk', offsetX: 400, y: 400 },
          { kind: 'drone', offsetX: -380, y: 340 },
        ],
      },
      {
        lockX: 3540,
        spawns: [
          { kind: 'shield_prog', offsetX: 350, y: 400 },
          { kind: 'roller_bot', offsetX: -360, y: 330 },
          { kind: 'cyber_ninja', offsetX: 410, y: 460 },
          { kind: 'byte_punk', offsetX: -400, y: 430 },
          { kind: 'drone', offsetX: 380, y: 330 },
        ],
      },
      {
        lockX: 4300,
        spawns: [
          { kind: 'cyber_ninja', offsetX: 350, y: 330 },
          { kind: 'roller_bot', offsetX: 400, y: 430 },
          { kind: 'shield_prog', offsetX: -360, y: 390 },
          { kind: 'drone', offsetX: -390, y: 330 },
        ],
      },
      {
        lockX: 5080,
        spawns: [
          { kind: 'shield_prog', offsetX: 350, y: 350 },
          { kind: 'cyber_ninja', offsetX: -360, y: 340 },
          { kind: 'cyber_ninja', offsetX: 410, y: 450 },
          { kind: 'roller_bot', offsetX: -400, y: 440 },
        ],
      },
      {
        lockX: 5880,
        isBossWave: true,
        bossTitle: 'VX-03: OVERLORD KAIN',
        bossSubtitle: 'KEEPER OF THE CORE',
        spawns: [
          { kind: 'boss_kain', offsetX: 330, y: 395 },
          { kind: 'drone', offsetX: -350, y: 340 },
          { kind: 'cyber_ninja', offsetX: 410, y: 455 },
        ],
      },
    ],
  },
  {
    id: 4,
    name: 'SECTOR 04: NIGHT-DRIVE EXPRESS',
    subtitle: 'BY CAR TO THE CITADEL // THE ROAD KINGS HOLD THE WAY',
    destination: 'CORE CITADEL',
    mode: 'car',
    length: 156000,
    primaryColor: '#ff9500',
    secondaryColor: '#00f5ff',
    skyTop: '#08051b',
    skyBottom: '#30103b',
    music: 'stage4',
    waves: [],
    ambushes: [
      { at: 0.2, kills: 7 },
      { at: 0.5, kills: 9 },
      { at: 0.78, kills: 12 },
    ],
  },
  {
    id: 5,
    name: 'SECTOR 05: ABOVE THE CLOUDS',
    subtitle: 'JET DOGFIGHT // VS SKYBREAKER',
    mode: 'plane',
    length: 6200,
    primaryColor: '#00f5ff',
    secondaryColor: '#6eff3d',
    skyTop: '#03081a',
    skyBottom: '#0b2244',
    music: 'stage5',
    waves: [
      {
        lockX: 520,
        spawns: [
          { kind: 'sky_jet', offsetX: 380, y: 180 },
          { kind: 'sky_jet', offsetX: 420, y: 320 },
          { kind: 'drone', offsetX: 390, y: 420 },
        ],
      },
      {
        lockX: 1260,
        spawns: [
          { kind: 'sky_jet', offsetX: 390, y: 150 },
          { kind: 'sky_jet', offsetX: 430, y: 380 },
          { kind: 'sky_turret', offsetX: 370, y: 265 },
          { kind: 'drone', offsetX: -360, y: 210 },
        ],
      },
      {
        lockX: 2040,
        spawns: [
          { kind: 'sky_jet', offsetX: 380, y: 140 },
          { kind: 'sky_jet', offsetX: 410, y: 290 },
          { kind: 'sky_turret', offsetX: 390, y: 430 },
          { kind: 'sky_turret', offsetX: -360, y: 200 },
          { kind: 'drone', offsetX: 440, y: 230 },
        ],
      },
      {
        lockX: 2800,
        view: 'pov',
        povKills: 8,
        spawns: [],
      },
      {
        lockX: 3550,
        spawns: [
          { kind: 'sky_jet', offsetX: 380, y: 200 },
          { kind: 'sky_jet', offsetX: 420, y: 360 },
          { kind: 'sky_turret', offsetX: 390, y: 280 },
          { kind: 'drone', offsetX: -380, y: 180 },
        ],
      },
      {
        lockX: 4300,
        spawns: [
          { kind: 'sky_jet', offsetX: 380, y: 160 },
          { kind: 'sky_jet', offsetX: -380, y: 380 },
          { kind: 'sky_jet', offsetX: 430, y: 300 },
          { kind: 'sky_turret', offsetX: 400, y: 220 },
          { kind: 'drone', offsetX: -360, y: 250 },
        ],
      },
      {
        lockX: 5050,
        view: 'pov',
        povKills: 12,
        spawns: [],
      },
      {
        lockX: 5800,
        isBossWave: true,
        bossTitle: 'VX-05: SKYBREAKER MOTHERSHIP',
        bossSubtitle: 'FLYING FORTRESS',
        spawns: [
          { kind: 'boss_carrier', offsetX: 350, y: 270 },
          { kind: 'sky_jet', offsetX: 390, y: 150 },
          { kind: 'sky_jet', offsetX: 390, y: 400 },
        ],
      },
    ],
  },
];

const LENGTH_SCALE = { foot: 14, plane: 4, cycle: 1.22, car: 1.22 };

export const STAGES: StageConfig[] = STAGE_CONFIGS.map((stage) => ({
  ...stage,
  length: Math.round(stage.length * LENGTH_SCALE[stage.mode]),
  waves: stage.waves.map((wave) => ({
    ...wave,
    lockX: Math.round(wave.lockX * LENGTH_SCALE[stage.mode]),
  })),
}));
