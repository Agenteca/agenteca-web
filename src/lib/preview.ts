import type { SKRSContext2D } from '@napi-rs/canvas';

/** The size that LinkedIn, X, WhatsApp and the others ask for. */
export const PREVIEW_WIDTH = 1200;
export const PREVIEW_HEIGHT = 630;

/** What the picture of a link says: the words of its page, never those of a visitor. */
export interface Preview {
  /** "Extension for your AI assistant", "Pack for your job": what the link leads to. */
  kind: string;
  title: string;
  text: string;
  /** At the bottom, on the right. */
  note: string;
  /** The two letters of an extension, or the outline drawing (24 × 24) of a pack; nothing: the mark of Agenteca. */
  icon?: { hue: number; letters: string } | { hue: number; path: string };
  language: string;
}

type Weight = 500 | 700;
const FAMILIES = ['Preview Latin', 'Preview Latin Ext', 'Preview Devanagari', 'Preview Chinese'];
/** None is taken from the computer. Each weight has its name: the library keeps one file by name. */
const font = (weight: Weight, size: number): string =>
  `${size}px ${FAMILIES.map((name) => `'${name} ${weight}'`).join(', ')}`;
const FONTS = import.meta.glob<string>('../assets/fonts/*.woff2', { query: '?inline', import: 'default' });
const NAMES: Array<[RegExp, string]> = [
  [/inter-latin-ext/, 'Preview Latin Ext'],
  [/inter-latin/, 'Preview Latin'],
  [/devanagari/, 'Preview Devanagari'],
  [/noto-sans-sc/, 'Preview Chinese'],
];

type Canvas = typeof import('@napi-rs/canvas');
let ready: Promise<Canvas> | undefined;
/** The drawing library and the fonts, read when the first picture is asked for. */
const load = (): Promise<Canvas> =>
  (ready ??= (async () => {
    const canvas = await import('@napi-rs/canvas');
    for (const [file, read] of Object.entries(FONTS)) {
      const family = NAMES.find(([pattern]) => pattern.test(file))?.[1];
      const data = await read();
      const weight: Weight = file.includes('-700-') ? 700 : 500;
      if (family)
        canvas.GlobalFonts.register(Buffer.from(data.slice(data.indexOf(',') + 1), 'base64'), `${family} ${weight}`);
    }
    return canvas;
  })().catch((e: unknown) => {
    ready = undefined;
    throw e;
  }));

/** The pieces between which a line can be cut: words, or the words of a text written without spaces. */
export function pieces(text: string, language: string): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  const found: string[] = [];
  for (const { segment, isWordLike } of new Intl.Segmenter(language, { granularity: 'word' }).segment(clean)) {
    const last = found.at(-1);
    // A sign stays with the word before it, and an opening one with the word after it.
    const joined =
      last !== undefined &&
      segment !== ' ' &&
      ((!isWordLike && !/^[（(“‘«「《【]/.test(segment)) ||
        /[（(“‘«「《【'’\-–/@.\u00a0]$/.test(last) ||
        (!/\p{Script=Han}/u.test(segment) && !/[ \p{Script=Han}，。、；：？！）”]$/u.test(last)));
    if (joined || (segment === ' ' && last !== undefined)) found[found.length - 1] = last + segment;
    else found.push(segment);
  }
  return found;
}

/** The text on `max` lines at most, `width` wide; the last one ends with "…" when something is left out. */
export function wrap(
  text: string,
  { width, max, language, measure }: { width: number; max: number; language: string; measure: (s: string) => number },
): { lines: string[]; cut: boolean } {
  const lines: string[] = [];
  let line = '';
  const ended = (s: string) => `${s.trimEnd().replace(/[\s,.;:，。、；：·–-]+$/u, '')}…`;
  const shortened = (s: string): string => {
    let kept = [...s];
    while (kept.length > 1 && measure(ended(kept.join(''))) > width) kept = kept.slice(0, -1);
    return ended(kept.join(''));
  };
  const parts = pieces(text, language);
  for (const [i, part] of parts.entries()) {
    if (line === '' || measure((line + part).trimEnd()) <= width) {
      line += part;
      continue;
    }
    if (lines.length === max - 1) {
      let kept = line;
      let n = i;
      // Whole words, unless a single one takes the line.
      while (measure(ended(kept)) > width && n > 0 && kept !== parts[n - 1]) kept = kept.slice(0, -parts[--n]!.length);
      lines.push(shortened(kept));
      return { lines, cut: true };
    }
    lines.push(line.trimEnd());
    line = part;
  }
  if (line) lines.push(line.trimEnd());
  // A single word wider than the picture.
  return { lines: lines.map((l) => (measure(l) > width ? shortened(l) : l)), cut: false };
}

/** The mark of Agenteca (public/icon.svg), without its frame when the picture has one already. */
function mark(c: SKRSContext2D, canvas: Canvas, x: number, y: number, size: number): void {
  c.save();
  c.translate(x, y);
  c.scale(size / 64, size / 64);
  c.beginPath();
  c.roundRect(1, 1, 62, 62, 14);
  c.fillStyle = '#0e1020';
  c.fill();
  c.lineWidth = 2;
  c.strokeStyle = '#3a3d5c';
  c.stroke();
  c.lineWidth = 3.5;
  c.lineCap = 'round';
  c.strokeStyle = '#9389ff';
  c.stroke(new canvas.Path2D('M32 15 19 48M32 15l13 33M24.5 35h15'));
  for (const [cx, cy, r, colour] of [
    [32, 15, 6, '#ff7a59'],
    [19, 48, 5.5, '#ffffff'],
    [45, 48, 5.5, '#ffffff'],
    [24.5, 35, 3.5, '#9389ff'],
    [39.5, 35, 3.5, '#9389ff'],
  ] as const) {
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.fillStyle = colour;
    c.fill();
  }
  c.restore();
}

/** Draws the picture shown beside a link on social networks and in messages. */
export async function drawPreview({ kind, title, text, note, icon, language }: Preview): Promise<Buffer> {
  const canvas = await load();
  const picture = canvas.createCanvas(PREVIEW_WIDTH, PREVIEW_HEIGHT);
  const c = picture.getContext('2d');
  const left = 72;
  const width = PREVIEW_WIDTH - 2 * left;
  const measure = (s: string) => c.measureText(s).width;
  c.lang = language;

  const back = c.createLinearGradient(0, 0, PREVIEW_WIDTH * 0.35, PREVIEW_HEIGHT);
  back.addColorStop(0, '#0e1020');
  back.addColorStop(1, '#17163a');
  c.fillStyle = back;
  c.fillRect(0, 0, PREVIEW_WIDTH, PREVIEW_HEIGHT);
  const glow = c.createRadialGradient(1080, -40, 0, 1080, -40, 720);
  glow.addColorStop(0, icon ? `hsla(${icon.hue}, 60%, 42%, 0.55)` : 'rgba(86, 70, 255, 0.5)');
  glow.addColorStop(1, 'rgba(14, 16, 32, 0)');
  c.fillStyle = glow;
  c.fillRect(0, 0, PREVIEW_WIDTH, PREVIEW_HEIGHT);

  // What it is, on the line of its icon.
  c.textBaseline = 'middle';
  if (icon) {
    const tile = c.createLinearGradient(left, 64, left + 92, 156);
    tile.addColorStop(0, `hsl(${icon.hue}, 70%, 48%)`);
    tile.addColorStop(1, `hsl(${(icon.hue + 40) % 360}, 75%, 45%)`);
    c.beginPath();
    c.roundRect(left, 64, 92, 92, 22);
    c.fillStyle = tile;
    c.fill();
    if ('letters' in icon) {
      c.fillStyle = '#ffffff';
      c.font = font(700, 40);
      c.textAlign = 'center';
      c.fillText(icon.letters, left + 46, 112);
      c.textAlign = 'left';
    } else {
      c.save();
      c.translate(left + 20, 84);
      c.scale(52 / 24, 52 / 24);
      c.lineWidth = 2;
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.strokeStyle = '#ffffff';
      c.stroke(new canvas.Path2D(icon.path));
      c.restore();
    }
  } else mark(c, canvas, left, 64, 92);
  c.fillStyle = '#c9c6ff';
  c.font = font(500, 32);
  c.fillText(wrap(kind, { width: width - 120, max: 1, language, measure }).lines[0] ?? '', left + 120, 111);

  // The title as large as it can be: on one line, two, or three.
  let size = 96;
  let lines: string[] = [];
  for (; ; size -= 8) {
    c.font = font(700, size);
    const found = wrap(title, { width, max: 3, language, measure });
    lines = found.lines;
    if ((!found.cut && lines.length <= (size > 80 ? 1 : size > 72 ? 2 : 3)) || size <= 56) break;
  }
  c.textBaseline = 'alphabetic';
  c.fillStyle = '#ffffff';
  const step = size * 1.14;
  let y = 196 + size;
  for (const line of lines) {
    c.fillText(line, left, y);
    y += step;
  }

  // Then what it does, in the space that is left above the last line.
  c.font = font(500, 34);
  c.fillStyle = '#dcdaf5';
  y += 74 - step;
  const room = Math.min(3, Math.floor((512 - y) / 48) + 1);
  if (text && room > 0)
    for (const line of wrap(text, { width, max: room, language, measure }).lines) {
      c.fillText(line, left, y);
      y += 48;
    }

  c.textBaseline = 'middle';
  if (icon) mark(c, canvas, left, 546, 44);
  c.font = font(700, 30);
  c.fillStyle = '#ffffff';
  c.fillText('agenteca.org', left + (icon ? 60 : 0), 569);
  c.font = font(500, 28);
  c.fillStyle = '#c9c6ff';
  c.textAlign = 'right';
  c.fillText(note, PREVIEW_WIDTH - left, 569);
  // Lighter than a PNG, which some messaging apps leave out above 300 KB.
  return picture.encode('jpeg', 90);
}
