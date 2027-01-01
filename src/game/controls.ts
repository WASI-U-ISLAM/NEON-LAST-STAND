import { InputManager } from './input';
import { isHandheld } from './quality';
import { GAME_TITLE } from './title';

type TouchId = 'stick' | 'light' | 'jump' | 'heavy' | 'gun' | 'dodge' | 'boost' | 'special' | 'action' | 'aim' | 'pause' | 'zoom';

interface Spot {
  x: number; // centre, as a share of the screen
  y: number;
  s: number; // diameter, as a share of the screen height
}
type Layout = Record<TouchId, Spot>;

const DEFAULT_LAYOUT: Layout = {
  stick: { x: 0.13, y: 0.73, s: 0.28 },
  light: { x: 0.905, y: 0.8, s: 0.18 },
  jump: { x: 0.785, y: 0.86, s: 0.155 },
  heavy: { x: 0.93, y: 0.55, s: 0.13 },
  gun: { x: 0.81, y: 0.62, s: 0.14 },
  dodge: { x: 0.675, y: 0.88, s: 0.125 },
  boost: { x: 0.695, y: 0.67, s: 0.125 },
  special: { x: 0.83, y: 0.39, s: 0.115 },
  action: { x: 0.93, y: 0.32, s: 0.125 },
  aim: { x: 0.725, y: 0.47, s: 0.105 },
  pause: { x: 0.62, y: 0.075, s: 0.1 },
  zoom: { x: 0.54, y: 0.075, s: 0.1 },
};
const TOP_ROW: TouchId[] = ['pause', 'zoom'];
// Phones fill this box; on tablets the buttons stay this size, near the thumbs
const REACH = { w: 1180, h: 560 };
const defaultLayout = (): Layout => JSON.parse(JSON.stringify(DEFAULT_LAYOUT)) as Layout;
const LABELS: Record<TouchId, string> = {
  stick: '', light: 'ATK', jump: 'JUMP', heavy: 'DISC', gun: 'GUN', dodge: 'DODGE', boost: 'RUN', special: 'SURGE', action: 'ACT', aim: 'AIM', pause: 'II', zoom: 'ZOOM',
};
const COLORS: Record<TouchId, string> = {
  stick: '#00f5ff', light: '#00f5ff', jump: '#6eff3d', heavy: '#ff2bd6', gun: '#ff2bd6', dodge: '#6eff3d', boost: '#ff9500', special: '#ffe600', action: '#ffe600', aim: '#cfd8ff', pause: '#cfd8ff', zoom: '#6eff3d',
};
const LAYOUT_STORE = 'last_stand_touch_v1';
const KEY_STORE = 'last_stand_keys_v1';

const KEY_ACTIONS: [string, string][] = [
  ['MOVE UP', 'KeyW'], ['MOVE DOWN', 'KeyS'], ['MOVE LEFT', 'KeyA'], ['MOVE RIGHT', 'KeyD'],
  ['ATTACK', 'KeyJ'], ['WEAPON', 'KeyK'], ['GUN', 'KeyB'], ['SPECIAL', 'KeyU'],
  ['JUMP', 'Space'], ['RUN / BOOST', 'ShiftLeft'], ['DODGE / FLIP', 'ControlLeft'], ['ROPE / VEHICLE', 'KeyG'],
  ['SWITCH WEAPON', 'KeyQ'], ['NEXT TARGET', 'KeyE'], ['POV VIEW', 'KeyV'], ['ZOOM IN / OUT', 'KeyZ'],
];
const RESERVED = ['Escape', 'Enter', 'KeyP', 'KeyF', 'KeyM', 'KeyT', 'Tab', 'F5', 'F11', 'F12', 'MetaLeft', 'MetaRight'];

const keyLabel = (code: string): string =>
  ({ Space: 'SPACE', ShiftLeft: 'SHIFT', ShiftRight: 'R-SHIFT', ControlLeft: 'CTRL', ControlRight: 'R-CTRL', AltLeft: 'ALT' } as Record<string, string>)[code] ??
  code.replace(/^Key|^Digit/, '').replace('Arrow', '').toUpperCase();

const read = <T,>(key: string): T | null => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null;
  } catch {
    return null;
  }
};
const write = (key: string, value: unknown): void => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
  }
};

export interface TouchContext {
  show: boolean; // the game is running, not a menu
  back: boolean; // a menu that can be left
  mode: 'foot' | 'ride' | 'plane' | 'pov' | 'povjet';
  act: boolean; // the action button would do something right now
}

export class Controls {
  public touch = isHandheld();
  public editing = false;
  private readonly held: { el: HTMLElement; drop: () => void }[] = [];
  public onPause?: () => void;
  public onEditorClosed?: () => void;
  private layout: Layout;
  private alpha: number;
  private bindings: Record<string, string>;
  private readonly root: HTMLElement;
  private readonly pads = {} as Record<TouchId, HTMLElement>;
  private readonly nub: HTMLElement;
  private readonly rotate: HTMLElement;
  private readonly backButton: HTMLElement;
  private toolbar: HTMLElement | null = null;
  private panel: HTMLElement | null = null;
  private selected: TouchId = 'light';
  private running = false;
  private contextKey = '';

  constructor(private readonly input: InputManager) {
    const saved = read<{ layout: Partial<Layout>; alpha: number }>(LAYOUT_STORE);
    this.layout = defaultLayout();
    for (const id of Object.keys(DEFAULT_LAYOUT) as TouchId[]) {
      const s = saved?.layout?.[id];
      if (s && [s.x, s.y, s.s].every(Number.isFinite)) this.layout[id] = { x: s.x, y: s.y, s: s.s };
    }
    this.alpha = Number.isFinite(saved?.alpha) ? (saved as { alpha: number }).alpha : 0.75;
    const keys = read<Record<string, string>>(KEY_STORE) ?? {};
    this.bindings = Object.fromEntries(KEY_ACTIONS.map(([, code]) => [code, typeof keys[code] === 'string' ? keys[code] : code]));
    this.applyBindings();

    this.root = document.getElementById('touch-overlay') as HTMLElement;
    this.nub = document.createElement('div');
    this.nub.className = 'nub';
    for (const id of Object.keys(DEFAULT_LAYOUT) as TouchId[]) {
      const el = document.createElement('div');
      el.className = id === 'stick' ? 'pad stick' : 'pad';
      el.style.setProperty('--c', COLORS[id]);
      el.textContent = LABELS[id];
      if (id === 'stick') el.append(this.nub);
      this.root.append(el);
      this.pads[id] = el;
      this.wire(id, el);
    }
    const shell = this.root.parentElement as HTMLElement;
    this.backButton = document.createElement('div');
    this.backButton.className = 'back';
    this.backButton.textContent = '< BACK';
    this.backButton.hidden = true;
    this.backButton.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.input.tap('Escape');
    });
    this.rotate = document.createElement('div');
    this.rotate.className = 'rotate';
    this.rotate.innerHTML = '<b>TURN YOUR PHONE SIDEWAYS</b><span>The game is played in landscape</span>';
    this.rotate.hidden = true;
    shell.append(this.backButton, this.rotate);

    this.place();
    window.addEventListener('resize', () => {
      this.place();
      this.checkRotation();
    });
    this.keepSafariStill(shell);
    for (const type of ['touchstart', 'touchend', 'touchcancel', 'touchmove'] as const) window.addEventListener(type, (e) => this.dropLifted(e), { capture: true, passive: true });
    for (const type of ['blur', 'pagehide', 'orientationchange']) window.addEventListener(type, () => this.dropAll());
    document.addEventListener('visibilitychange', () => this.dropAll());
    window.addEventListener('pointerdown', (e) => this.use(e.pointerType !== 'mouse'), true);
    window.addEventListener('keydown', (e) => {
      if (e.isTrusted && !(e.target instanceof HTMLInputElement)) this.use(false);
    });
    this.checkRotation();
  }

  private keepSafariStill(shell: HTMLElement): void {
    shell.addEventListener(
      'touchstart',
      (e) => {
        if (!(e.target as HTMLElement).closest('button, input, form, .key-panel')) e.preventDefault();
      },
      { passive: false }
    );
    for (const type of ['gesturestart', 'dblclick']) document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
  }

  private use(touch: boolean): void {
    if (touch === this.touch) return;
    this.touch = touch;
    this.contextKey = '';
    if (!touch) {
      this.dropAll();
      this.input.clearTouch();
    }
    this.checkRotation();
  }

  private checkRotation(): void {
    const upright = this.touch && window.innerHeight > window.innerWidth;
    if (upright && this.rotate.hidden && this.running) this.onPause?.();
    this.rotate.hidden = !upright;
  }

  public say(text: string): string {
    if (this.touch) return text.replace('PRESSING [G]', 'TAPPING [ACT]').replace(/\[G\]/g, '[ACT]').replace(/\bPRESS\b/g, 'TAP');
    return text.replace(/\[(\w+)\]/g, (all, k: string) => {
      const bound = this.bindings[({ SPACE: 'Space', SHIFT: 'ShiftLeft', CTRL: 'ControlLeft' } as Record<string, string>)[k] ?? `Key${k}`];
      return bound ? `[${keyLabel(bound)}]` : all;
    });
  }

  private spotOf(id: TouchId): { x: number; y: number } {
    const { x, y } = this.layout[id];
    if (TOP_ROW.includes(id)) return { x, y };
    const fx = Math.min(1, REACH.w / window.innerWidth);
    const fy = Math.min(1, REACH.h / window.innerHeight);
    return { x: x < 0.5 ? x * fx : 1 - (1 - x) * fx, y: 1 - (1 - y) * fy };
  }

  private moveTo(id: TouchId, x: number, y: number): void {
    const spot = this.layout[id];
    if (TOP_ROW.includes(id)) {
      spot.x = x;
      spot.y = y;
      return;
    }
    const fx = Math.min(1, REACH.w / window.innerWidth);
    const fy = Math.min(1, REACH.h / window.innerHeight);
    spot.x = x < 0.5 ? Math.min(0.499, x / fx) : Math.max(0.5, 1 - (1 - x) / fx);
    spot.y = 1 - (1 - y) / fy;
  }

  private place(): void {
    for (const id of Object.keys(this.layout) as TouchId[]) {
      const { s } = this.layout[id];
      const { x, y } = this.spotOf(id);
      const st = this.pads[id].style;
      st.left = `${x * 100}%`;
      st.top = `${y * 100}%`;
      st.setProperty('--s', String(s));
    }
    this.root.style.setProperty('--alpha', String(this.alpha));
  }

  public setContext(c: TouchContext): void {
    const key = `${this.touch}|${this.editing}|${c.show}|${c.back}|${c.mode}|${c.act}`;
    if (key === this.contextKey) return;
    this.contextKey = key;
    this.running = c.show;
    const visible = this.editing || (this.touch && c.show);
    this.root.classList.toggle('hidden', !visible);
    this.backButton.hidden = !(this.touch && c.back) || this.editing;
    if (!c.show) this.input.releaseButtons();
    else if (this.pads.boost.classList.contains('down')) this.input.setTouch('boost', true);
    const pov = c.mode === 'pov' || c.mode === 'povjet';
    const hide: Partial<Record<TouchId, boolean>> = this.editing
      ? {}
      : {
          jump: c.mode === 'plane' || c.mode === 'povjet',
          zoom: pov,
          boost: c.mode === 'plane' || pov,
          action: c.mode === 'plane' || pov,
          aim: pov,
          special: pov,
        };
    for (const id of Object.keys(this.pads) as TouchId[]) this.pads[id].hidden = !!hide[id];
    this.pads.boost.textContent = c.mode === 'ride' ? 'BOOST' : 'RUN';
    this.pads.action.classList.toggle('ready', c.act && !this.editing);
  }

  // True when a visible button lies over this spot, in page pixels
  public covers(x: number, y: number, half: number): boolean {
    if (!this.touch || !this.running) return false;
    const r = this.root.getBoundingClientRect();
    return (Object.keys(this.layout) as TouchId[]).some((id) => {
      if (this.pads[id].hidden) return false;
      const spot = this.spotOf(id);
      const size = (this.layout[id].s * Math.min(REACH.h, window.innerHeight)) / 2;
      return Math.abs(r.left + spot.x * r.width - x) < size + half && Math.abs(r.top + spot.y * r.height - y) < size + 7;
    });
  }

  private share(e: PointerEvent): { x: number; y: number } {
    const r = this.root.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  }

  // Browsers sometimes lose a pointerup; the touch list still knows which fingers are down
  private dropLifted(e: TouchEvent): void {
    const down = Array.from(e.touches, (t) => t.target as Node);
    for (const { el, drop } of this.held) if (!down.some((n) => el.contains(n))) drop();
  }

  private dropAll(): void {
    for (const { drop } of this.held) drop();
  }

  private wire(id: TouchId, el: HTMLElement): void {
    let finger: number | null = null; // Safari also hands out negative ids
    let grab = { x: 0, y: 0 };
    const steer = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      if (r.width < 1) return;
      const max = r.width * 0.36;
      let dx = e.clientX - r.left - r.width / 2;
      let dy = e.clientY - r.top - r.height / 2;
      const far = Math.hypot(dx, dy);
      if (far > max) {
        dx *= max / far;
        dy *= max / far;
      }
      this.nub.style.transform = `translate(${dx}px, ${dy}px)`;
      const dead = (v: number) => (Math.abs(v) < 0.2 ? 0 : v);
      this.input.setStick(dead(dx / max), dead(dy / max));
    };
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      drop();
      finger = e.pointerId;
      try {
        el.setPointerCapture(finger);
      } catch {
      }
      this.input.onAnyInteraction?.();
      if (this.editing) {
        this.select(id);
        const at = this.share(e);
        const spot = this.spotOf(id);
        grab = { x: at.x - spot.x, y: at.y - spot.y };
        return;
      }
      if (id === 'stick') steer(e);
      else if (id === 'pause') this.onPause?.();
      else if (id === 'zoom') this.input.tap('KeyZ');
      else {
        el.classList.add('down');
        this.input.setTouch(id, true);
      }
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId !== finger) return;
      if (this.editing) {
        const clamp = (v: number) => Math.max(0.04, Math.min(0.96, v));
        const at = this.share(e);
        this.moveTo(id, clamp(at.x - grab.x), clamp(at.y - grab.y));
        this.place();
      } else if (id === 'stick') steer(e);
    });
    const drop = () => {
      if (finger === null) return;
      finger = null;
      if (id === 'stick') {
        this.nub.style.transform = '';
        this.input.setStick(0, 0);
      } else {
        el.classList.remove('down');
        this.input.setTouch(id, false);
      }
    };
    this.held.push({ el, drop });
    const release = (e: PointerEvent) => {
      if (e.pointerId === finger) drop();
    };
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('lostpointercapture', release);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  public openEditor(): void {
    if (this.touch) this.editTouch();
    else this.editKeys();
  }

  private button(label: string, act: () => void): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    const born = performance.now();
    b.addEventListener('click', (e) => (performance.now() - born < 350 ? e.preventDefault() : act()));
    return b;
  }

  private select(id: TouchId): void {
    this.selected = id;
    for (const k of Object.keys(this.pads) as TouchId[]) this.pads[k].classList.toggle('picked', k === id);
  }

  private editTouch(): void {
    if (this.editing) return;
    this.editing = true;
    this.contextKey = '';
    const resize = (k: number) => {
      const spot = this.layout[this.selected];
      spot.s = Math.max(0.08, Math.min(0.55, spot.s * k));
      this.place();
    };
    const fade = (d: number) => {
      this.alpha = Math.max(0.25, Math.min(1, this.alpha + d));
      this.place();
    };
    this.toolbar = document.createElement('div');
    this.toolbar.className = 'touch-tools';
    const note = document.createElement('p');
    note.textContent = 'DRAG A BUTTON TO MOVE IT. TAP ONE, THEN CHANGE ITS SIZE.';
    this.toolbar.append(
      note,
      this.button('SIZE -', () => resize(0.9)),
      this.button('SIZE +', () => resize(1.1)),
      this.button('FADE -', () => fade(-0.1)),
      this.button('FADE +', () => fade(0.1)),
      this.button('LEFT/RIGHT HAND', () => {
        for (const id of Object.keys(this.layout) as TouchId[]) if (id !== 'pause' && id !== 'zoom') this.layout[id].x = 1 - this.layout[id].x;
        this.place();
      }),
      this.button('RESET', () => {
        this.layout = defaultLayout();
        this.alpha = 0.75;
        this.place();
      }),
      this.button('SAVE', () => this.closeTouchEditor())
    );
    this.root.parentElement?.append(this.toolbar);
    this.root.classList.add('edit');
    this.select('light');
  }

  private closeTouchEditor(): void {
    write(LAYOUT_STORE, { layout: this.layout, alpha: this.alpha });
    this.toolbar?.remove();
    this.toolbar = null;
    this.root.classList.remove('edit');
    for (const el of Object.values(this.pads)) el.classList.remove('picked');
    this.editing = false;
    this.contextKey = '';
    this.onEditorClosed?.();
  }

  private applyBindings(): void {
    const map = new Map<string, string>();
    for (const [, code] of KEY_ACTIONS) map.set(code, '');
    for (const [, code] of KEY_ACTIONS) map.set(this.bindings[code], code);
    this.input.setKeyMap(map);
  }

  private editKeys(): void {
    if (this.panel) return;
    this.editing = true;
    this.contextKey = '';
    let waiting = '';
    const panel = document.createElement('div');
    panel.className = 'key-panel';
    const title = document.createElement('h2');
    title.textContent = 'KEYBOARD CONTROLS';
    const hint = document.createElement('p');
    const grid = document.createElement('div');
    grid.className = 'key-grid';
    const draw = (message = 'Click an action, then press its new key. One-player mode only.') => {
      hint.textContent = message;
      grid.replaceChildren(
        ...KEY_ACTIONS.map(([label, code]) => {
          const b = this.button('', () => {
            waiting = code;
            draw(`Press the new key for ${label} (Esc cancels)`);
          });
          const name = document.createElement('span');
          name.textContent = label;
          const key = document.createElement('kbd');
          key.textContent = waiting === code ? '...' : keyLabel(this.bindings[code]);
          b.append(name, key);
          b.classList.toggle('picked', waiting === code);
          return b;
        })
      );
    };
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!waiting) {
        if (e.code === 'Escape') close();
        return;
      }
      if (e.code === 'Escape') {
        waiting = '';
        draw();
        return;
      }
      if (RESERVED.includes(e.code)) {
        draw(`${keyLabel(e.code)} is used by the menus. Pick another key.`);
        return;
      }
      const other = KEY_ACTIONS.find(([, c]) => this.bindings[c] === e.code)?.[1];
      if (other) this.bindings[other] = this.bindings[waiting];
      this.bindings[waiting] = e.code;
      waiting = '';
      draw();
    };
    const close = () => {
      window.removeEventListener('keydown', onKey, true);
      this.applyBindings();
      write(KEY_STORE, this.bindings);
      panel.remove();
      this.panel = null;
      this.editing = false;
      this.contextKey = '';
      this.onEditorClosed?.();
    };
    window.addEventListener('keydown', onKey, true);
    const row = document.createElement('div');
    row.className = 'key-row';
    row.append(
      this.button('RESET', () => {
        for (const [, code] of KEY_ACTIONS) this.bindings[code] = code;
        waiting = '';
        draw();
      }),
      this.button('SAVE', close)
    );
    panel.append(title, hint, grid, row);
    draw();
    this.panel = panel;
    this.root.parentElement?.append(panel);
  }

  public showFullScreenHelp(): void {
    if (this.panel) return;
    const panel = document.createElement('div');
    panel.className = 'key-panel';
    const title = document.createElement('h2');
    title.textContent = 'FULL SCREEN ON iPHONE';
    const steps = document.createElement('ol');
    for (const line of ['Tap the Share button in Safari (square with an arrow).', 'Choose "Add to Home Screen", then "Add".', `Open ${GAME_TITLE} from its new icon: no address bar, no tabs.`]) {
      const li = document.createElement('li');
      li.textContent = line;
      steps.append(li);
    }
    const ok = this.button('OK', () => {
      panel.remove();
      this.panel = null;
    });
    panel.append(title, steps, ok);
    this.panel = panel;
    this.root.parentElement?.append(panel);
  }

  public askName(current: string, done: (name: string) => void): void {
    if (this.panel) return;
    const panel = document.createElement('form');
    panel.className = 'key-panel name';
    const title = document.createElement('h2');
    title.textContent = 'PLAYER NAME';
    const field = document.createElement('input');
    field.maxLength = 12;
    field.value = current;
    field.autocapitalize = 'characters';
    field.enterKeyHint = 'done';
    field.addEventListener('keydown', (e) => e.stopPropagation());
    const ok = this.button('SAVE', () => undefined);
    ok.type = 'submit';
    panel.append(title, field, ok);
    panel.addEventListener('submit', (e) => {
      e.preventDefault();
      field.blur();
      window.scrollTo(0, 0);
      panel.remove();
      this.panel = null;
      done(field.value.replace(/[^a-zA-Z0-9 _'-]/g, '').trim().toUpperCase());
    });
    this.panel = panel;
    this.root.parentElement?.append(panel);
    field.focus();
  }
}
