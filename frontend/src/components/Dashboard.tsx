import { usePrivy } from '@privy-io/react-auth';
import { useState } from 'react';
import { useWallet } from '../contexts/WalletContext';
import { BlendDataProvider } from '../contexts/BlendDataContext';
import { ErrorBoundary } from './ErrorBoundary';
import { WalletInfo } from './WalletInfo';
import { PoolInfo } from './PoolInfo';
import { PositionInfo } from './PositionInfo';
import { InvestForm } from './InvestForm';
import { WithdrawForm } from './WithdrawForm';
import { BorrowForm } from './BorrowForm';
import { RepayForm } from './RepayForm';
import { BridgeCard } from './BridgeCard';
import rivoolLogo from '../assets/rivool-header-logo.svg';

type Tab = 'deposit' | 'withdraw' | 'borrow' | 'repay';

const tabs: { id: Tab; label: string }[] = [
  { id: 'deposit', label: 'Deposit' },
  { id: 'withdraw', label: 'Withdraw' },
  { id: 'borrow', label: 'Borrow' },
  { id: 'repay', label: 'Repay' },
];

export function Dashboard() {
  const { logout, user } = usePrivy();
  const { stellarAddress } = useWallet();
  const email = user?.email?.address ?? user?.google?.email ?? user?.apple?.email;
  const [activeTab, setActiveTab] = useState<Tab>('deposit');

  return (
    <div className="min-h-screen bg-surface-alt">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-surface/80 backdrop-blur-xl border-b border-divider">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <img src={rivoolLogo} alt="Rivool" className="h-7 object-contain" />
          <div className="flex items-center gap-4">
            {email && <span className="text-sm text-muted">{email}</span>}
            <button
              onClick={() => logout()}
              className="text-sm text-muted hover:text-foreground transition-colors cursor-pointer"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      {/* Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {!stellarAddress && (
          <div className="flex flex-col items-center justify-center py-24 gap-3">
            <div className="w-6 h-6 border-2 border-brand border-t-transparent rounded-full animate-spin" />
            <p className="text-sm text-muted">Initializing wallet...</p>
          </div>
        )}
        {stellarAddress && (
          <ErrorBoundary>
          <BlendDataProvider>
          <div className="space-y-6">
            {/* Hero wallet card */}
            <div className="animate-fade-in">
              <WalletInfo />
            </div>

            {/* KPI cards */}
            <div className="animate-fade-in animate-fade-in-delay-1">
              <PositionInfo />
            </div>

            {/* Two-column layout: Pool + Form */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 animate-fade-in animate-fade-in-delay-2">
              {/* Left: Pool info */}
              <div className="order-2 lg:order-1">
                <PoolInfo />
              </div>

              {/* Right: Operations */}
              <div className="order-1 lg:order-2 space-y-4">
                {/* Tab navigation */}
                <div className="bg-surface rounded-xl border border-divider p-1 flex gap-1">
                  {tabs.map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id)}
                      className={`flex-1 px-3 py-2 rounded-lg text-sm font-semibold transition-all duration-200 cursor-pointer ${
                        activeTab === tab.id
                          ? 'bg-brand text-white shadow-sm'
                          : 'text-muted hover:text-foreground hover:bg-surface-muted'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Active form */}
                {activeTab === 'deposit' && <InvestForm />}
                {activeTab === 'withdraw' && <WithdrawForm />}
                {activeTab === 'borrow' && <BorrowForm />}
                {activeTab === 'repay' && <RepayForm />}
              </div>
            </div>

            {/* Bridge Card */}
            <div className="animate-fade-in animate-fade-in-delay-2">
              <BridgeCard />
            </div>
          </div>
          </BlendDataProvider>
          </ErrorBoundary>
        )}
      </div>
    </div>
  );
}
