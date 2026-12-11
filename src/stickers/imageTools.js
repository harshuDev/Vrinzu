/*
 * Turns a photo into a sticker image on the device (no uploads until saved):
 * crop -> optional background removal -> trim -> outline -> WebP.
 */
import { ACCEPTED_TYPES, MAX_UPLOAD_BYTES } from './library';
import { removeBackground } from './backgroundRemoval';

const WORK_MAX = 1400; // largest side used while editing
const STICKER_MAX = 512; // largest side of the saved sticker (before outline)

/** Checks the picked file. Returns an error message or null. */
export function validateImageFile(file) {
  if (!file) return 'No file selected.';
  const typeOk = ACCEPTED_TYPES.includes(file.type) || /\.(jpe?g|png|webp)$/i.test(file.name || '');
  if (!typeOk) return 'Please choose a JPG, PNG or WebP image.';
  if (file.size > MAX_UPLOAD_BYTES) return 'That image is larger than 10 MB. Please choose a smaller one.';
  return null;
}

/** Decodes the file into a canvas no larger than WORK_MAX (keeps editing fast). */
export async function loadImageFile(file) {
  let source;
  try {
    source = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    source = await new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('This image could not be opened.'));
      };
      img.src = url;
    });
  }
  const w = source.width || source.naturalWidth;
  const h = source.height || source.naturalHeight;
  if (!w || !h) throw new Error('This image could not be opened.');
  const scale = Math.min(1, WORK_MAX / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
  source.close?.();
  return canvas;
}

/** Bounding box of non-transparent pixels, or null if the image is empty. */
function opaqueBounds(ctx, w, h) {
  const { data } = ctx.getImageData(0, 0, w, h);
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 12) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return maxX < 0 ? null : { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

function addOutline(canvas, color, thickness) {
  const pad = Math.ceil(thickness) + 2;
  const out = document.createElement('canvas');
  out.width = canvas.width + pad * 2;
  out.height = canvas.height + pad * 2;
  const ctx = out.getContext('2d');

  // The silhouette in the outline colour…
  const tint = document.createElement('canvas');
  tint.width = canvas.width;
  tint.height = canvas.height;
  const tctx = tint.getContext('2d');
  tctx.drawImage(canvas, 0, 0);
  tctx.globalCompositeOperation = 'source-in';
  tctx.fillStyle = color;
  tctx.fillRect(0, 0, tint.width, tint.height);

  // …stamped in a circle around the edge, then the image on top.
  const steps = 28;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    ctx.drawImage(tint, pad + Math.cos(a) * thickness, pad + Math.sin(a) * thickness);
  }
  ctx.drawImage(tint, pad, pad);
  ctx.drawImage(canvas, pad, pad);
  return out;
}

/**
 * Builds the sticker canvas from the working image.
 *  crop: { x, y, w, h } as fractions of the image (0–1)
 *  outline: { kind: 'none'|'white'|'black'|'colour', color, thickness }
 * Returns { canvas, removed, edited } — edited is false when the picture is
 * used as-is (counts as an "uploaded" sticker rather than a "created" one).
 */
export function renderSticker(work, { crop, removeBg, tolerance, outline }) {
  const sx = Math.round(crop.x * work.width);
  const sy = Math.round(crop.y * work.height);
  const sw = Math.max(1, Math.round(crop.w * work.width));
  const sh = Math.max(1, Math.round(crop.h * work.height));
  const scale = Math.min(1, STICKER_MAX / Math.max(sw, sh));

  let canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(sw * scale));
  canvas.height = Math.max(1, Math.round(sh * scale));
  let ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(work, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

  let removed = 0;
  if (removeBg) {
    const result = removeBackground(ctx.getImageData(0, 0, canvas.width, canvas.height), { tolerance });
    removed = result.removed;
    ctx.putImageData(result.imageData, 0, 0);
    const box = opaqueBounds(ctx, canvas.width, canvas.height);
    if (box && (box.w < canvas.width || box.h < canvas.height)) {
      const trimmed = document.createElement('canvas');
      trimmed.width = box.w;
      trimmed.height = box.h;
      trimmed.getContext('2d').drawImage(canvas, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h);
      canvas = trimmed;
      ctx = canvas.getContext('2d');
    }
  }

  const colors = { white: '#ffffff', black: '#1d1b24' };
  if (outline && outline.kind !== 'none') {
    const color = outline.kind === 'colour' ? outline.color : colors[outline.kind];
    const thickness = Math.max(2, Math.round((outline.thickness / 100) * Math.max(canvas.width, canvas.height) * 0.12));
    canvas = addOutline(canvas, color, thickness);
  }

  const cropped = crop.x > 0.005 || crop.y > 0.005 || crop.w < 0.99 || crop.h < 0.99;
  const edited = Boolean(removeBg || cropped || (outline && outline.kind !== 'none'));
  return { canvas, removed, edited };
}

/** Encodes as WebP (PNG where the browser can't make WebP). */
export async function canvasToBlob(canvas) {
  const webp = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.9));
  if (webp && webp.type === 'image/webp') return webp;
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not create the sticker image.'))), 'image/png'),
  );
}
