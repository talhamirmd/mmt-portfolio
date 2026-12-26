import { Cloud, Kind, random, type Rgb, type ShapeData } from './cloud';

/**
 * Turns the text of the intro window into particles, at exactly the place where
 * it stands on screen. The next thing they do is fly apart and form the galaxy.
 */
export const textToParticles = (root: HTMLElement, count: number, unit: number): ShapeData | null => {
  const { innerWidth: width, innerHeight: height } = window;
  const zoom = Math.min(1, 1600 / width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * zoom);
  canvas.height = Math.ceil(height * zoom);
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  if (!pen) return null;
  pen.scale(zoom, zoom);
  pen.textBaseline = 'alphabetic';

  // Every visible word, drawn with the font and colour it has in the page. Word by word, because long lines can wrap.
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent ?? '';
    const parent = node.parentElement!;
    const style = getComputedStyle(parent);
    if (!text.trim() || style.visibility === 'hidden') continue;
    pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    pen.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing;
    pen.fillStyle = style.color;
    const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = pen.measureText(text);
    for (const { 0: word, index } of text.matchAll(/\S+/g)) {
      range.setStart(node, index);
      range.setEnd(node, index + word.length);
      const box = range.getBoundingClientRect();
      if (box.width) pen.fillText(word, box.left, box.top + (box.height - up - down) / 2 + up);
    }
  }
  for (const bar of root.querySelectorAll<HTMLElement>('[data-solid]')) {
    const box = bar.getBoundingClientRect();
    pen.fillStyle = getComputedStyle(bar).backgroundColor;
    pen.fillRect(box.left, box.top, box.width, box.height);
  }

  const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
  const lit: number[] = [];
  for (let i = 0; i < data.length; i += 4) if ((Math.max(data[i], data[i + 1], data[i + 2]) * data[i + 3]) / 255 > 90) lit.push(i);
  if (!lit.length) return null;

  const cloud = new Cloud(count);
  const next = random(17);
  for (let n = 0; n < count; n++) {
    const i = lit[Math.floor(next() * lit.length)];
    const x = ((i / 4) % canvas.width) + next();
    const y = Math.floor(i / 4 / canvas.width) + next();
    const light = (Math.max(data[i], data[i + 1], data[i + 2]) * data[i + 3]) / 65025;
    const color: Rgb = [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255];
    cloud.add((x / zoom - width / 2) / unit / 150, (height / 2 - y / zoom) / unit / 150, 0, 0, 0, 1, light * 1.1, color, Kind.TwoSided);
  }
  return cloud.pack('y', 109);
};
