export interface PlayerInputState {
  mx: number; // -1..1
  my: number; // -1..1
  light: boolean;
  touchLight: boolean; // the ATK button on a phone, held
  heavy: boolean;
  jump: boolean;
  special: boolean;
  lightPressed: boolean;
  heavyPressed: boolean;
  jumpPressed: boolean;
  specialPressed: boolean;
  dodgePressed: boolean;
  discPressed: boolean; // touch: its own button, independent of the chosen weapon
  gunPressed: boolean;
  swapPressed: boolean;
  aimPressed: boolean;
  boost: boolean;
  actionPressed: boolean; // summon vehicle / fire rope
}

export class InputManager {
  private keys = new Set<string>();
  private prevKeys = new Set<string>();
  private pressedKeys = new Set<string>();

  private touchVec = { x: 0, y: 0 };
  private touchHeld = new Set<string>();
  private touchTaps = new Set<string>();
  private keyMap = new Map<string, string>();
  private heldAs = new Map<string, string>(); // what each key meant when it went down
  public remap = true;
  private textEntryEnabled = false;
  private textInput: string[] = [];

  public onAnyInteraction?: () => void;

  constructor() {
    window.addEventListener('keydown', (e) => {
      const preventCodes = [
        'ArrowUp',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
        'Space',
        'ControlLeft',
        'ControlRight',
      ];
      if (preventCodes.includes(e.code) || (e.ctrlKey && e.code.startsWith('Key'))) {
        e.preventDefault();
      }
      if (this.textEntryEnabled && (e.key === 'Backspace' || e.key.length === 1)) {
        e.preventDefault();
        if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
          if (e.key === 'Backspace') {
            this.textInput.push('\b');
          } else if (/[a-zA-Z0-9 _'-]/.test(e.key)) {
            this.textInput.push(e.key);
          }
        }
      }
      const code = this.translate(e.code);
      if (code) {
        this.heldAs.set(e.code, code);
        if (!this.keys.has(code) && !e.repeat) this.pressedKeys.add(code);
        this.keys.add(code);
      }
      this.onAnyInteraction?.();
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      this.keys.delete(this.heldAs.get(e.code) ?? this.translate(e.code));
      this.heldAs.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.prevKeys.clear();
      this.pressedKeys.clear();
      this.clearTouch();
      this.textInput = [];
    });
  }

  private translate(code: string): string {
    return this.remap && !this.textEntryEnabled ? this.keyMap.get(code) ?? code : code;
  }

  public setKeyMap(map: Map<string, string>): void {
    this.keyMap = map;
  }

  public setStick(x: number, y: number): void {
    this.touchVec = { x: Number.isFinite(x) ? x : 0, y: Number.isFinite(y) ? y : 0 };
  }

  public setTouch(act: string, down: boolean): void {
    if (down) {
      this.touchHeld.add(act);
      this.touchTaps.add(act);
    } else this.touchHeld.delete(act);
  }

  public releaseButtons(): void {
    this.touchHeld.clear();
    this.touchTaps.clear();
  }

  public clearTouch(): void {
    this.touchHeld.clear();
    this.touchTaps.clear();
    this.touchVec = { x: 0, y: 0 };
  }

  private touched(act: string): boolean {
    return this.touchTaps.has(act);
  }

  public isDown(code: string): boolean {
    return this.keys.has(code);
  }

  public wasPressed(code: string): boolean {
    return this.pressedKeys.has(code) || (this.keys.has(code) && !this.prevKeys.has(code));
  }

  public tapAction(): void {
    this.tap('KeyG');
  }

  public tap(code: string): void {
    this.pressedKeys.add(code);
  }

  public setTextEntryEnabled(enabled: boolean): void {
    this.textEntryEnabled = enabled;
    if (!enabled) this.textInput = [];
  }

  public consumeTextInput(): string[] {
    const characters = this.textInput;
    this.textInput = [];
    return characters;
  }

  public anyConfirmPressed(): boolean {
    return this.menuConfirmPressed() || this.wasPressed('Space');
  }

  public menuConfirmPressed(): boolean {
    return (
      this.wasPressed('Enter') ||
      this.wasPressed('KeyJ') ||
      this.touched('light')
    );
  }

  public getPlayerInput(slot: 0 | 1, twoPlayerMode: boolean): PlayerInputState {
    if (slot === 0) {
      let mx = 0;
      let my = 0;
      if (this.isDown('KeyA') || (!twoPlayerMode && this.isDown('ArrowLeft'))) mx -= 1;
      if (this.isDown('KeyD') || (!twoPlayerMode && this.isDown('ArrowRight'))) mx += 1;
      if (this.isDown('KeyW') || (!twoPlayerMode && this.isDown('ArrowUp'))) my -= 1;
      if (this.isDown('KeyS') || (!twoPlayerMode && this.isDown('ArrowDown'))) my += 1;

      if (this.touchVec.x !== 0 || this.touchVec.y !== 0) {
        mx = this.touchVec.x;
        my = this.touchVec.y;
      }

      const checkAct = (codes: string[], touchKey: string) => {
        const held = codes.some((c) => this.isDown(c)) || this.touchHeld.has(touchKey);
        const pressed =
          codes.some((c) => this.wasPressed(c)) ||
          this.touched(touchKey);
        return { held, pressed };
      };

      const lightCodes = twoPlayerMode ? ['KeyF'] : ['KeyJ'];
      const heavyCodes = twoPlayerMode ? ['KeyX'] : ['KeyK', 'KeyX'];
      const jumpCodes = twoPlayerMode ? ['KeyH', 'KeyC'] : ['KeyL', 'KeyC', 'KeyH', 'Space'];
      const specialCodes = twoPlayerMode ? ['KeyR'] : ['KeyU', 'KeyR'];

      const l = checkAct(lightCodes, 'light');
      const h = checkAct(heavyCodes, '');
      const dodgePressed =
        (this.wasPressed('Space') &&
          (this.isDown('ControlLeft') || this.isDown('ControlRight'))) ||
        ((this.wasPressed('ControlLeft') || this.wasPressed('ControlRight')) &&
          this.isDown('Space')) ||
        this.touched('dodge');
      const j = checkAct(jumpCodes, 'jump');
      const s = checkAct(specialCodes, 'special');

      return {
        mx,
        my,
        light: l.held,
        touchLight: this.touchHeld.has('light'),
        heavy: h.held,
        jump: j.held,
        special: s.held,
        lightPressed: l.pressed,
        heavyPressed: h.pressed,
        jumpPressed: j.pressed && !dodgePressed,
        specialPressed: s.pressed,
        dodgePressed,
        discPressed: this.touched('heavy'),
        gunPressed: this.wasPressed('KeyB') || checkAct([], 'gun').pressed,
        swapPressed: this.wasPressed('KeyQ'),
        aimPressed: this.wasPressed('KeyE') || this.touched('aim'),
        actionPressed: this.wasPressed('KeyG') || checkAct([], 'action').pressed,
        boost:
          this.isDown('ShiftLeft') ||
          (!twoPlayerMode && this.isDown('ShiftRight')) ||
          this.touchHeld.has('boost'),
      };
    } else {
      let mx = 0;
      let my = 0;
      if (this.isDown('ArrowLeft')) mx -= 1;
      if (this.isDown('ArrowRight')) mx += 1;
      if (this.isDown('ArrowUp')) my -= 1;
      if (this.isDown('ArrowDown')) my += 1;

      const lightCodes = ['KeyJ', 'Numpad1'];
      const heavyCodes = ['KeyK', 'Numpad2'];
      const jumpCodes = ['KeyL', 'Numpad3'];
      const specialCodes = ['KeyU', 'Numpad0'];

      return {
        mx,
        my,
        light: lightCodes.some((c) => this.isDown(c)),
        touchLight: false,
        heavy: heavyCodes.some((c) => this.isDown(c)),
        jump: jumpCodes.some((c) => this.isDown(c)),
        special: specialCodes.some((c) => this.isDown(c)),
        lightPressed: lightCodes.some((c) => this.wasPressed(c)),
        heavyPressed: heavyCodes.some((c) => this.wasPressed(c)),
        jumpPressed: jumpCodes.some((c) => this.wasPressed(c)),
        specialPressed: specialCodes.some((c) => this.wasPressed(c)),
        dodgePressed:
          (this.wasPressed('Space') &&
            (this.isDown('ControlLeft') || this.isDown('ControlRight'))) ||
          ((this.wasPressed('ControlLeft') || this.wasPressed('ControlRight')) &&
            this.isDown('Space')),
        discPressed: false,
        gunPressed: this.wasPressed('Numpad4'),
        swapPressed: this.wasPressed('Numpad5'),
        aimPressed: this.wasPressed('Numpad6'),
        actionPressed: this.wasPressed('Numpad7'),
        boost: this.isDown('ShiftRight'),
      };
    }
  }

  public endFrame(): void {
    this.prevKeys = new Set(this.keys);
    this.pressedKeys.clear();
    this.touchTaps.clear();
  }
}
