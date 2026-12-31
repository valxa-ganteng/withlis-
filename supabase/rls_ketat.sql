-- ============================================================
-- Withlis — RLS ketat untuk public.withlis_space
-- Jalankan SEKALI di Supabase → SQL Editor → Run
--
-- Sebelum: role anon bisa SELECT semua baris (siapa pun yang punya
-- publishable key — key itu memang publik — bisa membaca 125+ ruang
-- pasangan lain lewat /rest/v1/withlis_space?select=*).
--
-- Sesudah: anon TIDAK BISA membaca dengan select=* / filter bebas sama
-- sekali. Hanya boleh:
--   * SELECT satu baris lewat RPC withlis_get(p_code)        (kode persis)
--   * Simpan (buat/update) lewat RPC withlis_save(p_code,p_data) (kode persis)
--   * Cek kode waitlist lewat RPC withlis_wl_check(p_code)   (hanya valid/name)
-- Tidak ada DELETE untuk anon.
--
-- Kode pairing = kunci akses (seperti link Google Docs "siapa pun yang
-- punya link"), jadi semua operasi wajib menyebut kode yang persis sama.
-- ============================================================

-- 1) Buang policy longgar lama
drop policy if exists "withlis_anon_read"   on public.withlis_space;
drop policy if exists "withlis_anon_write"  on public.withlis_space;
drop policy if exists "withlis_anon_insert" on public.withlis_space;

-- 2) Cabut semua akses tabel langsung dari anon/authenticated.
--    (authenticated: login Google belum dipakai untuk otorisasi baris;
--     kalau suatu saat mau, tambahkan policy scoped di bawah.)
revoke all on table public.withlis_space from anon, authenticated;
grant select, insert, update on table public.withlis_space to anon;

-- 3) RLS tetap aktif, tapi tidak ada policy untuk anon → akses langsung
--    tabel (select=*, filter bebas) otomatis ditolak. Semua lewat RPC.
alter table public.withlis_space enable row level security;

-- 4) Ambil satu ruang berdasarkan kode persis.
--    Hanya baris yang code-nya == profile.pairingCode (atau waitlist).
create or replace function public.withlis_get(p_code text)
returns table (code text, data jsonb, updated_at timestamptz)
language sql security definer set search_path = public as $$
  select s.code, s.data, s.updated_at
  from public.withlis_space s
  where s.code = p_code
    and length(p_code) between 3 and 64
    and (
      s.data->>'kind' = 'waitlist'
      or s.data->'profile'->>'pairingCode' = s.code
      or s.data->'profile' is null            -- baris sangat lama tanpa profil
    )
  limit 1;
$$;

-- 5) Cek kode waitlist tanpa membuka isi baris.
create or replace function public.withlis_wl_check(p_code text)
returns table (valid boolean, name text)
language sql security definer set search_path = public as $$
  select true, coalesce(s.data->>'name', '')
  from public.withlis_space s
  where s.code = p_code and s.data->>'kind' = 'waitlist'
  limit 1;
$$;

-- 6) Simpan (buat kalau belum ada, update kalau sudah ada).
--    Syarat: data objek, <= 64 KB, dan profile.pairingCode == p_code
--    (atau data.kind = 'waitlist'). Tidak bisa mengubah baris dengan kode
--    lain, dan tidak ada DELETE.
create or replace function public.withlis_save(p_code text, p_data jsonb)
returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if p_code is null or length(p_code) < 3 or length(p_code) > 64 then
    return false;
  end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' then
    return false;
  end if;
  if octet_length(p_data::text) > 65536 then
    return false;
  end if;
  if coalesce(p_data->'profile'->>'pairingCode', '') <> p_code
     and coalesce(p_data->>'kind', '') <> 'waitlist' then
    return false;
  end if;
  insert into public.withlis_space(code, data, updated_at)
  values (p_code, p_data, now())
  on conflict (code) do update
    set data = excluded.data, updated_at = now()
    where public.withlis_space.data->'profile'->>'pairingCode' = p_code
       or public.withlis_space.data->>'kind' = 'waitlist';
  if found then return true; end if;
  -- konflik dengan baris yang pairingCode-nya berbeda → tolak
  return false;
end $$;

-- 7) Hak eksekusi RPC hanya untuk anon (dan authenticated bila kelak dipakai)
revoke all on function public.withlis_get(text)        from public;
revoke all on function public.withlis_wl_check(text)   from public;
revoke all on function public.withlis_save(text, jsonb)   from public;
grant execute on function public.withlis_get(text)        to anon;
grant execute on function public.withlis_wl_check(text)   to anon;
grant execute on function public.withlis_save(text, jsonb)   to anon;

-- 8) Trigger updated_at (sudah ada dari schema.sql) tetap jalan.
--     Cek hasil (jalankan di SQL Editor):
--   select policyname from pg_policies where tablename = 'withlis_space';  -- harus kosong
--   select * from withlis_get('KITA-JQI');                                  -- satu baris
--   -- dari HP/browser, lewat curl: select=* akan mengembalikan [] (bukan data)
