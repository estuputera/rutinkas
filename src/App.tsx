import { lazy, Suspense } from 'react';
import { MotionConfig } from 'framer-motion';
import { AuthGate } from './components/auth/AuthGate.tsx';
import { FinanceProvider, useFinance } from './context/FinanceContext.tsx';
import { ToastProvider } from './context/ToastContext.tsx';
import { AppShell } from './components/layout/AppShell.tsx';
import { AllocationModal } from './components/modals/AllocationModal.tsx';
import { TransactionModal } from './components/modals/TransactionModal.tsx';
import { SimulatedPushBanner } from './components/auto-detect/SimulatedPushBanner.tsx';
import { ErrorBoundary } from './components/ui/ErrorBoundary.tsx';
import { ToastContainer } from './components/ui/ToastContainer.tsx';
import { DashboardView } from './components/views/DashboardView.tsx';
import { TransactionsView } from './components/views/TransactionsView.tsx';
import type { NavTab } from './types/finance.ts';

const ProjectsInvoicesView = lazy(() =>
  import('./components/views/ProjectsInvoicesView.tsx').then((m) => ({
    default: m.ProjectsInvoicesView,
  })),
);
const BudgetsGoalsView = lazy(() =>
  import('./components/views/BudgetsGoalsView.tsx').then((m) => ({
    default: m.BudgetsGoalsView,
  })),
);
const WalletsView = lazy(() =>
  import('./components/views/WalletsView.tsx').then((m) => ({
    default: m.WalletsView,
  })),
);
const AutoDetectView = lazy(() =>
  import('./components/views/AutoDetectView.tsx').then((m) => ({
    default: m.AutoDetectView,
  })),
);
const IntrospectionView = lazy(() =>
  import('./components/views/IntrospectionView.tsx').then((m) => ({
    default: m.IntrospectionView,
  })),
);
const MissionsRewardsView = lazy(() =>
  import('./components/views/MissionsRewardsView.tsx').then((m) => ({
    default: m.MissionsRewardsView,
  })),
);
const SettingsView = lazy(() =>
  import('./components/views/SettingsView.tsx').then((m) => ({
    default: m.SettingsView,
  })),
);

const VIEW_LABELS: Record<NavTab, string> = {
  dashboard: 'Ringkasan',
  transaksi: 'Transaksi',
  proyek: 'Proyek & Invoice',
  deteksi: 'Deteksi Otomatis',
  introspeksi: 'Introspeksi',
  misi: 'Misi & Reward',
  anggaran: 'Anggaran & Target',
  dompet: 'Dompet & Kantong',
  pengaturan: 'Pengaturan',
};

function ViewSkeleton() {
  return (
    <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Memuat halaman">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="h-24 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70" />
        <div className="h-24 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70" />
        <div className="h-24 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70" />
      </div>
      <div className="h-56 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70" />
      <div className="h-40 rounded-2xl bg-slate-200/60 dark:bg-slate-800/60" />
    </div>
  );
}

function ActiveView() {
  const { activeTab, setActiveTab } = useFinance();

  const renderView = () => {
    switch (activeTab) {
      case 'transaksi':
        return <TransactionsView />;
      case 'proyek':
        return <ProjectsInvoicesView />;
      case 'anggaran':
        return <BudgetsGoalsView />;
      case 'misi':
        return <MissionsRewardsView />;
      case 'deteksi':
        return <AutoDetectView />;
      case 'introspeksi':
        return <IntrospectionView />;
      case 'dompet':
        return <WalletsView />;
      case 'pengaturan':
        return <SettingsView />;
      case 'dashboard':
      default:
        return <DashboardView />;
    }
  };

  return (
    <ErrorBoundary
      scope="view"
      viewLabel={VIEW_LABELS[activeTab]}
      resetKey={activeTab}
      onResetHome={() => setActiveTab('dashboard')}
    >
      <Suspense fallback={<ViewSkeleton />}>{renderView()}</Suspense>
    </ErrorBoundary>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary scope="root">
        <ToastProvider>
          <AuthGate>
            {({ user, initialState }) => (
              <FinanceProvider userId={user.id} initialState={initialState}>
                <AppShell>
                  <ActiveView />
                </AppShell>
                <TransactionModal />
                <AllocationModal />
                <SimulatedPushBanner />
              </FinanceProvider>
            )}
          </AuthGate>
          <ToastContainer />
        </ToastProvider>
      </ErrorBoundary>
    </MotionConfig>
  );
}
