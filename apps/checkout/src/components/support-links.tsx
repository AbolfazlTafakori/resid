import { type PublicPaymentLink } from '@resid/shared';
import { Globe, type LucideIcon, Phone, Send } from 'lucide-react';
import { sanitizeSupportUrl } from '@/lib/brand-theme';
import { toAsciiDigits } from '@/lib/format';
import type { CheckoutStrings } from '@/lib/i18n';

function SupportLink({
  href,
  icon: Icon,
  external,
  children,
}: {
  href: string;
  icon: LucideIcon;
  external: boolean;
  children: React.ReactNode;
}) {
  return (
    <a
      href={href}
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-border/70 bg-card px-3 py-1 font-medium text-foreground shadow-sm transition hover:bg-muted"
    >
      <Icon
        className="h-3.5 w-3.5"
        style={{ color: 'var(--brand-accent, hsl(var(--primary)))' }}
        aria-hidden="true"
      />
      {children}
    </a>
  );
}

/** Merchants type these freely; anything but a plain username or number must not shape the link. */
function telegramUsername(raw: string | null): string | null {
  return /^(?:(?:https?:\/\/)?t\.me\/|@)?(\w{4,32})\/?$/.exec(raw?.trim() ?? '')?.[1] ?? null;
}

function dialablePhone(raw: string | null): string | null {
  const digits = toAsciiDigits(raw ?? '').replace(/[^\d+]/g, '');
  return /^\+?\d{3,15}$/.test(digits) ? digits : null;
}

export function SupportLinks({
  link,
  strings,
}: {
  link: PublicPaymentLink;
  strings: CheckoutStrings;
}) {
  const websiteUrl = sanitizeSupportUrl(link.brand.support_url);
  const telegram = telegramUsername(link.support_telegram);
  const phone = dialablePhone(link.support_phone);
  if (!telegram && !phone && !websiteUrl) return null;

  return (
    <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-xs text-muted-foreground">
      <span>{strings.supportPrefix}</span>
      {telegram && (
        <SupportLink
          href={`https://t.me/${telegram}`}
          icon={Send}
          external
        >
          <span>{strings.supportTelegram}</span>
        </SupportLink>
      )}
      {phone && (
        <SupportLink href={`tel:${phone}`} icon={Phone} external={false}>
          <span dir="ltr">{link.support_phone}</span>
        </SupportLink>
      )}
      {websiteUrl && (
        <SupportLink href={websiteUrl} icon={Globe} external>
          <span>{strings.supportWebsite}</span>
        </SupportLink>
      )}
    </div>
  );
}
