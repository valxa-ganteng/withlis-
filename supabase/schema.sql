-- ============================================================
-- Withlis — shared online sync schema (Supabase / Postgres)
-- Jalankan sekali di Supabase → SQL Editor → Run
-- ============================================================

create table if not exists public.withlis_space (
  code        text primary key,
  data        jsonb not null,
  updated_at  timestamptz not null default now()
);

-- anon key boleh baca & tulis baris ini (link pairing = kunci akses)
alter table public.withlis_space enable row level security;

drop policy if exists "withlis_anon_read"  on public.withlis_space;
drop policy if exists "withlis_anon_write" on public.withlis_space;
drop policy if exists "withlis_anon_insert" on public.withlis_space;

create policy "withlis_anon_read"
  on public.withlis_space for select
  to anon using (true);

create policy "withlis_anon_insert"
  on public.withlis_space for insert
  to anon with check (true);

create policy "withlis_anon_write"
  on public.withlis_space for update
  to anon using (true) with check (true);

-- opsional: auto-update timestamp saat data berubah
create or replace function public.withlis_touch()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists withlis_touch on public.withlis_space;
create trigger withlis_touch
  before update on public.withlis_space
  for each row execute function public.withlis_touch();

-- ============================================================
-- Akses untuk publishable key (sb_publishable_...) →
-- Supabase memakai role `anon` juga, jadi policy di atas berlaku.
-- Pastikan role anon punya privilege tabel:
GRANT USAGE ON SCHEMA public TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.withlis_space TO anon;
-- ============================================================

-- ============================================================
-- WAITLIST (kode undangan) — v2.2
-- Disimpan di tabel yang sama dengan prefix kode `WL-XX-XXX`.
-- Kolom `data.kind` = 'waitlist' → menandai baris ini sebagai pendaftaran waitlist.
-- Baris waitlist TIDAK ikut ter-sync ke HP pasangan (hanya baris dengan
-- data.profile yang dipakai sebagai state wishlist).
-- ============================================================
-- Contoh baris:
--   code = 'WL-AB-123'
--   data = { kind: 'waitlist', name: 'Raka', email: 'raka@mail.com', at: '...' }
-- Query cek kode:
--   GET /rest/v1/withlis_space?code=eq.WL-AB-123&select=code,data
-- ============================================================

-- ============================================================
-- MEDIA & LOKASI (v2.3)
-- ----------------------------------------------------------------
-- Media (video bersih .mp4, thumbnail) disimpan permanen di bucket publik
-- `wishlist-media` supaya URL tidak pernah expired. Nama tempat & link
-- Google Maps disimpan DI DALAM jsonb `data.items[]` (kolom di bawah
-- hanya dokumentasi field yang dipakai frontend).
--
-- Field baru di dalam data.items[]:
--   videoUrl       text  URL .mp4 bersih (no watermark) di bucket Storage
--   poster/thumb   text  URL thumbnail
--   youtubeEmbed   text  iframe YouTube minimalis (modestbranding=1&rel=0)
--   youtubeId      text  id video YouTube
--   locationName   text  nama tempat hasil deteksi caption ("Kopi Kenangan, Jakarta")
--   mapsUrl        text  https://www.google.com/maps/search/?api=1&query=...
--
-- Catatan: jsonb tidak butuh ALTER TABLE, tapi bila ingin kolom terpisah:
--   alter table public.withlis_space add column if not exists location_name text;
--   alter table public.withlis_space add column if not exists maps_url text;
-- ============================================================

-- ============================================================
-- STORAGE BUCKET: wishlist-media (publik)
-- Jalankan sekali di Supabase → SQL Editor → Run
-- Bucket ini dipakai backend extractor (Edge Function / Vercel) untuk
-- menyimpan video bersih + thumbnail secara permanen.
-- ============================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'wishlist-media',
  'wishlist-media',
  true,
  20971520,                      -- 20 MB (cukup untuk video 15MB + thumbnail)
  array['video/mp4','image/jpeg','image/png','image/webp','image/gif']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Halaman publik (anon) boleh membaca file media
drop policy if exists "withlis_media_public_read" on storage.objects;
create policy "withlis_media_public_read"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'wishlist-media');

-- Penulisan hanya boleh lewat service_role (backend extractor).
-- JANGAN memberi policy insert ke anon: supaya bucket tidak jadi tempat
-- sampah dan kuota storage tidak habis.
-- (service_role otomatis bypass RLS)
-- ============================================================

