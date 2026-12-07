import { describe, expect, it } from 'vitest';
import {
  formatJalaliShortDate,
  gregorianToJalali,
  jalaliStringToUtcRange,
  jalaliToGregorian,
} from '../src/lib/format';

describe('D3: Jalali Leap Year & Asia/Tehran +03:30 UTC Boundaries', () => {
  it('validates Jalali leap year 1403/12/30 (Esfand 30) and converts exactly to Asia/Tehran UTC bounds', () => {
    // 1403 is a Jalali leap year (30 Esfand 1403 == 2025-03-20 Asia/Tehran)
    expect(jalaliToGregorian(1403, 12, 30)).toEqual([2025, 3, 20]);
    expect(gregorianToJalali(2025, 3, 20)).toEqual([1403, 12, 30]);

    const startUtc = jalaliStringToUtcRange('1403/12/30', 'start');
    const endUtc = jalaliStringToUtcRange('1403-12-30', 'end');
    // 2025-03-20 00:00:00.000+03:30 == 2025-03-19 20:30:00.000Z
    expect(startUtc).toBe('2025-03-19T20:30:00.000Z');
    // 2025-03-20 23:59:59.999+03:30 == 2025-03-20 20:29:59.999Z
    expect(endUtc).toBe('2025-03-20T20:29:59.999Z');

    // Persian digit inputs normalize identically
    expect(jalaliStringToUtcRange('۱۴۰۳/۱۲/۳۰', 'start')).toBe(startUtc);
    expect(jalaliStringToUtcRange('۱۴۰۳/۱۲/۳۰', 'end')).toBe(endUtc);
  });

  it('rejects non-leap Esfand 30 (1402/12/30) and invalid month 7 day 31 dates', () => {
    expect(jalaliStringToUtcRange('1402/12/30', 'start')).toBeUndefined();
    expect(jalaliStringToUtcRange('1403/07/31', 'end')).toBeUndefined();
    expect(jalaliStringToUtcRange('1403/13/01', 'start')).toBeUndefined();
    expect(jalaliStringToUtcRange('invalid', 'start')).toBeUndefined();
  });

  it('preserves Asia/Tehran 03:30 date rollover around UTC midnight when formatting', () => {
    // 2025-03-19T20:30:00Z is 1403/12/30 00:00:00 Tehran time, whereas 20:29:59Z is 1403/12/29
    const beforeTehranMidnight = new Date('2025-03-19T20:29:59Z');
    const atTehranMidnight = new Date('2025-03-19T20:30:00Z');
    expect(formatJalaliShortDate(beforeTehranMidnight)).toContain('۲۹');
    expect(formatJalaliShortDate(atTehranMidnight)).toContain('۳۰');
  });
});
