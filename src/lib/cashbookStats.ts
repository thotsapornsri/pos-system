import type { CashEntry } from '../types';

export type CashPeriodKey = 'day' | 'week' | 'month' | 'year';

export interface CashPeriodTotals {
  income: number;
  expense: number;
  net: number;
}

function startOfWeek(d: Date): Date {
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const daysSinceMonday = (start.getDay() + 6) % 7; // getDay(): 0=Sun..6=Sat
  start.setDate(start.getDate() - daysSinceMonday);
  return start;
}

function inRange(dateStr: string, start: Date, end: Date): boolean {
  const d = new Date(dateStr);
  return d >= start && d < end;
}

export function rangeFor(period: CashPeriodKey, now = new Date()): { start: Date; end: Date } {
  if (period === 'day') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const end = new Date(start);
    end.setDate(start.getDate() + 1);
    return { start, end };
  }
  if (period === 'week') {
    const start = startOfWeek(now);
    const end = new Date(start);
    end.setDate(start.getDate() + 7);
    return { start, end };
  }
  if (period === 'month') {
    return { start: new Date(now.getFullYear(), now.getMonth(), 1), end: new Date(now.getFullYear(), now.getMonth() + 1, 1) };
  }
  return { start: new Date(now.getFullYear(), 0, 1), end: new Date(now.getFullYear() + 1, 0, 1) };
}

export function totalsFor(entries: CashEntry[], period: CashPeriodKey, now = new Date()): CashPeriodTotals {
  const { start, end } = rangeFor(period, now);
  const inPeriod = entries.filter((e) => inRange(e.date, start, end));
  const income = inPeriod.filter((e) => e.type === 'income').reduce((sum, e) => sum + e.amount, 0);
  const expense = inPeriod.filter((e) => e.type === 'expense').reduce((sum, e) => sum + e.amount, 0);
  return { income, expense, net: income - expense };
}

/** Total expenses within [start, end) — feeds Dashboard's "opex" a real
 * number derived from the cashbook instead of a hardcoded 0. */
export function expensesInRange(entries: CashEntry[], start: Date, end: Date): number {
  return entries.filter((e) => e.type === 'expense' && inRange(e.date, start, end)).reduce((sum, e) => sum + e.amount, 0);
}

/** The drill-down chain for each top-level period tab: selecting "year"
 * groups by month first, then week, then day (then individual entries);
 * "week" only has one level (day) before entries; "day" has none — it
 * already shows entries directly. */
export type DrillLevel = 'month' | 'week' | 'day';

export function drillLevelsFor(period: CashPeriodKey): DrillLevel[] {
  if (period === 'year') return ['month', 'week', 'day'];
  if (period === 'month') return ['week', 'day'];
  if (period === 'week') return ['day'];
  return [];
}

export interface CashBucket extends CashPeriodTotals {
  key: string;
  label: string;
  start: Date;
  end: Date;
  count: number;
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function fmtD(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Every bucket of `level` fully or partially inside [rangeStart, rangeEnd),
 * clipped to that range, with income/expense/net/count computed from
 * `entries` — including buckets with zero entries, so a week view still
 * shows every day even ones with nothing logged. */
export function groupIntoBuckets(entries: CashEntry[], rangeStart: Date, rangeEnd: Date, level: DrillLevel): CashBucket[] {
  const buckets: CashBucket[] = [];

  if (level === 'day') {
    const cursor = new Date(rangeStart);
    while (cursor < rangeEnd) {
      const start = new Date(cursor);
      const end = new Date(start);
      end.setDate(start.getDate() + 1);
      buckets.push({ key: fmtD(start), label: fmtD(start), start, end, income: 0, expense: 0, net: 0, count: 0 });
      cursor.setDate(cursor.getDate() + 1);
    }
  } else if (level === 'week') {
    const cursor = startOfWeek(rangeStart);
    while (cursor < rangeEnd) {
      const start = new Date(cursor);
      const end = new Date(start);
      end.setDate(start.getDate() + 7);
      const clippedEnd = end < rangeEnd ? end : rangeEnd;
      buckets.push({
        key: fmtD(start),
        label: `${fmtD(start)} – ${fmtD(new Date(clippedEnd.getTime() - 86400000))}`,
        start,
        end: clippedEnd,
        income: 0,
        expense: 0,
        net: 0,
        count: 0,
      });
      cursor.setDate(cursor.getDate() + 7);
    }
  } else {
    const cursor = new Date(rangeStart.getFullYear(), rangeStart.getMonth(), 1);
    while (cursor < rangeEnd) {
      const start = new Date(cursor);
      const end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
      buckets.push({
        key: `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}`,
        label: `${MONTH_NAMES[start.getMonth()]} ${start.getFullYear()}`,
        start,
        end,
        income: 0,
        expense: 0,
        net: 0,
        count: 0,
      });
      cursor.setMonth(cursor.getMonth() + 1);
    }
  }

  for (const e of entries) {
    const d = new Date(e.date);
    const bucket = buckets.find((b) => d >= b.start && d < b.end);
    if (!bucket) continue;
    if (e.type === 'income') bucket.income += e.amount;
    else bucket.expense += e.amount;
    bucket.count += 1;
  }
  for (const b of buckets) b.net = b.income - b.expense;

  return buckets;
}
