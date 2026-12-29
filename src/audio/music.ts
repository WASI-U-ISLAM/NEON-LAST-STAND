import { isHandheld } from '../game/quality';

export type ScoreId = 'title' | 'stage1' | 'stage2' | 'stage3' | 'stage4' | 'stage5' | 'boss' | 'shop' | 'victory';

type Layer = 'pad' | 'bass' | 'arp' | 'strings' | 'brass' | 'high' | 'kick' | 'clap' | 'hat' | 'drums';
type Note = [bar: number, step: number, midi: number, steps: number];

interface Score {
  bpm: number;
  chords: number[][]; // one per bar, lowest note first
  theme: Note[]; // brass, eight bars
  answer: Note[]; // high strings, eight bars
  bass: string; // 16 steps: x = root, o = octave up, - = rest
  arp: number[]; // chord tones by index, -1 = rest
  strings: string; // short bowed notes
  kick: string;
  clap: string;
  hat: string;
  drums: string; // big hall drums: X hard, x soft
  bright: number; // overall filter opening
  sections: Layer[][];
}

const FULL: Layer[] = ['pad', 'bass', 'arp', 'strings', 'brass', 'high', 'kick', 'clap', 'hat', 'drums'];
const without = (...out: Layer[]): Layer[] => FULL.filter((l) => !out.includes(l));

const Dm = [38, 57, 62, 65];
const Bb = [34, 58, 62, 65];
const F = [41, 57, 60, 65];
const C = [36, 55, 60, 64];
const Gm = [31, 58, 62, 67];
const Asus = [33, 57, 62, 64];
const A = [33, 57, 61, 64];
const Em = [40, 59, 64, 67];
const G = [31, 59, 62, 67];
const Am = [33, 57, 60, 64];
const Bm = [35, 59, 62, 66];
const Cm = [36, 55, 60, 63];
const Ab = [32, 56, 60, 63];
const Fm = [29, 56, 60, 65];
const Eb = [39, 55, 58, 63];
const Gmaj = [31, 55, 59, 62];
const Db = [37, 56, 61, 65];
const D = [38, 57, 62, 66];

export const SCORES: Record<ScoreId, Score> = {
  title: {
    bpm: 74,
    chords: [Dm, Dm, Bb, F, Gm, Dm, Asus, A],
    theme: [[0, 0, 50, 12], [0, 12, 53, 4], [1, 0, 57, 16], [2, 0, 58, 10], [2, 10, 57, 6], [3, 0, 53, 16], [4, 0, 55, 12], [4, 12, 58, 4], [5, 0, 57, 10], [5, 10, 53, 6], [6, 0, 52, 16], [7, 0, 49, 16]],
    answer: [[1, 8, 77, 8], [3, 4, 72, 12], [5, 8, 74, 8], [6, 8, 76, 8], [7, 0, 73, 14]],
    bass: 'x-----x-x-----o-',
    arp: [1, -1, 2, -1, 3, -1, 2, -1, 1, -1, 3, -1, 2, -1, 3, -1],
    strings: 'x---x---x---x---',
    kick: 'x-------x-------',
    clap: '----------------',
    hat: '----------------',
    drums: 'X---------x---x-',
    bright: 0.75,
    sections: [['pad', 'arp'], ['pad', 'arp', 'brass', 'drums'], ['pad', 'arp', 'bass', 'brass', 'high', 'drums', 'kick'], ['pad', 'strings', 'bass', 'brass', 'high', 'drums', 'kick']],
  },
  stage1: {
    bpm: 98,
    chords: [Dm, Dm, Bb, C, Dm, F, Gm, A],
    theme: [[0, 0, 62, 6], [0, 6, 57, 6], [0, 12, 60, 4], [1, 0, 58, 12], [1, 12, 57, 4], [2, 0, 53, 16], [3, 0, 55, 8], [3, 8, 52, 8], [4, 0, 62, 6], [4, 6, 57, 6], [4, 12, 65, 4], [5, 0, 64, 8], [5, 8, 60, 8], [6, 0, 58, 10], [6, 10, 55, 6], [7, 0, 57, 16]],
    answer: [[1, 0, 74, 16], [3, 0, 76, 16], [5, 0, 77, 8], [5, 8, 81, 8], [6, 0, 79, 16], [7, 0, 76, 8], [7, 8, 73, 8]],
    bass: 'x-xxx-xxx-xxo-xx',
    arp: [1, 2, 3, 2, 1, 2, 3, 2, 1, 2, 3, 2, 3, 2, 1, 2],
    strings: 'x-x-xxx-x-x-xxx-',
    kick: 'x---x---x---x---',
    clap: '----x-------x---',
    hat: '--x---x---x---x-',
    drums: 'X-----x---x-X---',
    bright: 1,
    sections: [['pad', 'bass', 'kick'], without('brass', 'high', 'strings', 'drums'), without('high', 'strings'), FULL, ['pad', 'high', 'strings', 'drums'], FULL],
  },
  stage2: {
    bpm: 122,
    chords: [Em, Em, C, G, Am, Em, C, Bm],
    theme: [[0, 0, 59, 16], [1, 0, 64, 10], [1, 10, 62, 6], [2, 0, 60, 16], [3, 0, 59, 8], [3, 8, 55, 8], [4, 0, 57, 12], [4, 12, 60, 4], [5, 0, 59, 16], [6, 0, 64, 8], [6, 8, 67, 8], [7, 0, 66, 16]],
    answer: [[0, 8, 83, 8], [2, 0, 79, 16], [3, 8, 74, 8], [5, 0, 76, 16], [6, 0, 79, 8], [6, 8, 84, 8], [7, 0, 78, 16]],
    bass: 'xxoxxxoxxxoxxoxo',
    arp: [1, 3, 2, 3, 1, 3, 2, 3, 1, 3, 2, 3, 2, 3, 1, 3],
    strings: 'x--x--x-x--x--x-',
    kick: 'x---x---x---x---',
    clap: '----x-------x---',
    hat: 'x-x-x-x-x-x-x-xx',
    drums: 'X-------------x-',
    bright: 1.25,
    sections: [['bass', 'arp', 'kick', 'hat'], without('brass', 'high', 'drums'), without('high'), FULL, ['pad', 'arp', 'high', 'strings'], without('strings'), FULL],
  },
  stage3: {
    bpm: 88,
    chords: [Cm, Cm, Ab, Ab, Fm, Cm, Db, Gmaj],
    theme: [[0, 0, 48, 10], [0, 10, 51, 6], [1, 0, 55, 16], [2, 0, 56, 10], [2, 10, 55, 6], [3, 0, 51, 16], [4, 0, 53, 10], [4, 10, 56, 6], [5, 0, 55, 16], [6, 0, 53, 8], [6, 8, 49, 8], [7, 0, 50, 8], [7, 8, 47, 8]],
    answer: [[1, 8, 75, 8], [3, 0, 72, 16], [4, 0, 77, 16], [6, 0, 77, 16], [7, 0, 74, 16]],
    bass: 'x--xx-x-x--xx-ox',
    arp: [1, -1, 3, 2, -1, 3, 1, -1, 3, 2, -1, 3, 1, -1, 2, 3],
    strings: 'xx-xx-xxxx-xx-xx',
    kick: 'x-----x-x-------',
    clap: '--------x-------',
    hat: '----x-------x-x-',
    drums: 'X--x--X---x-X-xx',
    bright: 0.85,
    sections: [['pad', 'drums', 'bass'], without('brass', 'high'), without('high'), FULL, ['pad', 'high', 'brass'], FULL],
  },
  stage4: {
    bpm: 116,
    chords: [Am, F, Am, G, Dm, F, Am, Em],
    theme: [[0, 0, 64, 12], [0, 12, 60, 4], [1, 0, 57, 16], [2, 0, 64, 8], [2, 8, 69, 8], [3, 0, 67, 16], [4, 0, 65, 12], [4, 12, 62, 4], [5, 0, 60, 16], [6, 0, 57, 8], [6, 8, 60, 8], [7, 0, 59, 16]],
    answer: [[1, 0, 72, 16], [3, 0, 74, 8], [3, 8, 79, 8], [5, 0, 77, 16], [6, 0, 76, 16], [7, 0, 79, 16]],
    bass: 'x-xox-xox-xoxxox',
    arp: [3, 2, 1, 3, 2, 1, 3, 2, 3, 2, 1, 3, 2, 1, 2, 1],
    strings: 'x-xx-xx-x-xx-xx-',
    kick: 'x---x---x---x-x-',
    clap: '----x-------x---',
    hat: '--x---x---x--xx-',
    drums: 'X---------x-----',
    bright: 1.2,
    sections: [['pad', 'bass', 'hat', 'kick'], without('brass', 'high', 'drums'), without('high', 'strings'), FULL, ['pad', 'bass', 'high'], FULL],
  },
  stage5: {
    bpm: 108,
    chords: [Bb, C, Dm, Dm, Bb, F, Gm, C],
    theme: [[0, 0, 65, 12], [0, 12, 62, 4], [1, 0, 67, 16], [2, 0, 69, 12], [2, 12, 65, 4], [3, 0, 62, 16], [4, 0, 65, 8], [4, 8, 70, 8], [5, 0, 69, 16], [6, 0, 67, 8], [6, 8, 62, 8], [7, 0, 64, 16]],
    answer: [[0, 0, 74, 16], [1, 0, 76, 16], [2, 0, 77, 8], [2, 8, 81, 8], [4, 0, 82, 16], [5, 0, 81, 16], [6, 0, 79, 16], [7, 0, 84, 16]],
    bass: 'xxxxxxoxxxxxxxox',
    arp: [1, 2, 3, 2, 3, 2, 1, 2, 3, 2, 3, 2, 1, 2, 3, 2],
    strings: 'x-xxx-xxx-xxx-xx',
    kick: 'x---x---x---x---',
    clap: '----x-------x---',
    hat: '--x---x---x---xx',
    drums: 'X-----x-X---x-x-',
    bright: 1.15,
    sections: [['pad', 'arp', 'high'], without('brass', 'high', 'drums'), without('high'), FULL, ['pad', 'strings', 'brass'], FULL],
  },
  boss: {
    bpm: 128,
    chords: [Fm, Fm, Db, Eb, Fm, Ab, Db, C],
    theme: [[0, 0, 53, 6], [0, 6, 53, 2], [0, 8, 56, 8], [1, 0, 55, 16], [2, 0, 53, 6], [2, 6, 56, 2], [2, 8, 61, 8], [3, 0, 58, 16], [4, 0, 60, 6], [4, 6, 60, 2], [4, 8, 65, 8], [5, 0, 63, 16], [6, 0, 61, 8], [6, 8, 56, 8], [7, 0, 55, 8], [7, 8, 52, 8]],
    answer: [[1, 0, 80, 16], [3, 0, 79, 16], [4, 0, 84, 16], [5, 0, 80, 16], [6, 0, 77, 16], [7, 0, 76, 16]],
    bass: 'xxxoxxxoxxxoxoxo',
    arp: [1, 3, 2, 1, 3, 2, 1, 3, 2, 1, 3, 2, 1, 2, 3, 2],
    strings: 'xxxxxxxxxxxxxxxx',
    kick: 'x---x---x---x-x-',
    clap: '----x-------x--x',
    hat: '--x---x---x---x-',
    drums: 'X--x--x-X--x-xXx',
    bright: 1.35,
    sections: [without('brass', 'high', 'arp'), without('high'), FULL, ['pad', 'strings', 'drums', 'brass'], FULL],
  },
  shop: {
    bpm: 84,
    chords: [Am, F, C, G, Am, F, Dm, Em],
    theme: [],
    answer: [[0, 0, 76, 12], [1, 0, 72, 16], [2, 4, 79, 12], [3, 0, 74, 16], [4, 0, 76, 12], [5, 0, 81, 16], [6, 0, 77, 16], [7, 0, 71, 16]],
    bass: 'x-----x---x-----',
    arp: [1, -1, 2, 3, -1, 2, -1, 3, 1, -1, 2, 3, -1, 2, 3, -1],
    strings: '----------------',
    kick: 'x---------x-----',
    clap: '--------x-------',
    hat: '--x---x---x---x-',
    drums: '----------------',
    bright: 0.7,
    sections: [['pad', 'arp'], ['pad', 'arp', 'bass', 'kick', 'hat'], ['pad', 'arp', 'bass', 'high', 'kick', 'clap', 'hat']],
  },
  victory: {
    bpm: 100,
    chords: [Bb, C, D, D, Gm, C, D, D],
    theme: [[0, 0, 62, 8], [0, 8, 65, 8], [1, 0, 67, 12], [1, 12, 64, 4], [2, 0, 69, 16], [3, 0, 66, 16], [4, 0, 67, 8], [4, 8, 70, 8], [5, 0, 67, 8], [5, 8, 72, 8], [6, 0, 74, 16], [7, 0, 69, 16]],
    answer: [[0, 0, 77, 16], [1, 0, 79, 16], [2, 0, 81, 16], [3, 0, 78, 16], [4, 0, 82, 16], [5, 0, 84, 16], [6, 0, 86, 16], [7, 0, 81, 16]],
    bass: 'x-xxx-xxx-xxx-xo',
    arp: [1, 2, 3, 2, 1, 2, 3, 2, 1, 2, 3, 2, 1, 2, 3, 2],
    strings: 'x-x-x-xxx-x-x-xx',
    kick: 'x---x---x---x---',
    clap: '----x-------x---',
    hat: '--x---x---x---x-',
    drums: 'X-----x-X---x-x-',
    bright: 1.2,
    sections: [FULL, FULL, ['pad', 'arp', 'high']],
  },
};

const hz = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

const rooms = new WeakMap<BaseAudioContext, { noise: AudioBuffer; room: AudioBuffer }>();

function roomFor(ctx: BaseAudioContext): { noise: AudioBuffer; room: AudioBuffer } {
  const known = rooms.get(ctx);
  if (known) return known;
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const n = noise.getChannelData(0);
  for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
  const size = Math.floor(ctx.sampleRate * (isHandheld() ? 1.2 : 2.2));
  const room = ctx.createBuffer(2, size, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = room.getChannelData(ch);
    let low = 0;
    for (let i = 0; i < size; i++) {
      const t = i / size;
      low += (Math.random() * 2 - 1 - low) * (0.5 - t * 0.4);
      d[i] = low * Math.pow(1 - t, 3.2);
    }
  }
  const made = { noise, room };
  rooms.set(ctx, made);
  return made;
}

export class ScorePlayer {
  public readonly stepSeconds: number;
  private readonly bus: GainNode;
  private readonly pump: GainNode;
  private readonly hall: GainNode;
  private readonly echo: GainNode;
  private readonly noise: AudioBuffer;
  private step = 0;

  constructor(
    private readonly ctx: BaseAudioContext,
    out: AudioNode,
    private readonly score: Score
  ) {
    this.stepSeconds = 60 / score.bpm / 4;
    this.bus = ctx.createGain();
    const glue = ctx.createDynamicsCompressor();
    glue.threshold.value = -16;
    glue.ratio.value = 4;
    glue.attack.value = 0.008;
    glue.release.value = 0.2;
    this.bus.connect(glue);
    glue.connect(out);
    this.pump = ctx.createGain();
    this.pump.connect(this.bus);

    const { noise, room } = roomFor(ctx);
    this.noise = noise;
    const reverb = ctx.createConvolver();
    reverb.buffer = room;
    this.hall = ctx.createGain();
    this.hall.gain.value = 0.9;
    this.hall.connect(reverb);
    reverb.connect(this.bus);

    this.echo = ctx.createGain();
    this.echo.gain.value = 0.42;
    const left = ctx.createDelay(1.5);
    const right = ctx.createDelay(1.5);
    left.delayTime.value = right.delayTime.value = this.stepSeconds * 3;
    const back = ctx.createGain();
    back.gain.value = 0.42;
    const pl = this.panner(-0.7);
    const pr = this.panner(0.7);
    this.echo.connect(left);
    left.connect(pl);
    left.connect(right);
    right.connect(pr);
    right.connect(back);
    back.connect(left);
    pl.connect(this.pump);
    pr.connect(this.pump);
  }

  private panner(pan: number): AudioNode {
    const p = this.ctx.createStereoPanner();
    p.pan.value = pan;
    return p;
  }

  public fadeOut(seconds: number): void {
    const now = this.ctx.currentTime;
    this.bus.gain.setValueAtTime(1, now);
    this.bus.gain.linearRampToValueAtTime(0, now + seconds);
    window.setTimeout(() => this.bus.disconnect(), seconds * 1000 + 100);
  }

  public scheduleNext(time: number): void {
    const { score } = this;
    const step = this.step % 16;
    const bar = Math.floor(this.step / 16) % 8;
    const at = Math.floor(this.step / 128) % score.sections.length;
    const on = (l: Layer): boolean => score.sections[at].includes(l);
    const chord = score.chords[bar];
    const s = this.stepSeconds;
    this.step++;

    if (step === 0 && bar === 0) this.impact(time);
    if (step === 0 && bar === 7) this.riser(time, s * 16);
    if (step === 0 && on('pad')) this.pad(chord, time, s * 16);
    const b = score.bass[step];
    if (on('bass') && b !== '-') this.bass(chord[0] + (b === 'o' ? 12 : 0), time, s * 0.95, step % 4 === 0);
    const tone = score.arp[step];
    if (on('arp') && tone >= 0) this.pluck(chord[tone] + 12, time, s * 1.4, step);
    if (on('strings') && score.strings[step] === 'x') this.bow(chord, time, s * 0.8, step % 4 === 0);
    if (on('brass')) for (const n of score.theme) if (n[0] === bar && n[1] === step) this.brass(n[2], time, n[3] * s);
    if (on('high')) for (const n of score.answer) if (n[0] === bar && n[1] === step) this.violins(n[2], time, n[3] * s);
    if (on('kick') && score.kick[step] === 'x') this.kick(time);
    if (on('clap') && score.clap[step] === 'x') this.clap(time);
    if (on('hat') && score.hat[step] === 'x') this.hat(time, step % 4 === 2 ? 1 : 0.55);
    const d = score.drums[step];
    if (on('drums') && d !== '-') this.hallDrum(time, d === 'X' ? 1 : 0.5);
  }

  private osc(type: OscillatorType, freq: number, detune: number, from: number, to: number, dest: AudioNode): OscillatorNode {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = detune;
    o.connect(dest);
    o.start(from);
    o.stop(to);
    return o;
  }

  private filter(type: BiquadFilterType, freq: number, q: number, dest: AudioNode): BiquadFilterNode {
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    f.connect(dest);
    return f;
  }

  private env(time: number, attack: number, hold: number, release: number, vol: number, ...outs: AudioNode[]): GainNode {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, time);
    g.gain.linearRampToValueAtTime(vol, time + attack);
    g.gain.setValueAtTime(vol, time + Math.max(attack, hold));
    g.gain.linearRampToValueAtTime(0, time + Math.max(attack, hold) + release);
    for (const o of outs) g.connect(o);
    return g;
  }

  private pad(chord: number[], time: number, dur: number): void {
    const g = this.env(time, 0.5, dur, 0.9, 0.034, this.pump, this.hall);
    const f = this.filter('lowpass', 500, 0.8, g);
    const open = 1500 * this.score.bright;
    f.frequency.setValueAtTime(open * 0.4, time);
    f.frequency.linearRampToValueAtTime(open, time + dur * 0.6);
    f.frequency.linearRampToValueAtTime(open * 0.45, time + dur + 0.8);
    for (const n of chord.slice(1)) for (const d of [-9, 8]) this.osc('sawtooth', hz(n), d, time, time + dur + 1, f);
    this.osc('triangle', hz(chord[0] + 12), 0, time, time + dur + 1, f);
  }

  private bass(midi: number, time: number, dur: number, accent: boolean): void {
    const note = midi < 33 ? midi + 12 : midi;
    const g = this.env(time, 0.004, dur * 0.6, dur * 0.45, accent ? 0.25 : 0.18, this.pump);
    const f = this.filter('lowpass', 900, 7, g);
    f.frequency.setValueAtTime((accent ? 1500 : 850) * this.score.bright, time);
    f.frequency.exponentialRampToValueAtTime(150, time + dur);
    this.osc('sawtooth', hz(note), -5, time, time + dur * 1.1, f);
    this.osc('sawtooth', hz(note), 6, time, time + dur * 1.1, f);
    this.osc('sine', hz(note), 0, time, time + dur * 1.1, g);
  }

  private pluck(midi: number, time: number, dur: number, step: number): void {
    const g = this.env(time, 0.004, 0.02, dur, 0.04, this.pump, this.echo);
    const f = this.filter('lowpass', 2000, 4, g);
    const sweep = 0.6 + 0.4 * Math.sin(((this.step % 128) / 128) * Math.PI * 2);
    f.frequency.setValueAtTime(3200 * this.score.bright * sweep, time);
    f.frequency.exponentialRampToValueAtTime(320, time + dur);
    this.osc('sawtooth', hz(midi), step % 2 ? 4 : -4, time, time + dur + 0.05, f);
  }

  private bow(chord: number[], time: number, dur: number, accent: boolean): void {
    const g = this.env(time, 0.018, dur * 0.5, dur * 0.7, accent ? 0.05 : 0.03, this.pump, this.hall);
    const f = this.filter('lowpass', 2300 * this.score.bright, 0.7, g);
    for (const n of [chord[1], chord[2]]) for (const d of [-7, 7]) this.osc('sawtooth', hz(n), d, time, time + dur * 1.3, f);
  }

  private brass(midi: number, time: number, dur: number): void {
    const g = this.env(time, 0.07, dur * 0.88, 0.25, 0.085, this.bus, this.hall);
    const f = this.filter('lowpass', 700, 1.2, g);
    f.frequency.setValueAtTime(420, time);
    f.frequency.linearRampToValueAtTime(2100 * this.score.bright, time + Math.min(0.3, dur * 0.4));
    f.frequency.linearRampToValueAtTime(900, time + dur + 0.2);
    const end = time + dur + 0.35;
    for (const d of [-11, 0, 11]) this.osc('sawtooth', hz(midi), d, time, end, f);
    this.osc('square', hz(midi - 12), 3, time, end, f);
  }

  private violins(midi: number, time: number, dur: number): void {
    const g = this.env(time, 0.22, dur * 0.9, 0.5, 0.032, this.bus, this.hall, this.echo);
    const f = this.filter('lowpass', 3400, 0.5, g);
    const end = time + dur + 0.6;
    const wobble = this.ctx.createGain();
    wobble.gain.setValueAtTime(0, time);
    wobble.gain.linearRampToValueAtTime(9, time + Math.min(1, dur));
    this.osc('sine', 5.2, 0, time, end, wobble);
    for (const d of [-10, 9]) {
      const o = this.osc('sawtooth', hz(midi), d, time, end, f);
      wobble.connect(o.detune);
    }
  }

  private burst(type: BiquadFilterType, freq: number, q: number, time: number, dur: number, vol: number, ...outs: AudioNode[]): BiquadFilterNode {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    for (const o of outs) g.connect(o);
    const f = this.filter(type, freq, q, g);
    src.connect(f);
    src.start(time, Math.random() * 0.5);
    src.stop(time + dur);
    return f;
  }

  private thump(from: number, to: number, time: number, dur: number, vol: number, ...outs: AudioNode[]): void {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    for (const o of outs) g.connect(o);
    const o = this.osc('sine', from, 0, time, time + dur, g);
    o.frequency.setValueAtTime(from, time);
    o.frequency.exponentialRampToValueAtTime(to, time + dur * 0.4);
  }

  private kick(time: number): void {
    this.thump(170, 44, time, 0.3, 0.55, this.bus);
    this.burst('highpass', 2500, 0.7, time, 0.012, 0.1, this.bus);
    const p = this.pump.gain;
    p.setValueAtTime(0.32, time);
    p.linearRampToValueAtTime(1, time + Math.min(0.26, this.stepSeconds * 2.6));
  }

  private clap(time: number): void {
    this.burst('bandpass', 1500, 0.8, time, 0.2, 0.26, this.bus, this.hall);
    this.thump(200, 120, time, 0.12, 0.16, this.bus);
  }

  private hat(time: number, level: number): void {
    this.burst('highpass', 8000, 0.7, time, 0.05, 0.05 * level, this.bus);
  }

  private hallDrum(time: number, level: number): void {
    this.thump(118, 52, time, 0.55, 0.36 * level, this.bus, this.hall);
    this.burst('lowpass', 700, 0.7, time, 0.16, 0.2 * level, this.bus, this.hall);
  }

  private impact(time: number): void {
    this.thump(80, 28, time, 1.6, 0.4, this.bus, this.hall);
    this.burst('lowpass', 1800, 0.5, time, 1.1, 0.12, this.bus, this.hall);
  }

  private riser(time: number, dur: number): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(0.05, time + dur);
    g.gain.linearRampToValueAtTime(0, time + dur + 0.03);
    g.connect(this.bus);
    g.connect(this.hall);
    const f = this.filter('bandpass', 400, 1.6, g);
    f.frequency.setValueAtTime(400, time);
    f.frequency.exponentialRampToValueAtTime(5200, time + dur);
    src.connect(f);
    src.start(time);
    src.stop(time + dur + 0.05);
  }
}
