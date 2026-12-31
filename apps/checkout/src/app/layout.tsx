import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';

const vazirmatn = localFont({
  src: [
    { path: './fonts/vazirmatn-arabic-wght-normal.woff2', weight: '100 900', style: 'normal' },
    { path: './fonts/vazirmatn-latin-wght-normal.woff2', weight: '100 900', style: 'normal' },
  ],
  variable: '--font-vazirmatn',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'TazhadPAY | پرداخت امن',
  description: 'پرداخت امن و تأیید خودکار تراکنش در TazhadPAY',
  icons: {
    icon: '/brand/tazhadpay-favicon.png',
    apple: '/brand/tazhadpay-apple-touch-180.png',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f8fafc' },
    { media: '(prefers-color-scheme: dark)', color: '#0b1120' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl" className={vazirmatn.variable}>
      <body className="min-h-screen bg-background font-sans text-foreground selection:bg-primary/20">
        {children}
      </body>
    </html>
  );
}
