-- ============================================================
-- SakuHarian / RutinKas — Script Reset / Hapus Data Supabase
-- Jalankan bagian yang Anda butuhkan di Supabase SQL Editor.
-- HATI-HATI: Operasi ini menghapus data secara permanen.
-- ============================================================

-- ------------------------------------------------------------
-- OPSI 1 (PALING AMAN): Hapus SEMUA DATA di dalam tabel
-- Struktur tabel, trigger, dan RLS tetap ada.
-- ------------------------------------------------------------
truncate table
  public.transactions,
  public.invoices,
  public.recurring_rules,
  public.sinking_funds,
  public.transaction_templates,
  public.projects,
  public.categories,
  public.wallets,
  public.user_profiles
restart identity cascade;

-- Jika tabel versi lama (hybrid) masih ada, hapus isinya juga:
do $$
begin
  if to_regclass('public.transactions_mirror') is not null then
    execute 'truncate table public.transactions_mirror restart identity cascade';
  end if;
  if to_regclass('public.sync_history') is not null then
    execute 'truncate table public.sync_history restart identity cascade';
  end if;
  if to_regclass('public.user_finance_states') is not null then
    execute 'truncate table public.user_finance_states restart identity cascade';
  end if;
end $$;

-- ------------------------------------------------------------
-- OPSI 2: Hapus data untuk 1 AKUN/EMAIL tertentu saja
-- (Uncomment dan ganti email di bawah jika hanya mau reset 1 user)
-- ------------------------------------------------------------
/*
do $$
declare
  target_uid uuid;
begin
  select id into target_uid
  from auth.users
  where email = 'email-anda@contoh.com';

  if target_uid is null then
    raise exception 'User tidak ditemukan.';
  end if;

  delete from public.transactions where user_id = target_uid;
  delete from public.invoices where user_id = target_uid;
  delete from public.recurring_rules where user_id = target_uid;
  delete from public.sinking_funds where user_id = target_uid;
  delete from public.transaction_templates where user_id = target_uid;
  delete from public.projects where user_id = target_uid;
  delete from public.categories where user_id = target_uid;
  delete from public.wallets where user_id = target_uid;
  delete from public.user_profiles where user_id = target_uid;
end $$;
*/

-- ------------------------------------------------------------
-- OPSI 3: DROP TOTAL (hapus semua tabel & data versi lama/baru)
-- Setelah menjalankan ini, jalankan kembali supabase/schema.sql
-- ------------------------------------------------------------
/*
drop table if exists public.transactions_mirror cascade;
drop table if exists public.sync_history cascade;
drop table if exists public.user_finance_states cascade;

drop table if exists public.transactions cascade;
drop table if exists public.invoices cascade;
drop table if exists public.recurring_rules cascade;
drop table if exists public.sinking_funds cascade;
drop table if exists public.transaction_templates cascade;
drop table if exists public.projects cascade;
drop table if exists public.categories cascade;
drop table if exists public.wallets cascade;
drop table if exists public.user_profiles cascade;
drop function if exists public.handle_updated_at() cascade;
*/
