'use client';

import * as React from 'react';

interface MerchantScopeContextValue {
  merchantId: string;
  setMerchantId: (id: string) => void;
}

const MerchantScopeContext = React.createContext<MerchantScopeContextValue>({
  merchantId: '',
  setMerchantId: () => undefined,
});

const STORAGE_KEY = 'resid-active-merchant';

export function MerchantScopeProvider({ children }: { children: React.ReactNode }) {
  const [merchantId, setMerchantIdState] = React.useState('');

  React.useEffect(() => {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored) setMerchantIdState(stored);
  }, []);

  const setMerchantId = React.useCallback((id: string) => {
    setMerchantIdState(id);
    if (id) {
      window.localStorage.setItem(STORAGE_KEY, id);
    } else {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  }, []);

  const value = React.useMemo(
    () => ({ merchantId, setMerchantId }),
    [merchantId, setMerchantId],
  );

  return <MerchantScopeContext.Provider value={value}>{children}</MerchantScopeContext.Provider>;
}

export function useMerchantScope() {
  return React.useContext(MerchantScopeContext);
}
