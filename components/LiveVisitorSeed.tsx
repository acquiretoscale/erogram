'use client';

import { createContext, useContext } from 'react';

const LiveVisitorContext = createContext(0);

export function LiveVisitorProvider({
  count,
  children,
}: {
  count: number;
  children: React.ReactNode;
}) {
  return <LiveVisitorContext.Provider value={count}>{children}</LiveVisitorContext.Provider>;
}

export function useLiveVisitorSeed() {
  return useContext(LiveVisitorContext);
}
