import { Cloud, clamp, normalize, spreadU, spreadV, type Rgb, type Vec3 } from './cloud';

/**
 * The generic MediaPipe face mesh (468 points), turned into an even skin of
 * points. Eyes, brows and lips are painted on from the mesh's own outlines.
 */

const WHITE: Rgb = [0.96, 0.96, 0.97];
const EYE_LEFT = [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7];
const EYE_RIGHT = [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249];
const BROW_LEFT = [70, 63, 105, 66, 107, 55, 65, 52, 53, 46];
const BROW_RIGHT = [300, 293, 334, 296, 336, 285, 295, 282, 283, 276];
const LIPS_OUTER = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146];
const LIPS_INNER = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95];
/** The eye that winks: upper lid first, then the lower lid from corner to corner. */
const WINK_EYE = [133, 173, 157, 158, 159, 160, 161, 246, 33, 7, 163, 144, 145, 153, 154, 155];

type Point2 = readonly [number, number];

export interface FaceMesh {
  vertices: Vec3[];
  normals: Vec3[];
  triangles: [number, number, number][];
}

/** What the page needs besides the points: the wire mesh and the place to fly through. */
export interface FaceExtras {
  /** x, y, z and normal of both ends of every edge: 12 numbers per edge. */
  edges: Float32Array;
  /** Centre of the eye that the camera flies through. */
  eye: Vec3;
  /** Height of the winking eye, so the lid line keeps its thickness. */
  lidHeight: number;
}

const inside = (poly: Point2[], x: number, y: number): boolean => {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit;
  }
  return hit;
};

const toOutline = (poly: Point2[], x: number, y: number): number => {
  let best = 9;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1));
    best = Math.min(best, Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t));
  }
  return best;
};

const center = (poly: Point2[]): Point2 => [
  poly.reduce((s, p) => s + p[0], 0) / poly.length,
  poly.reduce((s, p) => s + p[1], 0) / poly.length,
];

export const readMesh = (obj: string): FaceMesh => {
  const vertices: Vec3[] = [];
  const triangles: [number, number, number][] = [];
  for (const line of obj.split('\n')) {
    const w = line.trim().split(/\s+/);
    if (w[0] === 'v') vertices.push([+w[1], +w[2], +w[3]]);
    if (w[0] === 'f') triangles.push([parseInt(w[1], 10) - 1, parseInt(w[2], 10) - 1, parseInt(w[3], 10) - 1]);
  }
  // Centre the face and make it 2 units tall.
  const middle = [0, 1, 2].map((k) => {
    const all = vertices.map((v) => v[k]);
    return (Math.min(...all) + Math.max(...all)) / 2;
  });
  const half = Math.max(...vertices.map((v) => Math.abs(v[1] - middle[1])));
  for (const v of vertices) for (let k = 0; k < 3; k++) v[k] = (v[k] - middle[k]) / half;

  const normals = vertices.map((): Vec3 => [0, 0, 0]);
  for (const t of triangles) {
    const [a, b, c] = t.map((i) => vertices[i]);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const i of t) for (let k = 0; k < 3; k++) normals[i][k] += n[k];
  }
  return { vertices, triangles, normals: normals.map(normalize) };
};

export const face = (n: number, mesh: FaceMesh): { cloud: Cloud; extras: FaceExtras } => {
  const { vertices: V, normals: N } = mesh;
  const loop = (ids: number[]): Point2[] => ids.map((i) => [V[i][0], V[i][1]]);
  const eyes = [EYE_LEFT, EYE_RIGHT].map((ids) => ({ outline: loop(ids), middle: center(loop(ids)) }));
  const brows = [loop(BROW_LEFT), loop(BROW_RIGHT)];
  const lipsOuter = loop(LIPS_OUTER);
  const lipsInner = loop(LIPS_INNER);

  const paint = (x: number, y: number, z: number): number => {
    if (y > 0) {
      for (const { outline, middle } of eyes) {
        if (Math.abs(x - middle[0]) > 0.3 || Math.abs(y - middle[1]) > 0.2) continue;
        if (inside(outline, x, y)) {
          const r = Math.hypot(x - middle[0], y - middle[1]);
          return r < 0.022 ? 1.5 : r < 0.052 ? 0.1 : 1.15;
        }
        if (toOutline(outline, x, y) < 0.018) return 0.03;
      }
      if (z > -0.2) for (const b of brows) if (inside(b, x, y) || toOutline(b, x, y) < 0.008) return 0.1;
      return 0.9;
    }
    if (inside(lipsInner, x, y) || toOutline(lipsInner, x, y) < 0.01) return 0.04;
    return inside(lipsOuter, x, y) ? 0.55 : 0.9;
  };

  // The mesh has open eyes, so each one gets a slightly raised fan of triangles.
  type Corner = { p: Vec3; n: Vec3 };
  const FRONT: Vec3 = [0, 0, 1];
  const surface: [Corner, Corner, Corner][] = mesh.triangles.map(
    (t) => t.map((i) => ({ p: V[i], n: N[i] })) as [Corner, Corner, Corner],
  );
  for (const ids of [EYE_LEFT, EYE_RIGHT]) {
    const mid = [0, 1, 2].map((k) => ids.reduce((s, i) => s + V[i][k], 0) / ids.length) as Vec3;
    mid[2] += 0.02;
    ids.forEach((id, i) =>
      surface.push([
        { p: mid, n: FRONT },
        { p: V[id], n: FRONT },
        { p: V[ids[(i + 1) % ids.length]], n: FRONT },
      ]),
    );
  }

  // Eyelid data for the wink: how far each point sits between the top of the eye and its lower lid.
  const lid = loop(WINK_EYE);
  const lidMiddle = center(lid);
  const lidArea = lid.map(([x, y]): Point2 => [lidMiddle[0] + (x - lidMiddle[0]) * 1.18, lidMiddle[1] + (y - lidMiddle[1]) * 1.5]);
  const lidTop = Math.max(...lidArea.map((p) => p[1]));
  const lower = [8, 9, 10, 11, 12, 13, 14, 15, 0].map((i) => lid[i]);
  const lowerLid = (x: number): number => {
    if (x <= lower[0][0]) return lower[0][1];
    for (let i = 1; i < lower.length; i++) {
      const [a, b] = [lower[i - 1], lower[i]];
      if (x <= b[0]) return a[1] + ((x - a[0]) / (b[0] - a[0] || 1)) * (b[1] - a[1]);
    }
    return lower[lower.length - 1][1];
  };

  const depth = V.map((v) => v[2]);
  const back = Math.min(...depth);
  const front = Math.max(...depth);
  const area = surface.map(([a, b, c]) => {
    const u = [b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]];
    const v = [c.p[0] - a.p[0], c.p[1] - a.p[1], c.p[2] - a.p[2]];
    return Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
  });
  const total = area.reduce((s, x) => s + x, 0);

  const cloud = new Cloud(n);
  let at = 0;
  let covered = area[0];
  for (let i = 0; i < n; i++) {
    const target = ((i + 0.5) / n) * total;
    while (covered < target && at < surface.length - 1) covered += area[++at];
    const [a, b, c] = surface[at];
    let u = spreadU(i);
    let v = spreadV(i);
    if (u + v > 1) {
      u = 1 - u;
      v = 1 - v;
    }
    const w = 1 - u - v;
    const mix = (k: number, key: 'p' | 'n'): number => a[key][k] * w + b[key][k] * u + c[key][k] * v;
    const p: Vec3 = [mix(0, 'p'), mix(1, 'p'), mix(2, 'p')];
    const q = normalize([mix(0, 'n'), mix(1, 'n'), mix(2, 'n')]);
    const edge = clamp(((p[2] - back) / (front - back) - 0.03) / 0.3);
    const forehead = clamp((0.98 - p[1]) / 0.22);
    const light = paint(p[0], p[1], p[2]) * edge * edge * (3 - 2 * edge) * (0.25 + 0.75 * forehead);
    cloud.add(p[0], p[1], p[2], q[0], q[1], q[2], light, WHITE);
    if (p[2] > 0 && inside(lidArea, p[0], p[1])) {
      const t = clamp((lidTop - p[1]) / Math.max(0.02, lidTop - lowerLid(p[0])), 0, 1.2);
      cloud.spare[i] = 1 + Math.round((t / 1.2) * 254);
    }
  }

  const seen = new Set<string>();
  const edges: number[] = [];
  for (const t of mesh.triangles)
    for (let k = 0; k < 3; k++) {
      const a = Math.min(t[k], t[(k + 1) % 3]);
      const b = Math.max(t[k], t[(k + 1) % 3]);
      if (seen.has(`${a}-${b}`)) continue;
      seen.add(`${a}-${b}`);
      edges.push(...V[a], ...V[b], ...N[a], ...N[b]);
    }
  const eye = [0, 1, 2].map((k) => [33, 133, 159, 145].reduce((s, i) => s + V[i][k], 0) / 4) as Vec3;
  return { cloud, extras: { edges: new Float32Array(edges), eye, lidHeight: lidTop - lidMiddle[1] + 0.03 } };
};
