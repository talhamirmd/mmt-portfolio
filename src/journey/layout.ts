import type { View } from '../engine/types';
import { clamp, mix } from './maths';

/** Tall layout: phones and upright tablets. The same rule is in main.css. */
export const TALL_QUERY = '(max-width: 820px), (max-aspect-ratio: 1/1)';

export interface Spot {
  /** Distance from the middle of the window, in design pixels. */
  x: number;
  y: number;
  /** Size of the object compared with the design. */
  k: number;
}

/** The page with all projects. */
export const ALL_PROJECTS = 6;

/** A free part of the window, in css pixels. */
export interface Area {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Resting place of each object in the 1920 x 1080 design, and how far it reaches from its middle. `low`: up and down, when that is less. */
const DESIGN: { x: number; y: number; reach: number; low?: number }[] = [
  { x: 1260, y: 560, reach: 520 }, // galaxy
  { x: 1330, y: 560, reach: 425 }, // Earth
  { x: 1390, y: 545, reach: 485 }, // face, brackets and the label below
  { x: 1340, y: 520, reach: 400 }, // cap
  { x: 1440, y: 560, reach: 400 }, // satellite
  { x: 520, y: 575, reach: 440 }, // planet
  { x: 960, y: 620, reach: 640, low: 400 }, // all projects
  { x: 1330, y: 540, reach: 330 }, // the four projects
  { x: 1330, y: 540, reach: 330 },
  { x: 1330, y: 540, reach: 330 },
  { x: 1330, y: 540, reach: 330 },
  { x: 1360, y: 560, reach: 400 }, // shield
  { x: 1350, y: 560, reach: 330 }, // black hole
];

/** Turns places in the design into places in this window. */
export class Layout {
  constructor(
    readonly view: View,
    readonly tall: boolean,
    /** Tall layout only: where the free space above each section's text ends, in css pixels. */
    private readonly textTops: readonly number[] = [],
    /** Wide layout only: the space between the cards on the page with all projects. */
    private readonly betweenCards: Area | null = null,
    readonly headerHeight = 64,
  ) {}

  static unitFor(width: number, height: number, tall: boolean): number {
    return tall ? Math.min(width / 1000, height / 1150) : Math.min(width / 1920, height / 1080);
  }

  /** Where stop `i` rests. */
  spot(i: number): Spot {
    const d = DESIGN[clamp(Math.round(i), 0, DESIGN.length - 1)];
    const { width, height, unit } = this.view;
    const free = this.tall ? this.aboveText(i) : i === ALL_PROJECTS ? this.betweenCards : null;
    if (!free) return { x: ((d.x - 960) * width) / 1920 / unit, y: ((d.y - 540) * height) / 1080 / unit, k: 1 };
    const k = clamp(Math.min((free.right - free.left) / d.reach, (free.bottom - free.top) / (d.low ?? d.reach)) / 2 / unit, 0.3, 1.15);
    return { x: (free.left + free.right - width) / 2 / unit, y: (free.top + free.bottom - height) / 2 / unit, k };
  }

  /** The free space between the menu and the text of a stop, in the tall layout. */
  private aboveText(i: number): Area {
    const { width, height } = this.view;
    // On a phone held sideways, there is room next to the short title of the page with all projects.
    const left = i === ALL_PROJECTS && width > height ? width * 0.45 : 0;
    return { left, top: this.headerHeight, right: width, bottom: Math.max(this.headerHeight + 120, this.textTops[i] ?? height * 0.5) };
  }

  /** The point the camera flies through: the middle of the window, or of the free space above the text. */
  through(i: number): Spot {
    return this.tall ? { ...this.spot(i), x: 0 } : { x: 0, y: 0, k: 1 };
  }

  static mix(a: Spot, b: Spot, k: number): Spot {
    return { x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), k: mix(a.k, b.k, k) };
  }

  /** Design units from the middle to css pixels in the window. */
  toWindow(x: number, y: number): [number, number] {
    const { width, height, unit } = this.view;
    return [width / 2 + x * unit, height / 2 + y * unit];
  }
}
