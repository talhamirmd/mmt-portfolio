import gsap from 'gsap';
import { ScrambleTextPlugin } from 'gsap/ScrambleTextPlugin';

gsap.registerPlugin(ScrambleTextPlugin);

/** No "&" or "<": the plugin writes its random letters as HTML. */
const LETTERS = '0123456789ABCDEFGHKMNPRSTXZ#$%@';

/** Types one line in from the left through random letters. The text ends exactly as it was. */
export const scramble = (line: HTMLElement, text: string, duration: number, delay = 0): gsap.core.Tween => {
  line.textContent = '';
  return gsap.to(line, {
    duration,
    delay,
    ease: 'none',
    scrambleText: { text: text.replace(/&/g, '&amp;').replace(/</g, '&lt;'), chars: LETTERS, speed: 0.75, oldClass: 'scr' },
    onComplete: () => {
      line.textContent = text;
    },
  });
};

/** Runs the effect on a heading, once. Screen readers keep hearing the real words. */
export const scrambleHeading = (heading: HTMLElement): void => {
  const lines = [...heading.querySelectorAll<HTMLElement>('.ln')];
  const named = /^H\d$/.test(heading.tagName);
  if (named) heading.setAttribute('aria-label', lines.map((l) => l.textContent).join(' '));
  let delay = 0;
  lines.forEach((line, i) => {
    const text = line.textContent ?? '';
    const duration = 0.42 + text.length * 0.022;
    const tween = scramble(line, text, duration, delay);
    delay += duration * 0.45;
    if (named && i === lines.length - 1) tween.eventCallback('onComplete', () => {
      line.textContent = text;
      heading.removeAttribute('aria-label');
    });
  });
};
