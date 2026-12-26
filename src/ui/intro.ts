import { intro } from '../content';
import { between, easeOut } from '../journey/maths';
import { scramble } from './scramble';

const $ = (id: string): HTMLElement => document.getElementById(id)!;

/** Step `i` turns to "ok" when the bar reaches this number. The last one is always at 100. */
const stepAt = (i: number): number => Math.round((104 * (i + 1)) / intro.steps.length) - 4;

/**
 * The Linux terminal at the start, about five seconds long. The bar shows real
 * progress: it follows a set pace, but never runs ahead of what is loaded.
 */
export class Intro {
  /** 0 to 1, how much of the 3D scene is ready. Set from outside. */
  loaded = 0;
  readonly window = document.querySelector<HTMLElement>('.intro-win')!;

  private readonly typed = $('intro-typed');
  private readonly cursor = $('intro-cursor');
  private readonly steps = [...$('intro-steps').children] as HTMLElement[];
  private readonly progress = $('intro-progress');
  private readonly bar = $('intro-fill');
  private readonly percent = $('intro-percent');
  private readonly welcome = $('intro-welcome');

  private clock = 0;
  private shown = 0;
  private fullAt = 0;
  private letters = 0;

  update(dt: number): boolean {
    this.clock += dt;
    const t = this.clock;

    const letters = Math.floor(between(t, 0.35, 1.05) * intro.command.length);
    if (letters !== this.letters) {
      this.letters = letters;
      this.typed.textContent = intro.command.slice(0, letters);
    }
    this.cursor.style.visibility = t > 1.15 || (t < 0.35 && t % 0.5 > 0.3) ? 'hidden' : 'visible';
    if (t < 1.2) return false;

    const pace = t < 2.3 ? 0.62 * easeOut(between(t, 1.2, 2.3)) : 0.62 + 0.38 * between(t, 2.3, 3.5);
    const goal = Math.min(pace, this.loaded);
    this.shown = Math.max(this.shown, Math.min(goal, this.shown + dt * 1.4));
    const percent = Math.round(this.shown * 100);
    this.progress.classList.add('shown');
    this.bar.style.transform = `scaleX(${this.shown.toFixed(4)})`;
    this.percent.textContent = `${percent}%`;
    this.steps.forEach((step, i) => {
      if (i === 0 || percent >= stepAt(i - 1)) step.classList.add('shown');
      if (percent >= stepAt(i) && !step.classList.contains('ok')) {
        step.classList.add('ok');
        step.querySelector('b')!.textContent = 'ok';
      }
    });
    if (percent < 100) return false;

    if (!this.fullAt) {
      this.fullAt = t;
      this.bar.parentElement!.classList.add('full');
      scramble(this.welcome, intro.welcome, 0.9, 0.15);
    }
    return t - this.fullAt > 1.75;
  }
}
