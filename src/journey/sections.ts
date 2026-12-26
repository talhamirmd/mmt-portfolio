import { between, clamp, easeOut, mix } from './maths';
import { LAST_STOP, type Journey } from './journey';
import type { Stage } from './stage';
import { scrambleHeading } from '../ui/scramble';

interface Section {
  stop: number;
  /** The fixed area that fills the window, and the text block inside it. */
  area: HTMLElement;
  block: HTMLElement;
  /** The part of the block that lies directly on the scene. Cards have their own background. */
  words: HTMLElement;
  headings: HTMLElement[];
  /** Resting place of the words, and how much of the block does not fit in the window. */
  box: { left: number; top: number; right: number; bottom: number };
  start: number;
  overflow: number;
  shown: number;
  shift: number;
}

const set = (element: HTMLElement, name: string, value: string): void => element.style.setProperty(name, value);

/** Shows the right text for each place on the journey, and keeps the menu and the progress line up to date. */
export class Sections {
  private readonly sections: Section[];
  private readonly closing: Section;
  private readonly jobs = [...document.querySelectorAll<HTMLElement>('.job')];
  private readonly links = [...document.querySelectorAll<HTMLAnchorElement>('[data-nav]')];
  private readonly dots = [...document.querySelectorAll<HTMLAnchorElement>('[data-rail]')];
  private readonly menu = document.querySelector<HTMLElement>('.top')!;
  private readonly rail = document.getElementById('rail')!;
  private readonly fill = document.getElementById('rail-fill')!;
  private readonly ring = document.getElementById('rail-ring')!;
  private railHeight = 480;
  private job = -1;
  private current = '';
  private chrome = -1;
  private line = -1;

  constructor(
    private readonly journey: Journey,
    private readonly stage: Stage,
    private readonly reduced: boolean,
  ) {
    const section = (area: HTMLElement, stop: number): Section => {
      const block = area.querySelector<HTMLElement>('.col, .win')!;
      return {
        stop,
        area,
        block,
        words: block.querySelector<HTMLElement>('.map-title') ?? block,
        headings: [...area.querySelectorAll<HTMLElement>('[data-scramble]')],
        box: { left: 0, top: 0, right: 0, bottom: 0 },
        start: 0,
        overflow: 0,
        shown: -1,
        shift: NaN,
      };
    };
    this.sections = [...document.querySelectorAll<HTMLElement>('[data-stop]')].map((area) => section(area, Number(area.dataset.stop)));
    this.closing = section(document.getElementById('closing')!, 1);
    this.measure();
  }

  /** Finds the stop for the id in an address such as #contact. */
  static stopOf(id: string): number | null {
    const element = id ? document.getElementById(id) : null;
    const area = element?.closest<HTMLElement>('[data-stop]') ?? element?.querySelector<HTMLElement>('[data-stop]');
    return area ? Number(area.dataset.stop) : null;
  }

  /** Reads where every text block sits. Needed at the start and whenever the window changes. */
  measure(): void {
    for (const s of [...this.sections, this.closing]) {
      s.block.style.transform = 'none';
      s.shift = NaN;
    }
    for (const s of [...this.sections, this.closing]) {
      const style = getComputedStyle(s.area);
      const top = parseFloat(style.paddingTop);
      const room = s.area.clientHeight - top - parseFloat(style.paddingBottom);
      const { top: y, height: size } = s.block.getBoundingClientRect();
      s.box = s.words.getBoundingClientRect();
      s.overflow = Math.max(0, size - room);
      s.start = s.overflow > 0 ? top - y : 0;
      s.area.classList.toggle('long', s.overflow > 0);
      if (s !== this.closing) this.journey.long[s.stop] = s.overflow > 0;
    }
    this.stage.textTops = this.sections.map((s) => s.box.top + s.start);
    this.railHeight = this.rail.offsetHeight;
    this.line = this.chrome = -1;
  }

  /** Hands the text over to the plain page, which shows all of it. */
  release(): void {
    for (const s of [...this.sections, this.closing]) {
      s.area.style.opacity = s.block.style.transform = '';
      s.area.classList.remove('on', 'long');
      s.shown = -1;
      s.shift = NaN;
    }
  }

  /** How visible the text of a stop is right now, and how far it is from its resting place, in css pixels. */
  textOf(stop: number): { alpha: number; shift: number } {
    const { shown, shift } = this.sections[stop];
    return { alpha: Math.max(0, shown), shift: shift || 0 };
  }

  /** How far a long text has moved, from 0 at its top to 1 at its end. The first and the last bit of scrolling move nothing. */
  private moved(stop: number): number {
    return clamp((this.journey.holdOf(stop) - 0.12) / 0.76);
  }

  /** The place within a stop where this part of its text is in view. Undefined when nothing has to move for that. */
  placeOf(stop: number, part: Element): number | undefined {
    const { block, overflow } = this.sections[stop];
    if (!overflow) return undefined;
    const text = block.getBoundingClientRect();
    const { top, height } = part.getBoundingClientRect();
    const room = text.height - overflow;
    const from = top - text.top;
    // On arrival, long text starts at its top.
    const above = stop === this.journey.heading ? overflow * this.moved(stop) : 0;
    if (from >= above && from + height <= above + room) return undefined;
    return 0.12 + 0.76 * clamp((from + height / 2 - room / 2) / overflow);
  }

  /** How visible the text of a stop should be, and how far it should move, in design pixels. */
  private visibility(stop: number): [alpha: number, shift: number] {
    const { leap, s } = this.journey;
    if (leap && leap.k > 0) {
      if (stop === leap.from) return [1 - between(leap.k, 0, 0.14), -60 * between(leap.k, 0, 0.14)];
      const a = stop === leap.to ? easeOut(between(leap.k, 0.72, 1)) : 0;
      return [a, 40 * (1 - a)];
    }
    if (leap && stop !== leap.from) return [0, 0];
    // The same distance before and after the stop, so the text is there equally soon on the way back.
    const x = s - stop;
    const a = easeOut(between(Math.abs(x), 0.24, 0.06));
    return [a, x > 0 ? -200 * x : 40 * (1 - a)];
  }

  private show(section: Section, alpha: number, shift: number): void {
    if (alpha > 0) {
      const moved = section === this.closing ? 0 : this.moved(section.stop);
      const y = (this.reduced ? 0 : shift * this.stage.engine.view.unit) + section.start - section.overflow * moved;
      if (y !== section.shift) {
        section.shift = y;
        section.block.style.transform = y ? `translate3d(0, ${y.toFixed(2)}px, 0)` : 'none';
      }
    }
    if (alpha === section.shown) return;
    const was = section.shown;
    section.shown = alpha;
    section.area.style.opacity = String(alpha);
    section.area.classList.toggle('on', alpha > 0.5);
    if (was <= 0 && alpha > 0 && !this.reduced) {
      section.headings.forEach(scrambleHeading);
      section.headings = [];
    }
  }

  update(): void {
    const { journey, stage } = this;
    let front: Section | null = null;
    let [frontAlpha, frontShift] = [0, 0];
    for (const section of [...this.sections, this.closing]) {
      const closing = section === this.closing;
      let [alpha, shift] = this.visibility(section.stop);
      if (journey.quiet && section.stop !== LAST_STOP) alpha *= closing ? between(journey.s, 1.25, 1.02) : 0;
      else if (section.stop === 1 && closing !== journey.closing) alpha = 0;
      this.show(section, alpha, shift);
      if (alpha > frontAlpha) [front, frontAlpha, frontShift] = [section, alpha, section.shift];
    }

    // The scene steps back behind the words. The terminal has its own panel.
    if (front && !front.block.classList.contains('win')) {
      const { left, top, right, bottom } = front.box;
      const soft = Math.max(28, 70 * stage.engine.view.unit);
      stage.engine.setTextBox([left - soft * 0.2, top + frontShift, right - (right - left) * (stage.layout.tall ? 0 : 0.14), bottom + frontShift], 0.8 * frontAlpha, soft);
    } else stage.engine.setTextBox([0, 0, 0, 0], 0, 1);

    this.updateJobs();
    this.updateLinks();
    this.updateRail();
  }

  private updateJobs(): void {
    if (Math.abs(this.journey.s - 4) > 0.3) return;
    const job = Math.min(this.jobs.length - 1, Math.floor(this.journey.holdOf(4) * this.jobs.length));
    if (job === this.job) return;
    this.job = job;
    this.jobs.forEach((element, i) => element.classList.toggle('now', i === job));
  }

  private updateLinks(): void {
    const area = this.sections[clamp(this.journey.heading, 0, this.sections.length - 1)].area;
    const id = area.closest('.projects') ? 'projects' : area.id;
    if (id === this.current) return;
    this.current = id;
    for (const link of [...this.links, ...this.dots]) {
      if ((link.dataset.nav ?? link.dataset.rail) === id) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    }
  }

  private updateRail(): void {
    const chrome = between(this.journey.s, -0.35, -0.05);
    if (chrome !== this.chrome) {
      this.chrome = chrome;
      set(document.documentElement, '--chrome', chrome.toFixed(3));
      this.stage.engine.setMenu(this.menu.offsetTop + this.menu.offsetHeight, 0.8 * chrome);
    }
    // The pages with the projects share one dot, with a little movement for each of them.
    const s = this.journey.progress;
    const at = s <= 6 ? s : s <= 10 ? 6 + ((s - 6) / 4) * 0.6 : s <= 11 ? mix(6.6, 7, s - 10) : s - 4;
    if (Math.abs(at - this.line) < 0.0005) return;
    this.line = at;
    set(this.fill, '--fill', (at / 8).toFixed(4));
    set(this.ring, '--at', ((at / 8) * this.railHeight).toFixed(2));
    this.dots.forEach((dot, i) => dot.classList.toggle('past', at >= i - 0.03));
  }
}
