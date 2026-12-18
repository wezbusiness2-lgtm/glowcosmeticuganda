import { useEffect, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { AdminConsoleView } from './components/AdminConsoleView';
import { AuthView } from './components/AuthView';
import { BottomNav, TopHeader } from './components/BottomNav';
import { GlowHomeView } from './components/GlowHomeView';
import { MyPlansView } from './components/MyPlansView';
import { ProfileView } from './components/ProfileView';
import { TeamView } from './components/TeamView';
import {
  ActivatePlanModal,
  DepositModal,
  NotificationsModal,
  PaymentHistoryModal,
  WithdrawModal,
} from './components/WalletModals';
import { glowApi } from './lib/api';
import type { GlowProductPlan, NavTab, UserDashboardState } from './types/glow';

export default function App() {
  const [isAdminRoute, setIsAdminRoute] = useState(
    () => typeof window !== 'undefined' && window.location.pathname.startsWith('/admin')
  );
  const [dashboard, setDashboard] = useState<UserDashboardState | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [activeTab, setActiveTab] = useState<NavTab>('home');

  const [showDeposit, setShowDeposit] = useState(false);
  const [showWithdraw, setShowWithdraw] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<GlowProductPlan | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const onPopState = () => {
      setIsAdminRoute(window.location.pathname.startsWith('/admin'));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateToInvestorApp = () => {
    if (window.location.pathname !== '/') {
      window.history.pushState(null, '', '/');
    }
    setIsAdminRoute(false);
  };

  useEffect(() => {
    if (isAdminRoute) {
      setCheckingSession(false);
      return;
    }
    let active = true;
    glowApi
      .getSession()
      .then((state) => {
        if (active) setDashboard(state);
      })
      .catch(() => {
        if (active) setDashboard(null);
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => {
      active = false;
    };
  }, [isAdminRoute]);

  const showSuccessToast = (message: string) => {
    setToast(message);
    setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 4500);
  };

  if (isAdminRoute) {
    return <AdminConsoleView onBackToApp={navigateToInvestorApp} />;
  }

  if (checkingSession) {
    return (
      <div className="min-h-screen glow-site-bg text-[#0F172A] flex items-center justify-center">
        <div className="text-center space-y-2">
          <p className="font-display text-lg tracking-[0.18em] text-[#0D3B73]">
            GLOW UGANDA
          </p>
          <p className="text-xs font-normal text-[#64748B]">Loading GLOW UGANDA workspace...</p>
        </div>
      </div>
    );
  }

  if (!dashboard) {
    return (
      <AuthView
        onAuthenticated={(state) => {
          setDashboard(state);
          setActiveTab('home');
        }}
      />
    );
  }

  return (
    <div className="min-h-screen glow-site-bg text-[#0F172A] pb-24 md:pb-12">
      <TopHeader
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenNotifications={() => setShowNotifications(true)}
        onOpenHistory={() => setShowHistory(true)}
        notificationsCount={dashboard.transactions.length}
      />

      {toast && (
        <div className="max-w-6xl mx-auto px-4 sm:px-8 pt-4">
          <div className="rounded-2xl bg-white border border-[#BFD7F2] px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm font-medium text-[#0F172A] shadow-xs">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
              <span>{toast}</span>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss message"
              className="w-8 h-8 flex items-center justify-center text-[#64748B] hover:text-[#0D3B73] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <main className="max-w-6xl mx-auto px-4 sm:px-8 py-5 sm:py-8">
        {activeTab === 'home' && (
          <GlowHomeView
            user={dashboard.user}
            transactions={dashboard.transactions}
            onOpenDeposit={() => setShowDeposit(true)}
            onOpenWithdraw={() => setShowWithdraw(true)}
            onOpenHistory={() => setShowHistory(true)}
            onGoToProducts={() => setActiveTab('plans')}
            onGoToTeam={() => setActiveTab('team')}
            onDashboardUpdated={(nextState, message) => {
              setDashboard(nextState);
              showSuccessToast(message);
            }}
          />
        )}

        {activeTab === 'plans' && (
          <MyPlansView onSelectPlan={(plan) => setSelectedPlan(plan)} />
        )}

        {activeTab === 'team' && (
          <TeamView
            user={dashboard.user}
            team={dashboard.team}
            teamInvestment={dashboard.teamInvestment}
            claimedMilestones={dashboard.claimedMilestones}
            onDashboardUpdated={(nextState, message) => {
              setDashboard(nextState);
              showSuccessToast(message);
            }}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            user={dashboard.user}
            activePlans={dashboard.activePlans}
            onExploreProducts={() => setActiveTab('plans')}
            onUpdated={(nextState, message) => {
              setDashboard(nextState);
              showSuccessToast(message);
            }}
            onLoggedOut={() => {
              setDashboard(null);
              setActiveTab('home');
            }}
          />
        )}
      </main>

      <BottomNav activeTab={activeTab} onSelectTab={setActiveTab} />

      {showDeposit && (
        <DepositModal
          user={dashboard.user}
          onClose={() => setShowDeposit(false)}
          onRequestCreated={(nextState) => {
            setDashboard(nextState);
            showSuccessToast('Deposit request submitted and awaiting verification.');
          }}
          onConfirmed={(nextState) => {
            setDashboard(nextState);
            showSuccessToast('Deposit approved and added to your wallet.');
          }}
          onStatusSync={setDashboard}
        />
      )}

      {showWithdraw && (
        <WithdrawModal
          user={dashboard.user}
          onClose={() => setShowWithdraw(false)}
          onGoToDeposit={() => {
            setShowWithdraw(false);
            setShowDeposit(true);
          }}
          onGoToPlans={() => {
            setShowWithdraw(false);
            setActiveTab('plans');
          }}
          onGoToMine={() => {
            setShowWithdraw(false);
            setActiveTab('profile');
          }}
          onRequestCreated={(nextState) => {
            setDashboard(nextState);
            showSuccessToast('Withdrawal request submitted and awaiting processing.');
          }}
          onSuccess={(nextState) => {
            setDashboard(nextState);
            showSuccessToast('Withdrawal payout completed.');
          }}
        />
      )}

      {showHistory && (
        <PaymentHistoryModal
          transactions={dashboard.transactions}
          onClose={() => setShowHistory(false)}
          onUpdated={(nextState, message) => {
            setDashboard(nextState);
            showSuccessToast(message);
          }}
        />
      )}

      {showNotifications && (
        <NotificationsModal
          transactions={dashboard.transactions}
          onClose={() => setShowNotifications(false)}
          onUpdated={(nextState, message) => {
            setDashboard(nextState);
            showSuccessToast(message);
          }}
        />
      )}

      {selectedPlan && (
        <ActivatePlanModal
          plan={selectedPlan}
          user={dashboard.user}
          onClose={() => setSelectedPlan(null)}
          onGoToDeposit={() => setShowDeposit(true)}
          onViewMyPlans={() => {
            setSelectedPlan(null);
            setActiveTab('profile');
          }}
          onSuccess={(nextState) => {
            setDashboard(nextState);
            showSuccessToast(`GLOW PRODUCT PURCHASED — ${selectedPlan.productName}`);
          }}
        />
      )}
    </div>
  );
}
