import type { BrandLogoPosition, BrandRadius, PublicPaymentLink } from '@resid/shared';
import { CheckoutView } from '@/components/checkout-view';
import { sanitizeHexColor, sanitizeLogoUrl, sanitizeSupportUrl } from '@/lib/brand-theme';
import { getCheckoutStrings, resolveLocale } from '@/lib/i18n';

export const dynamic = 'force-dynamic';

function readParam(val: string | string[] | undefined): string | undefined {
  return Array.isArray(val) ? val[0] : val;
}

export default async function CheckoutPreviewPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const locale = resolveLocale(sp.lang);
  const accent = sanitizeHexColor(readParam(sp.accent), '#047857');
  const bg = readParam(sp.bg) ? sanitizeHexColor(readParam(sp.bg), '') || null : null;
  const rawRadius = readParam(sp.radius);
  const radius: BrandRadius =
    rawRadius === 'sm' || rawRadius === 'md' || rawRadius === 'full' ? rawRadius : 'lg';
  const rawPos = readParam(sp.logo_position);
  const logoPos: BrandLogoPosition =
    rawPos === 'center' || rawPos === 'inline' ? rawPos : 'top';
  const fontScaleRaw = Number(readParam(sp.font_scale) ?? '1');
  const fontScale =
    Number.isFinite(fontScaleRaw) && fontScaleRaw >= 0.85 && fontScaleRaw <= 1.25
      ? fontScaleRaw
      : 1;
  const statusParam = readParam(sp.state) === 'paid' ? 'paid' : 'pending';
  const showPowered = readParam(sp.show_powered_by) !== 'false';
  const nowIso = new Date().toISOString();
  const expiresIso = new Date(Date.now() + 14 * 60_000).toISOString();

  const syntheticLink: PublicPaymentLink = {
    id: 'preview',
    status: statusParam,
    order_ref: 'PREVIEW-1042',
    base_amount_rial: 2_500_000,
    code: 410,
    total_amount_rial: 2_500_410,
    total_toman: 250_041,
    card_number: '6037997512341234',
    card_number_masked: '6037-99**-****-1234',
    is_card_masked: false,
    card_holder_name: 'فروشگاه نمونه — علی محمدی',
    bank_code: 'melli',
    bank_name_fa: 'بانک ملی ایران',
    bank_logo_key: 'melli',
    merchant_name: readParam(sp.merchant_name)?.trim() || 'فروشگاه نمونه شما',
    support_telegram: 'resid_support',
    support_phone: '02188000000',
    hide_powered_by: !showPowered,
    callback_url: 'https://shop.example.ir/callback',
    signed_callback_url: null,
    callback_button_text: readParam(sp.callback_button_text)?.trim() || null,
    brand: {
      accent,
      bg,
      radius,
      font_scale: fontScale,
      logo_url: sanitizeLogoUrl(readParam(sp.logo_url)),
      logo_position: logoPos,
      instructions_text: readParam(sp.instructions_text)?.trim() || null,
      success_text: readParam(sp.success_text)?.trim() || null,
      show_powered_by: showPowered,
      support_url: sanitizeSupportUrl(readParam(sp.support_url)),
    },
    expires_at: expiresIso,
    paid_at: statusParam === 'paid' ? nowIso : null,
    updated_at: nowIso,
    viewed_at: nowIso,
  };

  return (
    <>
      <p
        role="note"
        className="sticky top-0 z-50 bg-warning px-4 py-2 text-center text-xs font-bold text-slate-950"
      >
        {getCheckoutStrings(locale).previewNotice}
      </p>
      <CheckoutView
        initialLink={syntheticLink}
        initialSecondsLeft={840}
        locale={locale}
        previewMode
      />
    </>
  );
}
