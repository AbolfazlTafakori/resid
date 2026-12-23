import { toPersianDigits } from './format';

export interface SalesChange {
  direction: 'up' | 'down' | 'same';
  text: string;
}

/** Compares a period with the one before it; there is nothing to say without earlier sales. */
export function describeChangeFa(current: number, previous: number): SalesChange | null {
  if (previous <= 0) return null;
  const percent = Math.round((Math.abs(current - previous) / previous) * 100);
  if (percent === 0) return { direction: 'same', text: 'برابر با دوره قبل' };
  return current > previous
    ? { direction: 'up', text: `${toPersianDigits(percent)}٪ بیشتر از دوره قبل` }
    : { direction: 'down', text: `${toPersianDigits(percent)}٪ کمتر از دوره قبل` };
}
