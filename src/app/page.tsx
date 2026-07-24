'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useAppStore } from '@/stores/app-store';
import { useLocale } from '@/components/aegis/locale-provider';
import { useMotionPrefs } from '@/components/aegis/motion-provider';
import { LoginScreen } from '@/components/aegis/login-screen';
import { Sidebar, MobileNav } from '@/components/aegis/sidebar';
import { TopBar } from '@/components/aegis/top-bar';
import { OverviewView } from '@/components/aegis/overview-view';
import { LicensesView } from '@/components/aegis/licenses-view';
import { CustomersView } from '@/components/aegis/customers-view';
import { MachinesView } from '@/components/aegis/machines-view';
import { AuditView } from '@/components/aegis/audit-view';
import { WalletView } from '@/components/aegis/wallet-view';
import { SupportView } from '@/components/aegis/support-view';
import { SettingsView } from '@/components/aegis/settings-view';
import { CommandPalette } from '@/components/aegis/command-palette';
import { CustomerPortal } from '@/components/aegis/customer-portal';
import { ImpersonationBanner } from '@/components/aegis/impersonation-banner';
import { UsageDashboard } from '@/components/aegis/usage-dashboard';
import { EntitlementOverrideEditor } from '@/components/aegis/entitlement-editor';
import { LicenseLifecycleView } from '@/components/aegis/license-lifecycle';
import { SessionManager } from '@/components/aegis/session-manager';
import { DunningFlowView } from '@/components/aegis/dunning-flow';
import { RevenueIntelligenceView } from '@/components/aegis/revenue-intelligence-view';
import { CustomerIntelligenceView } from '@/components/aegis/customer-intelligence-view';
import { EnterpriseSettingsView } from '@/components/aegis/enterprise-settings-view';
import { ModuleManagerPanel } from '@/components/aegis/module-manager-panel';

export default function Home() {
  const { isAuthenticated, view, mode, portalCustomerId, exitPortal } = useAppStore();
  const { dir } = useLocale();
  const { reducedMotion } = useMotionPrefs();

  if (!isAuthenticated) {
    return <LoginScreen />;
  }

  // Portal mode — full-screen customer self-service surface.
  if (mode === 'portal' && portalCustomerId) {
    return (
      <div dir={dir}>
        <ImpersonationBanner />
        <div className="pt-12">
          <CustomerPortal customerId={portalCustomerId} />
        </div>
        {/* Floating exit button — return to admin dashboard */}
        <button
          onClick={exitPortal}
          className="fixed bottom-6 end-6 z-50 surface-pop px-4 py-2 rounded-full text-sm font-medium shadow-[var(--shadow-pop)] hover:scale-105 transition-transform"
        >
          ← Exit portal
        </button>
        <CommandPalette />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[var(--canvas)]" dir={dir}>
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar />
        <main id="main-content" className="flex-1 p-4 sm:p-6 pb-24 md:pb-6" role="main">
          <AnimatePresence mode="wait">
            <motion.div
              key={view}
              initial={reducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
            >
              {view === 'overview' && <OverviewView />}
              {view === 'revenue' && <RevenueIntelligenceView />}
              {view === 'intelligence' && <CustomerIntelligenceView />}
              {view === 'licenses' && <LicensesView />}
              {view === 'lifecycle' && <LicenseLifecycleView />}
              {view === 'customers' && <CustomersView />}
              {view === 'machines' && <MachinesView />}
              {view === 'audit' && <AuditView />}
              {view === 'wallet' && <WalletView />}
              {view === 'dunning' && <DunningFlowView />}
              {view === 'usage' && <UsageDashboard />}
              {view === 'entitlements' && <EntitlementOverrideEditor />}
              {view === 'sessions' && <SessionManager />}
              {view === 'support' && <SupportView />}
              {view === 'enterprise' && <EnterpriseSettingsView />}
              {view === 'modules' && <ModuleManagerPanel />}
              {view === 'settings' && <SettingsView />}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
      <MobileNav />
      {/* Global command palette — Cmd+K / Ctrl+K to open */}
      <CommandPalette />
    </div>
  );
}
