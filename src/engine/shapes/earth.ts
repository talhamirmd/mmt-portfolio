import { Cloud, normalize, onSphere, random, type Rgb } from './cloud';

const LAND: Rgb = [0.96, 0.96, 0.97];
const OCEAN: Rgb = [0.36, 0.55, 0.92];

/** The Natural Earth land outlines, in TopoJSON form. */
interface Topology {
  transform: { scale: [number, number]; translate: [number, number] };
  arcs: [number, number][][];
  objects: { land: { geometries: { type: string; arcs: number[][][] | number[][] }[] } };
}

const COLS = 1440;
const ROWS = 720;

/** Fills the land outlines into a 1440 x 720 map: 1 is land, 0 is sea. */
export const landMap = (topology: Topology): Uint8Array => {
  const { scale, translate } = topology.transform;
  const arcs = topology.arcs.map((arc) => {
    let x = 0;
    let y = 0;
    return arc.map(([dx, dy]): [number, number] => {
      x += dx;
      y += dy;
      return [x * scale[0] + translate[0], y * scale[1] + translate[1]];
    });
  });
  const map = new Uint8Array(COLS * ROWS);

  const fillRing = (ids: number[]): void => {
    // Follow the coast as one line. Where it crosses the 180 degree meridian, keep counting past 180.
    const ring: [number, number][] = [];
    let shift = 0;
    let last: number | null = null;
    for (const id of ids)
      for (const [lon, lat] of id < 0 ? [...arcs[~id]].reverse() : arcs[id]) {
        if (last !== null && lon - last > 180) shift -= 360;
        if (last !== null && lon - last < -180) shift += 360;
        last = lon;
        ring.push([lon + shift, lat]);
      }
    // Antarctica goes all the way around the globe, so it closes at the pole.
    const [start, end] = [ring[0], ring[ring.length - 1]];
    if (Math.abs(end[0] - start[0]) > 300) ring.push([end[0], -90], [start[0], -90]);

    const crossings: number[][] = Array.from({ length: ROWS }, () => []);
    ring.forEach((to, i) => {
      const from = ring[(i + ring.length - 1) % ring.length];
      const p = [((from[0] + 180) / 360) * COLS, ((90 - from[1]) / 180) * ROWS];
      const q = [((to[0] + 180) / 360) * COLS, ((90 - to[1]) / 180) * ROWS];
      const [a, b] = p[1] < q[1] ? [p, q] : [q, p];
      for (let r = Math.max(0, Math.ceil(a[1] - 0.5)); r + 0.5 < b[1] && r < ROWS; r++)
        crossings[r].push(a[0] + ((r + 0.5 - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
    });
    crossings.forEach((xs, r) => {
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2)
        for (let c = Math.ceil(xs[i] - 0.5); c + 0.5 < xs[i + 1]; c++)
          map[r * COLS + (((c % COLS) + COLS) % COLS)] ^= 1; // a ring inside a ring is a lake
    });
  };

  for (const g of topology.objects.land.geometries) {
    const polygons = (g.type === 'Polygon' ? [g.arcs] : g.arcs) as number[][][];
    polygons.forEach((polygon) => polygon.forEach(fillRing));
  }
  return map;
};

export const earth = (n: number, land: Uint8Array): Cloud => {
  const o = new Cloud(n);
  // Slightly uneven, because a perfect pattern shows as stripes when the camera comes close.
  const uneven = random(21);
  const spacing = 0.7 * Math.sqrt((4 * Math.PI) / n);
  onSphere(n, (px, py, pz) => {
    const [x, y, z] = normalize([px + (uneven() - 0.5) * spacing, py + (uneven() - 0.5) * spacing, pz + (uneven() - 0.5) * spacing]);
    const row = Math.min(ROWS - 1, Math.floor((0.5 - Math.asin(y) / Math.PI) * ROWS));
    const col = Math.min(COLS - 1, Math.floor((Math.atan2(x, z) / (Math.PI * 2) + 0.5) * COLS));
    const isLand = land[row * COLS + col] === 1;
    o.add(x, y, z, x, y, z, isLand ? 1 : 0.16, isLand ? LAND : OCEAN);
  });
  return o;
};
