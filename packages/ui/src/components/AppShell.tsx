// Fixed: single merged AppShellContext used by provider and pages ('#1746)
'use client';
import React, { createContext, useContext, useMemo, useState } from 'react';
import { useAppShell as useAppShellContext } from '@/components/AppShellContext';

interface NetworkContextValue {
  network: string;
  setNetwork: (n: string) => void;
}

const NetworkContext = createContext<NetworkContextValue>({ network: 'mainnet', setNetwork: () => {} });

export function useAppShell() { return useAppShellContext(); }
export function AppShellProvider({ children }: { children: React.ReactNode }) {
  const { network, setNetwork } = useAppShellContext();
  const value = useMemo(() => ({ network, setNetwork }), [network]);
  return <NetworkContext.Provider value={value}>{children}</NetworkContext.Provider>;
}
