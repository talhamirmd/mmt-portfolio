import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis, { type VirtualScrollData } from 'lenis';
import { clamp, mix, smooth, spring } from './maths';

gsap.registerPlugin(ScrollTrigger);

/**
 * How far the visitor scrolls while a stop holds still, and on the way to the
 * next one, in window heights. The height of the page in main.css is the sum
 * of both lists plus one.
 */
const HOLD = [0.2, 0.35, 0.5, 0.35, 0.7, 0.5, 0.5, 0.35, 0.35, 0.35, 0.35, 0.5, 0.2];
const MOVE = [0.9, 1, 1.05, 0.85, 0.85, 0.85, 0.75, 0.6, 0.6, 0.6, 0.85, 1];
export const LAST_STOP = HOLD.length - 1;
/** Scrolling within this stop steps through the jobs. */
const EXPERIENCE = 4;

/** How strongly the scene is pulled along while the visitor scrolls, and while it finishes a flight by itself. */
const FOLLOW = 5.2;
const GLIDE = 3.1;
/** Stops per second. However hard somebody scrolls, the flight stays a flight. */
const TOP_SPEED = 2.2;
/** A flight finishes by itself once scrolling has been slower than this, in stops per second, for this many seconds. */
const SLOW = 0.25;
const CALM = 0.12;
/** Further than this and the scene goes straight there instead of passing everything in between. */
const FAR = 3.4;
/** Seconds for the direct way between two distant stops. */
const LEAP = 1.6;
/**
 * A swipe on a touchpad runs on for a while after the fingers have left it, and nobody turns a wheel by exactly the
 * right amount. Once such a movement has sent the page to a stop, the rest of it does not count for this many seconds.
 * Otherwise it would go on from there and skip the stop.
 */
const SPENT = 1.2;
/** Wheel events that are further apart than this, in milliseconds, are separate movements. */
const PAUSE = 250;

export interface Leap {
  from: number;
  to: number;
  /** 0 to 1. Below zero while the scene still settles at the stop it leaves from. */
  k: number;
}

/**
 * Turns scrolling into a place on the journey.
 *
 * The scroll bar only sets the goal. The scene hangs on that goal like a weight
 * on a soft spring: it keeps its momentum, so it never jumps, jerks or stops
 * halfway, however uneven the scrolling is.
 */
export class Journey {
  /** Where the visitor is: 0 galaxy ... 12 black hole. -1 is the terminal intro. */
  s = 0;
  leap: Leap | null = null;
  /** "Back to Earth" flies past everything without showing any text. */
  quiet = false;
  /** The closing screen is up instead of the normal text of Earth. */
  closing = false;
  /** Stops with more text than the window can show. Scrolling moves that text, so a visit starts at its top. */
  readonly long: boolean[] = [];

  /** Stops per second. */
  private speed = 0;
  /** Where the spring is attached. It follows the goal, and moves softly when the goal jumps. */
  private aim = 0;
  private pull = FOLLOW;
  /** On the way to a stop without any more scrolling. */
  private gliding = false;
  /** The visitor holds the scroll bar. */
  private held = false;
  /** The last event of the wheel or touchpad: strength and direction, time, and whether it began a new movement. */
  private stroke = { delta: 0, time: 0, first: false };
  /** Seconds for which the rest of that movement does not count. */
  private spent = 0;

  private readonly goal: Record<string, number> = { s: 0 };
  private readonly lenis: Lenis;
  private readonly timeline: gsap.core.Timeline;
  private flight: { from: number; time: number; duration: number } | null = null;
  private leapTime = 0;
  /** Seconds since the visitor last scrolled at a real pace. */
  private calm = 0;
  private lastGoal = 0;
  private direction = 0;
  /** Share of the page that is scrolled, and the height of the page that it belongs to. */
  private scrolled = 0;
  private height = 0;

  constructor(private readonly reduced: boolean) {
    // The spring makes the scene smooth. This only takes the edges off the steps of a mouse wheel, so it can be quick.
    this.lenis = new Lenis({ autoRaf: false, lerp: 0.3, allowNestedScroll: true, virtualScroll: (data) => this.counts(data) });
    this.lenis.on('scroll', () => ScrollTrigger.update());
    ScrollTrigger.config({ ignoreMobileResize: true });

    // The body fills the whole page, so only the scroll bar belongs to the root element.
    addEventListener('pointerdown', ({ target }) => {
      this.held = target === document.documentElement;
    });
    for (const type of ['pointerup', 'pointercancel', 'blur']) {
      addEventListener(type, () => {
        this.held = false;
      });
    }
    // Not every browser reports the end of dragging the scroll bar.
    addEventListener('pointermove', ({ buttons }) => {
      if (!buttons) this.held = false;
    }, { passive: true });

    const goal = this.goal;
    this.timeline = gsap.timeline({ defaults: { ease: 'none', immediateRender: false }, scrollTrigger: { start: 0, end: 'max', scrub: true } });
    HOLD.forEach((length, i) => {
      goal[`hold${i}`] = 0;
      this.timeline.addLabel(`stop${i}`).fromTo(goal, { [`hold${i}`]: 0 }, { [`hold${i}`]: 1, duration: length });
      if (i < LAST_STOP) this.timeline.fromTo(goal, { s: i }, { s: i + 1, duration: MOVE[i], ease: 'sine.inOut' });
    });
    ScrollTrigger.refresh();
    ScrollTrigger.update();
    this.rest(Math.round(goal.s));
    this.lastGoal = goal.s;
    this.height = document.body.offsetHeight;
    this.remember();
  }

  /** The place the scroll bar points to. */
  get target(): number {
    return this.goal.s;
  }

  /** How far the visitor has scrolled within stop `i`, from 0 to 1. */
  holdOf(i: number): number {
    return this.goal[`hold${i}`];
  }

  /** The place to show on the progress line. */
  get progress(): number {
    return this.leap && this.leap.k > 0 ? mix(this.leap.from, this.leap.to, smooth(this.leap.k)) : Math.max(0, this.s);
  }

  /** The stop that the visitor is at, or is on the way to. */
  get heading(): number {
    return this.leap ? this.leap.to : Math.round(this.flight || this.gliding ? this.target : this.s);
  }

  private positionOf(stop: number, within?: number): number {
    const { scrollTrigger: trigger, labels } = this.timeline;
    // In the middle of the stop, so that a small nudge does not leave it at once. Long text starts at its top.
    const usual = stop === 0 ? 0 : stop === EXPERIENCE || this.long[stop] ? 0.05 : stop === LAST_STOP ? 1 : 0.5;
    const time = labels[`stop${stop}`] + HOLD[stop] * (within ?? usual);
    return trigger ? trigger.start + (time / this.timeline.duration()) * (trigger.end - trigger.start) : 0;
  }

  private moveScrollBar(stop: number, within?: number): void {
    this.lenis.scrollTo(this.positionOf(stop, within), { immediate: true, force: true });
    ScrollTrigger.update();
    this.remember();
    this.lastGoal = this.goal.s;
    this.calm = 0;
    this.direction = 0;
    this.spent = SPENT;
  }

  /**
   * False for the rest of a movement that has already sent the page to a stop. Another swipe or turn of the wheel
   * counts, and so does the other direction. A single step of the wheel is not enough, unless there is no flight to
   * wait for.
   */
  private counts({ deltaY, event }: VirtualScrollData): boolean {
    if (event.type !== 'wheel' || event.ctrlKey || !deltaY) return true;
    const { delta, time, first } = this.stroke;
    const [strength, last] = [Math.abs(deltaY), Math.abs(delta)];
    const apart = event.timeStamp - time > PAUSE;
    const another = apart ? this.reduced : first || strength > 2.2 * last + 2;
    if (another || deltaY * delta < 0) this.spent = 0;
    const rest = this.spent > 0;
    // While a swipe runs out, its events only get weaker. So a stronger one belongs to the next swipe.
    this.stroke = { delta: Math.sign(deltaY) * (rest && !apart ? clamp(strength, 0.9 * last, last) : strength), time: event.timeStamp, first: rest && apart };
    if (rest) event.preventDefault();
    return !rest;
  }

  /** Stands still at a place. */
  private rest(place: number): void {
    this.s = this.aim = place;
    this.speed = 0;
    this.gliding = false;
  }

  /** Goes to a stop, or to a place `within` it from 0 to 1. `slowly` is the long flight back to Earth. */
  go(stop: number, { within, slowly = false, instantly = false }: { within?: number; slowly?: boolean; instantly?: boolean } = {}): void {
    const to = clamp(Math.round(stop), 0, LAST_STOP);
    this.moveScrollBar(to, within);
    this.quiet = slowly;
    if (slowly || to === 1) this.closing = slowly;
    if (this.reduced || instantly) {
      this.rest(to);
      this.leap = this.flight = null;
      this.quiet = false;
      return;
    }
    const distance = Math.abs(to - this.s);
    if (distance < 0.001 && !this.leap) return;
    if (slowly) this.fly(4.8);
    else if (this.leap || distance > 1.6) this.leapTo(to);
    else this.glide();
  }

  /** A flight with a fixed length. */
  private fly(duration: number): void {
    this.leap = null;
    this.gliding = false;
    this.flight = { from: this.s, time: 0, duration };
  }

  /** Goes on to where the scroll bar already is, at the speed it has now. */
  private glide(): void {
    this.leap = this.flight = null;
    this.gliding = true;
  }

  private leapTo(to: number): void {
    if (this.leap && this.leap.k > 0) return; // finishes first, then the next one starts by itself
    // It leaves from the stop that it reaches first.
    const ahead = this.speed > 0.3 ? Math.ceil(this.s) : this.speed < -0.3 ? Math.floor(this.s) : Math.round(this.s);
    const from = clamp(ahead, 0, LAST_STOP);
    if (from === to) return this.glide();
    this.flight = null;
    this.gliding = false;
    this.leapTime = 0;
    this.leap = { from, to, k: -1 };
  }

  /** Lets the spring pull for one frame. Far away it does not pull harder, which limits the speed. */
  private pullTo(place: number, pull: number, dt: number): void {
    const reach = (2 * TOP_SPEED) / pull;
    const near = this.s + reach * Math.tanh((place - this.s) / reach);
    [this.s, this.speed] = spring(this.s, this.speed, near, pull, dt);
  }

  /**
   * Nobody has to scroll all the way: once scrolling slows down between two
   * stops, the scene goes on to the next one by itself. A finger that holds the
   * page still also holds the flight, and so does a mouse that holds the scroll bar.
   */
  private finish(): void {
    if (this.leap || this.flight || this.calm < CALM || this.held || this.lenis.isTouching || this.lenis.isScrolling === 'native') return;
    const goal = this.target;
    const between = Math.abs(goal - Math.round(goal)) > 0.004;
    const stop = !between || !this.direction ? Math.round(goal) : this.direction > 0 ? Math.ceil(goal) : Math.floor(goal);
    const far = !this.reduced && Math.abs(stop - this.s) > FAR;
    if (far) this.leapTo(stop);
    else if (between) this.glide();
    if (far || between) this.moveScrollBar(stop);
  }

  /** Leaves the intro: from the terminal to the galaxy. */
  launch(): void {
    this.s = -1;
    this.fly(2.1);
  }

  update(dt: number): void {
    this.spent -= dt;
    const goal = this.goal.s;
    const change = goal - this.lastGoal;
    this.lastGoal = goal;
    if (Math.abs(change) > 1e-5) {
      this.direction = Math.sign(change);
      this.gliding = false;
    }
    this.calm = Math.abs(change) < SLOW * dt ? this.calm + dt : 0;

    this.finish();
    if (this.reduced) {
      this.rest(Math.round(this.goal.s));
      if (this.s !== 1) this.closing = false;
      return;
    }

    if (this.closing && !this.quiet && (this.leap ? this.leap.k > 0.2 : Math.abs(this.s - 1) > 0.2)) this.closing = false;

    if (this.leap) {
      if (this.leap.k < 0) {
        this.pullTo(this.leap.from, 9, dt);
        if (Math.abs(this.s - this.leap.from) > 0.003) return;
        this.rest(this.leap.from);
      }
      this.leapTime += dt;
      this.leap.k = Math.max(1e-4, this.leapTime / LEAP);
      if (this.leap.k < 1) return;
      this.rest(this.leap.to);
      this.leap = null;
      return;
    }

    if (this.flight) {
      const f = this.flight;
      f.time += dt;
      const k = clamp(f.time / f.duration);
      this.s = mix(f.from, goal, smooth(k));
      if (k < 1) return;
      this.rest(goal);
      this.flight = null;
      this.quiet = false;
      return;
    }

    const place = this.goal.s;
    const softly = 1 - Math.exp(-dt * 6);
    this.aim = this.gliding ? mix(this.aim, place, softly) : place;
    this.pull = mix(this.pull, this.gliding ? GLIDE : FOLLOW, softly);
    this.pullTo(this.aim, this.pull, dt);
    if (Math.abs(place - this.s) < 0.0002 && Math.abs(this.speed) < 0.002) this.rest(place);
  }

  /** Called once per frame, before `update`, with the time of that frame in milliseconds. */
  scroll(now: number): void {
    this.remember();
    this.lenis.raf(now);
  }

  /** The page can not be scrolled during the intro or while the menu is open. */
  lock(locked: boolean): void {
    if (locked) this.lenis.stop();
    else this.lenis.start();
  }

  /**
   * The page is longer in a taller window. When the size changes, the browser
   * may move the page before it tells us. So the place only counts while the
   * page still has the height that we know.
   */
  private remember(): void {
    if (document.body.offsetHeight === this.height) this.scrolled = this.timeline.scrollTrigger?.progress ?? 0;
  }

  /** Keeps the visitor at the same place after the size of the window has changed. */
  refresh(): void {
    this.remember();
    const trigger = this.timeline.scrollTrigger;
    this.lenis.resize();
    ScrollTrigger.refresh();
    if (trigger) this.lenis.scrollTo(trigger.start + this.scrolled * (trigger.end - trigger.start), { immediate: true, force: true });
    ScrollTrigger.update();
    this.height = document.body.offsetHeight;
    this.lastGoal = this.goal.s;
    this.direction = 0;
  }

  destroy(): void {
    this.lenis.destroy();
    this.timeline.scrollTrigger?.kill();
    this.timeline.kill();
  }
}
