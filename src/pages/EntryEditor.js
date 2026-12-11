import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import toast from 'react-hot-toast';
import { format, isToday } from 'date-fns';
import {
  AlertCircle,
  ArrowLeft,
  CalendarClock,
  Check,
  CloudOff,
  ImagePlus,
  Loader2,
  Maximize2,
  Minimize2,
  Smile,
  Sticker,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import ConfirmDialog from '../components/ConfirmDialog';
import { PageSkeleton } from '../components/Skeleton';
import PhotoGallery from '../components/PhotoGallery';
import { plainToHtml } from '../lib/richText';
import LockedPanel from '../components/LockedPanel';
import { useJournalLock } from '../context/JournalLockContext';
import { supabase } from '../lib/supabase';
import { entryDisplayTitle, isEntryEmpty } from '../lib/api';
import { AUTOSAVE_DELAY, MOODS, moodLabel } from '../lib/constants';
import { removePhotos, uploadPhoto } from '../lib/photos';
import { clearDraft, isNetworkError, readDraft, saveDraft } from '../lib/drafts';
import { markWroteToday } from '../lib/reminders';
import { haptic } from '../lib/haptics';
import { wordCount as countWords } from '../lib/stats';
import { useAuth } from '../context/AuthContext';
import useMediaQuery from '../lib/useMediaQuery';
import StickerLayer from '../components/stickers/StickerLayer';
import { PAGE_UNITS, createSticker, normalizeDecorations } from '../stickers/model';
import { pushRecent } from '../stickers/library';

// The formatting editor is a large library, so it loads only when an entry opens.
const RichEditor = lazy(() => import('../components/RichEditor'));
// The sticker picker (library, creator) loads the first time it is opened.
const StickerPicker = lazy(() => import('../components/stickers/StickerPicker'));

const snapshotOf = ({ title, content, contentHtml, mood, tags, photos, decorations }) =>
  JSON.stringify({ title, content, contentHtml, mood, tags, photos, decorations });

const FOCUS_KEY = 'vrinzu-focus';
const readFocus = () => {
  try {
    return localStorage.getItem(FOCUS_KEY) === '1';
  } catch {
    return false;
  }
};

// <input type="datetime-local"> wants local time without a zone: 2026-10-04T19:40
const toLocalInput = (iso) => format(new Date(iso), "yyyy-MM-dd'T'HH:mm");

/**
 * Writing screen. Standalone at /app/entries/:entryId, or embedded beside the
 * entry list on wide screens (then entryId/backTo come from props and the
 * parent hears about saves and deletes so its list stays current).
 */
export default function EntryEditor({
  entryId: entryIdProp,
  embedded = false,
  backTo: backToProp,
  journalOverride,
  onSaved,
  onDeleted,
}) {
  const params = useParams();
  const entryId = entryIdProp ?? params.entryId;
  const navigate = useNavigate();
  const { user } = useAuth();
  const wordGoal = Number(user?.user_metadata?.word_goal ?? 250);
  const { isLocked, requestUnlock } = useJournalLock();

  const [entry, setEntry] = useState(null);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [contentHtml, setContentHtml] = useState(null);
  // False until the formatting migration has been run; then the rich editor is used.
  const [richSupported, setRichSupported] = useState(false);
  const [initialHtml, setInitialHtml] = useState('');
  const [mood, setMood] = useState(null);
  const [tags, setTags] = useState([]);
  const [photos, setPhotos] = useState([]);
  // False until the photos migration has been run on the database.
  const [photosSupported, setPhotosSupported] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [tagInput, setTagInput] = useState('');
  const [status, setStatus] = useState('saved'); // saved | unsaved | saving | offline | error
  const [focus, setFocus] = useState(readFocus);
  const [showMoods, setShowMoods] = useState(false);
  const [showTags, setShowTags] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [loadError, setLoadError] = useState(null);
  // Stickers on the page. False until the stickers migration has been run.
  const [decorations, setDecorations] = useState([]);
  const [decorationsSupported, setDecorationsSupported] = useState(false);
  const [selectedSticker, setSelectedSticker] = useState(null);
  const [showStickers, setShowStickers] = useState(false);
  const [stickerExtent, setStickerExtent] = useState(0);
  const isPhone = useMediaQuery('(max-width: 768px)');

  const latestRef = useRef({ title: '', content: '', mood: null, tags: [] });
  const savedSnapshotRef = useRef(null);
  const saveChainRef = useRef(Promise.resolve());
  const loadedRef = useRef(false);
  const deletedRef = useRef(false);
  const photosSupportedRef = useRef(false);
  const richSupportedRef = useRef(false);
  const decorationsSupportedRef = useRef(false);
  const paperRef = useRef(null);
  const lastInsertRef = useRef({ src: null, at: 0 });
  const onSavedRef = useRef(onSaved);
  onSavedRef.current = onSaved;
  const onDeletedRef = useRef(onDeleted);
  onDeletedRef.current = onDeleted;
  const textareaRef = useRef(null);
  const moodRef = useRef(null);
  const tagInputRef = useRef(null);
  const fileInputRef = useRef(null);
  const goalCelebratedRef = useRef(false);
  const createdAtRef = useRef(null);

  latestRef.current = { title, content, contentHtml, mood, tags, photos, decorations };
  createdAtRef.current = entry?.created_at ?? null;
  photosSupportedRef.current = photosSupported;
  richSupportedRef.current = richSupported;
  decorationsSupportedRef.current = decorationsSupported;

  // ---- Load ---------------------------------------------------------------
  useEffect(() => {
    let cancelled = false;
    loadedRef.current = false;
    setLoading(true);
    supabase
      .from('entries')
      .select('*, journals(*)')
      .eq('id', entryId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error && !isNetworkError(error)) toast.error(error.message);
        setLoadError(error && isNetworkError(error) ? 'offline' : null);
        if (data) {
          const server = {
            title: data.title ?? '',
            content: data.content ?? '',
            contentHtml: data.content_html ?? null,
            mood: data.mood ?? null,
            tags: data.tags ?? [],
            photos: data.photos ?? [],
            decorations: normalizeDecorations(data.decorations),
          };
          // Changes written offline (and not yet synced) win over the server copy.
          const draft = readDraft(entryId, data.updated_at);
          const initial = draft ? { ...server, ...draft } : server;
          setTitle(initial.title);
          setContent(initial.content);
          setContentHtml(initial.contentHtml);
          setRichSupported('content_html' in data);
          setInitialHtml(initial.contentHtml || plainToHtml(initial.content));
          setMood(initial.mood);
          setTags(initial.tags);
          setPhotos(initial.photos);
          setPhotosSupported(Array.isArray(data.photos));
          setDecorations(normalizeDecorations(initial.decorations));
          setDecorationsSupported(Array.isArray(data.decorations));
          setSelectedSticker(null);
          savedSnapshotRef.current = snapshotOf(server);
          latestRef.current = initial;
          loadedRef.current = true;
          goalCelebratedRef.current = countWords(initial.content) >= wordGoal;
          setStatus(draft ? 'unsaved' : 'saved');
        }
        setEntry(data);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entryId]);

  // ---- Save ---------------------------------------------------------------
  const save = useCallback(() => {
    saveChainRef.current = saveChainRef.current.then(async () => {
      if (!loadedRef.current || deletedRef.current) return;
      const values = latestRef.current;
      const snapshot = snapshotOf(values);
      if (snapshot === savedSnapshotRef.current) return;

      setStatus('saving');
      const fields = { title: values.title, content: values.content, mood: values.mood, tags: values.tags };
      if (photosSupportedRef.current) fields.photos = values.photos;
      if (richSupportedRef.current) fields.content_html = values.contentHtml || null;
      if (decorationsSupportedRef.current) fields.decorations = values.decorations;
      const { error } = await supabase.from('entries').update(fields).eq('id', entryId);

      if (error) {
        if (isNetworkError(error)) {
          // Offline: keep the words on this device and sync when the connection is back.
          saveDraft(entryId, values);
          setStatus('offline');
          return;
        }
        setStatus('error');
        toast.error(`Couldn’t save: ${error.message}`, { id: 'autosave-error' });
        return;
      }
      clearDraft(entryId);
      if (values.content.trim() && createdAtRef.current && isToday(new Date(createdAtRef.current))) markWroteToday();
      savedSnapshotRef.current = snapshot;
      onSavedRef.current?.({ id: entryId, ...fields });
      setStatus(snapshotOf(latestRef.current) === snapshot ? 'saved' : 'unsaved');
    });
    return saveChainRef.current;
  }, [entryId]);

  // Autosave 1.5s after the last change.
  useEffect(() => {
    if (!loadedRef.current) return undefined;
    if (snapshotOf({ title, content, contentHtml, mood, tags, photos, decorations }) === savedSnapshotRef.current) {
      return undefined;
    }
    setStatus((s) => (s === 'saving' ? s : 'unsaved'));
    const timer = setTimeout(save, AUTOSAVE_DELAY);
    return () => clearTimeout(timer);
  }, [title, content, contentHtml, mood, tags, photos, decorations, save]);

  // On leaving the page: flush pending changes, or discard the entry if it was never written in.
  useEffect(() => {
    return () => {
      if (!loadedRef.current || deletedRef.current) return;
      if (isEntryEmpty(latestRef.current)) {
        deletedRef.current = true;
        supabase
          .from('entries')
          .delete()
          .eq('id', entryId)
          .then(() => {});
        onDeletedRef.current?.(entryId);
      } else {
        save();
      }
    };
  }, [entryId, save]);

  // Warn before closing the tab with unsaved changes.
  useEffect(() => {
    const onBeforeUnload = (e) => {
      if (loadedRef.current && snapshotOf(latestRef.current) !== savedSnapshotRef.current) {
        if (!navigator.onLine) {
          // Nothing is lost: keep it on the device and let the page close quietly.
          saveDraft(entryId, latestRef.current);
          return;
        }
        save();
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [save, entryId]);

  // Cmd/Ctrl + S saves immediately.
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        save();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [save]);

  // Back online: send anything that was kept on the device.
  useEffect(() => {
    const onOnline = () => save();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [save]);

  // Phones: the writing page takes the whole screen (no tab bar or app header).
  useEffect(() => {
    if (embedded) return undefined;
    document.body.classList.add('editor-open');
    return () => document.body.classList.remove('editor-open');
  }, [embedded]);

  // Focus mode hides everything but the page; remembered on this device.
  useEffect(() => {
    document.body.classList.toggle('focus-mode', focus);
    try {
      localStorage.setItem(FOCUS_KEY, focus ? '1' : '0');
    } catch {
      // Not remembered; still applies now.
    }
    return () => document.body.classList.remove('focus-mode');
  }, [focus]);

  // Celebrate once when the entry reaches the daily word goal.
  useEffect(() => {
    if (!loadedRef.current || !wordGoal || goalCelebratedRef.current) return;
    if (countWords(content) >= wordGoal) {
      goalCelebratedRef.current = true;
      haptic([20, 60, 20]);
      toast(`You hit your ${wordGoal}-word goal`, { icon: '🎉', id: 'word-goal' });
    }
  }, [content, wordGoal]);

  // Close the mood picker when clicking outside it.
  useEffect(() => {
    if (!showMoods) return undefined;
    const onDown = (e) => {
      if (moodRef.current && !moodRef.current.contains(e.target)) setShowMoods(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [showMoods]);

  // Grow the textarea with its content so the whole page scrolls naturally.
  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [content, loading]);

  const handleRichChange = useCallback((html, text) => {
    setContentHtml(html || null);
    setContent(text);
  }, []);

  useEffect(() => {
    if (showTags) tagInputRef.current?.focus();
  }, [showTags]);

  // ---- Tags ---------------------------------------------------------------
  const normalizeTag = (raw) => raw.trim().replace(/^#+/, '').replace(/\s+/g, '-').toLowerCase().slice(0, 30);

  const addTag = () => {
    const tag = normalizeTag(tagInput);
    setTagInput('');
    if (!tag) return;
    if (tags.includes(tag)) {
      toast(`#${tag} is already added`, { icon: '🏷️' });
      return;
    }
    setTags([...tags, tag]);
  };

  // Android keyboards don't report "," on keydown, so commas (typed or pasted)
  // are also caught here: everything before the last comma becomes tags.
  const handleTagChange = (e) => {
    const value = e.target.value;
    if (!value.includes(',')) {
      setTagInput(value);
      return;
    }
    const parts = value.split(',');
    const rest = parts.pop();
    const fresh = parts.map(normalizeTag).filter((t, i, all) => t && !tags.includes(t) && all.indexOf(t) === i);
    if (fresh.length) setTags([...tags, ...fresh]);
    setTagInput(rest);
  };

  const handleTagKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag();
    } else if (e.key === 'Backspace' && !tagInput && tags.length) {
      setTags(tags.slice(0, -1));
    }
  };

  // ---- Photos -------------------------------------------------------------
  const handleFiles = async (e) => {
    const files = Array.from(e.target.files || []).filter((f) => f.type.startsWith('image/'));
    e.target.value = '';
    if (!files.length) return;
    setUploading(files.length);
    for (const file of files) {
      try {
        const path = await uploadPhoto(user.id, entryId, file);
        setPhotos((p) => [...p, path]);
      } catch (err) {
        toast.error(`Couldn’t upload ${file.name}: ${err.message}`);
      }
      setUploading((n) => n - 1);
    }
  };

  const handleRemovePhoto = (path) => {
    setPhotos((p) => p.filter((x) => x !== path));
    removePhotos([path]).catch(() => {});
  };

  // ---- Stickers -----------------------------------------------------------
  // Computers: the page moves aside for the sticker panel instead of being covered.
  useEffect(() => {
    const open = showStickers && !isPhone;
    document.body.classList.toggle('sticker-panel-open', open);
    return () => document.body.classList.remove('sticker-panel-open');
  }, [showStickers, isPhone]);

  const closeStickers = useCallback(() => setShowStickers(false), []);

  // New stickers land in the middle of the part of the page you can see.
  const handleInsertSticker = useCallback(
    (item) => {
      const now = Date.now();
      if (lastInsertRef.current.src === item.src && now - lastInsertRef.current.at < 600) return; // double tap
      lastInsertRef.current = { src: item.src, at: now };
      const paper = paperRef.current;
      if (!paper) return;
      const rect = paper.getBoundingClientRect();
      const scale = rect.width / PAGE_UNITS || 1;
      const top = Math.max(rect.top, 72);
      const bottom = Math.min(rect.bottom, window.innerHeight);
      const midPx = bottom > top ? (top + bottom) / 2 - rect.top : rect.height / 2;
      const current = latestRef.current.decorations;
      const n = current.length;
      const sticker = createSticker(
        item,
        { cx: PAGE_UNITS / 2 + ((n % 5) - 2) * 26, cy: midPx / scale + ((n % 3) - 1) * 22 },
        current,
      );
      setDecorations((list) => [...list, sticker]);
      setSelectedSticker(sticker.id);
      pushRecent(user.id, { src: item.src, alt: item.alt, aspect: item.aspect });
      haptic();
      if (isPhone) setShowStickers(false);
    },
    [isPhone, user.id],
  );

  // ---- Date ---------------------------------------------------------------
  const handleDateChange = async (e) => {
    if (!e.target.value) return;
    const createdAt = new Date(e.target.value).toISOString();
    const previous = entry.created_at;
    setEntry((en) => ({ ...en, created_at: createdAt }));
    const { error } = await supabase.from('entries').update({ created_at: createdAt }).eq('id', entryId);
    if (error) {
      setEntry((en) => ({ ...en, created_at: previous }));
      toast.error(`Couldn’t change the date: ${error.message}`);
      return;
    }
    onSavedRef.current?.({ id: entryId, created_at: createdAt });
    toast.success(`Moved to ${format(new Date(createdAt), 'EEE d MMM, h:mm a')}`, { id: 'entry-date' });
  };

  // ---- Delete -------------------------------------------------------------
  const handleDelete = async () => {
    deletedRef.current = true;
    const { error } = await supabase.from('entries').delete().eq('id', entryId);
    if (error) {
      deletedRef.current = false;
      toast.error(error.message);
      throw error;
    }
    removePhotos(latestRef.current.photos).catch(() => {});
    toast.success('Entry deleted');
    onDeleted?.(entryId);
    navigate(backToProp ?? (entry?.journals ? `/app/journals/${entry.journals.id}` : '/app'), { replace: true });
  };

  // ---- Render -------------------------------------------------------------
  if (loading) return <PageSkeleton />;

  if (!entry) {
    return (
      <div className="page">
        <div className="empty-state">
          {loadError === 'offline' ? (
            <>
              <span className="empty-icon">
                <CloudOff size={26} />
              </span>
              <h3>You’re offline</h3>
              <p>This entry will open once you’re connected again.</p>
            </>
          ) : (
            <>
              <h3>Entry not found</h3>
              <p>It may have been deleted.</p>
            </>
          )}
          <Link to="/app" className="btn btn-primary">
            Go home
          </Link>
        </div>
      </div>
    );
  }

  // The parent's copy wins so style changes made while this entry is open show up at once.
  const journal = journalOverride ?? entry.journals;
  const backTo = backToProp ?? (journal ? `/app/journals/${journal.id}` : '/app');
  const wordCount = countWords(content);
  const goalProgress = wordGoal ? Math.min(1, wordCount / wordGoal) : 0;
  const editorClass = `editor${embedded ? ' editor-embedded' : ''}`;

  if (isLocked(journal)) {
    return (
      <div className={editorClass}>
        <div className="editor-toolbar">
          <button type="button" className="icon-btn" onClick={() => navigate(backTo)} aria-label="Back">
            <ArrowLeft size={20} />
          </button>
        </div>
        <div className="editor-paper">
          <LockedPanel journal={journal} onUnlock={() => requestUnlock(journal)} />
        </div>
      </div>
    );
  }

  return (
    <div className={editorClass}>
      <Helmet>
        <title>{entryDisplayTitle({ title, content })} · Vrinzu</title>
      </Helmet>

      <div className="editor-toolbar">
        <button type="button" className="icon-btn" onClick={() => navigate(backTo)} aria-label="Back">
          <ArrowLeft size={20} />
        </button>

        <span className={`save-status save-status-${status}`} aria-live="polite">
          {uploading > 0 && (
            <>
              <Loader2 size={14} className="spin" /> Uploading {uploading} photo{uploading > 1 ? 's' : ''}…
            </>
          )}
          {!uploading && status === 'saving' && (
            <>
              <Loader2 size={14} className="spin" /> Saving…
            </>
          )}
          {!uploading && status === 'saved' && (
            <>
              <Check size={14} /> Saved
            </>
          )}
          {!uploading && status === 'unsaved' && <>Editing…</>}
          {!uploading && status === 'offline' && (
            <span
              className="save-status-offline"
              title="You’re offline. Your words are kept on this device and will sync."
            >
              <CloudOff size={14} /> Saved on device
            </span>
          )}
          {status === 'error' && (
            <button type="button" className="link-btn" onClick={save}>
              <AlertCircle size={14} /> Retry save
            </button>
          )}
        </span>

        <div className="editor-toolbar-actions">
          <div className="mood-picker" ref={moodRef}>
            <button
              type="button"
              className={`toolbar-btn${mood ? ' has-value' : ''}`}
              onClick={() => setShowMoods((v) => !v)}
              aria-expanded={showMoods}
              aria-label="Mood"
              title={mood ? `Mood: ${moodLabel(mood)}` : 'Set mood'}
            >
              {mood ? <span className="toolbar-emoji">{mood}</span> : <Smile size={20} />}
              <span className="toolbar-btn-label">Mood</span>
            </button>
            {showMoods && (
              <div className="mood-popover" role="menu">
                <p className="mood-popover-title">How are you feeling?</p>
                <div className="mood-grid">
                  {MOODS.map((m) => (
                    <button
                      type="button"
                      key={m.emoji}
                      className={`mood-option${mood === m.emoji ? ' is-selected' : ''}`}
                      onClick={() => {
                        setMood(mood === m.emoji ? null : m.emoji);
                        setShowMoods(false);
                        haptic();
                      }}
                      title={m.label}
                      aria-label={m.label}
                    >
                      {m.emoji}
                    </button>
                  ))}
                </div>
                {mood && (
                  <button
                    type="button"
                    className="link-btn mood-clear"
                    onClick={() => {
                      setMood(null);
                      setShowMoods(false);
                    }}
                  >
                    Clear mood
                  </button>
                )}
              </div>
            )}
          </div>

          {photosSupported && (
            <>
              <input ref={fileInputRef} type="file" accept="image/*" multiple hidden onChange={handleFiles} />
              <button
                type="button"
                className={`toolbar-btn${photos.length ? ' has-value' : ''}`}
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading > 0}
                aria-label="Add photos"
                title="Add photos"
              >
                <ImagePlus size={20} />
                <span className="toolbar-btn-label">Photos{photos.length ? ` (${photos.length})` : ''}</span>
              </button>
            </>
          )}

          {decorationsSupported && (
            <button
              type="button"
              className={`toolbar-btn${showStickers || decorations.length ? ' has-value' : ''}`}
              onClick={() => setShowStickers((v) => !v)}
              aria-expanded={showStickers}
              aria-haspopup="dialog"
              aria-label="Stickers"
              title="Add stickers"
            >
              <Sticker size={20} />
              <span className="toolbar-btn-label">Stickers</span>
            </button>
          )}

          <button
            type="button"
            className={`toolbar-btn${showTags || tags.length ? ' has-value' : ''}`}
            onClick={() => setShowTags((v) => !v)}
            aria-expanded={showTags}
            aria-label="Tags"
          >
            <Tag size={20} />
            <span className="toolbar-btn-label">Tags{tags.length ? ` (${tags.length})` : ''}</span>
          </button>

          <button
            type="button"
            className={`toolbar-btn focus-toggle${focus ? ' has-value' : ''}`}
            onClick={() => setFocus((f) => !f)}
            aria-pressed={focus}
            aria-label={focus ? 'Exit focus mode' : 'Focus mode'}
            title={focus ? 'Exit focus mode' : 'Focus mode: just you and the page'}
          >
            {focus ? <Minimize2 size={19} /> : <Maximize2 size={19} />}
            <span className="toolbar-btn-label">{focus ? 'Exit focus' : 'Focus'}</span>
          </button>

          <button
            type="button"
            className="icon-btn icon-btn-danger"
            onClick={() => setConfirmDelete(true)}
            aria-label="Delete entry"
            title="Delete entry"
          >
            <Trash2 size={20} />
          </button>
        </div>
      </div>

      {showTags && (
        <div className="tags-bar">
          {tags.map((tag) => (
            <span key={tag} className="tag tag-removable">
              #{tag}
              <button type="button" onClick={() => setTags(tags.filter((t) => t !== tag))} aria-label={`Remove ${tag}`}>
                <X size={14} />
              </button>
            </span>
          ))}
          <input
            ref={tagInputRef}
            className="tag-input"
            value={tagInput}
            onChange={handleTagChange}
            onKeyDown={handleTagKeyDown}
            onBlur={() => tagInput.trim() && addTag()}
            placeholder={tags.length ? 'Add another…' : 'Type a tag and press Enter'}
            enterKeyHint="done"
            maxLength={30}
          />
        </div>
      )}

      <div
        ref={paperRef}
        className={`editor-paper font-${journal?.font || 'sans'} paper-${journal?.paper || 'plain'}`}
        style={stickerExtent ? { minHeight: stickerExtent + 48 } : undefined}
      >
        <label className="entry-date-picker" title="Change the date and time">
          <CalendarClock size={16} />
          <time dateTime={entry.created_at}>
            <strong>{format(new Date(entry.created_at), 'EEEE, d MMMM yyyy')}</strong>
            <span>{format(new Date(entry.created_at), 'h:mm a')}</span>
          </time>
          <input
            type="datetime-local"
            value={toLocalInput(entry.created_at)}
            onChange={handleDateChange}
            onClick={(e) => e.currentTarget.showPicker?.()}
            aria-label="Entry date and time"
          />
        </label>

        <div className="editor-meta">
          {journal && (
            <Link
              to={`/app/journals/${journal.id}`}
              className="journal-pill"
              style={{ '--cover': journal.cover_color }}
            >
              {journal.cover_emoji} {journal.title}
            </Link>
          )}
        </div>

        <input
          className="editor-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Title"
          aria-label="Entry title"
          maxLength={200}
        />

        {!showTags && tags.length > 0 && (
          <div className="entry-meta editor-tags-inline">
            {tags.map((tag) => (
              <span key={tag} className="tag">
                #{tag}
              </span>
            ))}
          </div>
        )}

        <PhotoGallery paths={photos} onRemove={handleRemovePhoto} uploading={uploading} />

        {richSupported ? (
          <div className="editor-rich">
            <Suspense fallback={<div className="rich-content rich-loading" />}>
              <RichEditor initialHtml={initialHtml} onChange={handleRichChange} autoFocus={!title && !content} />
            </Suspense>
          </div>
        ) : (
          <textarea
            ref={textareaRef}
            className="editor-content"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Dear diary…"
            aria-label="Entry content"
            autoFocus={!title && !content}
          />
        )}

        {decorationsSupported && (
          <StickerLayer
            items={decorations}
            onChange={setDecorations}
            selectedId={selectedSticker}
            onSelect={setSelectedSticker}
            onExtent={setStickerExtent}
          />
        )}

        <div className="editor-footer">
          <span>
            {wordCount} {wordCount === 1 ? 'word' : 'words'}
            {wordGoal > 0 && <span className="goal-of"> / {wordGoal}</span>}
          </span>
          {wordGoal > 0 && (
            <span
              className={`goal-bar${goalProgress >= 1 ? ' is-done' : ''}`}
              role="progressbar"
              aria-label="Daily word goal"
              aria-valuemin={0}
              aria-valuemax={wordGoal}
              aria-valuenow={Math.min(wordCount, wordGoal)}
            >
              <span style={{ width: `${goalProgress * 100}%` }} />
            </span>
          )}
        </div>
      </div>

      {showStickers && (
        <Suspense fallback={null}>
          <StickerPicker onInsert={handleInsertSticker} onClose={closeStickers} isPhone={isPhone} />
        </Suspense>
      )}

      {confirmDelete && (
        <ConfirmDialog
          title="Delete entry?"
          message="This entry will be permanently deleted. This cannot be undone."
          confirmLabel="Delete entry"
          onConfirm={handleDelete}
          onClose={() => setConfirmDelete(false)}
        />
      )}
    </div>
  );
}
