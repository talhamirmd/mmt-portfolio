import { Cloud, Kind, box, clamp, cylinder, normalize, onSphere, random, share, sphere, spreadU, spreadV, tube, type Rgb, type Vec3 } from './cloud';

const WHITE: Rgb = [0.96, 0.96, 0.97];
const GREY: Rgb = [0.6, 0.62, 0.68];
const GREEN: Rgb = [0.41, 0.96, 0.67];
const PANEL: Rgb = [0.55, 0.66, 0.88];
const RING: Rgb = [0.72, 0.7, 0.68];

/** Two bright arms, two faint ones, a small warm core and thin, sharp edges. */
export const galaxy = (n: number): Cloud => {
  const o = new Cloud(n);
  const r01 = random(4);
  const gauss = (): number => Math.sqrt(-2 * Math.log(1 - r01())) * Math.cos(2 * Math.PI * r01());
  for (let i = 0; i < n; i++) {
    let r = -0.2 * Math.log((1 - r01()) * (1 - r01())) + 0.02;
    if (r > 1.25) r = r01() * 1.2 + 0.03;
    const main = r01() < 0.8;
    const scattered = r01() < 0.1;
    const core = r01() < 0.1;
    const arm = (main ? 0 : Math.PI / 2) + (r01() < 0.5 ? Math.PI : 0);
    let angle = arm + 2.35 * Math.log(r / 0.05 + 1) + gauss() * (main ? 0.085 : 0.12) * (1 + 0.1 / (r + 0.12));
    if (scattered) angle = r01() * Math.PI * 2;
    let x = Math.cos(angle) * r;
    let z = Math.sin(angle) * r;
    let y = gauss() * 0.01;
    let light = (0.55 + 0.75 * r01() ** 2) * (main ? 1 : 0.55) * (scattered ? 0.35 : 1);
    if (core) {
      x = gauss() * 0.05;
      y = gauss() * 0.035;
      z = gauss() * 0.05;
      light = 1 + 0.4 * r01();
    }
    const k = clamp(Math.hypot(x, z) / 0.4);
    const color: Rgb = core ? [1, 0.91, 0.76] : [1 + (0.62 - 1) * k, 0.86 + (0.76 - 0.86) * k, 0.66 + (1 - 0.66) * k];
    o.add(x, y, z, 0, 1, 0, light, color, Kind.TwoSided);
  }
  return o;
};

/** A small sphere with soft craters. */
export const moon = (n: number): Cloud => {
  const o = new Cloud(n);
  const r01 = random(21);
  const craters = Array.from({ length: 26 }, () => {
    const d = normalize([r01() - 0.5, r01() - 0.5, r01() - 0.5]);
    return { d, edge: Math.cos(0.1 + r01() * 0.24) };
  });
  onSphere(n, (x, y, z) => {
    let light = 0.8;
    for (const { d, edge } of craters) if (x * d[0] + y * d[1] + z * d[2] > edge) light *= 0.55;
    o.add(x, y, z, x, y, z, light, [0.86, 0.86, 0.88]);
  });
  return o;
};

export const cap = (n: number): Cloud => {
  const o = new Cloud(n);
  const [board, band, button, cord, tassel] = share(n, [61, 30, 0.9, 2.6, 2.6]);
  box(o, board, [0, 0.32, 0], [1, 0.045, 1], WHITE, (p, axis) =>
    axis === 1 ? (Math.abs(p[0]) > 0.93 || Math.abs(p[2]) > 0.93 ? 1.1 : 0.5) : 1.1,
  );
  cylinder(o, band, [0, 0], { y: 0.28, r: 0.6 }, { y: -0.34, r: 0.63 }, GREY, (t) => (t > 0.8 ? 0.95 : 0.66));
  sphere(o, button, [0, 0.39, 0], 0.07, 1, WHITE);
  tube(o, cord, [[0, 0.39, 0], [0.5, 0.39, 0.5], [0.97, 0.385, 0.97], [1.02, 0.1, 1.02], [1.02, -0.28, 1.02]], 0.035, 1.3, WHITE);
  cylinder(o, tassel, [1.02, 1.02], { y: -0.28, r: 0.045 }, { y: -0.64, r: 0.1 }, WHITE, () => 1.25);
  return o;
};

export const satellite = (n: number): Cloud => {
  const o = new Cloud(n);
  const [body, arms, panels, dish, mast, bulb, aerial, tip] = share(n, [18, 0.8, 34, 30, 1.2, 0.6, 0.6, 0.4]);
  box(o, body, [0, 0, 0], [0.26, 0.34, 0.26], WHITE, (p, axis) => {
    const u = (axis + 1) % 3;
    return Math.abs(p[1]) < 0.02 || (Math.abs(p[u]) > 0.24 && u !== 1) ? 0.4 : 0.95;
  });
  for (const side of [-1, 1]) {
    tube(o, Math.floor(arms / 2), [[side * 0.26, 0, 0], [side * 0.46, 0, 0]], 0.03, 1, WHITE);
    box(o, Math.floor(panels / 2), [side, 0, 0], [0.56, 0.34, 0.018], PANEL, (p, axis) =>
      axis === 2 ? (Math.abs((p[0] + 0.56) % 0.28) < 0.03 ? 0.3 : 1.25) : 1,
    );
  }
  for (let i = 0; i < dish; i++) {
    const front = i % 2 === 0;
    const r = Math.sqrt(spreadU(i)) * 0.27;
    const a = spreadV(i) * Math.PI * 2;
    const z = 0.62 - 0.17 * (1 - (r / 0.27) ** 2);
    const q = normalize([-Math.cos(a) * r * 1.6, -Math.sin(a) * r * 1.6, 1]);
    if (front) o.add(Math.cos(a) * r, Math.sin(a) * r, z, q[0], q[1], q[2], r > 0.25 ? 1.1 : 0.85, WHITE);
    else o.add(Math.cos(a) * r, Math.sin(a) * r, z - 0.02, -q[0], -q[1], -q[2], 0.6, WHITE);
  }
  tube(o, mast, [[0, 0, 0.26], [0, 0, 0.85]], 0.018, 1, WHITE);
  sphere(o, bulb, [0, 0, 0.86], 0.045, 1.2, PANEL);
  tube(o, aerial, [[0, 0.34, 0], [0, 0.72, 0]], 0.013, 1, WHITE);
  sphere(o, tip, [0, 0.74, 0], 0.035, 1.2, PANEL);
  while (o.size < n) o.add(0, 0.74, 0, 0, 1, 0, 1, PANEL);
  return o;
};

/** Ringed planet with cloud bands and two storms. */
export const planet = (n: number): Cloud => {
  const o = new Cloud(n);
  const [ball, ring] = share(n, [34, 66]);
  onSphere(ball, (x, y, z) => {
    const p: Vec3 = [x * 0.68, y * 0.64, z * 0.68];
    const a = Math.atan2(p[0], p[2]);
    const bands = 0.55 + 0.35 * Math.sin(y * 17 + 0.5 * Math.sin(y * 31)) + 0.1 * Math.sin(y * 47);
    let light = (0.4 + 0.75 * bands) * (1 + 0.38 * Math.sin(a * 2 + p[1] * 9) * Math.cos(a * 3 - p[1] * 5));
    if (((a - 0.5) / 0.42) ** 2 + ((p[1] + 0.2) / 0.12) ** 2 < 1) light = 1.35;
    if (((a + 2.4) / 0.35) ** 2 + ((p[1] - 0.18) / 0.1) ** 2 < 1) light = 0.12;
    o.add(p[0], p[1], p[2], x, y, z, light, WHITE);
  });
  const inner = 0.92 ** 2;
  const outer = 1.64 ** 2;
  for (let i = 0; o.size < o.capacity; i++) {
    const r = Math.sqrt(inner + (outer - inner) * spreadU(i));
    if (Math.abs(r - 1.33) < 0.03) continue; // the gap in the ring
    const a = spreadV(i) * Math.PI * 2;
    const stripes = 0.55 + 0.45 * Math.sin(r * 38);
    const clumps = 0.7 + (Math.sin(a * 3 + r * 9) > 0.25 ? 0.75 * (0.6 + 0.4 * Math.sin(a * 7)) : 0);
    o.add(Math.sin(a) * r, i % 2 ? 0.004 : -0.004, Math.cos(a) * r, 0, i % 2 ? 1 : -1, 0, (0.26 + 0.5 * stripes) * clumps, RING, Kind.TwoSided);
    if (i > ring * 3) break;
  }
  return o;
};

/** The hub, then one large point per project. */
export const NODES: readonly Readonly<Vec3>[] = [
  [0, 0, 0.1],
  [-1.0, 0.58, 0.15],
  [1.0, 0.62, -0.1],
  [1.0, -0.6, 0.2],
  [-1.0, -0.62, -0.1],
];
export const NODE_RADIUS = 0.15;

export const network = (n: number): Cloud => {
  const o = new Cloud(n);
  const r01 = random(11);
  const small: { at: Vec3; radius: number }[] = [];
  for (let i = 0; i < 16; i++) {
    const d = normalize([r01() - 0.5, (r01() - 0.5) * 0.75, (r01() - 0.5) * 0.8]);
    const r = 0.62 + r01() * 0.5;
    small.push({ at: [d[0] * r, d[1] * r, d[2] * r], radius: 0.028 + r01() * 0.025 });
  }
  const [hub, nodes, dots, beams, threads, cross] = share(n, [23, 43, 14, 14, 9, 1]);
  sphere(o, hub, NODES[0], 0.3, 1, WHITE);
  for (let i = 1; i < 5; i++) {
    sphere(o, Math.floor(nodes / 4), NODES[i], NODE_RADIUS, 1, WHITE);
    tube(o, Math.floor(beams / 4), [NODES[0], NODES[i]], 0.016, 1.1, GREY);
  }
  small.forEach((dot, i) => {
    sphere(o, Math.floor(dots / 16), dot.at, dot.radius, 0.9, GREY);
    const nearest = NODES.reduce((best, q) => (distance(dot.at, q) < distance(dot.at, best) ? q : best), NODES[0]);
    tube(o, Math.floor(threads / 16), [dot.at, nearest], 0.006, 0.55, GREY);
    if (i % 5 === 0) tube(o, Math.floor(cross / 4), [dot.at, small[(i * 7 + 3) % 16].at], 0.005, 0.32, GREY);
  });
  while (o.size < n) {
    const i = o.size;
    const a = spreadU(i) * Math.PI * 2;
    o.add(Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.1, Math.cos(a), Math.sin(a), 0, 1, WHITE);
  }
  return o;
};

const distance = (a: Readonly<Vec3>, b: Readonly<Vec3>): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** A curved shield with a raised rim and a raised tick. */
export const shield = (n: number): Cloud => {
  const o = new Cloud(n);
  const halfWidth = (y: number): number =>
    y > 0.15 ? 0.8 + 0.05 * Math.sin((y - 0.15) * 3) : 0.8 * Math.sqrt(Math.max(0, 1 - ((0.15 - y) / 1.2) ** 2.1));
  const top = (x: number): number => 0.86 + 0.096 * Math.cos((x / 0.82) * Math.PI);
  const toSegment = (x: number, y: number, a: readonly number[], b: readonly number[]): number => {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy));
    return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t);
  };
  const inside = (x: number, y: number): number => Math.min(halfWidth(y) - Math.abs(x), top(x) - y, (y + 1.05) * 0.8);
  const [front, back, edge] = share(n, [58, 28, 14]);

  for (let i = 0, k = 0; k < front + back; i++) {
    const x = (spreadU(i) * 2 - 1) * 0.86;
    const y = -1.05 + spreadV(i) * 2.05;
    const e = inside(x, y);
    if (e < 0) continue;
    const tick = Math.min(toSegment(x, y, [-0.36, -0.02], [-0.09, -0.31]), toSegment(x, y, [-0.09, -0.31], [0.42, 0.32])) < 0.085;
    const rim = e < 0.1;
    const z = 0.24 * (1 - (x / 0.95) ** 2) + (rim ? 0.07 : 0) + (tick ? 0.07 : 0);
    const q = normalize([x * 0.75, y * 0.18, 1]);
    if (k++ % 3 === 2) o.add(x, y, z - 0.2, -q[0], -q[1], -1, 0.4, GREY);
    else if (tick) o.add(x, y, z, q[0], q[1], q[2], 1.25, GREEN, Kind.Tick);
    else o.add(x, y, z, q[0], q[1], q[2], rim ? 1 : 0.36, rim ? WHITE : GREY);
  }

  // The side wall follows the outline.
  const outline: [number, number][] = [];
  for (let i = 0; i <= 240; i++) {
    const y = -1.05 + (i / 240) * 2.05;
    const w = halfWidth(y);
    if (w > 0 && y <= top(w)) outline.push([w, y]);
  }
  for (let i = 240; i >= 0; i--) {
    const x = (i / 240) * 0.85;
    if (x <= halfWidth(top(x))) outline.push([x, top(x)]);
  }
  for (let i = 0; i < edge; i++) {
    const [px, y] = outline[Math.floor(spreadU(i) * outline.length)];
    const x = i % 2 ? px : -px;
    const q = normalize([x, y * 0.6, 0]);
    o.add(x, y, 0.24 * (1 - (x / 0.95) ** 2) + 0.07 - 0.27 * spreadV(i), q[0], q[1], q[2], 0.8, WHITE);
  }
  return o;
};
