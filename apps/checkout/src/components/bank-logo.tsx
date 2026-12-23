export interface BankCardTheme {
  from: string;
  via: string;
  to: string;
  accentHex: string;
}

const BANK_CARD_THEMES: Record<string, BankCardTheme> = {
  melli: { from: '#0D5E46', via: '#083E2F', to: '#041E17', accentHex: '#059669' },
  mellat: { from: '#9F1239', via: '#6B0D28', to: '#2D0612', accentHex: '#be123c' },
  tejarat: { from: '#1D4ED8', via: '#17368F', to: '#0B1A4A', accentHex: '#1d4ed8' },
  saman: { from: '#0284C7', via: '#065787', to: '#082A44', accentHex: '#0284c7' },
  pasargad: { from: '#334155', via: '#1E293B', to: '#0B111E', accentHex: '#0f766e' },
  shahr: { from: '#DC2626', via: '#8A171B', to: '#35090D', accentHex: '#dc2626' },
  sepah: { from: '#1E3A8A', via: '#17285E', to: '#0B1330', accentHex: '#1e40af' },
  ayandeh: { from: '#5B21B6', via: '#3C167A', to: '#1A093B', accentHex: '#4338ca' },
  sina: { from: '#0369A1', via: '#074970', to: '#06243A', accentHex: '#0369a1' },
  resalat: { from: '#047857', via: '#06523C', to: '#04291E', accentHex: '#047857' },
  enbank: { from: '#6D28D9', via: '#481A94', to: '#210A47', accentHex: '#7c3aed' },
  karafarin: { from: '#0F766E', via: '#0B4F4A', to: '#052725', accentHex: '#0f766e' },
  maskan: { from: '#EA580C', via: '#9A3412', to: '#431407', accentHex: '#ea580c' },
  kosar: { from: '#059669', via: '#066145', to: '#043023', accentHex: '#059669' },
  iranzamin: { from: '#1E40AF', via: '#162D7A', to: '#0A163D', accentHex: '#1d4ed8' },
  gardeshgari: { from: '#C2410C', via: '#802B0B', to: '#3B1305', accentHex: '#c2410c' },
  melal: { from: '#2563EB', via: '#1B439E', to: '#0C1F4F', accentHex: '#2563eb' },
  khavarmianeh: { from: '#0D9488', via: '#0A5E57', to: '#042E2B', accentHex: '#0d9488' },
  blubank: { from: '#2563EB', via: '#1D3FA3', to: '#0F1B4C', accentHex: '#2563eb' },
  digipay: { from: '#1D4ED8', via: '#1E3A8A', to: '#0F172A', accentHex: '#1d4ed8' },
  saderat: { from: '#1E40AF', via: '#152B73', to: '#081338', accentHex: '#1d4ed8' },
  parsian: { from: '#B45309', via: '#78350F', to: '#361605', accentHex: '#b45309' },
};

export function getBankCardTheme(bankCode: string, fallbackAccent = '#059669'): BankCardTheme {
  return (
    BANK_CARD_THEMES[bankCode] ?? {
      from: fallbackAccent,
      via: `color-mix(in srgb, ${fallbackAccent} 58%, #0f172a)`,
      to: '#090e1a',
      accentHex: fallbackAccent,
    }
  );
}

/** One-colour mark, printed straight on the card. */
export function BankMark({ bankCode, className }: { bankCode: string; className?: string }) {
  return (
    <svg
      viewBox="6 6 28 28"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {bankCode === 'blubank' ? (
        <>
          <path d="M13 13.5C16.5 10.5 23.5 10.5 27 13.5C29.5 15.8 29.5 20.5 25.5 22.8C27.8 24.4 27 28 23.2 29.2C19.2 30.4 14 29 12.5 26" />
          <circle cx="19.5" cy="20" r="3" fill="currentColor" stroke="none" />
        </>
      ) : bankCode === 'mellat' || bankCode === 'parsian' ? (
        <>
          <path d="M20 8L31 20L20 32L9 20L20 8Z" />
          <path d="M20 14.5L25 20L20 25.5L15 20L20 14.5Z" fill="currentColor" stroke="none" />
        </>
      ) : (
        <path d="M9.5 16L20 9.5L30.5 16M13.5 18.5V27M20 18.5V27M26.5 18.5V27M10 30.5H30" />
      )}
    </svg>
  );
}
