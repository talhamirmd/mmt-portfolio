export const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);
export const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
/** Progress of x from a to b, as 0 to 1. */
export const between = (x: number, a: number, b: number): number => clamp((x - a) / (b - a));
/** The same, with a soft start and stop. */
export const ease = (x: number, a = 0, b = 1): number => {
  const k = between(x, a, b);
  return k * k * k * (k * (6 * k - 15) + 10);
};
export const easeOut = (k: number): number => 1 - (1 - clamp(k)) ** 3;
export const smooth = (k: number): number => {
  const c = clamp(k);
  return c * c * (3 - 2 * c);
};
export const radians = (degrees: number): number => (degrees * Math.PI) / 180;
/**
 * One step of a weight on a soft spring. It gains speed, slows down and comes
 * to rest at `aim`, without a jump and without swinging past it. A larger
 * `pull` is faster. Returns the new place and the new speed.
 */
export const spring = (place: number, speed: number, aim: number, pull: number, dt: number): [place: number, speed: number] => {
  const away = place - aim;
  const left = Math.exp(-pull * dt);
  const push = (speed + pull * away) * dt;
  return [aim + (away + push) * left, (speed - pull * push) * left];
};
