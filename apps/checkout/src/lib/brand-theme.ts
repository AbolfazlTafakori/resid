import type {
  BrandLogoPosition,
  BrandRadius,
  PublicBrand,
} from '@resid/shared';
import type * as React from 'react';

const BRAND_RADIUS_CSS_MAP: Record<BrandRadius, string> = {
  sm: '0.5rem',
  md: '0.75rem',
  lg: '1rem',
  full: '1.5rem',
};

function linearizeChannel(byteVal: number): number {
  const s = byteVal / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function computeContrastTextColor(hexColor: string): '#0f172a' | '#ffffff' {
  const clean = /^#([0-9a-fA-F]{6})$/.exec(hexColor.trim());
  if (!clean?.[1]) return '#ffffff';
  const r = linearizeChannel(Number.parseInt(clean[1].slice(0, 2), 16));
  const g = linearizeChannel(Number.parseInt(clean[1].slice(2, 4), 16));
  const b = linearizeChannel(Number.parseInt(clean[1].slice(4, 6), 16));
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.34 ? '#0f172a' : '#ffffff';
}

const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

export function sanitizeHexColor(raw: string | null | undefined, fallback: string): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  return HEX_COLOR_REGEX.test(trimmed) ? trimmed : fallback;
}

export function sanitizeLogoUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (
    trimmed.startsWith('/brand/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  ) {
    return trimmed;
  }
  return null;
}

export function sanitizeSupportUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed;
  }
  return null;
}

export function normalizeBrand(brand?: Partial<PublicBrand> | null): PublicBrand {
  const radius: BrandRadius =
    brand?.radius && brand.radius in BRAND_RADIUS_CSS_MAP ? brand.radius : 'lg';
  const logoPos: BrandLogoPosition =
    brand?.logo_position === 'center' || brand?.logo_position === 'inline'
      ? brand.logo_position
      : 'top';
  const fontScale =
    typeof brand?.font_scale === 'number' && Number.isFinite(brand.font_scale)
      ? Math.min(1.25, Math.max(0.85, brand.font_scale))
      : 1;

  return {
    accent: sanitizeHexColor(brand?.accent, '#047857'),
    bg: brand?.bg ? sanitizeHexColor(brand.bg, '') || null : null,
    radius,
    font_scale: fontScale,
    logo_url: sanitizeLogoUrl(brand?.logo_url),
    logo_position: logoPos,
    instructions_text: brand?.instructions_text?.trim() || null,
    success_text: brand?.success_text?.trim() || null,
    show_powered_by: brand?.show_powered_by ?? true,
    support_url: sanitizeSupportUrl(brand?.support_url),
  };
}

export function buildBrandCssVariables(brand: PublicBrand): React.CSSProperties {
  const accentFg = computeContrastTextColor(brand.accent);
  const bgFg = brand.bg ? computeContrastTextColor(brand.bg) : undefined;
  return {
    '--brand-accent': brand.accent,
    '--brand-accent-fg': accentFg,
    '--brand-bg': brand.bg ?? 'transparent',
    ...(bgFg ? { '--brand-bg-fg': bgFg } : {}),
    '--brand-radius': BRAND_RADIUS_CSS_MAP[brand.radius],
    '--brand-font-scale': String(brand.font_scale),
  } as React.CSSProperties;
}
