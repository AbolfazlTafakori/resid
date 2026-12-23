export const TEHRAN_DAY_MS = 86_400_000;

const tehranDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran' });

export function tehranDayKey(date: Date): string {
  return tehranDay.format(date);
}

/** Iran has had no daylight saving since 2022, so its offset is constant. */
function tehranMidnight(date: Date): Date {
  return new Date(`${tehranDayKey(date)}T00:00:00+03:30`);
}

export interface ReportPeriod {
  from: Date;
  to: Date;
  /** The same stretch of time one period earlier, to compare with. */
  previousFrom: Date;
  previousTo: Date;
  /** Every Tehran day of the period, oldest first, as YYYY-MM-DD. */
  days: string[];
}

export function resolveReportPeriod(
  query: { days?: number; from?: string; to?: string },
  now = new Date(),
): ReportPeriod {
  const to = query.to ? new Date(Math.min(Date.parse(query.to), now.getTime())) : now;
  const from = query.from
    ? new Date(query.from)
    : new Date(tehranMidnight(to).getTime() - ((query.days ?? 30) - 1) * TEHRAN_DAY_MS);

  const days: string[] = [];
  for (let at = tehranMidnight(from).getTime(); at <= to.getTime(); at += TEHRAN_DAY_MS) {
    days.push(tehranDayKey(new Date(at)));
  }
  const shift = Math.max(days.length, 1) * TEHRAN_DAY_MS;
  return {
    from,
    to,
    previousFrom: new Date(from.getTime() - shift),
    previousTo: new Date(to.getTime() - shift),
    days,
  };
}
