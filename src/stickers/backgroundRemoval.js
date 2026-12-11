/*
 * Background removal for Create Sticker, kept behind one small interface so a
 * better method (e.g. an on-device ML model or a hosted service) can be added
 * later without touching the editor UI:
 *
 *   removeBackground(imageData, { method, tolerance }) -> { imageData, removed }
 *
 * `removed` is the share of pixels made transparent (0–1), used to tell the
 * person when nothing was found.
 *
 * Built-in method "edge-colour" runs entirely on the device, free, with no
 * download: it learns the background colours from the picture's edges and
 * clears every connected area of similar colour. It works well for photos on
 * a plain or simple background (a desk, a wall, a sheet of paper), which is the
 * typical sticker photo; it can't separate a subject from a busy scene.
 */

const BORDER_SAMPLES = 600;

function dist2(r1, g1, b1, r2, g2, b2) {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  // Weighted towards how people see colour differences.
  return 2 * dr * dr + 4 * dg * dg + 3 * db * db;
}

/** Up to `k` representative colours along the picture's border (tiny k-means). */
function borderPalette(data, w, h, k = 3) {
  const samples = [];
  const perimeter = 2 * (w + h);
  const step = Math.max(1, Math.floor(perimeter / BORDER_SAMPLES));
  for (let i = 0; i < perimeter; i += step) {
    let x;
    let y;
    if (i < w) [x, y] = [i, 0];
    else if (i < w + h) [x, y] = [w - 1, i - w];
    else if (i < 2 * w + h) [x, y] = [i - w - h, h - 1];
    else [x, y] = [0, i - 2 * w - h];
    const o = (y * w + Math.min(w - 1, x)) * 4;
    if (data[o + 3] > 16) samples.push([data[o], data[o + 1], data[o + 2]]);
  }
  if (!samples.length) return [];
  let centres = Array.from({ length: Math.min(k, samples.length) }, (_, i) => [
    ...samples[Math.floor((i * samples.length) / k)],
  ]);
  for (let iter = 0; iter < 6; iter++) {
    const sums = centres.map(() => [0, 0, 0, 0]);
    for (const s of samples) {
      let best = 0;
      let bestD = Infinity;
      centres.forEach((c, ci) => {
        const d = dist2(s[0], s[1], s[2], c[0], c[1], c[2]);
        if (d < bestD) [best, bestD] = [ci, d];
      });
      sums[best][0] += s[0];
      sums[best][1] += s[1];
      sums[best][2] += s[2];
      sums[best][3] += 1;
    }
    centres = sums.filter((t) => t[3]).map((t) => [t[0] / t[3], t[1] / t[3], t[2] / t[3]]);
  }
  return centres;
}

function edgeColour(imageData, { tolerance = 40 }) {
  const { width: w, height: h } = imageData;
  const src = imageData.data;
  const out = new ImageData(new Uint8ClampedArray(src), w, h);
  const data = out.data;
  const palette = borderPalette(src, w, h);
  if (!palette.length) return { imageData: out, removed: 0 };

  // tolerance 0–100 -> squared weighted distance threshold
  const t = 8 + (tolerance / 100) * 90;
  const limit = t * t * 9;
  const soft = limit * 1.8;
  const closeness = (o) => {
    let best = Infinity;
    for (const c of palette) best = Math.min(best, dist2(src[o], src[o + 1], src[o + 2], c[0], c[1], c[2]));
    return best;
  };

  const bg = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;
  const seed = (x, y) => {
    const p = y * w + x;
    if (!bg[p] && (src[p * 4 + 3] < 16 || closeness(p * 4) <= limit)) {
      bg[p] = 1;
      queue[tail++] = p;
    }
  };
  for (let x = 0; x < w; x++) {
    seed(x, 0);
    seed(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    seed(0, y);
    seed(w - 1, y);
  }
  while (head < tail) {
    const p = queue[head++];
    const x = p % w;
    const y = (p - x) / w;
    if (x > 0) seed(x - 1, y);
    if (x < w - 1) seed(x + 1, y);
    if (y > 0) seed(x, y - 1);
    if (y < h - 1) seed(x, y + 1);
  }

  let removed = 0;
  for (let p = 0; p < w * h; p++) {
    if (bg[p]) {
      data[p * 4 + 3] = 0;
      removed++;
      continue;
    }
    // Soften the edge: subject pixels touching the background that are still
    // close to the background colour become partly see-through.
    const x = p % w;
    const touches =
      (x > 0 && bg[p - 1]) || (x < w - 1 && bg[p + 1]) || (p >= w && bg[p - w]) || (p < w * (h - 1) && bg[p + w]);
    if (touches) {
      const d = closeness(p * 4);
      if (d < soft) data[p * 4 + 3] = Math.round(data[p * 4 + 3] * Math.max(0.25, (d - limit) / (soft - limit)));
    }
  }
  return { imageData: out, removed: removed / (w * h) };
}

export const BACKGROUND_REMOVERS = {
  'edge-colour': { label: 'Plain background', run: edgeColour },
};

export function removeBackground(imageData, { method = 'edge-colour', ...options } = {}) {
  const remover = BACKGROUND_REMOVERS[method];
  if (!remover) throw new Error(`Unknown background removal method: ${method}`);
  return remover.run(imageData, options);
}
