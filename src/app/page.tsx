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

export default function Home() {
  const { isAuthenticated, view } = useAppStore();
  const { dir } = useLocale();
  const { reducedMotion } = useMotionPrefs();

  if (!isAuthenticated) {
    return <LoginScreen />;
  }

  return (
    <div className="flex min-h-screen bg-[var(--canvas)]" dir={dir}>
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar />
        <main className="flex-1 p-4 sm:p-6 pb-24 md:pb-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={view}
              initial={reducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
            >
              {view === 'overview' && <OverviewView />}
              {view === 'licenses' && <LicensesView />}
              {view === 'customers' && <CustomersView />}
              {view === 'machines' && <MachinesView />}
              {view === 'audit' && <AuditView />}
              {view === 'wallet' && <WalletView />}
              {view === 'support' && <SupportView />}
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
