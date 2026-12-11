import { memo, useRef, useState } from 'react';
import { Heart, ImageOff, Trash2 } from 'lucide-react';
import { useStickerUrl } from '../../stickers/library';

function TileImage({ src, alt }) {
  const url = useStickerUrl(src);
  if (url === null) return <ImageOff size={20} className="sticker-tile-missing" aria-hidden="true" />;
  if (!url) return <span className="sticker-tile-loading" aria-hidden="true" />;
  return <img src={url} alt={alt} loading="lazy" decoding="async" draggable={false} />;
}

/**
 * A grid of stickers. Arrow keys move between them (one Tab stop per grid);
 * Enter/Space adds the focused sticker; F toggles favourite.
 *  items: [{ key, src, alt, aspect, favorite?, onDelete? }]
 */
function StickerGrid({ items, onPick, onToggleFavorite, label }) {
  const [active, setActive] = useState(0);
  const ref = useRef(null);
  const current = Math.min(active, Math.max(0, items.length - 1));

  const focusAt = (i) => {
    const next = Math.max(0, Math.min(items.length - 1, i));
    setActive(next);
    ref.current?.querySelectorAll('.sticker-tile-btn')[next]?.focus();
  };

  const onKeyDown = (e, i) => {
    const cols = ref.current ? getComputedStyle(ref.current).gridTemplateColumns.split(' ').length : 4;
    const moves = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols };
    if (moves[e.key] != null) {
      e.preventDefault();
      focusAt(i + moves[e.key]);
    } else if (e.key === 'Home') {
      e.preventDefault();
      focusAt(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      focusAt(items.length - 1);
    } else if ((e.key === 'f' || e.key === 'F') && onToggleFavorite) {
      e.preventDefault();
      onToggleFavorite(items[i].src);
    }
  };

  return (
    <div className="sticker-grid" ref={ref} role="group" aria-label={label}>
      {items.map((item, i) => (
        <div className="sticker-tile" key={item.key ?? item.src}>
          <button
            type="button"
            className="sticker-tile-btn"
            tabIndex={i === current ? 0 : -1}
            onFocus={() => setActive(i)}
            onKeyDown={(e) => onKeyDown(e, i)}
            onClick={() => onPick(item)}
            aria-label={`Add ${item.alt || 'sticker'} to the page`}
            title={item.alt}
          >
            <TileImage src={item.src} alt="" />
          </button>
          {onToggleFavorite && (
            <button
              type="button"
              tabIndex={-1}
              className={`sticker-tile-fav${item.favorite ? ' is-on' : ''}`}
              onClick={() => onToggleFavorite(item.src)}
              aria-pressed={!!item.favorite}
              aria-label={item.favorite ? `Remove ${item.alt} from favourites` : `Add ${item.alt} to favourites`}
              title={item.favorite ? 'Remove from favourites (F)' : 'Add to favourites (F)'}
            >
              <Heart size={14} />
            </button>
          )}
          {item.onDelete && (
            <button
              type="button"
              className="sticker-tile-del"
              onClick={item.onDelete}
              aria-label={`Delete ${item.alt || 'sticker'} from My stickers`}
              title="Delete"
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

export default memo(StickerGrid);
