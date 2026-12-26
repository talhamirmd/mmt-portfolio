import type { ShapeName } from './shapes/messages';

export type CloudName = ShapeName | 'terminal';

/** Where an object is and how it is lit. Positions use design units: 150 design pixels = 1. */
export interface Pose {
  ry: number;
  rx: number;
  rz: number;
  x: number;
  y: number;
  z: number;
  scale: number;
  ambient: number;
  diffuse: number;
  gamma: number;
  contrast: number;
  light: readonly [number, number, number];
  gain: number;
  /** The green tick is visible left of this line. */
  tick: number;
  rim: number;
}

export interface Morph {
  shape: CloudName;
  pose: Pose;
  /** 0 to 1 */
  amount: number;
  stagger: number;
  swirl: number;
  bow: number;
}

export interface Draw {
  shape: CloudName;
  pose: Pose;
  into?: Morph;
}

/** Everything needed to draw one moment. */
export interface Frame {
  time: number;
  /** Solid objects, sorted out by depth. */
  solids: Draw[];
  /** The galaxy, or the terminal text turning into it. */
  cloud: (Draw & { density: number }) | null;
  hole: { x: number; y: number; size: number; alpha: number } | null;
  sparks: { pose: Pose; alpha: number } | null;
  mesh: { pose: Pose; alpha: number; scan: number } | null;
  glow: number;
  /** How far the stars have moved, how much they stretch, and their sideways drift. */
  travel: number;
  streak: number;
  pan: readonly [number, number];
  rain: number;
  wink: number;
}

/** The window, measured in css pixels and in design units. */
export interface View {
  width: number;
  height: number;
  /** css pixels per design pixel */
  unit: number;
  ratio: number;
}
