import type { Overlay } from '../engine/overlay';
import { ALL_PROJECTS, TALL_QUERY } from '../journey/layout';
import { mix } from '../journey/maths';
import type { Sections } from '../journey/sections';
import type { Stage } from '../journey/stage';

interface Card {
  link: HTMLAnchorElement;
  /** Lies over the project's point in the network, so that the point can be clicked as well. */
  target: HTMLElement;
  /** Where the line from that point ends, in css pixels. */
  end: { x: number; y: number };
  /** 0 to 1. Line and point turn green together with the card. */
  light: number;
}

const QUIET = [0.5, 0.52, 0.56];
const GREEN = [0.41, 0.96, 0.67];

/** The page with all projects: connects every card with its point in the network. */
export class ProjectMap {
  private readonly cards: Card[];

  constructor(
    private readonly stage: Stage,
    private readonly sections: Sections,
  ) {
    const area = document.getElementById('all-projects')!;
    this.cards = [...area.querySelectorAll<HTMLAnchorElement>('.card')].map((link) => {
      const target = document.createElement('div');
      target.className = 'poke';
      target.addEventListener('click', () => link.click());
      area.append(target);
      for (const element of [link, target]) {
        element.addEventListener('pointerenter', () => link.classList.add('lit'));
        element.addEventListener('pointerleave', () => link.classList.remove('lit'));
      }
      return { link, target, end: { x: 0, y: 0 }, light: 0 };
    });
    this.measure();
  }

  /** Reads where the cards are. The network takes the space between them. Runs right after `Sections.measure`, while nothing is moved. */
  measure(): void {
    const boxes = this.cards.map(({ link }) => link.getBoundingClientRect());
    const [first, second, third] = boxes;
    // Its small dots may reach a little higher and lower than the cards. That brings the points level with them.
    const over = (third.bottom - first.top) * 0.055;
    this.stage.betweenCards = matchMedia(TALL_QUERY).matches ? null : { left: first.right, top: first.top - over, right: second.left, bottom: third.bottom + over };
    this.cards.forEach((card, i) => {
      const { left, right, top, bottom } = boxes[i];
      card.end = { x: left < first.right ? right : left, y: (top + bottom) / 2 };
    });
  }

  /** Draws the lines, and the green light on a point. */
  readonly paint = (overlay: Overlay, { layout, engine, choreography }: Stage): void => {
    const { alpha, shift } = this.sections.textOf(ALL_PROJECTS);
    const { classList } = document.documentElement;
    // The secret code hides all text for a moment, so there is nothing to connect.
    if (alpha <= 0.01 || classList.contains('typing-code') || classList.contains('raining')) return;
    choreography.marks.projects?.forEach(({ x, y, radius }, i) => {
      const { end, light } = this.cards[i];
      overlay.spot(i, x, y, radius, light * alpha);
      const [dx, dy] = [end.x - x, end.y + shift - y];
      const start = (radius * 1.12) / Math.hypot(dx, dy);
      if (layout.tall || start > 1) return;
      const [r, g, b] = QUIET.map((tone, c) => alpha * mix(tone, GREEN[c], light));
      overlay.line(x + dx * start, y + dy * start, x + dx, y + dy, r, g, b, 0.75 / engine.view.ratio);
    });
  };

  /** Runs once per frame. */
  update(dt: number): void {
    const { alpha } = this.sections.textOf(ALL_PROJECTS);
    const points = alpha > 0.5 ? this.stage.choreography.marks.projects : null;
    const softly = 1 - Math.exp(-dt * 12);
    this.cards.forEach((card, i) => {
      const { link, target } = card;
      card.light = mix(card.light, points && link.matches(':focus-visible, .lit') ? 1 : 0, softly);
      target.classList.toggle('on', points !== null);
      if (!points) return link.classList.remove('lit');
      const { x, y, radius } = points[i];
      const size = Math.max(22, radius);
      target.style.width = target.style.height = `${(2 * size).toFixed(0)}px`;
      target.style.transform = `translate(${(x - size).toFixed(1)}px, ${(y - size).toFixed(1)}px)`;
    });
  }
}
