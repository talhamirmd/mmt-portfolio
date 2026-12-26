import { clamp, ease, easeOut } from '../journey/maths';
import type { Stage } from '../journey/stage';
import type { Overlay } from './overlay';

interface Star {
  x: number;
  y: number;
  /** Direction, and speed in design pixels per second. */
  dx: number;
  dy: number;
  speed: number;
  tail: number;
  age: number;
}

interface Burst {
  x: number;
  y: number;
  age: number;
  pieces: { angle: number; reach: number; x: number; y: number; light: number }[];
}

const LIFE = 1.5;
const random = (from: number, to: number): number => from + Math.random() * (to - from);

/** A shooting star every three to five seconds. They pass behind the objects. */
export class ShootingStars {
  private star: Star | null = null;
  private wait = 2.2;
  private readonly bursts: Burst[] = [];
  enabled = true;

  advance(dt: number, stage: Stage): void {
    for (const b of this.bursts) b.age += dt;
    while (this.bursts[0]?.age > LIFE) this.bursts.shift();
    if (this.star) {
      this.star.age += dt;
      if (this.star.age > LIFE) this.star = null;
    }
    this.wait -= dt;
    if (this.wait > 0 || !this.enabled) return;
    this.wait = random(3, 5);
    this.star = this.launch(stage);
  }

  /** Starts at the top or at a side, and crosses a part of the sky. */
  private launch(stage: Stage): Star {
    const { width, height, unit } = stage.engine.view;
    const [w, h] = [width / unit, height / unit];
    const right = Math.random() < 0.5;
    const steep = random(0.28, 0.85);
    const length = Math.hypot(1, steep);
    const side = Math.random() < 0.3;
    return {
      x: side ? (right ? -20 : w + 20) : right ? random(-0.05, 0.6) * w : random(0.4, 1.05) * w,
      y: side ? random(0.05, 0.45) * h : -20,
      dx: (right ? 1 : -1) / length,
      dy: steep / length,
      speed: random(430, 860) * Math.min(1, w / 1400),
      tail: random(230, 430) * Math.min(1, w / 1200),
      age: 0,
    };
  }

  private head(star: Star, unit: number): [number, number] {
    const way = star.speed * star.age;
    return [(star.x + star.dx * way) * unit, (star.y + star.dy * way) * unit];
  }

  /** True when a click or touch at this place would catch the star. */
  isAt(x: number, y: number, stage: Stage, reach: number): boolean {
    const star = this.star;
    if (!star || star.age < 0.05) return false;
    const { unit } = stage.engine.view;
    const [hx, hy] = this.head(star, unit);
    const back = star.tail * Math.min(1, star.age * 3) * 0.6 * unit;
    const along = clamp((hx - x) * star.dx + (hy - y) * star.dy, 0, back);
    return Math.hypot(hx - star.dx * along - x, hy - star.dy * along - y) < reach;
  }

  /** True while a star is crossing the window. */
  isVisible(stage: Stage): boolean {
    const star = this.star;
    if (!star || star.age < 0.05 || star.age > LIFE - 0.2) return false;
    const { width, height, unit } = stage.engine.view;
    const [x, y] = this.head(star, unit);
    return x > 0 && x < width && y > 0 && y < height;
  }

  /** Breaks the star apart. The pieces gather in `target`, where the message appears. */
  catch(stage: Stage, target: { left: number; top: number; width: number; height: number }): void {
    const { unit } = stage.engine.view;
    const [x, y] = this.star ? this.head(this.star, unit) : [stage.engine.view.width / 2, stage.engine.view.height / 3];
    this.star = null;
    this.bursts.push({
      x,
      y,
      age: 0,
      pieces: Array.from({ length: 320 }, (_, i) => ({
        angle: Math.random() * Math.PI * 2,
        reach: (Math.sqrt(Math.random()) * 190 + 20) * unit,
        x: target.left + Math.random() * target.width,
        y: target.top + Math.random() * target.height,
        light: 0.6 + 0.4 * (i % 3),
      })),
    });
  }

  readonly paint = (overlay: Overlay, stage: Stage): void => {
    const { unit } = stage.engine.view;
    const star = this.star;
    if (star) {
      const [x, y] = this.head(star, unit);
      const life = Math.min(1, (LIFE - star.age) / 0.6);
      const tail = star.tail * Math.min(1, star.age * 3) * unit;
      // Its light glides over the commands behind it.
      overlay.tail.splice(0, 4, x, y, -star.dx * tail, -star.dy * tail);
      overlay.tailLight = life;
      const thick = Math.max(0.4, unit * 0.8);
      overlay.line(x - star.dx * tail * 0.55, y - star.dy * tail * 0.55, x, y, 0.28 * life, 0.33 * life, 0.38 * life, thick, true);
      overlay.line(x - star.dx * tail * 0.2, y - star.dy * tail * 0.2, x, y, 0.5 * life, 0.52 * life, 0.52 * life, thick, true);
      overlay.line(x, y, x, y, life, life, life, 3 * thick, true);
    }
    for (const b of this.bursts) {
      const out = easeOut(b.age / 0.45);
      const home = ease(b.age, 0.35, 1.15);
      const fade = 1 - clamp((b.age - 1.15) / 0.35);
      for (const p of b.pieces) {
        const x = (b.x + Math.cos(p.angle) * p.reach * out) * (1 - home) + p.x * home;
        const y = (b.y + Math.sin(p.angle) * p.reach * out) * (1 - home) + p.y * home;
        const light = fade * p.light;
        overlay.glint(x, y, (0.95 - 0.5 * out) * light, light, (1 - 0.3 * out) * light);
      }
    }
  };
}
