'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ViewKey =
  | 'overview'
  | 'revenue'
  | 'intelligence'
  | 'licenses'
  | 'lifecycle'
  | 'dunning'
  | 'customers'
  | 'machines'
  | 'audit'
  | 'wallet'
  | 'usage'
  | 'entitlements'
  | 'sessions'
  | 'support'
  | 'enterprise'
  | 'modules'
  | 'monitoring'
  | 'settings'
  | 'profile';

interface AppState {
  // Auth (mock — the real implementation lives in the NestJS API behind passkey/TOTP)
  isAuthenticated: boolean;
  authMethod: 'passkey' | 'totp' | 'password' | null;
  authUserId: string;
  signIn: (method: 'passkey' | 'totp' | 'password') => void;
  signOut: () => void;

  // App mode — 'admin' (default) or 'portal' (customer self-service view).
  // The portal is a separate Next.js app (apps/portal) in the target
  // architecture; in this single-app demo we toggle a mode flag to render
  // the CustomerPortal component full-screen.
  mode: 'admin' | 'portal';
  portalCustomerId: string | null;
  enterPortal: (customerId: string) => void;
  exitPortal: () => void;

  // Active view (single-page dashboard — state-driven navigation)
  view: ViewKey;
  setView: (v: ViewKey) => void;

  // Selected entities (drives detail drawers)
  selectedLicenseId: string | null;
  selectLicense: (id: string | null) => void;
  selectedCustomerId: string | null;
  selectCustomer: (id: string | null) => void;
  selectedMachineId: string | null;
  selectMachine: (id: string | null) => void;

  // Live mutating actions (so the UI feels alive — toggles lock state etc.)
  toggleMachineLock: (machineId: string) => void;

  // Widget grid layout (One UI Quick Panel — resizable, persisted per user)
  widgetLayout: Record<string, { w: number; h: number; visible: boolean }>;
  setWidgetSize: (key: string, w: number, h: number) => void;
  toggleWidgetVisibility: (key: string) => void;
  resetWidgetLayout: () => void;
}

const DEFAULT_WIDGET_LAYOUT: Record<string, { w: number; h: number; visible: boolean }> = {
  kpi: { w: 4, h: 1, visible: true },
  mrr: { w: 2, h: 1, visible: true },
  activations: { w: 2, h: 1, visible: true },
  geo: { w: 2, h: 1, visible: true },
  tamper: { w: 2, h: 1, visible: true },
  activity: { w: 2, h: 1, visible: true },
  alerts: { w: 2, h: 1, visible: true },
};

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      isAuthenticated: false,
      authMethod: null,
      authUserId: 'usr_owner_001',
      signIn: (method) => set({ isAuthenticated: true, authMethod: method }),
      signOut: () => set({ isAuthenticated: false, authMethod: null, view: 'overview', mode: 'admin' }),

      mode: 'admin',
      portalCustomerId: null,
      enterPortal: (customerId) => set({ mode: 'portal', portalCustomerId: customerId }),
      exitPortal: () => set({ mode: 'admin', portalCustomerId: null }),

      view: 'overview',
      setView: (v) => set({ view: v, selectedLicenseId: null, selectedCustomerId: null, selectedMachineId: null }),

      selectedLicenseId: null,
      selectLicense: (id) => set({ selectedLicenseId: id }),
      selectedCustomerId: null,
      selectCustomer: (id) => set({ selectedCustomerId: id }),
      selectedMachineId: null,
      selectMachine: (id) => set({ selectedMachineId: id }),

      toggleMachineLock: (machineId) =>
        set((state) => {
          // Purely visual state mutation — in production this fires a
          // POST /v1/admin/machines/{id}/commands to the NestJS API.
          void state;
          void machineId;
          return {};
        }),

      widgetLayout: DEFAULT_WIDGET_LAYOUT,
      setWidgetSize: (key, w, h) =>
        set((state) => ({
          widgetLayout: { ...state.widgetLayout, [key]: { ...state.widgetLayout[key], w, h, visible: true } },
        })),
      toggleWidgetVisibility: (key) =>
        set((state) => ({
          widgetLayout: {
            ...state.widgetLayout,
            [key]: { ...state.widgetLayout[key], visible: !state.widgetLayout[key]?.visible },
          },
        })),
      resetWidgetLayout: () => set({ widgetLayout: DEFAULT_WIDGET_LAYOUT }),
    }),
    {
      name: 'aegis.app-state',
      partialize: (state) => ({
        isAuthenticated: state.isAuthenticated,
        authMethod: state.authMethod,
        view: state.view,
        widgetLayout: state.widgetLayout,
      }),
    }
  )
);
