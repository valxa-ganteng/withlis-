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
