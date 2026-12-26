import { DISTANCE, FOCAL, turn } from '../engine/engine';
import { NODE_RADIUS, NODES } from '../engine/shapes/objects';
import type { Draw, Frame, Morph, Pose } from '../engine/types';
import type { Overlay } from '../engine/overlay';
import { earth as earthText, skills } from '../content';
import { ALL_PROJECTS, type Layout, type Spot } from './layout';
import { between, clamp, ease, mix, radians } from './maths';

/**
 * The whole flight as a function of two numbers:
 *   s     where the visitor is. -1 is the terminal, 0 the galaxy, 1 Earth ... 12 the black hole.
 *   time  seconds, used for idle movement only.
 * Scrolling back therefore always plays the same path in reverse.
 */

type Vec3 = readonly [number, number, number];

const place = (lat: number, lon: number): Vec3 => {
  const [a, o] = [radians(lat), radians(lon)];
  return [Math.cos(a) * Math.sin(o), Math.sin(a), Math.cos(a) * Math.cos(o)];
};
const city = ({ lat, lon }: { lat: number; lon: number }) => ({ at: place(lat, lon), lat: radians(lat), lon: radians(lon) });
/** The two lights on the globe. */
const BENGALURU = city(earthText.from);
const RIYADH = city(earthText.to);
/** The point on a spiral arm that the camera dives into. */
const ARM: Vec3 = [0.3, 0, 0.24];

/** What changes with time or with the visitor instead of with the scroll position. */
export interface Live {
  time: number;
  /** Rotation of the globe while it rests, and which way it faces. */
  globe: number;
  tilt: readonly [number, number];
  /** Seconds since the face came to rest; it is scanned from bottom to top. */
  scan: number;
  tick: number;
  wink: number;
  denied: number;
  rain: number;
  /** Change of s during the last 1/30 second. It stretches the stars. */
  speed: number;
  eye: Vec3;
}

/** Places on the globe, on the planet's ring and so on that carry a label in the page. */
export interface Marks {
  bengaluru: Mark | null;
  riyadh: Mark | null;
  face: { x: number; y: number; alpha: number } | null;
  skills: { x: number; y: number; depth: number }[] | null;
  /** The large points of the network, one for each project. */
  projects: { x: number; y: number; radius: number }[] | null;
  satellite: { x: number; y: number } | null;
}

export interface Mark {
  x: number;
  y: number;
  alpha: number;
  /** How far the line to the name is drawn out, from 0 to 1. */
  reach: number;
}

type Lighting = Partial<Omit<Pose, 'x' | 'y' | 'z' | 'scale' | 'light'>> & { light?: Vec3 };

const unit = (v: Vec3): [number, number, number] => {
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
};

const pose = (spot: Pick<Spot, 'x' | 'y'>, radius: number, o: Lighting = {}): Pose => ({
  ry: 0,
  rx: 0,
  rz: 0,
  x: spot.x / 150,
  y: -spot.y / 150,
  z: 0,
  scale: radius / 150,
  ambient: 0.08,
  diffuse: 1,
  gamma: 1.2,
  contrast: 1,
  gain: 1,
  tick: 9,
  rim: 0.7,
  ...o,
  light: unit(o.light ?? [-0.5, 0.55, 0.67]),
});

const rotated = (p: Vec3, r: Pick<Pose, 'ry' | 'rx' | 'rz'>): [number, number, number] => {
  const m = turn(r);
  return [m[0] * p[0] + m[3] * p[1] + m[6] * p[2], m[1] * p[0] + m[4] * p[1] + m[7] * p[2], m[2] * p[0] + m[5] * p[1] + m[8] * p[2]];
};

/** Design pixels from the middle of the window for a point on a posed object, how much it faces us, and the size of one unit there. */
const project = (p: Vec3, o: Pose): { x: number; y: number; z: number; size: number } => {
  const v = rotated(p, o);
  const f = FOCAL / (DISTANCE - (v[2] * o.scale + o.z));
  return { x: (v[0] * o.scale + o.x) * f, y: -(v[1] * o.scale + o.y) * f, z: v[2], size: f };
};

/** A pose that keeps one point of the object at a fixed place on screen. */
const focus = (p: Vec3, spot: Pick<Spot, 'x' | 'y'>, radius: number, o: Lighting): Pose => {
  const out = pose(spot, radius, o);
  const v = rotated(p, out);
  out.x -= v[0] * out.scale;
  out.y -= v[1] * out.scale;
  out.z -= v[2] * out.scale;
  return out;
};

const GLOBE: Lighting = { ambient: 0.1, diffuse: 1, gamma: 0.8, rim: 0.55 };
const SKIN: Lighting = { ambient: 0.07, diffuse: 1, gamma: 1.7, rim: 0, contrast: 1.2, light: [-0.42, 0.36, 0.83] };
/** How the network is seen: as a whole, then from close by at each project. */
const VIEWS: { ry: number; rx: number; radius: number }[] = [
  { ry: 0, rx: 0.02, radius: 480 },
  { ry: -0.35, rx: 0.1, radius: 900 },
  { ry: 0.3, rx: 0.1, radius: 900 },
  { ry: 0.38, rx: -0.14, radius: 900 },
  { ry: -0.4, rx: -0.12, radius: 900 },
];

/** The flight path also bends sideways, which shows in the stars. */
const bend = (s: number): [number, number] => {
  if (s < 3) return [0, 0];
  if (s < 4) return [0, 300 * ease(s - 3)];
  if (s < 5) return [260 * ease(s - 4), 300];
  if (s < 6) return [260 - 500 * ease(s - 5), 300];
  if (s < 10) return [67.5 * (s - 6) - 240, 300 - 90 * (s - 6)];
  return [30, -60];
};

/** The turn closest to `from` that shows the same side as `to`. */
const nearestTurn = (to: number, from: number): number => to + Math.round((from - to) / (2 * Math.PI)) * 2 * Math.PI;

export class Choreography {
  readonly marks: Marks = { bengaluru: null, riyadh: null, face: null, skills: null, projects: null, satellite: null };

  constructor(
    public layout: Layout,
    private readonly live: Live,
  ) {}

  /* ---------- resting poses ---------- */

  private tilted(o: Pose): Pose {
    o.ry += this.live.tilt[0];
    o.rx += this.live.tilt[1];
    return o;
  }

  private galaxy(): Pose {
    const at = this.layout.spot(0);
    return this.tilted(pose(at, 760 * at.k, { ry: this.live.time * 0.21, rx: 0.98, rz: -0.28, ambient: 1, diffuse: 0, gain: 1.05 }));
  }

  private face(at = this.layout.spot(2)): Pose {
    const t = this.live.time;
    return this.tilted(pose(at, 345 * at.k, { ...SKIN, ry: -0.1 + 0.34 * Math.sin(t * 0.8), rx: 0.05 + 0.03 * Math.sin(t * 0.5), gain: 1 - 0.55 * this.live.denied }));
  }

  private cap(at = this.layout.spot(3)): Pose {
    const t = this.live.time;
    return this.tilted(pose(at, 290 * at.k, { ry: -0.52 + 0.6 * t, rx: 0.42 + 0.05 * Math.sin(t * 0.7), rz: 0.08, ambient: 0.12, gamma: 1, light: [-0.4, 0.8, 0.5] }));
  }

  private satellite(): Pose {
    const t = this.live.time;
    const at = this.layout.spot(4);
    const drift = { x: at.x + 34 * at.k * Math.sin(t * 0.55), y: at.y + 26 * at.k * Math.sin(t * 0.8) };
    return this.tilted(pose(drift, 250 * at.k, { ry: 0.25 + 0.5 * t, rx: 0.28, rz: 0.3 + 0.05 * Math.sin(t * 0.5), ambient: 0.2, gamma: 0.9, light: [-0.3, 0.5, 0.8] }));
  }

  private planet(): Pose {
    const at = this.layout.spot(5);
    return this.tilted(pose(at, 262 * at.k, { ry: this.live.time * 0.42, rx: 0.42, rz: 0.3, ambient: 0.08, gamma: 1.1 }));
  }

  /**
   * The network, on the way from one view to another: 0 is all of it, 1 to 4 are
   * the projects. A slow sway keeps the hub from swinging in front of the text.
   */
  private network(from: number, to = from, k = 0): Pose {
    const t = this.live.time;
    const e = ease(k);
    const [a, b] = [VIEWS[from], VIEWS[to]];
    const [at, end] = [this.layout.spot(ALL_PROJECTS + from), this.layout.spot(ALL_PROJECTS + to)];
    const p = NODES[from].map((v, i) => mix(v, NODES[to][i], e)) as unknown as Vec3;
    // From one project to another, the camera steps back to show the way.
    const back = from && to ? 380 * Math.sin(Math.PI * e) * mix(at.k, end.k, e) : 0;
    return focus(p, { x: mix(at.x, end.x, e), y: mix(at.y, end.y, e) }, mix(a.radius * at.k, b.radius * end.k, e) - back, {
      ry: mix(a.ry, b.ry, e) + 0.2 * Math.sin(t * 0.45) + this.live.tilt[0],
      rx: mix(a.rx, b.rx, e) + 0.03 * Math.sin(t * 0.5) + this.live.tilt[1],
      ambient: 0.2,
      gamma: 0.9,
    });
  }

  /** Where the large points of the network are in the window. */
  private points(o: Pose): Marks['projects'] {
    return NODES.slice(1).map((p) => {
      const q = project(p, o);
      const [x, y] = this.layout.toWindow(q.x, q.y);
      return { x, y, radius: NODE_RADIUS * o.scale * q.size * this.layout.view.unit };
    });
  }

  private shield(at = this.layout.spot(11)): Pose {
    return this.tilted(pose(at, 370 * at.k, { ry: -0.12 + 0.5 * Math.sin(this.live.time * 0.8), rx: 0.05, ambient: 0.16, gamma: 1, tick: this.live.tick, light: [-0.4, 0.6, 0.7] }));
  }

  /** Earth on arrival from the galaxy, at rest, and on the way into Riyadh. */
  private globe(s: number): Pose {
    const rest = this.layout.spot(1);
    const spin = this.live.globe;
    if (s <= 1) {
      const a = ease(s, 0.25, 1);
      const via = this.layout.through(1);
      const o = pose({ x: mix(via.x, rest.x, ease(s, 0.45, 1)), y: mix(via.y, rest.y, a) }, 405 * rest.k * Math.exp(-4.6 * (1 - a)), { ...GLOBE, ry: spin - 3.2 * (1 - a), rx: 0.36, gain: ease(s, 0.25, 0.5) });
      const lean = ease(s, 0.7, 1);
      o.ry += this.live.tilt[0] * lean;
      o.rx += this.live.tilt[1] * lean;
      return o;
    }
    // Riyadh turns to the front, and the camera moves in on exactly that point.
    const k = s - 1;
    const tilt = 1 - ease(k, 0, 0.3);
    const facing = ease(k, 0, 0.42);
    const zoom = ease(k, 0.04, 0.6);
    const o = pose(rest, 405 * rest.k, {
      ...GLOBE,
      ry: mix(spin, nearestTurn(-RIYADH.lon, spin), facing) + this.live.tilt[0] * tilt,
      rx: mix(0.36, RIYADH.lat, facing) + this.live.tilt[1] * tilt,
    });
    const from = project(RIYADH.at, o);
    const to = this.layout.spot(2);
    const v = rotated(RIYADH.at, o);
    o.scale = mix(405 * rest.k, 1150 * to.k, zoom) / 150;
    o.z = -v[2] * o.scale * zoom;
    const depth = (DISTANCE - v[2] * o.scale - o.z) / FOCAL;
    o.x = mix(from.x, to.x, zoom) * depth - v[0] * o.scale;
    o.y = -mix(from.y, to.y, zoom) * depth - v[1] * o.scale;
    return o;
  }

  /** The graduation cap on its way in. It comes out of the dark behind the eye, turning, and flies to its place. */
  private capArriving(k: number): Pose {
    const o = this.cap();
    const a = ease(k, 0.26, 0.88);
    const from = this.layout.through(2);
    const to = this.layout.spot(3);
    o.x = mix(from.x, to.x, ease(k, 0.42, 0.88)) / 150;
    o.y = -mix(from.y, to.y, a) / 150;
    o.scale *= Math.exp(-3.2 * (1 - a));
    o.ry -= 3.2 * (1 - a);
    return o;
  }

  private moon(globe: Pose, gain: number): Draw | null {
    const t = this.live.time;
    const a = t * 0.75 + 0.6;
    const at = rotated([Math.cos(a), 0, Math.sin(a)], { ry: 0, rx: 0.42, rz: 0.35 });
    const orbit = globe.scale * 1.42;
    const o: Pose = { ...globe, ry: t * 0.3, scale: globe.scale * 0.15, x: globe.x + at[0] * orbit, y: globe.y + at[1] * orbit, z: globe.z + at[2] * orbit, gain: globe.gain * gain };
    return o.gain > 0.003 ? { shape: 'moon', pose: o } : null;
  }

  /** A place on the globe. It fades at the edge, before it goes out of sight. */
  private mark(p: Vec3, o: Pose, reach: number): Mark | null {
    const q = project(p, o);
    const alpha = reach * between(q.z, 0.12, 0.35);
    if (alpha <= 0.01) return null;
    const [x, y] = this.layout.toWindow(q.x, q.y);
    return { x, y, alpha, reach };
  }

  /** The lights of the two cities. */
  private lights(globe: Pose, bengaluru: number, riyadh = bengaluru): void {
    this.marks.bengaluru = this.mark(BENGALURU.at, globe, bengaluru);
    this.marks.riyadh = this.mark(RIYADH.at, globe, riyadh);
  }

  /** The four thin corner brackets around the face. They open while `k` goes from 0 to 1. */
  private brackets(overlay: Overlay, k: number, at: Spot): void {
    const { unit: u, ratio } = this.layout.view;
    const [cx, cy] = this.layout.toWindow(at.x, at.y - 10 * at.k);
    const length = 100 * at.k * u * ease(k);
    const light = 0.85 * Math.min(1, k * 2);
    // On whole pixels the lines stay sharp.
    const sharp = (x: number): number => Math.round(x * ratio) / ratio;
    for (const across of [-1, 1])
      for (const down of [-1, 1]) {
        const x = sharp(cx + across * 390 * at.k * u);
        const y = sharp(cy + down * 415 * at.k * u);
        overlay.line(x, y, x - across * length, y, light, light, light, 1 / ratio);
        overlay.line(x, y, x, y - down * length, light, light, light, 1 / ratio);
      }
  }

  /* ---------- the flight ---------- */

  frame(s: number, overlay: Overlay): Frame {
    const L = this.layout;
    const { time: t, live } = { time: this.live.time, live: this.live };
    const marks = this.marks;
    marks.bengaluru = marks.riyadh = marks.face = marks.skills = marks.projects = marks.satellite = null;
    const [bendX, bendY] = bend(s);
    const f: Frame = {
      time: t,
      solids: [],
      cloud: null,
      hole: null,
      sparks: null,
      mesh: null,
      glow: s >= 0 ? mix(0.3, 0.95, ease(s, 0.4, 0.8)) : mix(0.95, 0.3, ease(s, -0.8, 0)),
      travel: s * 0.62 + t * 0.006,
      streak: clamp(live.speed, -0.3, 0.3) * 0.62,
      pan: [26 * Math.sin(t * 0.33) + bendX, 16 * Math.sin(t * 0.27) + bendY],
      rain: live.rain,
      wink: live.wink,
    };

    if (s < 0) {
      const k = s + 1;
      const o = this.galaxy();
      f.cloud = {
        shape: 'terminal',
        pose: pose({ x: 0, y: 0 }, 150, { ambient: 1, diffuse: 0 }),
        into: { shape: 'galaxy', pose: o, amount: Math.max(k, 1e-4), stagger: 0.35, swirl: 1.8, bow: 0 },
        density: mix(3, this.density(760 * L.spot(0).k), ease(k, 0.2, 1)),
      };
      f.sparks = { pose: o, alpha: ease(s, -0.3, 0) };
    } else if (s < 1) {
      let o = this.galaxy();
      const e = ease(s, 0, 0.95);
      const size = L.spot(0).k;
      let radius = 760 * size;
      if (s > 0) {
        const at = project(ARM, o);
        const to = L.through(1);
        const w = ease(s, 0, 0.5);
        radius *= Math.exp(3.3 * e);
        o = focus(ARM, { x: mix(at.x, to.x, w), y: mix(at.y, to.y, w) }, radius, { ry: t * 0.21 + live.tilt[0], rx: mix(0.98, 0.55, e) + live.tilt[1], rz: -0.28, ambient: 1, diffuse: 0, gain: mix(1.05, 0.95, ease(s, 0, 0.2)) * (1 - ease(s, 0.35, 0.85)) });
      }
      if (o.gain > 0.003) f.cloud = { shape: 'galaxy', pose: o, density: this.density(760 * size) * Math.min(40, (radius / (760 * size)) ** 2) };
      f.sparks = { pose: o, alpha: 1 - ease(s, 0.45, 0.8) };
      if (s > 0.25) {
        const g = this.globe(s);
        const m = this.moon(g, 1);
        f.solids.push({ shape: 'earth', pose: g }, ...(m ? [m] : []));
        this.lights(g, ease(s, 0.88, 1));
      }
    } else if (s < 2) {
      const k = s - 1;
      const g = this.globe(s);
      const m = between(k, 0.48, 1);
      const moon = k < 0.4 ? this.moon(g, 1 - ease(k, 0, 0.35)) : null;
      f.solids.push(m > 0 ? { shape: 'earth', pose: g, into: { shape: 'face', pose: this.face(), amount: m, stagger: 0.45, swirl: 1.1, bow: 0 } } : { shape: 'earth', pose: g }, ...(moon ? [moon] : []));
      // The camera leaves Bengaluru behind and moves in on Riyadh.
      this.lights(g, 1 - ease(k, 0.08, 0.3), 1 - ease(k, 0.3, 0.52));
      if (k > 0.85) this.brackets(overlay, (k - 0.85) / 0.15, L.spot(2));
    } else if (s < 3) {
      const k = s - 2;
      const at = L.spot(2);
      if (k < 0.72) {
        let o = this.face();
        if (k > 0) {
          const eye = project(live.eye, o);
          const to = L.through(2);
          const w = ease(k, 0, 0.42);
          o = focus(live.eye, { x: mix(eye.x, to.x, w), y: mix(eye.y, to.y, w) }, 345 * at.k * Math.exp(3.5 * ease(k, 0, 0.8)), { ...SKIN, ry: mix(o.ry, 0, w), rx: mix(o.rx, 0, w), gain: o.gain * (1 - ease(k, 0.4, 0.7)) });
        }
        if (o.gain > 0.003) f.solids.push({ shape: 'face', pose: o });
        if (k < 0.12) this.brackets(overlay, 1 - k / 0.12, at);
        const alpha = 1 - between(k, 0, 0.1);
        const [, cy] = L.toWindow(0, at.y);
        const reach = 445 * at.k * L.view.unit;
        const scan = mix(cy + reach, cy - reach * 0.96, ease(live.scan, 0.1, 1.9));
        if (alpha > 0) f.mesh = { pose: o, alpha, scan };
        if (alpha > 0 && live.scan > 0.14 && live.scan < 1.88) {
          const half = 360 * at.k * L.view.unit;
          const [cx] = L.toWindow(at.x, 0);
          overlay.line(cx - half, scan, cx + half, scan, 0.353 * alpha, 0.843 * alpha, 0.549 * alpha, 0.7);
        }
      }
      if (k < 0.3) {
        const [x, y] = L.toWindow(at.x, at.y + 440 * at.k);
        marks.face = { x, y, alpha: 1 - between(k, 0, 0.13) };
      }
      if (k > 0.34) f.solids.push({ shape: 'cap', pose: this.capArriving(k) });
    } else if (s < 4) {
      const k = s - 3;
      let o = this.cap();
      if (k > 0) {
        // Thrown up in the air, spinning. More light from all sides, because its underside comes into view.
        const at = L.spot(3);
        const to = L.spot(4);
        const thrown = { x: mix(at.x, to.x - 10, k), y: at.y - 190 * at.k * ease(k, 0, 0.5) };
        o = pose(thrown, mix(290, 220, ease(k)) * at.k, { ry: o.ry + 5 * k * k, rx: o.rx + 4.4 * ease(k, 0, 0.9), rz: 0.08 + 0.6 * k, ambient: mix(0.12, 0.6, ease(k, 0, 0.4)), gamma: 1, light: [-0.4, 0.8, 0.5] });
      }
      const m = between(k, 0.32, 1);
      const to = this.satellite();
      const late = (1 - ease(k, 0.3, 1)) * L.spot(4).k;
      to.y += 1.3 * late;
      to.x += (L.tall ? 1 : 3) * late;
      f.solids.push(m > 0 ? { shape: 'cap', pose: o, into: { shape: 'satellite', pose: to, amount: m, stagger: 0.3, swirl: 0.7, bow: 0 } } : { shape: 'cap', pose: o });
    } else if (s < 5) {
      const k = s - 4;
      const o = this.satellite();
      f.solids.push(k > 0 ? { shape: 'satellite', pose: o, into: { shape: 'planet', pose: this.planet(), amount: k, stagger: 0.62, swirl: 0.35, bow: 1.1 * L.spot(5).k } } : { shape: 'satellite', pose: o });
      if (k < 0.2) {
        const [x, y] = L.toWindow(o.x * 150, -o.y * 150);
        marks.satellite = { x, y };
      }
      if (k > 0.6) marks.skills = this.ring();
    } else if (s < 6) {
      const k = s - 5;
      const all = this.network(0);
      f.solids.push(k > 0 ? { shape: 'planet', pose: this.planet(), into: { shape: 'network', pose: all, amount: k, stagger: 0.5, swirl: 0.9, bow: 0 } } : { shape: 'planet', pose: this.planet() });
      if (k < 0.4) marks.skills = this.ring();
      if (k > 0.7) marks.projects = this.points(all);
    } else if (s < 10) {
      const j = Math.floor(s);
      const o = this.network(j - 6, j - 5, s - j);
      f.solids.push({ shape: 'network', pose: o });
      if (s < 6.3) marks.projects = this.points(o);
    } else if (s < 11) {
      const k = s - 10;
      f.solids.push(k > 0 ? { shape: 'network', pose: this.network(4), into: { shape: 'shield', pose: this.shield(), amount: k, stagger: 0.45, swirl: 1, bow: 0 } } : { shape: 'network', pose: this.network(4) });
    } else {
      const k = s - 11;
      const at = L.spot(11);
      const to = L.spot(12);
      if (k < 0.8) {
        // Around and into the hole.
        const e = ease(k, 0.05, 0.78);
        const o = this.shield();
        if (e > 0) {
          const angle = 2.4 * e * e;
          const wide = Math.sin(Math.PI * e);
          o.x = (mix(at.x, to.x, e) + Math.sin(angle * 2.2) * 230 * at.k * wide * (1 - e)) / 150;
          o.y = -(mix(at.y, to.y, e) - Math.cos(angle * 2.2) * 120 * at.k * wide) / 150;
          o.scale = (370 * at.k * Math.max(0.004, (1 - e) ** 1.35)) / 150;
          o.ry += 5 * e * e;
          o.rx += 0.9 * e;
          o.rz += 3.6 * e * e;
        }
        f.solids.push({ shape: 'shield', pose: o });
      }
      f.hole = this.hole(k);
    }
    return f;
  }

  /** The black hole, growing out of the distance while k goes from 0 to 1. */
  private hole(k: number): Frame['hole'] {
    if (k <= 0.1) return null;
    const L = this.layout;
    const at = L.spot(12);
    const [x, y] = L.toWindow(at.x, at.y);
    const grow = Math.exp(-3.6 * (1 - ease(k, 0.08, 1))) * (1 + 0.012 * Math.sin(this.live.time * 0.25));
    return { x, y, size: 896 * grow * at.k * L.view.unit * (L.tall ? 1.25 : 1), alpha: ease(k, 0.1, 0.4) };
  }

  /** The object that belongs to a stop, at rest. */
  private resting(stop: number): Draw {
    if (stop <= 0) return { shape: 'galaxy', pose: this.galaxy() };
    if (stop === 1) return { shape: 'earth', pose: this.globe(1) };
    if (stop === 2) return { shape: 'face', pose: this.face() };
    if (stop === 3) return { shape: 'cap', pose: this.cap() };
    if (stop === 4) return { shape: 'satellite', pose: this.satellite() };
    if (stop === 5) return { shape: 'planet', pose: this.planet() };
    if (stop < 11) return { shape: 'network', pose: this.network(stop - 6) };
    if (stop === 11) return { shape: 'shield', pose: this.shield() };
    // Inside the black hole: everything gathered in one dark point.
    const inside = this.shield(this.layout.spot(12));
    inside.scale *= 0.004;
    inside.gain = 0;
    return { shape: 'shield', pose: inside };
  }

  /**
   * A direct way between two stops that are far apart, used by the menu. Every
   * object is made of the same particles, so any of them can turn into any other.
   */
  leap(from: number, to: number, k: number, overlay: Overlay): Frame {
    const marks = this.marks;
    marks.bengaluru = marks.riyadh = marks.face = marks.skills = marks.projects = marks.satellite = null;
    const { live, layout: L } = this;
    const t = live.time;
    const e = ease(k);
    const a = this.resting(from);
    const b = this.resting(to);
    const [ax, ay] = bend(from);
    const [bx, by] = bend(to);
    // The stars end up where they would be after the long way round, but move much less.
    const way = Math.sign(to - from);
    const full = (to - from) * 0.62;
    const short = full - way * Math.max(0, Math.floor(Math.abs(full) - 0.7));
    const f: Frame = {
      time: t,
      solids: [],
      cloud: null,
      hole: null,
      sparks: null,
      mesh: null,
      glow: mix(from === 0 ? 0.3 : 0.95, to === 0 ? 0.3 : 0.95, e),
      travel: from * 0.62 + short * e + t * 0.006,
      streak: way * 0.08 * Math.sin(Math.PI * k) ** 2,
      pan: [26 * Math.sin(t * 0.33) + mix(ax, bx, e), 16 * Math.sin(t * 0.27) + mix(ay, by, e)],
      rain: live.rain,
      wink: live.wink,
    };
    const into: Morph = { shape: b.shape, pose: b.pose, amount: Math.max(k, 1e-4), stagger: 0.4, swirl: 1.1, bow: 0 };
    if (from === ALL_PROJECTS || to === ALL_PROJECTS) marks.projects = this.points(from === ALL_PROJECTS ? a.pose : b.pose);
    if (from === 1) this.lights(a.pose, 1 - ease(k, 0, 0.14));
    if (to === 1) this.lights(b.pose, ease(k, 0.8, 1));

    if (from === 0 || to === 0) {
      // The galaxy adds its particles up instead of sorting them by depth, so the two ways of drawing are blended.
      const spiral = this.density(760 * L.spot(0).k);
      const solid = from === 0 ? between(k, 0.86, 1) : 1 - between(k, 0, 0.14);
      const rest = from === 0 ? b : a;
      const cloudGain = Math.min(1, 2 * (1 - solid)) * 0.8;
      const cloudA = { ...a.pose, gain: a.pose.gain * (from === 0 ? 1 : cloudGain) };
      into.pose = { ...b.pose, gain: b.pose.gain * (to === 0 ? 1 : cloudGain) };
      if (solid < 1) f.cloud = { shape: a.shape, pose: cloudA, into, density: from === 0 ? mix(spiral, 3, ease(k, 0, 0.8)) : mix(3, spiral, ease(k, 0.2, 1)) };
      if (solid > 0) f.solids.push({ shape: rest.shape, pose: { ...rest.pose, gain: rest.pose.gain * Math.min(1, 2 * solid) } });
      const galaxy = from === 0 ? a.pose : b.pose;
      f.sparks = { pose: galaxy, alpha: from === 0 ? 1 - ease(k, 0, 0.3) : ease(k, 0.75, 1) };
    } else if (a.shape === 'network' && b.shape === 'network') {
      // Within the network, the camera moves instead.
      const pose = this.network(from - ALL_PROJECTS, to - ALL_PROJECTS, k);
      f.solids.push({ shape: 'network', pose });
      if (marks.projects) marks.projects = this.points(pose);
    } else {
      f.solids.push({ ...a, into });
    }

    const moonGain = from === 1 ? 1 - ease(k, 0, 0.3) : to === 1 ? ease(k, 0.7, 1) : 0;
    if (moonGain > 0) {
      const moon = this.moon(this.globe(1), moonGain);
      if (moon) f.solids.push(moon);
    }
    if (from === 12) f.hole = this.hole(1 - 0.92 * ease(k, 0, 0.7));
    if (to === 12) f.hole = this.hole(ease(k, 0.2, 1) * 0.94 + 0.06);
    const bracket = from === 2 ? 1 - k / 0.12 : to === 2 ? (k - 0.85) / 0.15 : 0;
    if (bracket > 0) this.brackets(overlay, bracket, L.spot(2));
    return f;
  }

  /** How strongly each particle of the galaxy counts, so it looks the same at any size and particle count. */
  private density(radius: number): number {
    return 0.16 * this.densityScale(radius);
  }
  densityScale: (radius: number) => number = () => 1;

  /** The five skill labels in orbit around the planet. */
  private ring(): { x: number; y: number; depth: number }[] {
    const o = this.planet();
    return skills.groups.map((_, i) => {
      const a = this.live.time * 0.32 + (i * 2 * Math.PI) / skills.groups.length;
      const v = rotated([Math.cos(a) * 1.72, 0, Math.sin(a) * 1.72], { ry: 0, rx: o.rx, rz: o.rz });
      const [x, y] = this.layout.toWindow((o.x + v[0] * o.scale) * 150, -(o.y + v[1] * o.scale) * 150);
      return { x, y, depth: v[2] };
    });
  }
}

/**
 * How the globe turns while it rests. It moves slowly while the two cities face
 * the visitor and faster when they are on the far side, so their lights are in
 * view most of the time. `seconds` starts at 0 when Earth is reached.
 */
export const globeTurn = (seconds: number): number => {
  const [a, b] = [0.3, 0.2];
  const rate = Math.sqrt(a * a - b * b);
  const start = 2 * Math.atan(Math.sqrt((a + b) / (a - b)) * Math.tan(-0.4 / 2)) / rate;
  const half = ((seconds + start) * rate) / 2;
  const laps = Math.round(half / Math.PI);
  const angle = 2 * Math.atan(Math.sqrt((a - b) / (a + b)) * Math.tan(half - laps * Math.PI)) + laps * 2 * Math.PI;
  return angle - (BENGALURU.lon + RIYADH.lon) / 2;
};
