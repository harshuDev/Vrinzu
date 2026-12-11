import { useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { ImageUp, Loader2, RotateCcw } from 'lucide-react';
import { canvasToBlob, loadImageFile, renderSticker, validateImageFile } from '../../stickers/imageTools';
import { ACCEPTED_TYPES, saveSticker } from '../../stickers/library';

const FULL = { x: 0, y: 0, w: 1, h: 1 };
const MIN_CROP = 0.08;
const OUTLINES = [
  { id: 'none', label: 'None' },
  { id: 'white', label: 'White' },
  { id: 'black', label: 'Black' },
  { id: 'colour', label: 'Colour' },
];
const SWATCHES = ['#f472b6', '#38bdf8', '#facc15', '#4ade80', '#a78bfa', '#fb923c'];
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Create tab: photo -> crop -> background -> outline -> save (and optionally add). */
export default function StickerCreator({ userId, onCreated }) {
  const [work, setWork] = useState(null); // canvas of the picked photo
  const [fileName, setFileName] = useState('');
  const [loadingFile, setLoadingFile] = useState(false);
  const [crop, setCrop] = useState(FULL);
  const [removeBg, setRemoveBg] = useState(false);
  const [tolerance, setTolerance] = useState(40);
  const [outline, setOutline] = useState('white');
  const [outlineColor, setOutlineColor] = useState(SWATCHES[0]);
  const [thickness, setThickness] = useState(45);
  const [name, setName] = useState('');
  const [result, setResult] = useState(null); // { canvas, removed, edited }
  const [progress, setProgress] = useState(null); // null | 0..1
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef(null);
  const previewRef = useRef(null);

  const workUrl = useMemo(() => (work ? work.toDataURL('image/jpeg', 0.85) : null), [work]);

  const pick = async (file) => {
    const problem = validateImageFile(file);
    if (problem) {
      toast.error(problem);
      return;
    }
    setLoadingFile(true);
    try {
      const canvas = await loadImageFile(file);
      setWork(canvas);
      setCrop(FULL);
      setRemoveBg(false);
      setFileName(file.name || '');
      setName(
        (file.name || '')
          .replace(/\.[a-z0-9]+$/i, '')
          .replace(/[_-]+/g, ' ')
          .slice(0, 40),
      );
    } catch (err) {
      toast.error(err.message || 'This image could not be opened.');
    } finally {
      setLoadingFile(false);
    }
  };

  // Live preview, rebuilt shortly after each change.
  useEffect(() => {
    if (!work) return undefined;
    const t = setTimeout(() => {
      try {
        setResult(
          renderSticker(work, {
            crop,
            removeBg,
            tolerance,
            outline: { kind: outline, color: outlineColor, thickness },
          }),
        );
      } catch {
        setResult(null);
      }
    }, 120);
    return () => clearTimeout(t);
  }, [work, crop, removeBg, tolerance, outline, outlineColor, thickness]);

  useEffect(() => {
    const target = previewRef.current;
    if (!target || !result) return;
    target.width = result.canvas.width;
    target.height = result.canvas.height;
    const ctx = target.getContext('2d');
    ctx.clearRect(0, 0, target.width, target.height);
    ctx.drawImage(result.canvas, 0, 0);
  }, [result]);

  const save = async (addToPage) => {
    if (!result || progress !== null) return;
    setProgress(0);
    try {
      const blob = await canvasToBlob(result.canvas);
      const row = await saveSticker(
        userId,
        blob,
        {
          name: name.trim() || 'My sticker',
          source: result.edited ? 'created' : 'uploaded',
          width: result.canvas.width,
          height: result.canvas.height,
        },
        setProgress,
      );
      toast.success(addToPage ? 'Sticker saved and added' : 'Saved to My stickers');
      reset();
      onCreated(row, { addToPage });
    } catch (err) {
      toast.error(`Couldn’t save the sticker: ${err.message}`);
      setProgress(null);
    }
  };

  const reset = () => {
    setWork(null);
    setResult(null);
    setProgress(null);
    setName('');
    setFileName('');
  };

  if (!work) {
    return (
      <div className="sticker-create">
        <input
          ref={fileRef}
          type="file"
          accept={ACCEPTED_TYPES.join(',')}
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) pick(file);
          }}
        />
        <button
          type="button"
          className={`sticker-drop${dragOver ? ' is-over' : ''}`}
          onClick={() => fileRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            const file = e.dataTransfer.files?.[0];
            if (file) pick(file);
          }}
          disabled={loadingFile}
        >
          {loadingFile ? <Loader2 size={28} className="spin" /> : <ImageUp size={28} />}
          <strong>{loadingFile ? 'Opening…' : 'Choose a photo'}</strong>
          <span>JPG, PNG or WebP, up to 10 MB. It stays on your device until you save.</span>
        </button>
        <p className="sticker-hint">Tip: photos of one thing on a plain background make the cleanest stickers.</p>
      </div>
    );
  }

  const busy = progress !== null;
  const nothingFound = removeBg && result && result.removed < 0.02;

  return (
    <div className="sticker-create">
      <div className="sticker-create-step">
        <div className="sticker-create-label">
          <span>Crop</span>
          <button type="button" className="link-btn" onClick={() => setCrop(FULL)} disabled={busy}>
            <RotateCcw size={14} /> Reset
          </button>
        </div>
        <CropBox src={workUrl} crop={crop} onChange={setCrop} />
        <p className="sticker-hint">{fileName}</p>
      </div>

      <div className="sticker-create-step">
        <label className="sticker-switch">
          <input type="checkbox" checked={removeBg} onChange={(e) => setRemoveBg(e.target.checked)} disabled={busy} />
          <span className="sticker-switch-track" aria-hidden="true" />
          <span>Remove background</span>
        </label>
        {removeBg && (
          <label className="sticker-range">
            <span>Strength</span>
            <input
              type="range"
              min={5}
              max={100}
              value={tolerance}
              onChange={(e) => setTolerance(Number(e.target.value))}
              disabled={busy}
            />
          </label>
        )}
        {nothingFound && (
          <p className="sticker-hint">
            No plain background found around the edges. Try cropping closer, or raise the strength.
          </p>
        )}
      </div>

      <div className="sticker-create-step">
        <span className="sticker-create-label">Outline</span>
        <div className="segmented sticker-outline-options" role="radiogroup" aria-label="Outline">
          {OUTLINES.map((o) => (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={outline === o.id}
              className={`segmented-option${outline === o.id ? ' is-selected' : ''}`}
              onClick={() => setOutline(o.id)}
              disabled={busy}
            >
              {o.label}
            </button>
          ))}
        </div>
        {outline === 'colour' && (
          <div className="sticker-swatches" role="radiogroup" aria-label="Outline colour">
            {SWATCHES.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={outlineColor === c}
                aria-label={`Colour ${c}`}
                className={`sticker-swatch${outlineColor === c ? ' is-selected' : ''}`}
                style={{ background: c }}
                onClick={() => setOutlineColor(c)}
              />
            ))}
            <label className="sticker-swatch sticker-swatch-custom" title="Pick any colour">
              <input
                type="color"
                value={outlineColor}
                onChange={(e) => setOutlineColor(e.target.value)}
                aria-label="Custom outline colour"
              />
            </label>
          </div>
        )}
        {outline !== 'none' && (
          <label className="sticker-range">
            <span>Thickness</span>
            <input
              type="range"
              min={5}
              max={100}
              value={thickness}
              onChange={(e) => setThickness(Number(e.target.value))}
              disabled={busy}
            />
          </label>
        )}
      </div>

      <div className="sticker-create-step">
        <span className="sticker-create-label">Preview</span>
        <div className="sticker-preview">
          {result ? <canvas ref={previewRef} aria-label="Sticker preview" role="img" /> : <Loader2 className="spin" />}
        </div>
      </div>

      <label className="sticker-create-step sticker-name">
        <span className="sticker-create-label">Name</span>
        <input
          className="input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={60}
          placeholder="e.g. Coco the cat"
          disabled={busy}
        />
      </label>

      {busy && (
        <div
          className="sticker-progress"
          role="progressbar"
          aria-label="Uploading sticker"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
        >
          <span style={{ width: `${Math.max(4, progress * 100)}%` }} />
        </div>
      )}

      <div className="sticker-create-actions">
        <button type="button" className="btn btn-ghost" onClick={reset} disabled={busy}>
          Start over
        </button>
        <button type="button" className="btn btn-outline" onClick={() => save(false)} disabled={busy || !result}>
          Save
        </button>
        <button type="button" className="btn btn-primary" onClick={() => save(true)} disabled={busy || !result}>
          {busy ? <Loader2 size={16} className="spin" /> : null}
          {busy ? `Saving ${Math.round(progress * 100)}%` : 'Save & add'}
        </button>
      </div>
    </div>
  );
}

/** Crop rectangle over the photo: drag inside to move, corners to resize. */
function CropBox({ src, crop, onChange }) {
  const stageRef = useRef(null);
  const drag = useRef(null);

  const down = (e, mode) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { mode, start: { x: e.clientX, y: e.clientY }, base: crop };
  };

  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    const r = stageRef.current.getBoundingClientRect();
    const dx = (e.clientX - d.start.x) / r.width;
    const dy = (e.clientY - d.start.y) / r.height;
    const b = d.base;
    if (d.mode === 'move') {
      onChange({ ...b, x: clamp(b.x + dx, 0, 1 - b.w), y: clamp(b.y + dy, 0, 1 - b.h) });
      return;
    }
    let { x, y, w, h } = b;
    if (d.mode.includes('w')) {
      const nx = clamp(x + dx, 0, x + w - MIN_CROP);
      w += x - nx;
      x = nx;
    }
    if (d.mode.includes('e')) w = clamp(w + dx, MIN_CROP, 1 - x);
    if (d.mode.includes('n')) {
      const ny = clamp(y + dy, 0, y + h - MIN_CROP);
      h += y - ny;
      y = ny;
    }
    if (d.mode.includes('s')) h = clamp(h + dy, MIN_CROP, 1 - y);
    onChange({ x, y, w, h });
  };

  const up = () => {
    drag.current = null;
  };

  // Arrow keys nudge the crop (Shift: resize).
  const onKeyDown = (e) => {
    const step = 0.02;
    const k = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!k) return;
    e.preventDefault();
    if (e.shiftKey) {
      onChange({
        ...crop,
        w: clamp(crop.w + k[0], MIN_CROP, 1 - crop.x),
        h: clamp(crop.h + k[1], MIN_CROP, 1 - crop.y),
      });
    } else {
      onChange({ ...crop, x: clamp(crop.x + k[0], 0, 1 - crop.w), y: clamp(crop.y + k[1], 0, 1 - crop.h) });
    }
  };

  return (
    <div className="crop-wrap">
      <div className="crop-stage" ref={stageRef}>
        <img src={src} alt="Picked for the sticker" draggable={false} />
        <div
          className="crop-rect"
          style={{
            left: `${crop.x * 100}%`,
            top: `${crop.y * 100}%`,
            width: `${crop.w * 100}%`,
            height: `${crop.h * 100}%`,
          }}
          tabIndex={0}
          role="slider"
          aria-label="Crop area. Arrow keys move it, Shift and arrow keys resize it."
          aria-valuenow={Math.round(crop.w * 100)}
          aria-valuetext={`${Math.round(crop.w * 100)}% by ${Math.round(crop.h * 100)}%`}
          onKeyDown={onKeyDown}
          onPointerDown={(e) => down(e, 'move')}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        >
          {['nw', 'ne', 'sw', 'se'].map((c) => (
            <span
              key={c}
              className={`crop-handle crop-${c}`}
              onPointerDown={(e) => down(e, c)}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={up}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
