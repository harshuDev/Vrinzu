/*
 * Decorations placed on a journal page (stickers now; washi tape, frames,
 * labels and doodles can be added later as new `type`s).
 *
 * Stored in entries.decorations as a JSON array. Positions and sizes are in
 * page units: the page is PAGE_UNITS wide on every device, so a sticker keeps
 * its place relative to the page when the page is narrower (phone) or wider
 * (computer). Element shape:
 *   { id, type: 'sticker', src, alt, x, y, width, height, rotation, zIndex, createdAt }
 * `src` is "builtin/<id>" or "user/<path in the stickers bucket>", never image data.
 */
export const PAGE_UNITS = 640;
export const MIN_SIZE = 36;
export const MAX_SIZE = 560;
export const DEFAULT_SIZE = 150;

// Element types the page knows how to draw. Add new scrapbook elements here.
export const ELEMENT_TYPES = ['sticker'];

export const newId = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

const num = (v, fallback) => (Number.isFinite(Number(v)) ? Number(v) : fallback);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Cleans whatever is stored (old entries have none) into a safe, sorted array. */
export function normalizeDecorations(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((el) => el && ELEMENT_TYPES.includes(el.type) && typeof el.src === 'string' && el.src)
    .map((el, i) => {
      const width = clamp(num(el.width, DEFAULT_SIZE), MIN_SIZE, MAX_SIZE);
      const height = clamp(num(el.height, width), MIN_SIZE / 4, MAX_SIZE * 4);
      return {
        id: String(el.id || newId()),
        type: el.type,
        src: el.src,
        alt: typeof el.alt === 'string' ? el.alt.slice(0, 60) : '',
        x: num(el.x, 0),
        y: num(el.y, 0),
        width,
        height,
        rotation: ((num(el.rotation, 0) % 360) + 360) % 360,
        zIndex: Math.round(num(el.zIndex, i + 1)),
        createdAt: el.createdAt || new Date().toISOString(),
      };
    })
    .sort((a, b) => a.zIndex - b.zIndex);
}

/** A new sticker centred on (cx, cy) in page units. aspect = height / width. */
export function createSticker({ src, alt = '', aspect = 1 }, { cx, cy }, items) {
  const width = DEFAULT_SIZE;
  const height = Math.round(width * clamp(aspect || 1, 0.25, 4));
  return {
    id: newId(),
    type: 'sticker',
    src,
    alt,
    x: Math.round(clamp(cx - width / 2, -width / 3, PAGE_UNITS - (width * 2) / 3)),
    y: Math.round(Math.max(0, cy - height / 2)),
    width,
    height,
    rotation: 0,
    zIndex: topZ(items) + 1,
    createdAt: new Date().toISOString(),
  };
}

export const topZ = (items) => items.reduce((m, el) => Math.max(m, el.zIndex), 0);

/** Renumbers stacking order 1..n (keeps it small and stable). */
export function restack(items) {
  return [...items].sort((a, b) => a.zIndex - b.zIndex).map((el, i) => ({ ...el, zIndex: i + 1 }));
}

/** Lowest point of all elements, in page units (accounts for rotation). */
export function decorationsBottom(items) {
  return items.reduce((max, el) => {
    const rad = (el.rotation * Math.PI) / 180;
    const h = Math.abs(el.width * Math.sin(rad)) + Math.abs(el.height * Math.cos(rad));
    return Math.max(max, el.y + el.height / 2 + h / 2);
  }, 0);
}
