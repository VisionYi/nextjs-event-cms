'use client';

import { createContext, Suspense, useContext, useEffect, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import FullScreenLoading from './FullScreenLoading';

const DashboardReadyContext = createContext(false);
const SetDashboardReadyContext = createContext<Dispatch<SetStateAction<boolean>> | null>(null);

export function DashboardLoadingScope({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);

  return <SetDashboardReadyContext.Provider value={setReady}>
    <DashboardReadyContext.Provider value={ready}>{children}</DashboardReadyContext.Provider>
  </SetDashboardReadyContext.Provider>;
}

export function DashboardLoading({ label = '資料載入中…', inline = false }: { label?: string; inline?: boolean }) {
  const ready = useContext(DashboardReadyContext);

  if (!ready && !inline) return <FullScreenLoading label={label} />;

  return <div className="inline-loader" role="status" aria-label={label} aria-busy="true">
    <span aria-hidden="true" /><span aria-hidden="true" />
    <span aria-hidden="true" /><span aria-hidden="true" />
  </div>;
}

function DashboardReady() {
  const markReady = useContext(SetDashboardReadyContext);

  useEffect(() => { markReady?.(true); }, [markReady]);

  return null;
}

export function DashboardContent({ children, inline = false }: { children: ReactNode; inline?: boolean }) {
  return <Suspense fallback={<DashboardLoading inline={inline} />}>{children}<DashboardReady /></Suspense>;
}
