import { ClampToEdgeWrapping, DataTexture, NearestFilter, type PixelFormat, RedFormat, RepeatWrapping, RGFormat, UnsignedByteType } from 'three';
import { random } from './shapes/cloud';

/** All printable characters, from "!" to "~". */
const FIRST = 33;
const LAST = 126;

/** The shape of JetBrains Mono: parts of the font size. */
const ADVANCE = 0.6;
const SMALL_LETTERS = 0.55;
const BELOW = 0.2;

const flat = (data: Uint8Array, width: number, height: number, format: PixelFormat): DataTexture => {
  const texture = new DataTexture(data as Uint8Array<ArrayBuffer>, width, height, format, UnsignedByteType);
  texture.minFilter = texture.magFilter = NearestFilter;
  texture.wrapS = texture.wrapT = ClampToEdgeWrapping;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
};

/**
 * Draws every character once, at exactly the size it will have on screen.
 * They are drawn several times larger and scaled down here, because browsers
 * thicken very small text, and these letters should stay thin. Small letters
 * end exactly on a pixel, which keeps the lines crisp.
 */
export const makeGlyphs = (width: number, height: number): DataTexture => {
  const count = LAST - FIRST + 1;
  const zoom = Math.max(4, Math.ceil(64 / width));
  const [w, h] = [width * zoom, height * zoom];
  const size = width / ADVANCE;
  const stretch = Math.round(size * SMALL_LETTERS + 0.25) / (size * SMALL_LETTERS);
  const baseline = height - Math.ceil(size * stretch * BELOW);
  const middle = width % 2 ? width / 2 : (width + 1) / 2;
  const canvas = document.createElement('canvas');
  canvas.width = w * count;
  canvas.height = h;
  const pen = canvas.getContext('2d', { willReadFrequently: true })!;
  pen.fillStyle = '#fff';
  pen.textAlign = 'center';
  pen.textBaseline = 'alphabetic';
  for (let i = 0; i < count; i++) {
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.save();
    pen.beginPath();
    pen.rect(i * w, 0, w, h);
    pen.clip();
    pen.setTransform(zoom, 0, 0, zoom * stretch, i * w + middle * zoom, baseline * zoom);
    pen.font = `400 ${size}px "JetBrains Mono", monospace`;
    pen.fillText(String.fromCharCode(FIRST + i), 0, 0);
    pen.restore();
  }

  const large = pen.getImageData(0, 0, canvas.width, h).data;
  const across = width * count;
  const alpha = new Uint8Array(across * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < across; x++) {
      let total = 0;
      for (let v = 0; v < zoom; v++) for (let u = 0; u < zoom; u++) total += large[((y * zoom + v) * canvas.width + x * zoom + u) * 4 + 3];
      alpha[y * across + x] = Math.round(Math.min(1, (total / (255 * zoom * zoom)) * 1.12) ** 0.9 * 255);
    }
  return flat(alpha, across, height, RedFormat);
};

/** Size of the page of commands, in characters. Both are powers of two, so the page can repeat. */
export const PAGE_COLUMNS = 512;
export const PAGE_LINES = 128;

/** How bright each part of a command is. 0 marks the prompt, which is green. */
const enum Tone {
  Prompt = 0,
  Rest = 217,
  Name = 255,
}

/**
 * A page full of command lines, for the graphics chip to read from. Each line
 * is a different mix. Red holds the character, green says how bright it is.
 */
export const makePage = (commands: readonly string[]): DataTexture => {
  const data = new Uint8Array(PAGE_COLUMNS * PAGE_LINES * 2);
  const next = random(42);
  let pile: string[] = [];
  /** Every command comes up once before any of them comes up again. */
  const draw = (room: number): string | undefined => {
    if (!pile.length) pile = [...commands];
    const start = Math.floor(next() * pile.length);
    for (let i = 0; i < pile.length; i++) {
      const at = (start + i) % pile.length;
      if (pile[at].length <= room) return pile.splice(at, 1)[0];
    }
    return undefined;
  };
  for (let line = 0; line < PAGE_LINES; line++) {
    let column = 0;
    const put = (text: string, tone: Tone): void => {
      for (const letter of text) {
        const code = letter.charCodeAt(0);
        if (code >= FIRST && code <= LAST) data.set([code - FIRST + 1, tone], (line * PAGE_COLUMNS + column) * 2);
        column++;
      }
    };
    for (;;) {
      const command = draw(PAGE_COLUMNS - column - 5);
      if (!command) break;
      const name = /^(?:sudo )?\S+/.exec(command)![0];
      put('$ ', Tone.Prompt);
      put(name, Tone.Name);
      put(command.slice(name.length), Tone.Rest);
      put('   ', Tone.Rest);
    }
  }
  const texture = flat(data, PAGE_COLUMNS, PAGE_LINES, RGFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  return texture;
};
