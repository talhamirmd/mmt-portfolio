import { commands } from '../content';
import faceUrl from '../assets/models/face.obj?url';
import landUrl from '../assets/models/land-110m.json?url';
import { Engine } from '../engine/engine';
import { Overlay } from '../engine/overlay';
import { TEXTURE_WIDTH } from '../engine/shapes/cloud';
import { SHAPES, type BuildMessage, type BuildRequest } from '../engine/shapes/messages';
import { textToParticles } from '../engine/shapes/terminal';
import type { Frame } from '../engine/types';
import { Choreography, globeTurn, type Live } from './choreography';
import { Layout, TALL_QUERY, type Area } from './layout';
import { clamp, ease, mix } from './maths';

const DESKTOP_POINTS = TEXTURE_WIDTH * 196; // 100,352
const PHONE_POINTS = TEXTURE_WIDTH * 60; // 30,720

/** A small device: fewer particles, no blur. */
const isPhone = (): boolean => matchMedia('(pointer: coarse) and (max-width: 1024px), (max-width: 600px)').matches;

/** Moments with a good view of each object, for visitors who prefer less motion. */
const STILL_TIME = [12.5, 1, 0.3, 0.5, 18, 28.8, 0.5, 0.5, 0.5, 0.5, 0.5, 0.25, 79];

/** Seconds that light needs to follow a movement. Long enough to be soft, too short to be seen as a trail. */
const SOFT = 0.05;

/** The 3D scene: engine, layout, and the clocks behind idle movement. */
export class Stage {
  readonly engine: Engine;
  readonly overlay = new Overlay();
  readonly choreography: Choreography;
  readonly phone = isPhone();
  readonly live: Live = {
    time: 0,
    globe: globeTurn(0),
    tilt: [0, 0],
    scan: 0,
    tick: -9,
    wink: 0,
    denied: 0,
    rain: 0,
    speed: 0,
    eye: [-0.358, 0.362, 0.121],
  };
  layout: Layout;
  /** Where the text of each section starts, in the tall layout. */
  textTops: number[] = [];
  /** The space between the cards on the page with all projects, in the wide layout. */
  betweenCards: Area | null = null;
  /** Extra things to draw this frame, such as shooting stars. They run after the overlay is emptied. */
  readonly painters: ((overlay: Overlay, stage: Stage) => void)[] = [];

  private pointer = { x: 0, y: 0, on: 0 };
  private tilt: [number, number] = [0, 0];
  private globeClock = 0;
  private scanClock = 0;
  private tickClock = 0;
  private lastS = NaN;
  private maxRatio = 2;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.engine = new Engine(canvas, {
      points: this.phone ? PHONE_POINTS : DESKTOP_POINTS,
      glow: !this.phone,
      stars: this.phone ? 700 : 1500,
      commands,
    });
    this.engine.useOverlay(this.overlay);
    this.layout = new Layout(this.engine.view, false);
    this.choreography = new Choreography(this.layout, this.live);
    this.choreography.densityScale = (radius) => this.engine.crowding(radius);
    this.resize();
  }

  /** Builds every shape in a worker. `onStep` hears how many of them are ready. */
  load(onStep: (done: number, of: number) => void): Promise<void> {
    return new Promise((resolve, reject) => {
      const worker = new Worker(new URL('../engine/shapes.worker.ts', import.meta.url), { type: 'module' });
      let done = 0;
      const stop = (error: Error): void => {
        worker.terminate();
        reject(error);
      };
      worker.onerror = (e) => stop(new Error(e.message || 'The shape builder could not start.'));
      worker.onmessage = ({ data }: MessageEvent<BuildMessage>) => {
        if (data.type === 'error') return stop(new Error(data.message));
        this.engine.setShape(data.name, data.data);
        if (data.sparks) this.engine.setSparks(data.sparks);
        if (data.extras) {
          this.engine.setWires(data.extras.edges, data.extras.lidHeight);
          this.live.eye = data.extras.eye;
        }
        onStep(++done, SHAPES.length);
        if (done === SHAPES.length) {
          worker.terminate();
          resolve();
        }
      };
      const request: BuildRequest = {
        count: this.phone ? PHONE_POINTS : DESKTOP_POINTS,
        moonCount: this.phone ? TEXTURE_WIDTH * 5 : TEXTURE_WIDTH * 12,
        meshUrl: new URL(faceUrl, location.href).href,
        landUrl: new URL(landUrl, location.href).href,
      };
      worker.postMessage(request);
    });
  }

  /** Takes over the text of the intro window as particles. False when that is not possible. */
  captureText(root: HTMLElement): boolean {
    const shape = textToParticles(root, this.phone ? PHONE_POINTS : DESKTOP_POINTS, this.engine.view.unit);
    if (shape) this.engine.setShape('terminal', shape);
    return shape !== null;
  }

  /**
   * Follows the size of the canvas. CSS makes it as large as the window without
   * the address bar, so on phones nothing moves when that bar slides away.
   */
  resize(): void {
    const width = this.canvas.clientWidth || window.innerWidth;
    const height = this.canvas.clientHeight || window.innerHeight;
    const tall = matchMedia(TALL_QUERY).matches;
    const ratio = Math.min(window.devicePixelRatio || 1, this.maxRatio);
    const unit = Layout.unitFor(width, window.innerHeight, tall);
    this.engine.resize({ width, height, unit, ratio });
    this.layout = new Layout(this.engine.view, tall, this.textTops, this.betweenCards);
    this.choreography.layout = this.layout;
  }

  setQuality(detail: number, ratio: number): void {
    this.engine.detail = detail;
    if (ratio === this.maxRatio) return;
    this.maxRatio = ratio;
    this.resize();
  }

  /** Objects lean a little towards the mouse. */
  pointAt(x: number, y: number): void {
    this.pointer = { x: x / window.innerWidth, y: y / window.innerHeight, on: 1 };
  }
  pointAway(): void {
    this.pointer.on = 0;
  }

  /** Moves the clocks on by `dt` seconds. `s` is the place on the journey. */
  advance(dt: number, s: number): void {
    const { live, pointer } = this;
    live.time += dt;
    this.engine.fresh = 1 - Math.exp(-dt / SOFT);

    const follow = 1 - Math.exp(-dt * 5);
    const lean = [pointer.on * (pointer.x - 0.66) * 0.62, pointer.on * (pointer.y - 0.5) * 0.34];
    this.tilt = [mix(this.tilt[0], lean[0], follow), mix(this.tilt[1], lean[1], follow)];
    live.tilt = this.tilt;

    // The globe starts with both lights in view. Its clock only goes back while it is out of sight.
    if (s <= 0.25 || s >= 2) this.globeClock = 0;
    else if (s > 0.9) this.globeClock += dt;
    live.globe = globeTurn(this.globeClock);

    if (s < 1.8 || s > 2.35) this.scanClock = 0;
    else if (Math.abs(s - 2) < 0.02 || this.scanClock > 0) this.scanClock += dt;
    live.scan = this.scanClock;

    if (s < 10.6) this.tickClock = 0;
    else if (s > 10.98 || this.tickClock > 0) this.tickClock += dt;
    if (s > 11.02) this.tickClock = Math.max(this.tickClock, 1.2);
    live.tick = this.tickClock <= 0 ? -9 : this.tickClock > 1.15 ? 9 : mix(-0.5, 0.6, ease(this.tickClock, 0.15, 1.1));

    const speed = dt > 0 && !Number.isNaN(this.lastS) ? (s - this.lastS) / (dt * 30) : 0;
    live.speed = mix(live.speed, clamp(speed, -0.4, 0.4), 1 - Math.exp(-dt * 12));
    this.lastS = s;
  }

  /** Less motion: sets every clock to a moment that shows the object well. */
  poseStill(s: number): void {
    this.live.time = STILL_TIME[s] ?? 0;
    this.live.scan = 3;
    this.live.tick = 9;
    this.live.speed = 0;
    this.live.tilt = [0, 0];
  }

  /** Draws the moment `s`. */
  draw(s: number): Frame {
    return this.drawFrame(() => this.choreography.frame(s, this.overlay));
  }

  drawFrame(make: () => Frame): Frame {
    this.overlay.clear();
    const frame = make();
    for (const paint of this.painters) paint(this.overlay, this);
    this.engine.render(frame, this.overlay);
    return frame;
  }
}
