'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { WifiOff } from 'lucide-react';
import dynamic from 'next/dynamic';
import * as React from 'react';
import { MerchantScopeProvider } from '@/components/merchant-scope';
import { ThemeProvider, useTheme } from '@/components/theme-provider';

const SonnerToaster = dynamic(
  () => import('sonner').then((m) => m.Toaster),
  { ssr: false },
);

function ThemedToaster() {
  const { resolvedTheme } = useTheme();
  return (
    <SonnerToaster
      dir="rtl"
      position="bottom-left"
      theme={resolvedTheme}
      richColors
      closeButton
      toastOptions={{
        className: 'font-sans',
      }}
    />
  );
}

function OfflineBanner() {
  const [offline, setOffline] = React.useState(false);

  React.useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  if (!offline) return null;
  return (
    <div
      role="status"
      aria-live="assertive"
      className="sticky top-0 z-50 flex items-center justify-center gap-2 bg-destructive px-4 py-2 text-xs font-medium text-destructive-foreground"
    >
      <WifiOff className="h-4 w-4 shrink-0" />
      <span>اتصال اینترنت قطع شده است؛ داده‌ها ممکن است به‌روز نباشند.</span>
    </div>
  );
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 10_000,
            retry: 1,
          },
        },
      }),
  );

  return (
    <ThemeProvider>
      <MerchantScopeProvider>
        <QueryClientProvider client={client}>
          <OfflineBanner />
          {children}
          <ThemedToaster />
        </QueryClientProvider>
      </MerchantScopeProvider>
    </ThemeProvider>
  );
}
