import { soundEngine } from '../audio/soundEngine';

interface HostSdk {
  init: () => Promise<void>;
  environment: string;
  game: {
    gameplayStart: () => void;
    gameplayStop: () => void;
    happytime: () => void;
    settings: { muteAudio?: boolean };
    addSettingsChangeListener: (cb: (settings: { muteAudio?: boolean }) => void) => void;
  };
  ad: {
    requestAd: (
      type: 'midgame' | 'rewarded',
      callbacks: {
        adStarted?: () => void;
        adFinished?: () => void;
        adError?: (err: unknown) => void;
      }
    ) => void;
  };
  data: {
    getItem: (key: string) => Promise<string | null>;
    setItem: (key: string, value: string) => Promise<void>;
  };
}

declare global {
  interface Window {
    CrazyGames?: {
      SDK?: HostSdk;
    };
  }
}

export interface SaveProgress {
  highScore: number;
  bestStage: number;
  totalDefeated: number;
}

const SAVE_KEY = 'neon_last_stand_save_v1';

class PlatformBridge {
  private initialized = false;
  private available = false;
  private gameplayActive = false;

  public async init(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;
    await this.scriptReady();

    const sdk = window.CrazyGames?.SDK;
    if (!sdk) return;

    try {
      await sdk.init();
      this.available = true;
      if (this.gameplayActive) sdk.game.gameplayStart();
      if (sdk.game?.settings?.muteAudio) {
        soundEngine.setSdkMuted(true);
      }
      sdk.game?.addSettingsChangeListener?.((s) => {
        soundEngine.setSdkMuted(Boolean(s?.muteAudio));
      });
    } catch {
      this.available = false;
    }
  }

  private scriptReady(): Promise<void> {
    const tag = document.getElementById('host-sdk');
    if (window.CrazyGames?.SDK || !tag) return Promise.resolve();
    return new Promise((resolve) => {
      tag.addEventListener('load', () => resolve());
      tag.addEventListener('error', () => resolve());
      if (document.readyState === 'complete') resolve();
    });
  }

  public isAvailable(): boolean {
    return this.available;
  }

  public gameplayStart(): void {
    if (this.gameplayActive) return;
    this.gameplayActive = true;
    if (!this.available) return;
    try {
      window.CrazyGames?.SDK?.game.gameplayStart();
    } catch {
    }
  }

  public gameplayStop(): void {
    if (!this.gameplayActive) return;
    this.gameplayActive = false;
    if (!this.available) return;
    try {
      window.CrazyGames?.SDK?.game.gameplayStop();
    } catch {
    }
  }

  public happytime(): void {
    if (!this.available) return;
    try {
      window.CrazyGames?.SDK?.game.happytime();
    } catch {
    }
  }

  public requestAd(type: 'midgame' | 'rewarded'): Promise<boolean> {
    if (!this.available || !window.CrazyGames?.SDK?.ad) {
      return Promise.resolve(type === 'rewarded');
    }

    const wasPlaying = this.gameplayActive;
    if (wasPlaying) this.gameplayStop();

    return new Promise((resolve) => {
      let settled = false;
      const finish = (shown: boolean) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        soundEngine.setAdMuted(false);
        if (wasPlaying) this.gameplayStart();
        resolve(shown);
      };
      const timeout = window.setTimeout(() => finish(false), 12000);
      try {
        window.CrazyGames!.SDK!.ad.requestAd(type, {
          adStarted: () => {
            if (settled) return;
            soundEngine.setAdMuted(true);
          },
          adFinished: () => {
            finish(true);
          },
          adError: () => {
            finish(false);
          },
        });
      } catch {
        finish(false);
      }
    });
  }

  public async loadProgress(): Promise<SaveProgress> {
    const fallback: SaveProgress = { highScore: 0, bestStage: 1, totalDefeated: 0 };
    try {
      let raw: string | null = null;
      if (this.available && window.CrazyGames?.SDK?.data) {
        raw = await window.CrazyGames.SDK.data.getItem(SAVE_KEY);
      }
      if (!raw) {
        raw = localStorage.getItem(SAVE_KEY);
      }
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as Partial<SaveProgress>;
      return {
        highScore: Number(parsed.highScore) || 0,
        bestStage: Number(parsed.bestStage) || 1,
        totalDefeated: Number(parsed.totalDefeated) || 0,
      };
    } catch {
      return fallback;
    }
  }

  public async saveProgress(data: SaveProgress): Promise<void> {
    const raw = JSON.stringify(data);
    try {
      localStorage.setItem(SAVE_KEY, raw);
    } catch {
    }
    if (this.available && window.CrazyGames?.SDK?.data) {
      try {
        await window.CrazyGames.SDK.data.setItem(SAVE_KEY, raw);
      } catch {
      }
    }
  }
}

export const platform = new PlatformBridge();
