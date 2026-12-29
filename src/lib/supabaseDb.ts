import type {
  AutoDetectState,
  Category,
  FinanceState,
  GamificationState,
  IntrospectionState,
  Invoice,
  Project,
  RecurringRule,
  Settings,
  SinkingFund,
  Transaction,
  TransactionTemplate,
  Wallet,
} from '../types/finance.ts';
import { createSeedState } from '../data/seedData.ts';
import { getSupabaseClient } from './supabase.ts';

// ── Row Mappers (camelCase <-> snake_case) ────────────────────────────────

function walletToRow(userId: string, w: Wallet) {
  return {
    id: w.id,
    user_id: userId,
    name: w.name,
    kind: w.kind,
    workspace: w.workspace,
    initial_balance: Math.round(w.initialBalance),
    color: w.color,
    account_hint: w.accountHint ?? null,
    card_skin_id: w.cardSkinId ?? null,
    card_last4: w.cardLast4 ?? null,
  };
}

function rowToWallet(r: Record<string, unknown>): Wallet {
  return {
    id: String(r.id),
    name: String(r.name),
    kind: r.kind as Wallet['kind'],
    workspace: r.workspace as Wallet['workspace'],
    initialBalance: Number(r.initial_balance) || 0,
    color: String(r.color ?? '#059669'),
    accountHint: r.account_hint ? String(r.account_hint) : undefined,
    cardSkinId: r.card_skin_id ? String(r.card_skin_id) : undefined,
    cardLast4: r.card_last4 ? String(r.card_last4) : undefined,
  };
}

function categoryToRow(userId: string, c: Category) {
  return {
    id: c.id,
    user_id: userId,
    name: c.name,
    type: c.type,
    workspace: c.workspace,
    color: c.color,
    monthly_budget: c.monthlyBudget != null ? Math.round(c.monthlyBudget) : null,
  };
}

function rowToCategory(r: Record<string, unknown>): Category {
  return {
    id: String(r.id),
    name: String(r.name),
    type: r.type as Category['type'],
    workspace: r.workspace as Category['workspace'],
    color: String(r.color ?? '#64748b'),
    monthlyBudget: r.monthly_budget != null ? Number(r.monthly_budget) : undefined,
  };
}

function projectToRow(userId: string, p: Project) {
  return {
    id: p.id,
    user_id: userId,
    name: p.name,
    client_name: p.clientName,
    contract_value: Math.round(p.contractValue),
    budget_limit: Math.round(p.budgetLimit),
    status: p.status,
    color: p.color,
    notes: p.notes ?? '',
    created_at: p.createdAt,
  };
}

function rowToProject(r: Record<string, unknown>): Project {
  return {
    id: String(r.id),
    name: String(r.name),
    clientName: String(r.client_name ?? ''),
    contractValue: Number(r.contract_value) || 0,
    budgetLimit: Number(r.budget_limit) || 0,
    status: r.status as Project['status'],
    color: String(r.color ?? '#4f46e5'),
    notes: String(r.notes ?? ''),
    createdAt: String(r.created_at ?? ''),
  };
}

function invoiceToRow(userId: string, i: Invoice) {
  return {
    id: i.id,
    user_id: userId,
    invoice_number: i.invoiceNumber,
    project_id: i.projectId,
    client_name: i.clientName,
    amount: Math.round(i.amount),
    paid_amount: Math.round(i.paidAmount),
    issue_date: i.issueDate,
    due_date: i.dueDate,
    status: i.status,
    note: i.note ?? '',
  };
}

function rowToInvoice(r: Record<string, unknown>): Invoice {
  return {
    id: String(r.id),
    invoiceNumber: String(r.invoice_number),
    projectId: String(r.project_id),
    clientName: String(r.client_name ?? ''),
    amount: Number(r.amount) || 0,
    paidAmount: Number(r.paid_amount) || 0,
    issueDate: String(r.issue_date),
    dueDate: String(r.due_date),
    status: r.status as Invoice['status'],
    note: String(r.note ?? ''),
  };
}

function txToRow(userId: string, tx: Transaction) {
  return {
    id: tx.id,
    user_id: userId,
    date: tx.date,
    amount: Math.round(tx.amount),
    type: tx.type,
    transfer_subtype: tx.transferSubtype ?? null,
    workspace: tx.workspace,
    wallet_id: tx.walletId,
    to_wallet_id: tx.toWalletId ?? null,
    category_id: tx.categoryId ?? null,
    project_id: tx.projectId ?? null,
    invoice_id: tx.invoiceId ?? null,
    note: tx.note ?? '',
    is_recurring: Boolean(tx.isRecurring),
    recurring_rule_id: tx.recurringRuleId ?? null,
    source: tx.source ?? null,
    notification_source: tx.notificationSource ?? null,
    created_at: tx.createdAt,
  };
}

function rowToTx(r: Record<string, unknown>): Transaction {
  return {
    id: String(r.id),
    date: String(r.date),
    amount: Number(r.amount) || 0,
    type: r.type as Transaction['type'],
    transferSubtype: r.transfer_subtype ? (r.transfer_subtype as Transaction['transferSubtype']) : undefined,
    workspace: r.workspace as Transaction['workspace'],
    walletId: String(r.wallet_id),
    toWalletId: r.to_wallet_id ? String(r.to_wallet_id) : undefined,
    categoryId: r.category_id ? String(r.category_id) : undefined,
    projectId: r.project_id ? String(r.project_id) : undefined,
    invoiceId: r.invoice_id ? String(r.invoice_id) : undefined,
    note: String(r.note ?? ''),
    isRecurring: Boolean(r.is_recurring),
    recurringRuleId: r.recurring_rule_id ? String(r.recurring_rule_id) : undefined,
    source: r.source ? (r.source as Transaction['source']) : undefined,
    notificationSource: r.notification_source ? String(r.notification_source) : undefined,
    createdAt: String(r.created_at ?? new Date().toISOString()),
  };
}

function recurringToRow(userId: string, r: RecurringRule) {
  return {
    id: r.id,
    user_id: userId,
    title: r.title,
    amount: Math.round(r.amount),
    type: r.type,
    workspace: r.workspace,
    wallet_id: r.walletId,
    category_id: r.categoryId,
    project_id: r.projectId ?? null,
    frequency: r.frequency,
    next_date: r.nextDate,
    active: r.active,
  };
}

function rowToRecurring(r: Record<string, unknown>): RecurringRule {
  return {
    id: String(r.id),
    title: String(r.title),
    amount: Number(r.amount) || 0,
    type: r.type as RecurringRule['type'],
    workspace: r.workspace as RecurringRule['workspace'],
    walletId: String(r.wallet_id),
    categoryId: String(r.category_id),
    projectId: r.project_id ? String(r.project_id) : undefined,
    frequency: r.frequency as RecurringRule['frequency'],
    nextDate: String(r.next_date),
    active: Boolean(r.active),
  };
}

function fundToRow(userId: string, f: SinkingFund) {
  return {
    id: f.id,
    user_id: userId,
    name: f.name,
    workspace: f.workspace,
    target_amount: Math.round(f.targetAmount),
    current_amount: Math.round(f.currentAmount),
    target_date: f.targetDate,
    wallet_id: f.walletId ?? null,
    color: f.color,
    category: f.category ?? '',
  };
}

function rowToFund(r: Record<string, unknown>): SinkingFund {
  return {
    id: String(r.id),
    name: String(r.name),
    workspace: r.workspace as SinkingFund['workspace'],
    targetAmount: Number(r.target_amount) || 0,
    currentAmount: Number(r.current_amount) || 0,
    targetDate: String(r.target_date),
    walletId: r.wallet_id ? String(r.wallet_id) : undefined,
    color: String(r.color ?? '#059669'),
    category: String(r.category ?? ''),
  };
}

function templateToRow(userId: string, t: TransactionTemplate) {
  return {
    id: t.id,
    user_id: userId,
    label: t.label,
    amount: Math.round(t.amount),
    type: t.type,
    workspace: t.workspace,
    wallet_id: t.walletId,
    category_id: t.categoryId,
    note: t.note ?? '',
    color: t.color,
    icon_key: t.iconKey ?? null,
  };
}

function rowToTemplate(r: Record<string, unknown>): TransactionTemplate {
  return {
    id: String(r.id),
    label: String(r.label),
    amount: Number(r.amount) || 0,
    type: r.type as TransactionTemplate['type'],
    workspace: r.workspace as TransactionTemplate['workspace'],
    walletId: String(r.wallet_id),
    categoryId: String(r.category_id),
    note: String(r.note ?? ''),
    color: String(r.color ?? '#059669'),
    iconKey: r.icon_key ? (r.icon_key as TransactionTemplate['iconKey']) : undefined,
  };
}

// ── Diff Helper ───────────────────────────────────────────────────────────

function computeDiff<T extends { id: string }>(prev: T[], next: T[]) {
  const prevMap = new Map(prev.map((item) => [item.id, JSON.stringify(item)]));
  const nextIds = new Set(next.map((item) => item.id));

  const toUpsert: T[] = [];
  for (const item of next) {
    const prevJson = prevMap.get(item.id);
    if (prevJson === undefined || prevJson !== JSON.stringify(item)) {
      toUpsert.push(item);
    }
  }

  const toDeleteIds: string[] = [];
  for (const id of prevMap.keys()) {
    if (!nextIds.has(id)) {
      toDeleteIds.push(id);
    }
  }

  return { toUpsert, toDeleteIds };
}

async function syncTableDiff<T extends { id: string }>(
  userId: string,
  table: string,
  prev: T[],
  next: T[],
  mapper: (userId: string, item: T) => Record<string, unknown>,
) {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase belum dikonfigurasi.');

  const { toUpsert, toDeleteIds } = computeDiff(prev, next);

  if (toDeleteIds.length > 0) {
    const { error } = await client
      .from(table)
      .delete()
      .eq('user_id', userId)
      .in('id', toDeleteIds);
    if (error) throw new Error(`${table} delete: ${error.message}`);
  }

  if (toUpsert.length > 0) {
    const rows = toUpsert.map((item) => mapper(userId, item));
    const { error } = await client
      .from(table)
      .upsert(rows, { onConflict: 'user_id,id' });
    if (error) throw new Error(`${table} upsert: ${error.message}`);
  }
}

// ── Public Repository API ─────────────────────────────────────────────────

export async function fetchAllFinanceDataFromSupabase(
  userId: string,
): Promise<{ exists: boolean; state: FinanceState }> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase belum dikonfigurasi.');

  const seed = createSeedState();

  const [
    profileRes,
    walletsRes,
    categoriesRes,
    projectsRes,
    invoicesRes,
    txRes,
    recurringRes,
    fundsRes,
    templatesRes,
  ] = await Promise.all([
    client.from('user_profiles').select('*').eq('user_id', userId).maybeSingle(),
    client.from('wallets').select('*').eq('user_id', userId),
    client.from('categories').select('*').eq('user_id', userId),
    client.from('projects').select('*').eq('user_id', userId),
    client.from('invoices').select('*').eq('user_id', userId),
    client.from('transactions').select('*').eq('user_id', userId).order('date', { ascending: false }).order('created_at', { ascending: false }),
    client.from('recurring_rules').select('*').eq('user_id', userId),
    client.from('sinking_funds').select('*').eq('user_id', userId),
    client.from('transaction_templates').select('*').eq('user_id', userId),
  ]);

  const firstError =
    profileRes.error ||
    walletsRes.error ||
    categoriesRes.error ||
    projectsRes.error ||
    invoicesRes.error ||
    txRes.error ||
    recurringRes.error ||
    fundsRes.error ||
    templatesRes.error;

  if (firstError) {
    throw new Error(firstError.message);
  }

  const profileRow = profileRes.data as Record<string, unknown> | null;
  const hasAnyData =
    Boolean(profileRow) ||
    (walletsRes.data?.length ?? 0) > 0 ||
    (categoriesRes.data?.length ?? 0) > 0 ||
    (txRes.data?.length ?? 0) > 0;

  if (!hasAnyData) {
    return { exists: false, state: seed };
  }

  const settings = {
    ...seed.settings,
    ...((profileRow?.settings as Partial<Settings> | undefined) ?? {}),
  };
  const gamification = {
    ...seed.gamification,
    ...((profileRow?.gamification as Partial<GamificationState> | undefined) ?? {}),
  };
  const autoDetect = {
    ...seed.autoDetect,
    ...((profileRow?.auto_detect as Partial<AutoDetectState> | undefined) ?? {}),
  };
  const introspection = {
    ...seed.introspection,
    ...((profileRow?.introspection as Partial<IntrospectionState> | undefined) ?? {}),
  };

  return {
    exists: true,
    state: {
      version: Number(profileRow?.version) || 1,
      wallets: (walletsRes.data ?? []).map((r) => rowToWallet(r as Record<string, unknown>)),
      categories: (categoriesRes.data ?? []).map((r) => rowToCategory(r as Record<string, unknown>)),
      projects: (projectsRes.data ?? []).map((r) => rowToProject(r as Record<string, unknown>)),
      invoices: (invoicesRes.data ?? []).map((r) => rowToInvoice(r as Record<string, unknown>)),
      transactions: (txRes.data ?? []).map((r) => rowToTx(r as Record<string, unknown>)),
      recurringRules: (recurringRes.data ?? []).map((r) => rowToRecurring(r as Record<string, unknown>)),
      sinkingFunds: (fundsRes.data ?? []).map((r) => rowToFund(r as Record<string, unknown>)),
      templates: (templatesRes.data ?? []).map((r) => rowToTemplate(r as Record<string, unknown>)),
      gamification,
      autoDetect,
      introspection,
      settings,
    },
  };
}

export async function syncFinanceDiffToSupabase(
  userId: string,
  prev: FinanceState,
  next: FinanceState,
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase belum dikonfigurasi.');

  const tasks: Promise<unknown>[] = [
    syncTableDiff(userId, 'wallets', prev.wallets, next.wallets, walletToRow),
    syncTableDiff(userId, 'categories', prev.categories, next.categories, categoryToRow),
    syncTableDiff(userId, 'projects', prev.projects, next.projects, projectToRow),
    syncTableDiff(userId, 'invoices', prev.invoices, next.invoices, invoiceToRow),
    syncTableDiff(userId, 'transactions', prev.transactions, next.transactions, txToRow),
    syncTableDiff(userId, 'recurring_rules', prev.recurringRules, next.recurringRules, recurringToRow),
    syncTableDiff(userId, 'sinking_funds', prev.sinkingFunds, next.sinkingFunds, fundToRow),
    syncTableDiff(userId, 'transaction_templates', prev.templates, next.templates, templateToRow),
  ];

  const profileChanged =
    JSON.stringify(prev.settings) !== JSON.stringify(next.settings) ||
    JSON.stringify(prev.gamification) !== JSON.stringify(next.gamification) ||
    JSON.stringify(prev.autoDetect) !== JSON.stringify(next.autoDetect) ||
    JSON.stringify(prev.introspection) !== JSON.stringify(next.introspection);

  if (profileChanged) {
    tasks.push(
      (async () => {
        const { error } = await client.from('user_profiles').upsert(
          {
            user_id: userId,
            version: next.version ?? 1,
            settings: next.settings,
            gamification: next.gamification,
            auto_detect: next.autoDetect,
            introspection: next.introspection,
          },
          { onConflict: 'user_id' },
        );
        if (error) throw new Error(`user_profiles upsert: ${error.message}`);
      })(),
    );
  }

  await Promise.all(tasks);
}

export async function replaceAllUserDatabaseInSupabase(
  userId: string,
  state: FinanceState,
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase belum dikonfigurasi.');

  const tables = [
    'transactions',
    'invoices',
    'recurring_rules',
    'sinking_funds',
    'transaction_templates',
    'projects',
    'categories',
    'wallets',
  ];

  for (const tbl of tables) {
    const { error } = await client.from(tbl).delete().eq('user_id', userId);
    if (error) throw new Error(`${tbl} clear: ${error.message}`);
  }

  const upsertBatch = async <T>(
    table: string,
    items: T[],
    mapper: (uid: string, item: T) => Record<string, unknown>,
  ) => {
    if (items.length === 0) return;
    const rows = items.map((item) => mapper(userId, item));
    const { error } = await client.from(table).upsert(rows, { onConflict: 'user_id,id' });
    if (error) throw new Error(`${table} insert: ${error.message}`);
  };

  await Promise.all([
    upsertBatch('wallets', state.wallets, walletToRow),
    upsertBatch('categories', state.categories, categoryToRow),
    upsertBatch('projects', state.projects, projectToRow),
    upsertBatch('invoices', state.invoices, invoiceToRow),
    upsertBatch('transactions', state.transactions, txToRow),
    upsertBatch('recurring_rules', state.recurringRules, recurringToRow),
    upsertBatch('sinking_funds', state.sinkingFunds, fundToRow),
    upsertBatch('transaction_templates', state.templates, templateToRow),
    (async () => {
      const { error } = await client.from('user_profiles').upsert(
        {
          user_id: userId,
          version: state.version ?? 1,
          settings: state.settings,
          gamification: state.gamification,
          auto_detect: state.autoDetect,
          introspection: state.introspection,
        },
        { onConflict: 'user_id' },
      );
      if (error) throw new Error(`user_profiles upsert: ${error.message}`);
    })(),
  ]);
}

const REALTIME_TABLES = [
  'user_profiles',
  'wallets',
  'categories',
  'projects',
  'invoices',
  'transactions',
  'recurring_rules',
  'sinking_funds',
  'transaction_templates',
] as const;

export function subscribeFinanceRealtime(
  userId: string,
  onRemoteChange: (table: string) => void,
): () => void {
  const client = getSupabaseClient();
  if (!client || !userId) return () => {};

  const channelName = `sakuharian_sync_${userId}`;
  let channel = client.channel(channelName);

  for (const table of REALTIME_TABLES) {
    channel = channel.on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table,
        filter: `user_id=eq.${userId}`,
      },
      () => {
        onRemoteChange(table);
      },
    );
  }

  channel.subscribe((status) => {
    if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
      console.warn('[SupabaseRealtime] Channel unavailable:', status);
    }
  });

  return () => {
    void client.removeChannel(channel);
  };
}
