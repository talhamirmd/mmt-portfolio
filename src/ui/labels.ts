import { about, earth, skills } from '../content';
import type { Mark } from '../journey/choreography';
import { between, clamp } from '../journey/maths';
import type { Journey } from '../journey/journey';
import type { Stage } from '../journey/stage';
import { scramble } from './scramble';

const make = (className: string, parent: HTMLElement, text = ''): HTMLElement => {
  const element = document.createElement('div');
  element.className = className;
  element.textContent = text;
  parent.append(element);
  return element;
};

/** Moves an element, and hides it completely when it can not be seen. */
export const put = (element: HTMLElement, x: number, y: number, alpha: number, extra = ''): void => {
  const visible = alpha > 0.01;
  element.style.display = visible ? '' : 'none';
  if (!visible) return;
  element.style.opacity = alpha.toFixed(3);
  element.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) ${extra}`;
};

/** A green light on the globe, with a line to the name of the city. */
class Pin {
  private readonly parts: HTMLElement[];
  private readonly glow: HTMLElement;
  private readonly pulse: HTMLElement;
  private readonly line: HTMLElement;
  private readonly dot: HTMLElement;
  private readonly tag: HTMLElement;
  private size = { width: 0, height: 0 };
  /** Where the progress line begins, in css pixels from the left. */
  private limit = 0;

  constructor(
    parent: HTMLElement,
    { city, note }: { city: string; note: string },
    /** The way from the light to the end of the line, in design pixels. */
    private readonly offset: [number, number],
  ) {
    this.glow = make('mark pin-glow', parent);
    this.line = make('mark pin-line', parent);
    this.dot = make('mark pin-dot', parent);
    this.pulse = make('mark pin-pulse', parent);
    this.tag = make('mark win tag', parent, city);
    const small = document.createElement('small');
    small.textContent = note;
    this.tag.append(small);
    this.parts = [this.glow, this.line, this.dot, this.pulse, this.tag];
    this.hide();
  }

  measure(limit: number): void {
    this.tag.style.display = '';
    this.size = { width: this.tag.offsetWidth, height: this.tag.offsetHeight };
    this.limit = limit;
  }

  hide(): void {
    for (const part of this.parts) part.style.display = 'none';
  }

  show(mark: Mark | null, stage: Stage, time: number): void {
    if (!mark) return this.hide();
    const { layout, engine } = stage;
    const { unit } = engine.view;
    const { x, y, alpha, reach } = mark;
    const { width: w, height: h } = this.size;
    const [dx, dy] = this.offset.map((d) => d * unit * reach * (layout.tall ? 0.72 : 1));
    // The name stays in the window and clear of the progress line. Without room next to the light, it slides above or below it.
    const left = clamp(dx < 0 ? x + dx - w : x + dx, 48 * unit, this.limit - 8 * unit - w);
    // The line ends at the nearest edge of the name: a little inside its side, or right at its top or bottom.
    const end = clamp(x, left, left + w);
    const inset = 30 * unit * Math.min(1, Math.abs((end - x) / dx));
    const top = Math.max(layout.headerHeight, y + dy + (dy < 0 ? inset - h : -inset));
    const beat = (time * 1.2) % 1;
    put(this.glow, x, y, alpha, `scale(${(unit * (58 + 7 * Math.sin(time * 4))) / 65})`);
    put(this.dot, x, y, alpha, `scale(${Math.max(0.6, unit)})`);
    put(this.pulse, x, y, alpha * (1 - beat), `scale(${(Math.max(0.6, unit) * (13 + 7 * beat)) / 20})`);
    put(this.line, x, y, alpha, `rotate(${Math.atan2(dy, end - x)}rad) scaleX(${Math.hypot(end - x, dy)})`);
    put(this.tag, left, top, alpha);
  }
}

/** Names that move with the 3D objects. All of them are also in the normal text of the page. */
export class Labels {
  private readonly pins: Record<'bengaluru' | 'riyadh', Pin>;
  private readonly scan: HTMLElement;
  private readonly orbit: { element: HTMLElement; width: number; height: number }[];
  private readonly parent = document.getElementById('marks')!;
  private readonly rail = document.getElementById('rail')!;
  /** The width of the page. The scene is wider: it goes on behind the scroll bar. */
  private width = 0;
  private unlocked = false;

  constructor(
    private readonly stage: Stage,
    private readonly journey: Journey,
    private readonly still: boolean,
  ) {
    const { parent } = this;
    this.pins = {
      // Riyadh is up and to the left of Bengaluru. With their names on the outer sides, neither covers the other.
      bengaluru: new Pin(parent, earth.from, [150, 130]),
      riyadh: new Pin(parent, earth.to, [-150, -130]),
    };
    this.scan = make('mark scan-label', parent, about.scanning);
    this.orbit = skills.groups.map((g) => ({ element: make('mark win tag', parent, g.name.toUpperCase()), width: 0, height: 0 }));
    this.measure();
  }

  measure(): void {
    this.width = this.parent.clientWidth;
    const { left } = this.rail.getBoundingClientRect();
    for (const pin of Object.values(this.pins)) pin.measure(left);
    for (const label of this.orbit) {
      label.element.style.display = '';
      label.width = label.element.offsetWidth;
      label.height = label.element.offsetHeight;
    }
  }

  update(): void {
    const { stage, journey } = this;
    const marks = stage.choreography.marks;
    const time = this.still ? 0.4 : stage.live.time;
    this.pins.bengaluru.show(marks.bengaluru, stage, time);
    this.pins.riyadh.show(marks.riyadh, stage, time);

    const face = marks.face;
    put(this.scan, face?.x ?? 0, face?.y ?? 0, face ? face.alpha * (1 - stage.live.denied) * (journey.quiet ? 0 : 1) : 0, 'translateY(-50%)');
    const unlocked = this.still || stage.live.scan > 2.2;
    if (unlocked !== this.unlocked) {
      this.unlocked = unlocked;
      this.scan.classList.toggle('g', unlocked);
      if (unlocked && !this.still) scramble(this.scan, about.unlocked, 0.5);
      else this.scan.textContent = unlocked ? about.unlocked : about.scanning;
    }

    const s = journey.leap ? -9 : journey.s;
    const near = (journey.quiet ? 0 : 1) * (s <= 5 ? between(s, 4.76, 4.94) : 1 - between(s, 5, 5.13));
    this.orbit.forEach((label, i) => {
      const at = marks.skills?.[i];
      if (!at) return put(label.element, 0, 0, 0);
      // Dimmer behind the planet, but never below the contrast that small text needs.
      const front = clamp(0.5 + at.depth * 2.2);
      const x = clamp(at.x - label.width / 2, 8, this.width - label.width - 8);
      put(label.element, x, at.y - label.height / 2, near * (0.52 + 0.48 * front), `scale(${(0.92 + 0.1 * at.depth).toFixed(3)})`);
    });
  }
}
