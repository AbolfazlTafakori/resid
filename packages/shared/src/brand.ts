import type { BrandRadius } from './constants.js';

export const BRAND_RADIUS_CSS_MAP: Record<BrandRadius, string> = {
  sm: '0.375rem',
  md: '0.625rem',
  lg: '1rem',
  full: '1.5rem',
};

function linearizeChannel(channel255: number): number {
  const srgb = channel255 / 255;
  return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

/**
 * Returns WCAG luminance [0..1] for a #RRGGBB hex color.
 */
export function computeHexLuminance(hexColor: string): number {
  const cleaned = hexColor.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return 0.25;
  }
  const r = linearizeChannel(Number.parseInt(cleaned.slice(0, 2), 16));
  const g = linearizeChannel(Number.parseInt(cleaned.slice(2, 4), 16));
  const b = linearizeChannel(Number.parseInt(cleaned.slice(4, 6), 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Picks high-contrast foreground (#ffffff vs #0f172a) for buttons/headers rendered over accent color.
 */
export function computeContrastTextColor(hexColor: string): '#ffffff' | '#0f172a' {
  return computeHexLuminance(hexColor) > 0.36 ? '#0f172a' : '#ffffff';
}
