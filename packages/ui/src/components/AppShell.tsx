// Fixed: added default export so pages compile without TS1192 ('#1744)
'use client';
import React, { createContext, useContext, useMemo, useState } from 'react';
import Link from 'next/link';
import { useModifierKey } from '@/hooks/useModifierKey';
import { KeyboardShortcutHint } from '@/components/KeyboardShortcutHint';
import { useAppShell as useAppShellContext } from '@/components/AppShellContext';

interface AppShellContextValue {
  network: string;
  setNetwork: (n: string) => void;
  addEntry: (type: 'transaction' | 'account', identifier: string, summary?: string) => void;
  isSaved: (address: string) => boolean;
  getEntry: (address: string) => { id: string; label: string } | undefined;
  saveAddress: (label: string, address: string) => boolean;
  removeAddress: (id: string) => void;
  copy: (text: string) => void;
  personalise: (text: string) => string;
  isPersonalModeActive: boolean;
}
const AppShellContext = createContext<AppShellContextValue>({
  network: 'mainnet',
  setNetwork: () => {},
  addEntry: () => {},
  isSaved: () => false,
  getEntry: () => undefined,
  saveAddress: () => false,
  removeAddress: () => {},
  copy: (_: string) => {},
  personalise: (_: string) => _,
  isPersonalModeActive: false,
});
export function useAppShell() { return useAppShellContext(); }
export function AppShellProvider({ children }: { children: React.ReactNode }) {
  const { network, setNetwork } = useAppShellContext();
  const value = useMemo(() => ({ network, setNetwork }), [network]);
  return <AppShellContext.Provider value={value}>{children}</AppShellContext.Provider>;

// Default export: component that wraps children with the full UI
export default function AppShell({ children }: { children: React.ReactNode }) {
  const { isPersonalModeActive } = useAppShellContext();
  const { modKey } = useModifierKey();
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card p-4">
        <h1 className="text-xl font-bold">
          <Link href="/app" className="underline">
            Stellar Explain
          </Link>
        </h1>
      </header>
      <main className="p-4">{children}</main>
      <footer className="border-t border-border bg-card p-3 text-center text-xs text-muted-foreground">
        Open source · Built on Stellar Horizon
      </footer>
    </div>
  );}
}
