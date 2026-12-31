-- ============================================================
-- SakuHarian — Full Relational Supabase Schema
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

-- ============================================================
-- FOREIGN KEY CONSTRAINTS (Idempotent, composite user_id + id)
-- ============================================================
do $$
begin
  -- invoices.project_id -> projects (CASCADE saat proyek dihapus)
  if not exists (
    select 1 from pg_constraint where conname = 'fk_invoices_project'
  ) then
    alter table public.invoices
      add constraint fk_invoices_project
      foreign key (user_id, project_id)
      references public.projects (user_id, id)
      on delete cascade
      not valid;
  end if;

  -- transactions.wallet_id -> wallets (RESTRICT agar saldo tidak yatim)
  if not exists (
    select 1 from pg_constraint where conname = 'fk_transactions_wallet'
  ) then
    alter table public.transactions
      add constraint fk_transactions_wallet
      foreign key (user_id, wallet_id)
      references public.wallets (user_id, id)
      on delete cascade
      not valid;
  end if;

  -- transactions.to_wallet_id -> wallets (SET NULL)
  if not exists (
    select 1 from pg_constraint where conname = 'fk_transactions_to_wallet'
  ) then
    alter table public.transactions
      add constraint fk_transactions_to_wallet
      foreign key (user_id, to_wallet_id)
      references public.wallets (user_id, id)
      on delete set null (to_wallet_id)
      not valid;
  end if;

  -- transactions.category_id -> categories (SET NULL)
  if not exists (
    select 1 from pg_constraint where conname = 'fk_transactions_category'
  ) then
    alter table public.transactions
      add constraint fk_transactions_category
      foreign key (user_id, category_id)
      references public.categories (user_id, id)
      on delete set null (category_id)
      not valid;
  end if;

  -- transactions.project_id -> projects (SET NULL)
  if not exists (
    select 1 from pg_constraint where conname = 'fk_transactions_project'
  ) then
    alter table public.transactions
      add constraint fk_transactions_project
      foreign key (user_id, project_id)
      references public.projects (user_id, id)
      on delete set null (project_id)
      not valid;
  end if;

  -- transactions.invoice_id -> invoices (SET NULL)
  if not exists (
    select 1 from pg_constraint where conname = 'fk_transactions_invoice'
  ) then
    alter table public.transactions
      add constraint fk_transactions_invoice
      foreign key (user_id, invoice_id)
      references public.invoices (user_id, id)
      on delete set null (invoice_id)
      not valid;
  end if;

  -- recurring_rules.project_id -> projects (SET NULL)
  if not exists (
    select 1 from pg_constraint where conname = 'fk_recurring_project'
  ) then
    alter table public.recurring_rules
      add constraint fk_recurring_project
      foreign key (user_id, project_id)
      references public.projects (user_id, id)
      on delete set null (project_id)
      not valid;
  end if;

  -- sinking_funds.wallet_id -> wallets (SET NULL)
  if not exists (
    select 1 from pg_constraint where conname = 'fk_sinking_funds_wallet'
  ) then
    alter table public.sinking_funds
      add constraint fk_sinking_funds_wallet
      foreign key (user_id, wallet_id)
      references public.wallets (user_id, id)
      on delete set null (wallet_id)
      not valid;
  end if;
end $$;

-- ============================================================
-- SUPABASE REALTIME PUBLICATION (9 Tabel)
-- ============================================================
do $$
declare
  tbl text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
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
      if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = tbl
      ) then
        execute format('alter publication supabase_realtime add table public.%I;', tbl);
      end if;
    end loop;
  end if;
end $$;

-- ============================================================
-- ATOMIC RPC: Ganti seluruh state user dalam 1 transaksi DB
-- (Mencegah partial failure saat reset / import backup JSON)
-- ============================================================
create or replace function public.replace_user_finance_state(payload jsonb)
returns jsonb
language plpgsql
security invoker
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Autentikasi diperlukan.';
  end if;

  delete from public.transactions where user_id = uid;
  delete from public.invoices where user_id = uid;
  delete from public.recurring_rules where user_id = uid;
  delete from public.sinking_funds where user_id = uid;
  delete from public.transaction_templates where user_id = uid;
  delete from public.projects where user_id = uid;
  delete from public.categories where user_id = uid;
  delete from public.wallets where user_id = uid;

  insert into public.wallets (id, user_id, name, kind, workspace, initial_balance, color, account_hint, card_skin_id, card_last4)
  select
    w->>'id', uid, w->>'name', w->>'kind', w->>'workspace',
    coalesce((w->>'initialBalance')::bigint, 0),
    coalesce(w->>'color', '#059669'),
    w->>'accountHint', w->>'cardSkinId', w->>'cardLast4'
  from jsonb_array_elements(coalesce(payload->'wallets', '[]'::jsonb)) w;

  insert into public.categories (id, user_id, name, type, workspace, color, monthly_budget)
  select
    c->>'id', uid, c->>'name', c->>'type', c->>'workspace',
    coalesce(c->>'color', '#64748b'),
    (c->>'monthlyBudget')::bigint
  from jsonb_array_elements(coalesce(payload->'categories', '[]'::jsonb)) c;

  insert into public.projects (id, user_id, name, client_name, contract_value, budget_limit, status, color, notes, created_at)
  select
    p->>'id', uid, p->>'name', coalesce(p->>'clientName', ''),
    coalesce((p->>'contractValue')::bigint, 0),
    coalesce((p->>'budgetLimit')::bigint, 0),
    coalesce(p->>'status', 'aktif'),
    coalesce(p->>'color', '#4f46e5'),
    coalesce(p->>'notes', ''),
    coalesce(p->>'createdAt', current_date::text)
  from jsonb_array_elements(coalesce(payload->'projects', '[]'::jsonb)) p;

  insert into public.invoices (id, user_id, invoice_number, project_id, client_name, amount, paid_amount, issue_date, due_date, status, note)
  select
    i->>'id', uid, i->>'invoiceNumber', i->>'projectId', coalesce(i->>'clientName', ''),
    coalesce((i->>'amount')::bigint, 0),
    coalesce((i->>'paidAmount')::bigint, 0),
    (i->>'issueDate')::date, (i->>'dueDate')::date,
    coalesce(i->>'status', 'draft'),
    coalesce(i->>'note', '')
  from jsonb_array_elements(coalesce(payload->'invoices', '[]'::jsonb)) i;

  insert into public.transactions (id, user_id, date, amount, type, transfer_subtype, workspace, wallet_id, to_wallet_id, category_id, project_id, invoice_id, note, is_recurring, recurring_rule_id, source, notification_source, created_at)
  select
    t->>'id', uid, (t->>'date')::date, coalesce((t->>'amount')::bigint, 0),
    t->>'type', t->>'transferSubtype', t->>'workspace', t->>'walletId',
    t->>'toWalletId', t->>'categoryId', t->>'projectId', t->>'invoiceId',
    coalesce(t->>'note', ''),
    coalesce((t->>'isRecurring')::boolean, false),
    t->>'recurringRuleId', t->>'source', t->>'notificationSource',
    coalesce((t->>'createdAt')::timestamptz, now())
  from jsonb_array_elements(coalesce(payload->'transactions', '[]'::jsonb)) t;

  insert into public.recurring_rules (id, user_id, title, amount, type, workspace, wallet_id, category_id, project_id, frequency, next_date, active)
  select
    r->>'id', uid, r->>'title', coalesce((r->>'amount')::bigint, 0),
    r->>'type', r->>'workspace', r->>'walletId', r->>'categoryId', r->>'projectId',
    r->>'frequency', (r->>'nextDate')::date,
    coalesce((r->>'active')::boolean, true)
  from jsonb_array_elements(coalesce(payload->'recurringRules', '[]'::jsonb)) r;

  insert into public.sinking_funds (id, user_id, name, workspace, target_amount, current_amount, target_date, wallet_id, color, category)
  select
    f->>'id', uid, f->>'name', f->>'workspace',
    coalesce((f->>'targetAmount')::bigint, 0),
    coalesce((f->>'currentAmount')::bigint, 0),
    (f->>'targetDate')::date, f->>'walletId',
    coalesce(f->>'color', '#059669'),
    coalesce(f->>'category', '')
  from jsonb_array_elements(coalesce(payload->'sinkingFunds', '[]'::jsonb)) f;

  insert into public.transaction_templates (id, user_id, label, amount, type, workspace, wallet_id, category_id, note, color, icon_key)
  select
    tp->>'id', uid, tp->>'label', coalesce((tp->>'amount')::bigint, 0),
    tp->>'type', tp->>'workspace', tp->>'walletId', tp->>'categoryId',
    coalesce(tp->>'note', ''),
    coalesce(tp->>'color', '#059669'),
    tp->>'iconKey'
  from jsonb_array_elements(coalesce(payload->'templates', '[]'::jsonb)) tp;

  insert into public.user_profiles (user_id, version, settings, gamification, auto_detect, introspection)
  values (
    uid,
    coalesce((payload->>'version')::integer, 1),
    coalesce(payload->'settings', '{}'::jsonb),
    coalesce(payload->'gamification', '{}'::jsonb),
    coalesce(payload->'autoDetect', '{}'::jsonb),
    coalesce(payload->'introspection', '{}'::jsonb)
  )
  on conflict (user_id) do update set
    version = excluded.version,
    settings = excluded.settings,
    gamification = excluded.gamification,
    auto_detect = excluded.auto_detect,
    introspection = excluded.introspection;

  return jsonb_build_object('ok', true);
end;
$$;
