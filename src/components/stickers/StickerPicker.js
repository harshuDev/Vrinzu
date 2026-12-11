import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Compass, Plus, RefreshCw, Search, Sparkles, Wand2, X } from 'lucide-react';
import catalog from '../../stickers/catalog.json';
import {
  builtinSrc,
  deleteSticker,
  forgetRecent,
  getFavorites,
  getRecent,
  listMyStickers,
  toggleFavorite,
  userSrc,
} from '../../stickers/library';
import { useAuth } from '../../context/AuthContext';
import ConfirmDialog from '../ConfirmDialog';
import StickerGrid from './StickerGrid';
import StickerCreator from './StickerCreator';

const CATEGORY_LABEL = Object.fromEntries(catalog.categories.map((c) => [c.id, c.label]));
const BUILTIN = catalog.stickers.map((s) => ({
  key: s.id,
  src: builtinSrc(s.id),
  alt: s.name,
  aspect: 1,
  category: s.category,
  haystack: [s.name, ...s.keywords, CATEGORY_LABEL[s.category]].join(' ').toLowerCase(),
}));
const BUILTIN_BY_SRC = Object.fromEntries(BUILTIN.map((s) => [s.src, s]));

const matches = (haystack, query) =>
  query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word));

const TABS = [
  { id: 'explore', label: 'Explore', icon: Compass },
  { id: 'mine', label: 'My stickers', icon: Sparkles },
  { id: 'create', label: 'Create', icon: Wand2 },
];

/**
 * Sticker picker: a side panel on computers, a bottom sheet on phones.
 * onInsert({ src, alt, aspect }) puts a sticker on the page.
 */
export default function StickerPicker({ onInsert, onClose, isPhone }) {
  const { user, updateProfile } = useAuth();
  const [tab, setTab] = useState('explore');
  const [favorites, setFavorites] = useState(() => getFavorites(user));
  const [recent, setRecent] = useState(() => getRecent(user.id));
  const [mine, setMine] = useState(null); // null = not loaded
  const [mineError, setMineError] = useState(null);
  const panelRef = useRef(null);
  const tabRefs = useRef({});

  // Focus moves into the panel, and back to where it was on close.
  useEffect(() => {
    const previous = document.activeElement;
    tabRefs.current.explore?.focus();
    return () => previous?.focus?.();
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape' || document.querySelector('.modal-overlay')) return;
      if (panelRef.current?.contains(document.activeElement) || isPhone) {
        e.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, isPhone]);

  // Phone sheet is modal: keep Tab inside it.
  const trapFocus = (e) => {
    if (!isPhone || e.key !== 'Tab') return;
    const focusable = panelRef.current.querySelectorAll(
      'button:not([disabled]):not([tabindex="-1"]), input:not([disabled]), [tabindex="0"]',
    );
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const loadMine = useCallback(() => {
    setMineError(null);
    listMyStickers()
      .then(setMine)
      .catch((err) => setMineError(err.message || 'Couldn’t load your stickers.'));
  }, []);

  useEffect(() => {
    if ((tab === 'mine' || tab === 'explore') && mine === null && !mineError) loadMine();
  }, [tab, mine, mineError, loadMine]);

  const insert = useCallback(
    (item) => {
      onInsert({ src: item.src, alt: item.alt, aspect: item.aspect || 1 });
      setRecent(getRecent(user.id));
    },
    [onInsert, user.id],
  );

  const favBusy = useRef(false);
  const onToggleFavorite = useCallback(
    async (src) => {
      if (favBusy.current) return;
      favBusy.current = true;
      const before = favorites;
      setFavorites((f) => (f.includes(src) ? f.filter((s) => s !== src) : [src, ...f]));
      try {
        setFavorites(await toggleFavorite({ user_metadata: { sticker_favorites: before } }, updateProfile, src));
      } catch (err) {
        setFavorites(before);
        toast.error(`Couldn’t update favourites: ${err.message}`);
      } finally {
        favBusy.current = false;
      }
    },
    [favorites, updateProfile],
  );

  const onTabKey = (e) => {
    const i = TABS.findIndex((t) => t.id === tab);
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = TABS[(i + step + TABS.length) % TABS.length].id;
    setTab(next);
    tabRefs.current[next]?.focus();
  };

  const mineItems = useMemo(
    () =>
      (mine ?? []).map((s) => ({
        key: s.id,
        id: s.id,
        path: s.path,
        src: userSrc(s.path),
        alt: s.name || 'My sticker',
        aspect: s.width && s.height ? s.height / s.width : 1,
        haystack: `${s.name || ''} ${s.source}`.toLowerCase(),
        row: s,
      })),
    [mine],
  );

  const onCreated = useCallback(
    (row, { addToPage }) => {
      setMine((list) => [row, ...(list ?? [])]);
      if (addToPage) {
        insert({ src: userSrc(row.path), alt: row.name || 'My sticker', aspect: row.height / row.width || 1 });
      } else {
        setTab('mine');
      }
    },
    [insert],
  );

  return (
    <div className={`sticker-picker-root${isPhone ? ' is-sheet' : ' is-panel'}`}>
      {isPhone && <div className="sticker-sheet-backdrop" onClick={onClose} aria-hidden="true" />}
      <aside
        className="sticker-picker"
        ref={panelRef}
        role="dialog"
        aria-modal={isPhone ? 'true' : undefined}
        aria-labelledby="sticker-picker-title"
        onKeyDown={trapFocus}
      >
        {isPhone && <span className="sticker-sheet-grip" aria-hidden="true" />}
        <header className="sticker-picker-header">
          <h2 id="sticker-picker-title">Stickers</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close stickers">
            <X size={20} />
          </button>
        </header>

        <div className="sticker-tabs" role="tablist" aria-label="Sticker sources" onKeyDown={onTabKey}>
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              ref={(el) => (tabRefs.current[id] = el)}
              type="button"
              role="tab"
              id={`sticker-tab-${id}`}
              aria-selected={tab === id}
              aria-controls={`sticker-panel-${id}`}
              tabIndex={tab === id ? 0 : -1}
              className={`sticker-tab${tab === id ? ' is-selected' : ''}`}
              onClick={() => setTab(id)}
            >
              <Icon size={16} /> {label}
            </button>
          ))}
        </div>

        <div
          className="sticker-picker-body"
          role="tabpanel"
          id={`sticker-panel-${tab}`}
          aria-labelledby={`sticker-tab-${tab}`}
        >
          {tab === 'explore' && (
            <ExploreTab
              favorites={favorites}
              recent={recent}
              mineItems={mineItems}
              onPick={insert}
              onToggleFavorite={onToggleFavorite}
            />
          )}
          {tab === 'mine' && (
            <MineTab
              items={mineItems}
              loading={mine === null && !mineError}
              error={mineError}
              onRetry={loadMine}
              favorites={favorites}
              onPick={insert}
              onToggleFavorite={onToggleFavorite}
              onCreate={() => setTab('create')}
              onDeleted={(item) => {
                setMine((list) => list.filter((s) => s.id !== item.id));
                forgetRecent(user.id, item.src);
                setRecent(getRecent(user.id));
                if (favorites.includes(item.src)) onToggleFavorite(item.src);
              }}
            />
          )}
          {tab === 'create' && <StickerCreator userId={user.id} onCreated={onCreated} />}
        </div>
      </aside>
    </div>
  );
}

function SearchBox({ value, onChange, placeholder }) {
  return (
    <label className="sticker-search">
      <Search size={16} aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        enterKeyHint="search"
      />
      {value && (
        <button type="button" onClick={() => onChange('')} aria-label="Clear search">
          <X size={14} />
        </button>
      )}
    </label>
  );
}

function ExploreTab({ favorites, recent, mineItems, onPick, onToggleFavorite }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const favSet = useMemo(() => new Set(favorites), [favorites]);
  const withFav = useCallback((list) => list.map((s) => ({ ...s, favorite: favSet.has(s.src) })), [favSet]);

  const filtered = useMemo(() => {
    let list = BUILTIN;
    if (category !== 'all') list = list.filter((s) => s.category === category);
    if (query.trim()) list = list.filter((s) => matches(s.haystack, query));
    return withFav(list);
  }, [category, query, withFav]);

  const browsing = !query.trim() && category === 'all';
  // Favourites can be built-in or personal; personal ones need the library loaded.
  const mineBySrc = useMemo(() => Object.fromEntries(mineItems.map((m) => [m.src, m])), [mineItems]);
  const favItems = withFav(favorites.map((src) => BUILTIN_BY_SRC[src] || mineBySrc[src]).filter(Boolean));
  const recentItems = withFav(
    recent
      .filter((r) => BUILTIN_BY_SRC[r.src] || mineBySrc[r.src] || !r.src.startsWith('user/'))
      .map((r) => ({ key: `r-${r.src}`, ...(BUILTIN_BY_SRC[r.src] || mineBySrc[r.src] || r) })),
  );

  return (
    <>
      <SearchBox value={query} onChange={setQuery} placeholder="Search stickers" />
      <div className="sticker-chips" role="radiogroup" aria-label="Category">
        {[{ id: 'all', label: 'All' }, ...catalog.categories].map((c) => (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={category === c.id}
            className={`sticker-chip${category === c.id ? ' is-selected' : ''}`}
            onClick={() => setCategory(c.id)}
          >
            {c.label}
          </button>
        ))}
      </div>

      {browsing && recentItems.length > 0 && (
        <section className="sticker-section">
          <h3>Recently used</h3>
          <StickerGrid items={recentItems} onPick={onPick} onToggleFavorite={onToggleFavorite} label="Recently used" />
        </section>
      )}
      {browsing && favItems.length > 0 && (
        <section className="sticker-section">
          <h3>Favourites</h3>
          <StickerGrid items={favItems} onPick={onPick} onToggleFavorite={onToggleFavorite} label="Favourites" />
        </section>
      )}

      {browsing ? (
        catalog.categories.map((c) => (
          <section className="sticker-section" key={c.id}>
            <h3>{c.label}</h3>
            <StickerGrid
              items={filtered.filter((s) => s.category === c.id)}
              onPick={onPick}
              onToggleFavorite={onToggleFavorite}
              label={c.label}
            />
          </section>
        ))
      ) : filtered.length ? (
        <section className="sticker-section">
          <StickerGrid items={filtered} onPick={onPick} onToggleFavorite={onToggleFavorite} label="Stickers" />
        </section>
      ) : (
        <p className="sticker-empty">No stickers match “{query}”. Try another word, or make your own in Create.</p>
      )}
    </>
  );
}

function MineTab({ items, loading, error, onRetry, favorites, onPick, onToggleFavorite, onCreate, onDeleted }) {
  const [query, setQuery] = useState('');
  const [onlyFav, setOnlyFav] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const favSet = useMemo(() => new Set(favorites), [favorites]);

  if (loading) {
    return (
      <div className="sticker-grid" aria-busy="true" aria-label="Loading your stickers">
        {Array.from({ length: 8 }, (_, i) => (
          <div className="sticker-tile sticker-tile-skeleton" key={i} />
        ))}
      </div>
    );
  }
  if (error) {
    return (
      <div className="sticker-empty">
        <p>{error}</p>
        <button type="button" className="btn btn-outline" onClick={onRetry}>
          <RefreshCw size={16} /> Try again
        </button>
      </div>
    );
  }
  if (!items.length) {
    return (
      <div className="sticker-empty">
        <p>Stickers you make from your own photos live here, private to you.</p>
        <button type="button" className="btn btn-primary" onClick={onCreate}>
          <Plus size={16} /> Create a sticker
        </button>
      </div>
    );
  }

  const shown = items
    .filter((s) => (!onlyFav || favSet.has(s.src)) && (!query.trim() || matches(s.haystack, query)))
    .map((s) => ({ ...s, favorite: favSet.has(s.src), onDelete: () => setConfirm(s) }));

  return (
    <>
      <SearchBox value={query} onChange={setQuery} placeholder="Search my stickers" />
      <div className="sticker-chips" role="radiogroup" aria-label="Show">
        <button
          type="button"
          role="radio"
          aria-checked={!onlyFav}
          className={`sticker-chip${!onlyFav ? ' is-selected' : ''}`}
          onClick={() => setOnlyFav(false)}
        >
          All ({items.length})
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={onlyFav}
          className={`sticker-chip${onlyFav ? ' is-selected' : ''}`}
          onClick={() => setOnlyFav(true)}
        >
          Favourites
        </button>
        <button type="button" className="sticker-chip sticker-chip-add" onClick={onCreate}>
          <Plus size={14} /> New
        </button>
      </div>
      {shown.length ? (
        <StickerGrid items={shown} onPick={onPick} onToggleFavorite={onToggleFavorite} label="My stickers" />
      ) : (
        <p className="sticker-empty">{onlyFav ? 'No favourites yet. Tap the heart on a sticker.' : 'No matches.'}</p>
      )}
      {confirm && (
        <ConfirmDialog
          title="Delete this sticker?"
          message="It will be removed from My stickers. Pages where you already used it will show an empty spot you can delete."
          confirmLabel="Delete sticker"
          onConfirm={async () => {
            try {
              await deleteSticker(confirm.row);
              onDeleted(confirm);
              toast.success('Sticker deleted');
            } catch (err) {
              toast.error(`Couldn’t delete: ${err.message}`);
              throw err;
            }
          }}
          onClose={() => setConfirm(null)}
        />
      )}
    </>
  );
}
