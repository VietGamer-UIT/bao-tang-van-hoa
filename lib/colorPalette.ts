/**
 * Dominant colours of an image, ported from appscripts-samples/ColorFiller.gs
 * (analyzeColors), so new results match the colours already in the database.
 *
 * Input: RGBA pixels of the image squeezed to size x size (the Apps Script drew
 * it on a 64x64 canvas, stretched). Pixels are grouped in buckets of 26 per
 * channel; buckets that cover 2+ corners are treated as background and weigh
 * less, saturated buckets weigh more; picked colours must be >= 38 apart.
 */
const BUCKET_STEP = 26;
const MIN_DISTANCE = 38;

const bucketKey = (r: number, g: number, b: number) =>
  `${Math.floor(r / BUCKET_STEP)}_${Math.floor(g / BUCKET_STEP)}_${Math.floor(b / BUCKET_STEP)}`;

function saturation(r: number, g: number, b: number) {
  const max = Math.max(r, g, b);
  return max === 0 ? 0 : (max - Math.min(r, g, b)) / max;
}

const toHex = (r: number, g: number, b: number) =>
  "#" + [r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("").toUpperCase();

export function extractPalette(rgba: Uint8Array, size: number, count = 5): string[] {
  const corners = new Map<string, number>();
  for (const [x, y] of [
    [0, 0],
    [size - 1, 0],
    [0, size - 1],
    [size - 1, size - 1],
  ]) {
    const i = (y * size + x) * 4;
    const k = bucketKey(rgba[i], rgba[i + 1], rgba[i + 2]);
    corners.set(k, (corners.get(k) || 0) + 1);
  }

  const buckets = new Map<string, { r: number; g: number; b: number; n: number }>();
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] < 128) continue; // transparent
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    const k = bucketKey(r, g, b);
    const bk = buckets.get(k) || { r: 0, g: 0, b: 0, n: 0 };
    bk.r += r;
    bk.g += g;
    bk.b += b;
    bk.n++;
    buckets.set(k, bk);
  }

  const list = [...buckets].map(([k, bk]) => {
    const r = Math.round(bk.r / bk.n);
    const g = Math.round(bk.g / bk.n);
    const b = Math.round(bk.b / bk.n);
    const isBackground = (corners.get(k) || 0) >= 2;
    const score = isBackground ? bk.n * 0.2 : bk.n * (1 + saturation(r, g, b) * 1.4);
    return { r, g, b, score };
  });
  list.sort((a, b) => b.score - a.score);

  const picked: { r: number; g: number; b: number }[] = [];
  for (const c of list) {
    if (picked.length >= count) break;
    const tooClose = picked.some(
      (p) => Math.sqrt((p.r - c.r) ** 2 + (p.g - c.g) ** 2 + (p.b - c.b) ** 2) < MIN_DISTANCE,
    );
    if (!tooClose) picked.push(c);
  }
  return picked.map((c) => toHex(c.r, c.g, c.b));
}
