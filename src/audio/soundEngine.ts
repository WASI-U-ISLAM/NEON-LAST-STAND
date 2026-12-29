import { ScoreId, ScorePlayer, SCORES } from './music';

export type MusicTrack = 'none' | ScoreId;

export type SfxId =
  | 'punch'
  | 'heavyHit'
  | 'discThrow'
  | 'discBounce'
  | 'jump'
  | 'coin'
  | 'powerup'
  | 'levelUp'
  | 'shatter'
  | 'hurt'
  | 'special'
  | 'menuMove'
  | 'menuConfirm'
  | 'bossWarn'
  | 'goArrow';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private currentTrack: MusicTrack = 'none';
  private player: ScorePlayer | null = null;
  private nextStepTime = 0;
  private schedulerId: number | null = null;

  private userMuted = false;
  private sdkMuted = false;
  private adMuted = false;
  private hidden = false;
  private musicVolume = 0.6;
  private sfxVolume = 0.65;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      this.applyVolumes();
    }
    if (this.ctx && this.ctx.state !== 'running' && !this.hidden) {
      this.ctx.resume().catch(() => {});
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 0.5;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public isMuted(): boolean {
    return this.userMuted || this.sdkMuted || this.adMuted || this.hidden;
  }

  public isUserMuted(): boolean {
    return this.userMuted;
  }

  public toggleUserMute(): boolean {
    this.userMuted = !this.userMuted;
    this.applyVolumes();
    return this.userMuted;
  }

  public setSdkMuted(muted: boolean): void {
    this.sdkMuted = muted;
    this.applyVolumes();
  }

  public setHidden(hidden: boolean): void {
    this.hidden = hidden;
    this.applyVolumes();
  }

  public setAdMuted(muted: boolean): void {
    this.adMuted = muted;
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const muted = this.isMuted();
    this.masterGain.gain.setTargetAtTime(muted ? 0 : 1, now, 0.015);
    this.musicGain.gain.setTargetAtTime(this.musicVolume, now, 0.015);
    this.sfxGain.gain.setTargetAtTime(this.sfxVolume, now, 0.015);
  }

  public playMusic(track: MusicTrack): void {
    if (this.currentTrack === track) return;
    this.currentTrack = track;
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
    this.player?.fadeOut(0.7);
    this.player = null;
    if (track === 'none') return;

    this.unlock();
    if (this.ctx) {
      this.nextStepTime = this.ctx.currentTime + 0.05;
    }

    this.schedulerId = window.setInterval(() => this.tickScheduler(), 25);
  }

  private tickScheduler(): void {
    if (!this.ctx || this.currentTrack === 'none' || this.ctx.state !== 'running') return;
    if (!this.player) {
      this.player = new ScorePlayer(this.ctx, this.musicGain!, SCORES[this.currentTrack]);
      this.nextStepTime = this.ctx.currentTime + 0.08;
    }
    if (this.nextStepTime < this.ctx.currentTime - 0.25) {
      this.nextStepTime = this.ctx.currentTime + 0.02;
    }
    while (this.nextStepTime < this.ctx.currentTime + 0.15) {
      this.player.scheduleNext(this.nextStepTime);
      this.nextStepTime += this.player.stepSeconds;
    }
  }

  private playTone(
    freq: number,
    wave: OscillatorType,
    time: number,
    dur: number,
    vol: number,
    dest: AudioNode,
    withPunch: boolean
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = wave;

    if (withPunch) {
      osc.frequency.setValueAtTime(freq * 1.02, time);
      osc.frequency.exponentialRampToValueAtTime(freq, time + 0.02);
    } else {
      osc.frequency.setValueAtTime(freq, time);
    }

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(time);
    osc.stop(time + dur + 0.01);
  }

  public playSfx(id: SfxId): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.isMuted()) return;
    const now = this.ctx.currentTime;

    switch (id) {
      case 'punch': {
        this.sfxNoiseBurst(now, 0.06, 900, 0.22);
        this.sfxSweep(now, 260, 80, 'square', 0.07, 0.18);
        break;
      }
      case 'heavyHit': {
        this.sfxNoiseBurst(now, 0.12, 550, 0.34);
        this.sfxSweep(now, 220, 45, 'sawtooth', 0.15, 0.28);
        break;
      }
      case 'discThrow': {
        this.sfxSweep(now, 440, 1280, 'triangle', 0.11, 0.18);
        this.sfxSweep(now + 0.02, 880, 1760, 'square', 0.09, 0.09);
        break;
      }
      case 'discBounce': {
        this.sfxSweep(now, 960, 420, 'square', 0.08, 0.15);
        break;
      }
      case 'jump': {
        this.sfxSweep(now, 220, 620, 'square', 0.11, 0.14);
        break;
      }
      case 'coin': {
        this.playTone(987.77, 'square', now, 0.06, 0.16, this.sfxGain, false);
        this.playTone(1318.5, 'square', now + 0.055, 0.16, 0.16, this.sfxGain, false);
        break;
      }
      case 'powerup': {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((f, i) => {
          this.playTone(f, 'square', now + i * 0.055, 0.09, 0.16, this.sfxGain!, false);
        });
        break;
      }
      case 'levelUp': {
        const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
        notes.forEach((f, i) => {
          this.playTone(f, 'square', now + i * 0.06, 0.14, 0.18, this.sfxGain!, false);
        });
        break;
      }
      case 'shatter': {
        this.sfxNoiseBurst(now, 0.22, 1400, 0.28);
        this.sfxSweep(now, 520, 65, 'sawtooth', 0.24, 0.22);
        break;
      }
      case 'hurt': {
        this.sfxSweep(now, 320, 110, 'sawtooth', 0.14, 0.22);
        this.sfxNoiseBurst(now, 0.08, 700, 0.18);
        break;
      }
      case 'special': {
        this.sfxSweep(now, 200, 1400, 'sawtooth', 0.22, 0.24);
        this.sfxNoiseBurst(now + 0.04, 0.24, 2200, 0.26);
        break;
      }
      case 'menuMove': {
        this.playTone(660, 'square', now, 0.04, 0.11, this.sfxGain, false);
        break;
      }
      case 'menuConfirm': {
        this.playTone(587.33, 'square', now, 0.05, 0.14, this.sfxGain, false);
        this.playTone(880, 'square', now + 0.05, 0.11, 0.14, this.sfxGain, false);
        break;
      }
      case 'bossWarn': {
        for (let i = 0; i < 3; i++) {
          this.sfxSweep(now + i * 0.22, 330, 660, 'sawtooth', 0.18, 0.22);
        }
        break;
      }
      case 'goArrow': {
        this.playTone(784, 'square', now, 0.06, 0.12, this.sfxGain, false);
        this.playTone(1046.5, 'square', now + 0.07, 0.1, 0.12, this.sfxGain, false);
        break;
      }
    }
  }

  private sfxSweep(
    time: number,
    f0: number,
    f1: number,
    wave: OscillatorType,
    dur: number,
    vol: number
  ): void {
    if (!this.ctx || !this.sfxGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(f0, time);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), time + dur);
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(time);
    osc.stop(time + dur + 0.01);
  }

  private sfxNoiseBurst(time: number, dur: number, freq: number, vol: number): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, time);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(time);
    src.stop(time + dur + 0.01);
  }
}

export const soundEngine = new SoundEngine();
