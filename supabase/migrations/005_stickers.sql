-- =====================================================================
-- Vrinzu: Sticker Studio
-- Run once in Supabase: Dashboard -> SQL Editor -> New query -> Run.
-- Safe to re-run. Adds a column, a table and a private storage bucket;
-- existing entries are untouched (they start with no decorations).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Stickers (and, later, other scrapbook elements) placed on an entry.
-- A JSON array of elements, e.g.
--   { "id": "…", "type": "sticker", "src": "builtin/heart-red",
--     "x": 120, "y": 340, "width": 140, "height": 140,
--     "rotation": -8, "zIndex": 3, "createdAt": "…" }
-- Positions and sizes are in page units (the page is 640 units wide), so
-- they scale with the page on phones and computers. "src" is either a
-- built-in sticker ("builtin/<id>") or the user's own image
-- ("user/<storage path in the stickers bucket>"). Never image data.
-- ---------------------------------------------------------------------
alter table public.entries add column if not exists decorations jsonb not null default '[]'::jsonb;

alter table public.entries drop constraint if exists entries_decorations_is_array;
alter table public.entries add constraint entries_decorations_is_array
  check (jsonb_typeof(decorations) = 'array');

-- ---------------------------------------------------------------------
-- Each user's own sticker library (stickers they created or uploaded).
-- ---------------------------------------------------------------------
create table if not exists public.stickers (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  path        text not null,
  name        text not null default '' check (char_length(name) <= 60),
  source      text not null default 'created' check (source in ('created', 'uploaded')),
  width       integer not null default 0 check (width >= 0),
  height      integer not null default 0 check (height >= 0),
  created_at  timestamptz not null default now(),
  unique (user_id, path)
);

create index if not exists stickers_user_created_idx on public.stickers (user_id, created_at desc);

alter table public.stickers enable row level security;

drop policy if exists "Users can view their own stickers"   on public.stickers;
drop policy if exists "Users can add their own stickers"    on public.stickers;
drop policy if exists "Users can update their own stickers" on public.stickers;
drop policy if exists "Users can delete their own stickers" on public.stickers;

create policy "Users can view their own stickers"
  on public.stickers for select to authenticated
  using ((select auth.uid()) = user_id);

-- The file must sit in the user's own folder of the bucket.
create policy "Users can add their own stickers"
  on public.stickers for insert to authenticated
  with check ((select auth.uid()) = user_id and split_part(path, '/', 1) = (select auth.uid())::text);

create policy "Users can update their own stickers"
  on public.stickers for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and split_part(path, '/', 1) = (select auth.uid())::text);

create policy "Users can delete their own stickers"
  on public.stickers for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------
-- Private storage for sticker images: <user id>/<file>.webp|png
-- Only the owner can read, add, change or remove files in their folder.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('stickers', 'stickers', false, 2097152, array['image/webp','image/png'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users can view their own sticker images"   on storage.objects;
drop policy if exists "Users can upload their own sticker images" on storage.objects;
drop policy if exists "Users can update their own sticker images" on storage.objects;
drop policy if exists "Users can delete their own sticker images" on storage.objects;

create policy "Users can view their own sticker images"
  on storage.objects for select to authenticated
  using (bucket_id = 'stickers' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Users can upload their own sticker images"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'stickers' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Users can update their own sticker images"
  on storage.objects for update to authenticated
  using (bucket_id = 'stickers' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'stickers' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Users can delete their own sticker images"
  on storage.objects for delete to authenticated
  using (bucket_id = 'stickers' and (storage.foldername(name))[1] = (select auth.uid())::text);
