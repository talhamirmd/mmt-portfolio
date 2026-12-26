/**
 * Building blocks for the particle shapes. Runs inside the worker.
 * Every shape is a cloud of surface points with a position, a normal, a
 * brightness and a colour. Points are spread evenly (not at random), so the
 * objects look solid instead of full of holes.
 */

export const TEXTURE_WIDTH = 512;

export type Rgb = readonly [number, number, number];
export type Vec3 = [number, number, number];

/** How a point behaves in the shader. Stored in the alpha byte of the normal. */
export const enum Kind {
  /** Hidden when it faces away. */
  Solid = 0,
  /** Seen from both sides, evenly lit. */
  TwoSided = 128,
  /** Part of the green tick on the shield. */
  Tick = 255,
}

export interface ShapeData {
  /** x, y, z, brightness */
  position: Float32Array;
  /** normal packed to 0..255, then the kind */
  normal: Uint8Array;
  /** r, g, b, then a spare value (the eyelid position on the face) */
  color: Uint8Array;
}

/** Small seeded random generator. The same seed always gives the same shape. */
export const random = (seed: number) => (): number => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);

export const normalize = (v: Vec3): Vec3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

const G = 1.324717957244746;
/** Evenly spread pairs of numbers in 0..1 (the R2 sequence). */
export const spreadU = (i: number): number => (0.5 + i / G) % 1;
export const spreadV = (i: number): number => (0.5 + i / (G * G)) % 1;

/** Shares `total` points between parts, in proportion to their weights. */
export const share = (total: number, weights: number[]): number[] => {
  const sum = weights.reduce((a, b) => a + b, 0);
  let done = 0;
  let acc = 0;
  return weights.map((w) => {
    acc += w;
    const n = Math.round((acc / sum) * total) - done;
    done += n;
    return n;
  });
};

export class Cloud {
  readonly p: Float32Array;
  readonly n: Float32Array;
  readonly c: Float32Array;
  readonly kind: Uint8Array;
  readonly spare: Uint8Array;
  size = 0;

  constructor(readonly capacity: number) {
    this.p = new Float32Array(capacity * 4);
    this.n = new Float32Array(capacity * 3);
    this.c = new Float32Array(capacity * 3);
    this.kind = new Uint8Array(capacity);
    this.spare = new Uint8Array(capacity);
  }

  add(x: number, y: number, z: number, nx: number, ny: number, nz: number, light: number, color: Rgb, kind: Kind = Kind.Solid): void {
    if (this.size >= this.capacity) return;
    const i = this.size++;
    this.p.set([x, y, z, light], i * 4);
    this.n.set([nx, ny, nz], i * 3);
    this.c.set(color, i * 3);
    this.kind[i] = kind;
  }

  /** Packs the cloud for the GPU, ordered so that neighbours stay together when one shape becomes the next. */
  pack(orderBy: 'y' | 'z', seed: number): ShapeData {
    const count = this.size;
    const rnd = random(seed);
    const axis = orderBy === 'y' ? 1 : 2;
    const keys = new Float32Array(count);
    for (let i = 0; i < count; i++) keys[i] = this.p[i * 4 + axis] + rnd() * 0.55;
    const order = new Uint32Array(count).map((_, i) => i).sort((a, b) => keys[a] - keys[b]);

    const texels = Math.ceil(this.capacity / TEXTURE_WIDTH) * TEXTURE_WIDTH;
    const position = new Float32Array(texels * 4);
    const normal = new Uint8Array(texels * 4);
    const color = new Uint8Array(texels * 4);
    const byte = (v: number): number => Math.round(clamp(v) * 255);
    for (let k = 0; k < count; k++) {
      const i = order[k];
      position.set(this.p.subarray(i * 4, i * 4 + 4), k * 4);
      for (let a = 0; a < 3; a++) {
        normal[k * 4 + a] = byte(this.n[i * 3 + a] * 0.5 + 0.5);
        color[k * 4 + a] = byte(this.c[i * 3 + a]);
      }
      normal[k * 4 + 3] = this.kind[i];
      color[k * 4 + 3] = this.spare[i];
    }
    return { position, normal, color };
  }
}

/* ---------- surfaces ---------- */

/** Points spread evenly over a sphere. */
export const onSphere = (n: number, visit: (x: number, y: number, z: number) => void): void => {
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n;
    const r = Math.sqrt(1 - y * y);
    const a = i * golden;
    visit(Math.cos(a) * r, y, Math.sin(a) * r);
  }
};

export const sphere = (o: Cloud, n: number, c: Readonly<Vec3>, radius: number, light: number, color: Rgb): void =>
  onSphere(n, (x, y, z) => o.add(c[0] + x * radius, c[1] + y * radius, c[2] + z * radius, x, y, z, light, color));

/** A box. `light` may depend on the point, measured from the middle of the box, and on the side's axis. */
export const box = (
  o: Cloud,
  n: number,
  c: Readonly<Vec3>,
  half: Readonly<Vec3>,
  color: Rgb,
  light: (p: Vec3, axis: number) => number,
): void => {
  const sides: [number, number][] = [];
  const areas: number[] = [];
  for (let axis = 0; axis < 3; axis++)
    for (const sign of [-1, 1]) {
      sides.push([axis, sign]);
      areas.push(half[(axis + 1) % 3] * half[(axis + 2) % 3]);
    }
  share(n, areas).forEach((count, k) => {
    const [axis, sign] = sides[k];
    const u = (axis + 1) % 3;
    const v = (axis + 2) % 3;
    for (let i = 0; i < count; i++) {
      const p: Vec3 = [0, 0, 0];
      const q: Vec3 = [0, 0, 0];
      p[axis] = sign * half[axis];
      p[u] = (spreadU(i) * 2 - 1) * half[u];
      p[v] = (spreadV(i) * 2 - 1) * half[v];
      q[axis] = sign;
      o.add(c[0] + p[0], c[1] + p[1], c[2] + p[2], q[0], q[1], q[2], light(p, axis), color);
    }
  });
};

/** A round tube through a list of points. */
export const tube = (o: Cloud, n: number, points: Readonly<Vec3>[], radius: number, light: number, color: Rgb): void => {
  const lengths = points.slice(1).map((b, i) => Math.hypot(b[0] - points[i][0], b[1] - points[i][1], b[2] - points[i][2]));
  share(n, lengths).forEach((count, k) => {
    const a = points[k];
    const b = points[k + 1];
    const d: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const w = normalize(d);
    const u = normalize(Math.abs(w[1]) < 0.9 ? [w[2], 0, -w[0]] : [0, -w[2], w[1]]);
    const v: Vec3 = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]];
    for (let i = 0; i < count; i++) {
      const t = spreadU(i);
      const angle = spreadV(i) * Math.PI * 2;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const q: Vec3 = [u[0] * cos + v[0] * sin, u[1] * cos + v[1] * sin, u[2] * cos + v[2] * sin];
      o.add(a[0] + d[0] * t + q[0] * radius, a[1] + d[1] * t + q[1] * radius, a[2] + d[2] * t + q[2] * radius, q[0], q[1], q[2], light, color);
    }
  });
};

/** The side of an upright cylinder or cone. */
export const cylinder = (
  o: Cloud,
  n: number,
  center: readonly [number, number],
  from: { y: number; r: number },
  to: { y: number; r: number },
  color: Rgb,
  light: (t: number) => number,
): void => {
  for (let i = 0; i < n; i++) {
    const t = spreadU(i);
    const a = spreadV(i) * Math.PI * 2;
    const r = from.r + (to.r - from.r) * t;
    o.add(center[0] + Math.cos(a) * r, from.y + (to.y - from.y) * t, center[1] + Math.sin(a) * r, Math.cos(a), 0, Math.sin(a), light(t), color);
  }
};
