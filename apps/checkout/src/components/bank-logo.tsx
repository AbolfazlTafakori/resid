const BANK_VISUAL_BY_CODE: Record<string, { label: string; accentHex: string }> = {
  melli: { label: 'ملی', accentHex: '#b45309' },
  mellat: { label: 'ملت', accentHex: '#be123c' },
  tejarat: { label: 'تجارت', accentHex: '#1d4ed8' },
  saman: { label: 'سامان', accentHex: '#0284c7' },
  pasargad: { label: 'پاسار', accentHex: '#0f766e' },
  shahr: { label: 'شهر', accentHex: '#dc2626' },
  sepah: { label: 'سپه', accentHex: '#1e40af' },
  ayandeh: { label: 'آینده', accentHex: '#4338ca' },
  sina: { label: 'سینا', accentHex: '#0369a1' },
  resalat: { label: 'رسالت', accentHex: '#047857' },
  enbank: { label: 'نوین', accentHex: '#7c3aed' },
  karafarin: { label: 'کارآفرین', accentHex: '#0f766e' },
  kosar: { label: 'کوثر', accentHex: '#059669' },
  iranzamin: { label: 'ایران', accentHex: '#1d4ed8' },
  gardeshgari: { label: 'گردش', accentHex: '#c2410c' },
  melal: { label: 'ملل', accentHex: '#2563eb' },
  khavarmianeh: { label: 'خاور', accentHex: '#0d9488' },
  blubank: { label: 'بلو', accentHex: '#2563eb' },
  digipay: { label: 'دیجی', accentHex: '#1d4ed8' },
  saderat: { label: 'صادرات', accentHex: '#1d4ed8' },
  parsian: { label: 'پارسیان', accentHex: '#b45309' },
};

export function BankLogo({ bankCode, size = 32 }: { bankCode: string; size?: number }) {
  const visual = BANK_VISUAL_BY_CODE[bankCode];
  const accent = visual?.accentHex ?? '#047857';
  const label = visual?.label ?? 'بانک';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="40" height="40" rx="10" fill={accent} fillOpacity="0.12" />
      <rect
        x="1"
        y="1"
        width="38"
        height="38"
        rx="9"
        stroke={accent}
        strokeOpacity="0.35"
        strokeWidth="1.5"
      />
      <path d="M12 13L20 9L28 13" stroke={accent} strokeWidth="1.75" strokeLinecap="round" />
      <text
        x="20"
        y="26"
        textAnchor="middle"
        fill={accent}
        fontSize={label.length > 4 ? '8.5' : '10'}
        fontWeight="700"
      >
        {label}
      </text>
    </svg>
  );
}
