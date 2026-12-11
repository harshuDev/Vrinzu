/*
 * Where sticker images come from and how personal stickers are stored.
 *  - Built-in stickers ship with the app: public/stickers/builtin/<id>.webp
 *  - Personal stickers live in the private "stickers" storage bucket under
 *    <user id>/…, listed in the `stickers` table (both locked to the owner).
 *  - Favourites are saved on the account (user_metadata.sticker_favorites);
 *    recently used stickers are remembered on this device.
 */
import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

export const STICKER_BUCKET = 'stickers';
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // source photo picked by the user
export const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const SIGNED_URL_TTL = 60 * 60;
const RECENT_LIMIT = 16;
const FAVORITE_LIMIT = 200;

export const builtinSrc = (id) => `builtin/${id}`;
export const userSrc = (path) => `user/${path}`;
export const isUserSrc = (src) => src?.startsWith('user/');
const builtinUrl = (id) => `${process.env.PUBLIC_URL}/stickers/builtin/${id}.webp`;

/* ---------- Signed links for private stickers (batched + cached) ---------- */
const cache = new Map(); // path -> { promise, expires }
let queue = [];
let timer = null;

function flush() {
  const batch = queue;
  queue = [];
  timer = null;
  supabase.storage
    .from(STICKER_BUCKET)
    .createSignedUrls(
      batch.map((b) => b.path),
      SIGNED_URL_TTL,
    )
    .then(({ data, error }) => {
      if (error) throw error;
      const urls = Object.fromEntries((data ?? []).filter((d) => d.signedUrl).map((d) => [d.path, d.signedUrl]));
      batch.forEach((b) => b.resolve(urls[b.path] ?? null));
    })
    .catch(() => batch.forEach((b) => b.resolve(null)));
}

function signedUrl(path) {
  const hit = cache.get(path);
  if (hit && hit.expires > Date.now()) return hit.promise;
  const promise = new Promise((resolve) => {
    queue.push({ path, resolve });
    if (!timer) timer = setTimeout(flush, 25);
  });
  cache.set(path, { promise, expires: Date.now() + (SIGNED_URL_TTL - 120) * 1000 });
  promise.then((url) => !url && cache.delete(path)); // retry failures next time
  return promise;
}

/** Image URL for any sticker src. Resolves to null if the image is gone. */
export function resolveStickerUrl(src) {
  if (!src) return Promise.resolve(null);
  if (src.startsWith('builtin/')) return Promise.resolve(builtinUrl(src.slice(8)));
  if (isUserSrc(src)) return signedUrl(src.slice(5));
  return Promise.resolve(null);
}

/** React hook: the displayable URL for a sticker src (undefined while loading). */
export function useStickerUrl(src) {
  const immediate = src?.startsWith('builtin/') ? builtinUrl(src.slice(8)) : undefined;
  const [url, setUrl] = useState(immediate);
  useEffect(() => {
    if (immediate) {
      setUrl(immediate);
      return undefined;
    }
    let alive = true;
    setUrl(undefined);
    resolveStickerUrl(src).then((u) => alive && setUrl(u));
    return () => {
      alive = false;
    };
  }, [src, immediate]);
  return url;
}

/* ---------- Personal library ---------- */
export async function listMyStickers() {
  const { data, error } = await supabase.from('stickers').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

const randomName = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

/**
 * Uploads a finished sticker image with progress, then records it in the
 * library. Returns the new `stickers` row.
 */
export async function saveSticker(userId, blob, { name = '', source = 'created', width = 0, height = 0 }, onProgress) {
  const ext = blob.type === 'image/png' ? 'png' : 'webp';
  const path = `${userId}/${randomName()}.${ext}`;
  await uploadWithProgress(path, blob, onProgress);
  const { data, error } = await supabase
    .from('stickers')
    .insert({ user_id: userId, path, name: name.trim().slice(0, 60), source, width, height })
    .select()
    .single();
  if (error) {
    await supabase.storage
      .from(STICKER_BUCKET)
      .remove([path])
      .catch(() => {});
    throw error;
  }
  return data;
}

// supabase-js has no upload progress, so this talks to the Storage API directly.
async function uploadWithProgress(path, blob, onProgress) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Please sign in again to save stickers.');
  const url = `${process.env.REACT_APP_SUPABASE_URL}/storage/v1/object/${STICKER_BUCKET}/${path
    .split('/')
    .map(encodeURIComponent)
    .join('/')}`;
  await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('apikey', process.env.REACT_APP_SUPABASE_ANON_KEY);
    xhr.setRequestHeader('x-upsert', 'false');
    xhr.setRequestHeader('cache-control', 'max-age=3600');
    xhr.setRequestHeader('Content-Type', blob.type);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(1);
        resolve();
        return;
      }
      let message = `Upload failed (${xhr.status})`;
      try {
        message = JSON.parse(xhr.responseText).message || message;
      } catch {
        // keep the generic message
      }
      reject(new Error(message));
    };
    xhr.onerror = () => reject(new Error('Upload failed. Check your connection and try again.'));
    xhr.send(blob);
  });
}

export async function deleteSticker(sticker) {
  const { error } = await supabase.from('stickers').delete().eq('id', sticker.id);
  if (error) throw error;
  await supabase.storage
    .from(STICKER_BUCKET)
    .remove([sticker.path])
    .catch(() => {});
  cache.delete(sticker.path);
}

/* ---------- Favourites (on the account) and recents (this device) ---------- */
export const getFavorites = (user) => {
  const list = user?.user_metadata?.sticker_favorites;
  return Array.isArray(list) ? list : [];
};

export async function toggleFavorite(user, updateProfile, src) {
  const current = getFavorites(user);
  const next = current.includes(src) ? current.filter((s) => s !== src) : [src, ...current].slice(0, FAVORITE_LIMIT);
  await updateProfile({ data: { sticker_favorites: next } });
  return next;
}

const recentKey = (userId) => `vrinzu-sticker-recent:${userId}`;

export function getRecent(userId) {
  try {
    const list = JSON.parse(localStorage.getItem(recentKey(userId)) || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/** Remembers a used sticker: { src, alt, aspect }. */
export function pushRecent(userId, item) {
  const next = [item, ...getRecent(userId).filter((r) => r.src !== item.src)].slice(0, RECENT_LIMIT);
  try {
    localStorage.setItem(recentKey(userId), JSON.stringify(next));
  } catch {
    // Not remembered; nothing else depends on it.
  }
  return next;
}

export function forgetRecent(userId, src) {
  try {
    localStorage.setItem(recentKey(userId), JSON.stringify(getRecent(userId).filter((r) => r.src !== src)));
  } catch {
    // ignore
  }
}
