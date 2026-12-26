/** Small lights, thin lines and the tail of a shooting star. The page places them itself, anew in every frame. */
const MAX_GLINTS = 1024;
const MAX_LINES = 32;
/** Has to match LIGHT_FRAGMENT in shaders.ts. */
export const SPOTS = 4;

export class Overlay {
  readonly glintAt = new Float32Array(MAX_GLINTS * 2);
  readonly glintColor = new Float32Array(MAX_GLINTS * 3);
  readonly lineEnds = new Float32Array(MAX_LINES * 4);
  readonly lineInk = new Float32Array(MAX_LINES * 4);
  readonly lineBehind = new Float32Array(MAX_LINES);
  glints = 0;
  lines = 0;
  /** Shooting star: its head, then the way back to the end of its tail, in css pixels. */
  readonly tail: [number, number, number, number] = [0, 0, 1, 1];
  tailLight = 0;
  /** Round parts of the scene that turn green: middle and radius in css pixels, then how strongly. */
  readonly spots = new Float32Array(SPOTS * 4);

  clear(): void {
    this.glints = 0;
    this.lines = 0;
    this.tailLight = 0;
    this.spots.fill(0);
  }

  spot(i: number, x: number, y: number, radius: number, strength: number): void {
    if (i < SPOTS) this.spots.set([x, y, radius, strength], i * 4);
  }

  /** A small soft light that shines through the commands at a css position. */
  glint(x: number, y: number, r: number, g: number, b: number): void {
    if (this.glints >= MAX_GLINTS) return;
    const i = this.glints++;
    this.glintAt[i * 2] = x;
    this.glintAt[i * 2 + 1] = y;
    this.glintColor.set([r, g, b], i * 3);
  }

  line(x1: number, y1: number, x2: number, y2: number, r: number, g: number, b: number, radius: number, behind = false): void {
    if (this.lines >= MAX_LINES) return;
    const i = this.lines++;
    this.lineEnds.set([x1, y1, x2, y2], i * 4);
    this.lineInk.set([r, g, b, radius], i * 4);
    this.lineBehind[i] = behind ? 1 : 0;
  }
}
