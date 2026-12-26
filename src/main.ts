import './styles/main.css';
import { ShootingStars } from './engine/shooting';
import { Journey, LAST_STOP } from './journey/journey';
import { clamp } from './journey/maths';
import { Quality } from './journey/quality';
import { Sections } from './journey/sections';
import { Stage } from './journey/stage';
import { Eggs } from './ui/eggs';
import { Intro } from './ui/intro';
import { Labels } from './ui/labels';
import { Menu } from './ui/menu';
import { ProjectMap } from './ui/projects';
import { Reach } from './ui/reach';
import { Terminal } from './ui/terminal';

const root = document.documentElement;
const reduced = root.classList.contains('reduced');

const is3D = (): boolean => root.classList.contains('gl');

const showSection = (id: string): void => document.getElementById(id)?.scrollIntoView();

/** Different while the 3D version runs, see below. */
let openSection = showSection;
let lockPage = (_locked: boolean): void => {};

// The menu, the terminal and the contact form work with and without the 3D.
const menu = new Menu((open) => lockPage(open));
new Terminal((id) => openSection(id));
new Reach();

const start = async (): Promise<void> => {
  const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
  // The characters are drawn from the font, so it has to be there first.
  await document.fonts.load('400 10px "JetBrains Mono"');
  const stage = new Stage(canvas);
  const journey = new Journey(reduced);
  const sections = new Sections(journey, stage, reduced);
  const map = new ProjectMap(stage, sections);
  stage.resize();
  const labels = new Labels(stage, journey, reduced);
  const stars = new ShootingStars();
  stars.enabled = !reduced;
  stage.painters.push(stars.paint, map.paint);
  const eggs = new Eggs(stage, journey, stars, reduced);
  const quality = stage.phone ? new Quality(stage, 26, 18) : new Quality(stage, 21, 13);

  const linked = Sections.stopOf(location.hash.slice(1));
  const [entry] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  if (linked !== null && entry?.type === 'navigate') journey.go(linked, { instantly: true });

  /* ---------- intro ---------- */
  let intro: Intro | null = root.classList.contains('intro-on') ? new Intro() : null;
  if (intro) {
    journey.lock(true);
    journey.go(0, { instantly: true });
    journey.s = -1;
  }
  const endIntro = (launch: boolean): void => {
    if (!intro) return;
    const captured = launch && stage.captureText(intro.window);
    intro = null;
    root.classList.remove('intro-on');
    try {
      sessionStorage.setItem('intro-seen', '1');
    } catch {
      /* Storage is blocked: the intro plays again next time. */
    }
    journey.lock(false);
    if (captured) journey.launch();
    else journey.go(0, { instantly: true });
  };
  document.getElementById('intro-skip')!.addEventListener('click', () => endIntro(false));

  /* ---------- drawing ---------- */
  let loaded = false;
  let drawn = NaN;
  let fading = 0;
  /** True while the plain page has taken over. */
  let plain = false;

  const draw = (): void => {
    const { leap, s } = journey;
    if (leap && leap.k > 0) stage.drawFrame(() => stage.choreography.leap(leap.from, leap.to, leap.k, stage.overlay));
    else stage.draw(s);
  };

  /** Less motion: one still picture for each section, with a short fade in between. */
  const drawStill = (): void => {
    if (journey.s === drawn) return;
    drawn = journey.s;
    canvas.style.opacity = '0';
    clearTimeout(fading);
    fading = window.setTimeout(() => {
      if (plain) return;
      try {
        stage.poseStill(journey.s);
        draw();
        labels.update();
        canvas.style.opacity = '1';
      } catch (error) {
        giveUp(error);
      }
    }, 300);
  };

  /** The plain page is complete by itself, so it is always a safe way out. It opens at the same section. */
  const leave = (): void => {
    plain = true;
    endIntro(false);
    root.classList.remove('gl', 'raining', 'typing-code');
    sections.release();
    openSection = showSection;
    if (journey.heading > 0) document.querySelector(`[data-stop="${journey.heading}"]`)!.scrollIntoView();
  };
  /** Something does not work on this device. The plain page stays for good. */
  const giveUp = (error: unknown): void => {
    cancelAnimationFrame(request);
    leave();
    lockPage = () => {};
    journey.destroy();
    report(error);
  };

  const update = (now: number, delta: number): void => {
    const dt = Math.min(delta / 1000, 0.1);
    journey.scroll(now);
    // boot.js brings the plain page back when loading takes too long.
    if (!plain && !is3D()) leave();
    if (plain) return;
    // "Skip" also works through boot.js, which only removes the class.
    if (intro && !root.classList.contains('intro-on')) endIntro(false);
    if (intro) {
      if (intro.update(dt)) endIntro(true);
    } else journey.update(dt);

    sections.update();
    eggs.update(dt);
    map.update(dt);
    if (reduced) {
      if (loaded) drawStill();
      return;
    }
    if (loaded && stage.engine.reveal < 1) stage.engine.reveal = Math.min(1, stage.engine.reveal + dt / 0.7);
    stage.advance(dt, journey.leap && journey.leap.k > 0 ? journey.leap.from : journey.s);
    if (!intro) stars.advance(dt, stage);
    quality.before();
    draw();
    if (loaded && !intro) quality.after(delta);
    labels.update();
  };

  // The browser calls this once for every picture on the screen, and not at all while the tab is hidden. `now` is the
  // exact time of that picture. Even steps in time are what makes movement look smooth.
  let before = 0;
  const frame = (now: number): void => {
    request = requestAnimationFrame(frame);
    const delta = before ? now - before : 0;
    before = now;
    try {
      update(now, delta);
    } catch (error) {
      giveUp(error);
    }
  };
  let request = requestAnimationFrame(frame);

  document.addEventListener('visibilitychange', () => quality.restart());
  // The graphics chip can be reset at any time, for example while a phone sleeps.
  let lost = false;
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    if (plain) return;
    lost = true;
    leave();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    stage.engine.contextRestored();
    if (!lost) return;
    const areas = [...document.querySelectorAll<HTMLElement>('[data-stop]')];
    const area = areas.findLast((element) => element.getBoundingClientRect().top < window.innerHeight / 2);
    lost = plain = false;
    root.classList.add('gl');
    openSection = goToSection;
    resize();
    journey.go(Number(area?.dataset.stop ?? 0), { instantly: true });
  });

  /**
   * Goes to the link or field that has the focus. Long text also moves until it is in view, but not after a click.
   * `here` leaves out everything that is not in the current section.
   */
  const follow = (here: boolean): void => {
    const element = document.activeElement;
    const area = element?.closest<HTMLElement>('[data-stop]');
    const stop = Number(area?.dataset.stop);
    const away = stop !== journey.heading;
    if (!element || !area || intro || (here && away)) return;
    const within = element.matches(':focus-visible') ? sections.placeOf(stop, element) : undefined;
    if (away || within !== undefined) journey.go(stop, { within });
  };

  /* ---------- window size ---------- */
  const resize = (): void => {
    if (!is3D()) return;
    sections.measure();
    map.measure();
    stage.resize();
    labels.measure();
    journey.refresh();
    drawn = NaN;
    // The keyboard of a phone can make the window shorter. The field that it types into has to stay in view.
    follow(true);
  };
  let size = [canvas.clientWidth, canvas.clientHeight, devicePixelRatio];
  addEventListener('resize', () => {
    // On phones the address bar comes and goes. The canvas keeps its size then, so there is nothing to do.
    const now = [canvas.clientWidth, canvas.clientHeight, devicePixelRatio];
    if (now.every((value, i) => value === size[i])) return;
    size = now;
    resize();
    quality.restart();
  });
  void document.fonts.ready.then(resize);

  /* ---------- moving around ---------- */
  const goTo = (id: string, focus: boolean): void => {
    const stop = Sections.stopOf(id);
    if (stop === null) return;
    endIntro(false);
    journey.go(stop);
    if (!focus) return;
    // Keyboard and screen reader users continue from the section they jumped to.
    const heading = document.querySelector<HTMLElement>(`[data-stop="${stop}"] :is(h1, h2, h3)`);
    heading?.setAttribute('tabindex', '-1');
    heading?.focus({ preventScroll: true });
  };
  const goToSection = (id: string): void => goTo(id, true);
  openSection = goToSection;
  lockPage = (locked) => journey.lock(locked);

  document.addEventListener('click', (event) => {
    if (!is3D() || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const link = (event.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
    if (!link || link.classList.contains('skip')) return;
    event.preventDefault();
    menu.set(false);
    if (link.id === 'back-to-earth') {
      journey.go(1, { slowly: true });
      history.pushState(null, '', location.pathname);
      return;
    }
    const id = link.hash.slice(1);
    if (location.hash !== link.hash) history.pushState(null, '', id === 'home' ? location.pathname : link.hash);
    goTo(id, true);
  });
  addEventListener('popstate', () => {
    if (is3D()) goTo(location.hash.slice(1) || 'home', false);
  });

  // Tab can reach links in any section. The journey then follows.
  // Back from another window, the browser focuses the same element once more. The visitor may have scrolled on since
  // then, so that is no reason to go there.
  let leftAt: Element | null = null;
  addEventListener('blur', () => {
    leftAt = document.activeElement;
  });
  document.addEventListener('focusin', ({ target }) => {
    const back = target === leftAt;
    leftAt = null;
    if (is3D() && !back) follow(false);
  });

  const STEP: Record<string, (s: number) => number> = {
    PageDown: (s) => s + 1,
    PageUp: (s) => s - 1,
    ' ': (s) => s + 1,
    Home: () => 0,
    End: () => LAST_STOP,
  };
  addEventListener('keydown', (event) => {
    if (!is3D() || intro || menu.open || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target as Element;
    if (!(event.key in STEP) || target.closest('input') || (event.key === ' ' && target.closest('button, a'))) return;
    event.preventDefault();
    const step = event.key === ' ' && event.shiftKey ? STEP.PageUp : STEP[event.key];
    journey.go(clamp(step(journey.heading), 0, LAST_STOP));
  });

  if (!reduced) {
    addEventListener('pointermove', (event) => {
      if (event.pointerType === 'mouse') stage.pointAt(event.clientX, event.clientY);
    }, { passive: true });
    document.addEventListener('pointerleave', () => stage.pointAway());
  }

  /* ---------- building the objects ---------- */
  stage.engine.reveal = 0;
  try {
    await stage.load((done, of) => {
      if (intro) intro.loaded = 0.1 + (0.8 * done) / of;
    });
  } catch (error) {
    return giveUp(error);
  }
  stage.engine.warmUp();
  loaded = true;
  if (intro) intro.loaded = 1;
  if (reduced) stage.engine.reveal = 1;
  root.classList.add('ready');

  if (import.meta.env.DEV) Object.assign(window, { stage, journey, sections, map, stars, labels, eggs, quality });
};

const report = (error: unknown): void =>
  console.info('The 3D view does not work here, so this is the plain page.', error instanceof Error ? error.message : error);

if (is3D()) {
  start().catch((error: unknown) => {
    root.classList.remove('gl', 'intro-on');
    report(error);
  });
}
