-- ============================================================
-- SakuHarian / RutinKas — Full Relational Supabase Schema
-- Jalankan script ini di Supabase Dashboard > SQL Editor
-- Aman dijalankan ulang (idempotent).
-- ============================================================

-- Helper trigger updated_at
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. Profil Pengguna (Pengaturan, Gamifikasi, Auto-Detect, Introspeksi)
create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  version integer not null default 1,
  settings jsonb not null default '{}'::jsonb,
  gamification jsonb not null default '{}'::jsonb,
  auto_detect jsonb not null default '{}'::jsonb,
  introspection jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_user_profiles_updated_at on public.user_profiles;
create trigger trg_user_profiles_updated_at
  before update on public.user_profiles
  for each row execute function public.handle_updated_at();

-- 2. Dompet & Kantong
create table if not exists public.wallets (
  id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('bank', 'tunai', 'ewallet', 'tabungan')),
  workspace text not null check (workspace in ('pribadi', 'pekerjaan')),
  initial_balance bigint not null default 0,
  color text not null default '#059669',
  account_hint text,
  card_skin_id text,
  card_last4 text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

drop trigger if exists trg_wallets_updated_at on public.wallets;
create trigger trg_wallets_updated_at
  before update on public.wallets
  for each row execute function public.handle_updated_at();

-- 3. Kategori Transaksi
create table if not exists public.categories (
  id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  type text not null check (type in ('pemasukan', 'pengeluaran')),
  workspace text not null check (workspace in ('pribadi', 'pekerjaan')),
  color text not null default '#64748b',
  monthly_budget bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

drop trigger if exists trg_categories_updated_at on public.categories;
create trigger trg_categories_updated_at
  before update on public.categories
  for each row execute function public.handle_updated_at();

-- 4. Proyek Pekerjaan
create table if not exists public.projects (
  id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  client_name text not null default '',
  contract_value bigint not null default 0,
  budget_limit bigint not null default 0,
  status text not null default 'aktif' check (status in ('aktif', 'selesai')),
  color text not null default '#4f46e5',
  notes text not null default '',
  created_at text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

drop trigger if exists trg_projects_updated_at on public.projects;
create trigger trg_projects_updated_at
  before update on public.projects
  for each row execute function public.handle_updated_at();

-- 5. Invoice Proyek
create table if not exists public.invoices (
  id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  invoice_number text not null,
  project_id text not null,
  client_name text not null default '',
  amount bigint not null default 0,
  paid_amount bigint not null default 0,
  issue_date date not null,
  due_date date not null,
  status text not null check (status in ('draft', 'terkirim', 'dp_masuk', 'lunas', 'jatuh_tempo')),
  note text not null default '',
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists idx_invoices_user_project on public.invoices (user_id, project_id);

drop trigger if exists trg_invoices_updated_at on public.invoices;
create trigger trg_invoices_updated_at
  before update on public.invoices
  for each row execute function public.handle_updated_at();

-- 6. Transaksi
create table if not exists public.transactions (
  id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  amount bigint not null,
  type text not null check (type in ('pemasukan', 'pengeluaran', 'transfer')),
  transfer_subtype text,
  workspace text not null check (workspace in ('pribadi', 'pekerjaan')),
  wallet_id text not null,
  to_wallet_id text,
  category_id text,
  project_id text,
  invoice_id text,
  note text not null default '',
  is_recurring boolean not null default false,
  recurring_rule_id text,
  source text,
  notification_source text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists idx_transactions_user_date on public.transactions (user_id, date desc);
create index if not exists idx_transactions_user_wallet on public.transactions (user_id, wallet_id);
create index if not exists idx_transactions_user_project on public.transactions (user_id, project_id);

drop trigger if exists trg_transactions_updated_at on public.transactions;
create trigger trg_transactions_updated_at
  before update on public.transactions
  for each row execute function public.handle_updated_at();

-- 7. Jadwal Transaksi Berulang
create table if not exists public.recurring_rules (
  id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  amount bigint not null,
  type text not null check (type in ('pemasukan', 'pengeluaran')),
  workspace text not null check (workspace in ('pribadi', 'pekerjaan')),
  wallet_id text not null,
  category_id text not null,
  project_id text,
  frequency text not null check (frequency in ('mingguan', 'bulanan', 'tahunan')),
  next_date date not null,
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

drop trigger if exists trg_recurring_rules_updated_at on public.recurring_rules;
create trigger trg_recurring_rules_updated_at
  before update on public.recurring_rules
  for each row execute function public.handle_updated_at();

-- 8. Target Tabungan (Sinking Funds)
create table if not exists public.sinking_funds (
  id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  workspace text not null check (workspace in ('pribadi', 'pekerjaan')),
  target_amount bigint not null default 0,
  current_amount bigint not null default 0,
  target_date date not null,
  wallet_id text,
  color text not null default '#059669',
  category text not null default '',
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

drop trigger if exists trg_sinking_funds_updated_at on public.sinking_funds;
create trigger trg_sinking_funds_updated_at
  before update on public.sinking_funds
  for each row execute function public.handle_updated_at();

-- 9. Template Transaksi 1-Klik
create table if not exists public.transaction_templates (
  id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  label text not null,
  amount bigint not null default 0,
  type text not null check (type in ('pemasukan', 'pengeluaran')),
  workspace text not null check (workspace in ('pribadi', 'pekerjaan')),
  wallet_id text not null,
  category_id text not null,
  note text not null default '',
  color text not null default '#059669',
  icon_key text,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

drop trigger if exists trg_transaction_templates_updated_at on public.transaction_templates;
create trigger trg_transaction_templates_updated_at
  before update on public.transaction_templates
  for each row execute function public.handle_updated_at();

-- ============================================================
-- ROW LEVEL SECURITY (RLS) — Isolasi Penuh per Pengguna
-- ============================================================
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'user_profiles',
    'wallets',
    'categories',
    'projects',
    'invoices',
    'transactions',
    'recurring_rules',
    'sinking_funds',
    'transaction_templates'
  ]
  loop
    execute format('alter table public.%I enable row level security;', tbl);
    execute format('drop policy if exists "rls_select_%I" on public.%I;', tbl, tbl);
    execute format('drop policy if exists "rls_insert_%I" on public.%I;', tbl, tbl);
    execute format('drop policy if exists "rls_update_%I" on public.%I;', tbl, tbl);
    execute format('drop policy if exists "rls_delete_%I" on public.%I;', tbl, tbl);
    execute format('create policy "rls_select_%I" on public.%I for select using (auth.uid() = user_id);', tbl, tbl);
    execute format('create policy "rls_insert_%I" on public.%I for insert with check (auth.uid() = user_id);', tbl, tbl);
    execute format('create policy "rls_update_%I" on public.%I for update using (auth.uid() = user_id) with check (auth.uid() = user_id);', tbl, tbl);
    execute format('create policy "rls_delete_%I" on public.%I for delete using (auth.uid() = user_id);', tbl, tbl);
  end loop;
end $$;
