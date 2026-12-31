import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { Providers } from '@/components/providers';
import './globals.css';

const vazirmatn = localFont({
  src: [
    {
      path: './fonts/vazirmatn-arabic-wght-normal.woff2',
      weight: '100 900',
      style: 'normal',
    },
    {
      path: './fonts/vazirmatn-latin-wght-normal.woff2',
      weight: '100 900',
      style: 'normal',
    },
  ],
  variable: '--font-vazirmatn',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'TazhadPAY | کنسول عملیات پلتفرم پرداخت',
  description: 'پنل عملیات داخلی پلتفرم پرداخت تژاد پی (TazhadPAY) برای مدیریت پذیرندگان، تراکنش‌ها و سلامت رله',
  icons: {
    icon: '/brand/tazhadpay-favicon.png',
    apple: '/brand/tazhadpay-emblem.png',
  },
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('resid-theme');var d=t==='dark'||((!t||t==='system')&&window.matchMedia('(prefers-color-scheme:dark)').matches);if(d)document.documentElement.classList.add('dark');}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl" className={vazirmatn.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-background font-sans text-foreground">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground"
        >
          پرش به محتوای اصلی
        </a>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
