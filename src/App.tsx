import { MotionConfig } from 'framer-motion';
import { AuthGate } from './components/auth/AuthGate.tsx';
import { FinanceProvider, useFinance } from './context/FinanceContext.tsx';
import { AppShell } from './components/layout/AppShell.tsx';
import { AllocationModal } from './components/modals/AllocationModal.tsx';
import { TransactionModal } from './components/modals/TransactionModal.tsx';
import { SimulatedPushBanner } from './components/auto-detect/SimulatedPushBanner.tsx';
import { ToastContainer } from './components/ui/ToastContainer.tsx';
import { AutoDetectView } from './components/views/AutoDetectView.tsx';
import { BudgetsGoalsView } from './components/views/BudgetsGoalsView.tsx';
import { DashboardView } from './components/views/DashboardView.tsx';
import { IntrospectionView } from './components/views/IntrospectionView.tsx';
import { MissionsRewardsView } from './components/views/MissionsRewardsView.tsx';
import { ProjectsInvoicesView } from './components/views/ProjectsInvoicesView.tsx';
import { SettingsView } from './components/views/SettingsView.tsx';
import { TransactionsView } from './components/views/TransactionsView.tsx';
import { WalletsView } from './components/views/WalletsView.tsx';

function ActiveView() {
  const { activeTab } = useFinance();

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
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthGate>
        {({ user, initialState }) => (
          <FinanceProvider userId={user.id} initialState={initialState}>
            <AppShell>
              <ActiveView />
            </AppShell>
            <TransactionModal />
            <AllocationModal />
            <SimulatedPushBanner />
            <ToastContainer />
          </FinanceProvider>
        )}
      </AuthGate>
    </MotionConfig>
  );
}
