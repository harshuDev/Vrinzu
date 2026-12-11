import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { BringToFront, Copy, ImageOff, RotateCw, SendToBack, Trash2 } from 'lucide-react';
import { MAX_SIZE, MIN_SIZE, PAGE_UNITS, decorationsBottom, newId, restack, topZ } from '../../stickers/model';
import { useStickerUrl } from '../../stickers/library';
import { haptic } from '../../lib/haptics';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const angleOf = (dx, dy) => (Math.atan2(dy, dx) * 180) / Math.PI;

function StickerVisual({ item }) {
  const url = useStickerUrl(item.src);
  if (url === null) {
    return (
      <span className="sticker-missing" title="This sticker’s image was deleted">
        <ImageOff size={22} />
      </span>
    );
  }
  if (!url) return <span className="sticker-loading" />;
  return <img src={url} alt="" draggable={false} decoding="async" />;
}

// One renderer per element type; new scrapbook elements plug in here.
const RENDERERS = { sticker: StickerVisual };

/**
 * Stickers floating over the journal page. They never touch the writing: the
 * layer ignores the pointer except on stickers themselves, and sticker
 * gestures don't reach the text editor.
 *
 * During a drag, resize or rotate only this layer re-renders (a local draft);
 * the change is handed to the editor once, when the gesture ends.
 */
function StickerLayer({ items, onChange, selectedId, onSelect, onExtent }) {
  const layerRef = useRef(null);
  const [scale, setScale] = useState(1);
  const [draft, setDraft] = useState(null); // live copy of the element being changed
  const gesture = useRef(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  // Page units -> pixels.
  useLayoutEffect(() => {
    const el = layerRef.current;
    if (!el) return undefined;
    const update = () => setScale(el.clientWidth / PAGE_UNITS || 1);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Let the page grow to fit stickers placed below the writing.
  const shown = draft ? items.map((el) => (el.id === draft.id ? draft : el)) : items;
  const bottomPx = Math.ceil(decorationsBottom(shown) * scale);
  useEffect(() => {
    onExtent?.(bottomPx);
  }, [bottomPx, onExtent]);

  const commit = useCallback((next) => onChange(next), [onChange]);

  const update = useCallback(
    (id, changes) => commit(itemsRef.current.map((el) => (el.id === id ? { ...el, ...changes } : el))),
    [commit],
  );

  const remove = useCallback(
    (id) => {
      const removed = itemsRef.current.find((el) => el.id === id);
      if (!removed) return;
      commit(itemsRef.current.filter((el) => el.id !== id));
      onSelect(null);
      haptic(12);
      toast(
        (t) => (
          <span className="undo-toast">
            Sticker removed
            <button
              type="button"
              className="undo-btn"
              onClick={() => {
                toast.dismiss(t.id);
                commit(restack([...itemsRef.current, removed]));
              }}
            >
              Undo
            </button>
          </span>
        ),
        { id: `sticker-removed-${id}`, duration: 5000 },
      );
    },
    [commit, onSelect],
  );

  const duplicate = useCallback(
    (id) => {
      const src = itemsRef.current.find((el) => el.id === id);
      if (!src) return;
      const copy = {
        ...src,
        id: newId(),
        x: src.x + 18,
        y: src.y + 18,
        zIndex: topZ(itemsRef.current) + 1,
        createdAt: new Date().toISOString(),
      };
      commit([...itemsRef.current, copy]);
      onSelect(copy.id);
      haptic();
    },
    [commit, onSelect],
  );

  const reorder = useCallback(
    (id, toFront) => {
      const list = itemsRef.current;
      const z = toFront ? topZ(list) + 1 : list.reduce((m, el) => Math.min(m, el.zIndex), Infinity) - 1;
      commit(restack(list.map((el) => (el.id === id ? { ...el, zIndex: z } : el))));
    },
    [commit],
  );

  /* ---------- pointer gestures ---------- */
  const toUnits = (clientX, clientY) => {
    const r = layerRef.current.getBoundingClientRect();
    return { x: (clientX - r.left) / scale, y: (clientY - r.top) / scale };
  };

  const startGesture = (e, item, mode) => {
    if (e.button > 0) return;
    e.stopPropagation();
    e.preventDefault();
    // Take focus from the writing so keys (Delete, arrows) act on the sticker, not the text.
    e.currentTarget.closest('.sticker-item')?.focus({ preventScroll: true });
    onSelect(item.id);
    const g = gesture.current;
    // A second finger on the same sticker turns the gesture into pinch-zoom/rotate.
    if (g && g.id === item.id && g.pointers.size === 1 && e.pointerType === 'touch') {
      g.pointers.set(e.pointerId, toUnits(e.clientX, e.clientY));
      g.mode = 'pinch';
      g.base = { ...(draft ?? item) };
      const [a, b] = [...g.pointers.values()];
      g.pinch = { dist: Math.hypot(b.x - a.x, b.y - a.y) || 1, angle: angleOf(b.x - a.x, b.y - a.y) };
      return;
    }
    const p = toUnits(e.clientX, e.clientY);
    gesture.current = {
      id: item.id,
      mode,
      base: { ...item },
      start: p,
      moved: false,
      pointers: new Map([[e.pointerId, p]]),
    };
    setDraft({ ...item });
  };

  useEffect(() => {
    const onMove = (e) => {
      const g = gesture.current;
      if (!g || !g.pointers.has(e.pointerId)) return;
      e.preventDefault();
      const p = toUnits(e.clientX, e.clientY);
      g.pointers.set(e.pointerId, p);
      const b = g.base;
      const cx = b.x + b.width / 2;
      const cy = b.y + b.height / 2;
      let next = null;
      if (g.mode === 'move') {
        const dx = p.x - g.start.x;
        const dy = p.y - g.start.y;
        if (!g.moved && Math.hypot(dx, dy) * scale < 3) return;
        g.moved = true;
        next = {
          ...b,
          x: clamp(b.x + dx, -b.width / 2, PAGE_UNITS - b.width / 2),
          y: Math.max(-b.height / 3, b.y + dy),
        };
      } else if (g.mode === 'resize') {
        const d0 = Math.hypot(g.start.x - cx, g.start.y - cy) || 1;
        const f = Math.hypot(p.x - cx, p.y - cy) / d0;
        const width = clamp(b.width * f, MIN_SIZE, MAX_SIZE);
        const height = (width * b.height) / b.width;
        next = { ...b, width, height, x: cx - width / 2, y: cy - height / 2 };
        g.moved = true;
      } else if (g.mode === 'rotate') {
        let rot = angleOf(p.x - cx, p.y - cy) + 90;
        if (e.shiftKey) rot = Math.round(rot / 15) * 15;
        else {
          const snap = Math.round(rot / 90) * 90;
          if (Math.abs(rot - snap) < 4) rot = snap;
        }
        next = { ...b, rotation: ((rot % 360) + 360) % 360 };
        g.moved = true;
      } else if (g.mode === 'pinch' && g.pointers.size >= 2) {
        const [a, c] = [...g.pointers.values()];
        const f = Math.hypot(c.x - a.x, c.y - a.y) / g.pinch.dist;
        const width = clamp(b.width * f, MIN_SIZE, MAX_SIZE);
        const height = (width * b.height) / b.width;
        const rot = b.rotation + angleOf(c.x - a.x, c.y - a.y) - g.pinch.angle;
        next = { ...b, width, height, x: cx - width / 2, y: cy - height / 2, rotation: ((rot % 360) + 360) % 360 };
        g.moved = true;
      }
      if (next) setDraft(next);
    };

    const onUp = (e) => {
      const g = gesture.current;
      if (!g || !g.pointers.has(e.pointerId)) return;
      g.pointers.delete(e.pointerId);
      if (g.pointers.size > 0) return; // other finger still down
      gesture.current = null;
      setDraft((d) => {
        if (d && g.moved) {
          const rounded = {
            x: Math.round(d.x * 10) / 10,
            y: Math.round(d.y * 10) / 10,
            width: Math.round(d.width * 10) / 10,
            height: Math.round(d.height * 10) / 10,
            rotation: Math.round(d.rotation * 10) / 10,
          };
          // Commit after this render pass.
          queueMicrotask(() => update(d.id, rounded));
        }
        return null;
      });
    };

    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scale, update]);

  // Tapping anywhere else (the writing, the page) deselects.
  useEffect(() => {
    if (!selectedId) return undefined;
    const onDown = (e) => {
      if (!e.target.closest?.('.sticker-item, .sticker-actions, .sticker-picker')) onSelect(null);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [selectedId, onSelect]);

  /* ---------- keyboard ---------- */
  const onKeyDown = (e, item) => {
    const step = e.shiftKey ? 24 : 4;
    const key = e.key;
    const handled = () => {
      e.preventDefault();
      e.stopPropagation();
    };
    const actions = {
      ArrowLeft: () => update(item.id, { x: item.x - step }),
      ArrowRight: () => update(item.id, { x: item.x + step }),
      ArrowUp: () => update(item.id, { y: Math.max(-item.height / 3, item.y - step) }),
      ArrowDown: () => update(item.id, { y: item.y + step }),
      Delete: () => remove(item.id),
      Backspace: () => remove(item.id),
      ']': () => reorder(item.id, true),
      '[': () => reorder(item.id, false),
    };
    if ((e.metaKey || e.ctrlKey) && key.toLowerCase() === 'd') {
      duplicate(item.id);
      handled();
    } else if (actions[key] && !e.metaKey && !e.ctrlKey) {
      actions[key]();
      handled();
    } else if (key === 'Escape') {
      onSelect(null);
      e.currentTarget.blur();
      handled();
    } else if (key === '+' || key === '=' || key === '-') {
      const f = key === '-' ? 1 / 1.08 : 1.08;
      const width = clamp(item.width * f, MIN_SIZE, MAX_SIZE);
      const height = (width * item.height) / item.width;
      update(item.id, {
        width,
        height,
        x: item.x + (item.width - width) / 2,
        y: item.y + (item.height - height) / 2,
      });
      handled();
    } else if (key.toLowerCase() === 'r' && !e.metaKey && !e.ctrlKey) {
      update(item.id, { rotation: (((item.rotation + (e.shiftKey ? -15 : 15)) % 360) + 360) % 360 });
      handled();
    }
  };

  const selected = shown.find((el) => el.id === selectedId);

  // Action bar sits above the sticker's on-screen box (below it near the top).
  let actionsStyle = null;
  let actionsBelow = false;
  if (selected && !draft) {
    const rad = (selected.rotation * Math.PI) / 180;
    const bh = Math.abs(selected.width * Math.sin(rad)) + Math.abs(selected.height * Math.cos(rad));
    const cx = (selected.x + selected.width / 2) * scale;
    const cy = (selected.y + selected.height / 2) * scale;
    const half = (bh * scale) / 2;
    actionsBelow = cy - half < 110;
    actionsStyle = {
      left: clamp(cx, 90, (layerRef.current?.clientWidth ?? 400) - 90),
      top: actionsBelow ? cy + half + 30 : cy - half - 58,
      zIndex: 10000,
    };
  }

  return (
    <div className="sticker-layer" ref={layerRef}>
      {shown.map((item) => {
        const Visual = RENDERERS[item.type] ?? StickerVisual;
        const isSel = item.id === selectedId;
        return (
          <div
            key={item.id}
            className={`sticker-item${isSel ? ' is-selected' : ''}${draft?.id === item.id ? ' is-dragging' : ''}`}
            style={{
              left: item.x * scale,
              top: item.y * scale,
              width: item.width * scale,
              height: item.height * scale,
              transform: `rotate(${item.rotation}deg)`,
              zIndex: isSel ? 9999 : item.zIndex,
            }}
            role="button"
            tabIndex={0}
            aria-label={`${item.alt || 'Sticker'}. Arrow keys move, plus and minus resize, R rotates, Delete removes.`}
            aria-pressed={isSel}
            onPointerDown={(e) => startGesture(e, item, 'move')}
            onFocus={() => onSelect(item.id)}
            onKeyDown={(e) => onKeyDown(e, item)}
          >
            <Visual item={item} />
            {isSel && (
              <>
                <span className="sticker-frame" aria-hidden="true" />
                <span
                  className="sticker-handle sticker-rotate"
                  onPointerDown={(e) => startGesture(e, item, 'rotate')}
                  aria-hidden="true"
                  title="Rotate"
                >
                  <RotateCw size={13} />
                </span>
                <span
                  className="sticker-handle sticker-resize"
                  onPointerDown={(e) => startGesture(e, item, 'resize')}
                  aria-hidden="true"
                  title="Resize"
                />
              </>
            )}
          </div>
        );
      })}

      {selected && actionsStyle && (
        <div
          className={`sticker-actions${actionsBelow ? ' is-below' : ''}`}
          style={actionsStyle}
          role="toolbar"
          aria-label="Sticker actions"
        >
          <button type="button" onClick={() => duplicate(selected.id)} aria-label="Duplicate sticker" title="Duplicate">
            <Copy size={17} />
          </button>
          <button
            type="button"
            onClick={() => reorder(selected.id, true)}
            aria-label="Bring to front"
            title="Bring to front"
          >
            <BringToFront size={17} />
          </button>
          <button
            type="button"
            onClick={() => reorder(selected.id, false)}
            aria-label="Send to back"
            title="Send to back"
          >
            <SendToBack size={17} />
          </button>
          <button
            type="button"
            className="sticker-action-danger"
            onClick={() => remove(selected.id)}
            aria-label="Delete sticker"
            title="Delete"
          >
            <Trash2 size={17} />
          </button>
        </div>
      )}
    </div>
  );
}

export default memo(StickerLayer);
