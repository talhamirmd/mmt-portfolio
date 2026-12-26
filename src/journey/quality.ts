import type { Stage } from './stage';

/** Share of the particles that is drawn, then sharpness, from best to fastest. Not exactly a half: in some shapes, every second particle belongs to the other side. */
const STEPS = [
  { detail: 1, ratio: 2 },
  { detail: 0.72, ratio: 2 },
  { detail: 0.72, ratio: 1.5 },
  { detail: 0.48, ratio: 1.25 },
  { detail: 0.36, ratio: 1 },
];
/** How many frames are watched at a time, and how many pictures are timed after each change. */
const WATCHED = 50;
const TIMED = 7;

/**
 * Watches the frame rate and draws less when the device can not keep up.
 *
 * Browsers only show whole pictures, 60 times a second. So the time between two
 * of them jumps from 17 to 33 milliseconds and does not tell how close a device
 * is. When the page is too slow, this measures the drawing itself instead.
 */
export class Quality {
  private step = 0;
  private times: number[] = [];
  /** Frames to let pass first. The moment after a change is not typical. */
  private skip = 20;
  private timing = false;
  private started = 0;
  private changed = false;
  private done = false;

  constructor(
    private readonly stage: Stage,
    /** Milliseconds between two pictures that are still fine. */
    private readonly limit: number,
    /** Milliseconds for drawing one picture. The next step has to be at least this fast. */
    private readonly goal: number,
  ) {}

  /** Starts again, for example after the tab was in the background. */
  restart(): void {
    this.watch(false, 20);
  }

  private watch(timing: boolean, skip: number): void {
    this.timing = timing;
    this.skip = skip;
    this.times = [];
  }

  /** Call right before drawing. */
  before(): void {
    if (!this.timing) return;
    this.stage.engine.finish();
    this.started = performance.now();
  }

  /** Call right after drawing, with the time since the last picture. */
  after(milliseconds: number): void {
    if (this.done) return;
    if (this.timing) this.stage.engine.finish();
    if (this.skip-- > 0) return;
    this.times.push(this.timing ? performance.now() - this.started : milliseconds);
    if (this.times.length < (this.timing ? TIMED : WATCHED)) return;

    const sorted = this.times.sort((a, b) => a - b);
    if (!this.timing) {
      // Without the slowest tenth: a short pause can have many reasons.
      const usual = sorted.slice(0, WATCHED * 0.9);
      const average = usual.reduce((sum, time) => sum + time, 0) / usual.length;
      this.changed = false;
      this.watch(average > this.limit, average > this.limit ? 2 : 0);
      return;
    }

    const next = this.next();
    if (sorted[TIMED >> 1] > this.goal && next > 0) {
      this.changed = true;
      this.step = next;
      this.stage.setQuality(STEPS[next].detail, STEPS[next].ratio);
      this.watch(true, 4);
      return;
    }
    // Fast enough, or nothing is left to try. If it was fast all along, the screen itself is slow, for example to save power.
    this.done = !this.changed || next < 0;
    this.watch(false, 20);
  }

  /** The next step that makes a difference on this screen, or -1. Not every screen is sharp enough for all of them. */
  private next(): number {
    const sharpness = (step: number): number => Math.min(STEPS[step].ratio, window.devicePixelRatio || 1);
    return STEPS.findIndex(({ detail }, i) => i > this.step && (detail < STEPS[this.step].detail || sharpness(i) < sharpness(this.step)));
  }
}
