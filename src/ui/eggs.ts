import { eggs } from '../content';
import type { ShootingStars } from '../engine/shooting';
import { between, ease, easeOut } from '../journey/maths';
import type { Journey } from '../journey/journey';
import type { Stage } from '../journey/stage';
import { put } from './labels';
import { scramble } from './scramble';

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, parent: HTMLElement, text = ''): HTMLElementTagNameMap[K] => {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  parent.append(element);
  return element;
};

const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
const KEYCAPS = ['↑', '↑', '↓', '↓', '←', '→', '←', '→', 'B', 'A'];
const RAIN_SECONDS = 5;
const NEVER = -99;

/** The hidden extras: shooting star, face, satellite and secret code. */
export class Eggs {
  private clock = 0;

  private readonly face: HTMLButtonElement;
  private readonly wink: HTMLElement;
  private readonly denied: HTMLElement;
  private pokes = 0;
  private winkAt = NEVER;
  private deniedAt = NEVER;

  private readonly satellite: HTMLButtonElement;
  private readonly rings: HTMLElement[];
  private readonly pingNote: HTMLElement;
  private readonly pingReply: HTMLElement;
  private pingAt = NEVER;

  private readonly flag: HTMLElement;
  private readonly flagText: HTMLElement;
  private flagAt = NEVER;

  private readonly keys: HTMLElement;
  private readonly secret: HTMLElement;
  private typed = 0;
  private typedAt = NEVER;
  private rainAt = NEVER;

  private readonly live: HTMLElement;

  constructor(
    private readonly stage: Stage,
    private readonly journey: Journey,
    private readonly stars: ShootingStars,
    private readonly reduced: boolean,
  ) {
    const marks = document.getElementById('marks')!;
    const { body } = document;

    // Inside their sections, so that the Tab key reaches them in the right order.
    this.face = make('button', 'poke', document.getElementById('about')!);
    this.face.type = 'button';
    this.face.setAttribute('aria-label', 'Poke the face');
    this.face.addEventListener('click', () => this.poke());
    this.wink = make('div', 'mark win tag', marks, eggs.face.wink);
    make('small', '', this.wink, eggs.face.note);
    this.denied = make('div', 'mark win denied', marks, eggs.face.denied);

    this.satellite = make('button', 'poke', document.getElementById('experience')!);
    this.satellite.type = 'button';
    this.satellite.setAttribute('aria-label', 'Ping the satellite');
    this.satellite.addEventListener('click', () => this.ping());
    this.rings = [0, 1, 2].map(() => make('div', 'mark ping-ring', marks));
    this.pingNote = make('div', 'mark win tag ping-note', marks, eggs.satellite.command);
    this.pingReply = make('div', 'g', this.pingNote);

    this.flag = make('div', 'win egg-flag', body);
    this.flag.hidden = true;
    make('p', '', this.flag, eggs.star.title);
    this.flagText = make('b', '', this.flag, eggs.star.flag);

    this.keys = make('div', 'keys', body);
    this.keys.setAttribute('aria-hidden', 'true');
    this.keys.hidden = true;
    for (const cap of KEYCAPS) make('i', '', this.keys, cap);
    this.secret = make('p', 'secret', body);
    this.secret.hidden = true;
    for (const part of eggs.konami) make('span', 'ln', this.secret, part);

    // Screen readers hear the results here, because the effects themselves are only visual.
    this.live = make('p', 'sr-only', body);
    this.live.setAttribute('role', 'status');

    addEventListener('keydown', (event) => this.onKey(event));
    addEventListener('pointerdown', (event) => this.onPointer(event));
    addEventListener('pointermove', (event) => {
      if (event.pointerType === 'mouse') document.documentElement.classList.toggle('star-near', stars.isAt(event.clientX, event.clientY, stage, 36));
    }, { passive: true });
  }

  /* ---------- shooting star ---------- */

  private onPointer(event: PointerEvent): void {
    if ((event.target as Element).closest('a, button, input, .term, .poke')) return;
    if (!this.stars.isAt(event.clientX, event.clientY, this.stage, event.pointerType === 'mouse' ? 38 : 56)) return;
    event.preventDefault();
    this.catchStar();
  }

  private catchStar(): void {
    this.flag.hidden = false;
    this.flag.style.opacity = '0';
    const { left, top, width, height } = this.flagText.getBoundingClientRect();
    this.stars.catch(this.stage, { left, top, width: Math.min(width, height * 8), height });
    this.flagAt = this.clock;
    this.flagText.textContent = '';
    scramble(this.flagText, eggs.star.flag, 0.6, 1.05);
    this.say(`${eggs.star.title}: ${eggs.star.flag}`);
  }

  /* ---------- face ---------- */

  private poke(): void {
    if (this.clock - this.deniedAt < 2.4) return;
    this.pokes++;
    if (this.pokes % 3 === 0) {
      this.deniedAt = this.clock;
      this.winkAt = NEVER;
      this.say(eggs.face.denied);
    } else {
      this.winkAt = this.clock;
      this.say(`${eggs.face.wink} ${eggs.face.note}`);
    }
  }

  /* ---------- satellite ---------- */

  private ping(): void {
    this.pingAt = this.clock;
    this.pingReply.textContent = this.reduced ? eggs.satellite.reply : '';
    if (!this.reduced) scramble(this.pingReply, eggs.satellite.reply, 0.6, 0.55);
    this.say(eggs.satellite.reply);
  }

  /* ---------- secret code ---------- */

  private onKey(event: KeyboardEvent): void {
    if (!document.documentElement.classList.contains('gl') || event.ctrlKey || event.metaKey || event.altKey) return;
    if ((event.target as Element).closest?.('input, textarea, [contenteditable]')) return;
    // Without a mouse: the Enter key catches a star while it crosses the screen.
    if (event.key === 'Enter' && !(event.target as Element).closest?.('a, button') && this.stars.isVisible(this.stage)) return this.catchStar();
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (key === KONAMI[this.typed]) this.typed++;
    else if (!(this.typed === 2 && key === 'ArrowUp')) this.typed = key === KONAMI[0] ? 1 : 0;
    this.typedAt = this.clock;
    this.showKeys();
    if (this.typed < KONAMI.length) return;
    this.rainAt = this.clock;
    this.say(eggs.konami.join(' '));
    setTimeout(() => {
      this.typed = 0;
      this.showKeys();
      this.secret.hidden = false;
      if (!this.reduced) {
        let delay = 0;
        this.secret.querySelectorAll<HTMLElement>('.ln').forEach((part, i) => {
          scramble(part, eggs.konami[i], 0.5, delay);
          delay += 0.3;
        });
      }
    }, 450);
  }

  /** The row of keys only shows up when somebody clearly knows what they are doing. The text makes room for it. */
  private showKeys(): void {
    const on = this.typed >= 5;
    this.keys.hidden = !on;
    document.documentElement.classList.toggle('typing-code', on);
    [...this.keys.children].forEach((cap, i) => cap.classList.toggle('hit', i < this.typed));
  }

  private say(text: string): void {
    this.live.textContent = '';
    setTimeout(() => (this.live.textContent = text), 60);
  }

  /** Runs once per frame. */
  update(dt: number): void {
    this.clock += dt;
    const { stage, journey } = this;
    const { live, layout, choreography } = stage;
    const { unit, width, height } = stage.engine.view;
    const t = this.clock;
    const s = journey.leap ? -9 : journey.s;

    // Face
    const at = layout.spot(2);
    const [fx, fy] = layout.toWindow(at.x, at.y);
    this.place(this.face, Math.abs(s - 2) < 0.06, fx, fy, 520 * at.k * unit, 690 * at.k * unit);
    const w = t - this.winkAt;
    live.wink = ease(w, 0, 0.15) * (1 - ease(w, 0.75, 0.95));
    const tagX = Math.max(12, fx - 380 * at.k * unit);
    put(this.wink, tagX, fy - 245 * at.k * unit, between(w, 0, 0.2) * (1 - between(w, 1.5, 1.8)) * (1 - between(Math.abs(s - 2), 0.02, 0.12)));
    const d = t - this.deniedAt;
    live.denied = between(d, 0, 0.12) * (1 - between(d, 2, 2.3));
    put(this.denied, fx, fy, live.denied * (1 - between(Math.abs(s - 2), 0.02, 0.12)), 'translate(-50%, -50%)');

    // Satellite
    const dish = choreography.marks.satellite;
    const size = 440 * layout.spot(4).k * unit;
    this.place(this.satellite, dish !== null && Math.abs(s - 4) < 0.06, dish?.x ?? 0, dish?.y ?? 0, size, size);
    const p = t - this.pingAt;
    this.rings.forEach((ring, i) => {
      const k = this.reduced ? (p < 3 ? 0.35 + i * 0.2 : 1) : between(p, i * 0.35, 1.55 + i * 0.35);
      const radius = (40 + 330 * easeOut(k)) * layout.spot(4).k * unit;
      put(ring, dish?.x ?? 0, dish?.y ?? 0, dish && k > 0 && k < 1 ? (1 - k) * 0.9 : 0, `scale(${(radius / 100).toFixed(3)})`);
    });
    const note = dish ? between(p, 0.25, 0.4) * (1 - between(p, 3, 3.4)) : 0;
    if (dish && note > 0.01) {
      const x = Math.min(width - this.pingNote.offsetWidth - 16, Math.max(16, dish.x - 140 * unit));
      put(this.pingNote, x, Math.min(height - 80, dish.y + 235 * layout.spot(4).k * unit), note);
    } else put(this.pingNote, 0, 0, 0);

    // Caught star
    const f = t - this.flagAt;
    if (!this.flag.hidden) {
      const alpha = between(f, this.reduced ? 0 : 1.05, 1.35) * (1 - between(f, 9.5, 10));
      this.flag.style.opacity = alpha.toFixed(3);
      if (f > 10) this.flag.hidden = true;
    }

    // Matrix rain
    if (this.typed > 0 && t - this.typedAt > 2.5) {
      this.typed = 0;
      this.showKeys();
    }
    const r = t - this.rainAt;
    const end = 0.45 + RAIN_SECONDS;
    live.rain = this.reduced ? 0 : ease(r, 0.35, 1.05) * (1 - ease(r, end, end + 0.9));
    document.documentElement.classList.toggle('raining', r > 0.45 && r < end + 0.35);
    if (!this.secret.hidden) {
      this.secret.style.opacity = (1 - between(r, end - 0.2, end + 0.3)).toFixed(3);
      if (r > end + 0.3) this.secret.hidden = true;
    }
  }

  private place(button: HTMLButtonElement, on: boolean, x: number, y: number, width: number, height: number): void {
    if (button.classList.contains('on') !== on) button.classList.toggle('on', on);
    if (!on) return;
    button.style.width = `${width.toFixed(0)}px`;
    button.style.height = `${height.toFixed(0)}px`;
    button.style.transform = `translate(${(x - width / 2).toFixed(1)}px, ${(y - height / 2).toFixed(1)}px)`;
  }
}
