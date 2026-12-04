import type { PeriodData } from '../data/seed';
import { expensesInRange } from './cashbookStats';
import type { Sale } from '../store/queries/useSales';
import type { CashEntry, Material, Product, Recipe } from '../types';

/**
 * Derives Dashboard/Reports numbers from real `sales` rows (and, for opex,
 * the cashbook's expense entries) instead of demo data. Revenue/orders/
 * best-&-worst-sellers are exact. Gross profit/COGS are only as complete as
 * the store's own data lets them be: cost is known only for products with a
 * BOM recipe (ingredient cost / batch qty) — a plain retail product with no
 * recipe contributes 0 cost, which understates COGS (and so overstates
 * gross profit) for that item. `opex` is only as complete as what's been
 * manually logged in the cashbook — an unused cashbook still means opex is 0.
 */

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_LABELS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const YEAR_SPAN = 5;

export function buildCostMap(recipes: Recipe[], materials: Material[]): Map<number, number> {
  const materialById = new Map(materials.map((m) => [m.id, m]));
  const map = new Map<number, number>();
  for (const r of recipes) {
    const batchQty = r.batchQty || 1;
    const cost = r.ingredients.reduce((sum, ing) => sum + (materialById.get(ing.materialId)?.unitCost ?? 0) * ing.qty, 0);
    map.set(r.outputProductId, cost / batchQty);
  }
  return map;
}

function isSameDay(a: Date, b: Date): boolean {
  return a.toDateString() === b.toDateString();
}

function revenueOf(sales: Sale[]): number {
  return sales.reduce((sum, s) => sum + s.total, 0);
}

function cogsOf(sales: Sale[], costMap: Map<number, number>): number {
  return sales.reduce(
    (sum, s) => sum + s.items.reduce((isum, it) => isum + (it.productId != null ? (costMap.get(it.productId) ?? 0) * it.qty : 0), 0),
    0,
  );
}

function pctChange(curr: number, prev: number): number {
  if (prev === 0) return curr === 0 ? 0 : 100;
  return Math.round(((curr - prev) / prev) * 1000) / 10;
}

function kpisFor(current: Sale[], previous: Sale[], costMap: Map<number, number>): PeriodData['kpis'] {
  const revenue = revenueOf(current);
  const prevRevenue = revenueOf(previous);
  const orders = current.length;
  const prevOrders = previous.length;
  const avgOrder = orders > 0 ? revenue / orders : 0;
  const prevAvgOrder = prevOrders > 0 ? prevRevenue / prevOrders : 0;
  const grossProfit = revenue - cogsOf(current, costMap);
  const prevGrossProfit = prevRevenue - cogsOf(previous, costMap);

  return [
    ['revenue', revenue, pctChange(revenue, prevRevenue)],
    ['orders', String(orders), pctChange(orders, prevOrders)],
    ['avgOrder', avgOrder, pctChange(avgOrder, prevAvgOrder)],
    ['grossProfit', grossProfit, pctChange(grossProfit, prevGrossProfit)],
  ];
}

export function dayStats(sales: Sale[], costMap: Map<number, number>, expenses: CashEntry[] = [], now = new Date()): PeriodData {
  const today = sales.filter((s) => isSameDay(new Date(s.createdAt), now));
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdaySales = sales.filter((s) => isSameDay(new Date(s.createdAt), yesterday));

  const bars: number[] = [];
  const barLabels: string[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    bars.push(revenueOf(sales.filter((s) => isSameDay(new Date(s.createdAt), d))));
    barLabels.push(WEEKDAY_LABELS[d.getDay()]);
  }

  const cogs = cogsOf(today, costMap);
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dayEnd = new Date(dayStart);
  dayEnd.setDate(dayStart.getDate() + 1);
  const opex = expensesInRange(expenses, dayStart, dayEnd);
  return { kpis: kpisFor(today, yesterdaySales, costMap), bars, barLabels, cogs, opex, net: revenueOf(today) - cogs - opex };
}

export function monthStats(sales: Sale[], costMap: Map<number, number>, expenses: CashEntry[] = [], now = new Date()): PeriodData {
  const y = now.getFullYear();
  const m = now.getMonth();
  const inMonth = (d: Date, yy: number, mm: number) => d.getFullYear() === yy && d.getMonth() === mm;
  const thisMonth = sales.filter((s) => inMonth(new Date(s.createdAt), y, m));
  const prev = new Date(y, m - 1, 1);
  const prevMonth = sales.filter((s) => inMonth(new Date(s.createdAt), prev.getFullYear(), prev.getMonth()));

  const bars = MONTH_LABELS.map((_, i) => revenueOf(sales.filter((s) => inMonth(new Date(s.createdAt), y, i))));
  const cogs = cogsOf(thisMonth, costMap);
  const opex = expensesInRange(expenses, new Date(y, m, 1), new Date(y, m + 1, 1));
  return { kpis: kpisFor(thisMonth, prevMonth, costMap), bars, barLabels: MONTH_LABELS, cogs, opex, net: revenueOf(thisMonth) - cogs - opex };
}

export function yearStats(sales: Sale[], costMap: Map<number, number>, expenses: CashEntry[] = [], now = new Date()): PeriodData {
  const y = now.getFullYear();
  const inYear = (d: Date, yy: number) => d.getFullYear() === yy;
  const thisYear = sales.filter((s) => inYear(new Date(s.createdAt), y));
  const prevYear = sales.filter((s) => inYear(new Date(s.createdAt), y - 1));

  const years = Array.from({ length: YEAR_SPAN }, (_, i) => y - YEAR_SPAN + 1 + i);
  const bars = years.map((yy) => revenueOf(sales.filter((s) => inYear(new Date(s.createdAt), yy))));
  const barLabels = years.map(String);
  const cogs = cogsOf(thisYear, costMap);
  const opex = expensesInRange(expenses, new Date(y, 0, 1), new Date(y + 1, 0, 1));
  return { kpis: kpisFor(thisYear, prevYear, costMap), bars, barLabels, cogs, opex, net: revenueOf(thisYear) - cogs - opex };
}

function qtySoldByProductName(sales: Sale[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const s of sales) {
    for (const it of s.items) map.set(it.productName, (map.get(it.productName) ?? 0) + it.qty);
  }
  return map;
}

/** Only products that have actually sold at least once. */
export function bestSellers(sales: Sale[], n = 4): [string, number][] {
  return Array.from(qtySoldByProductName(sales).entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, n);
}

/** Every catalog product, including ones with zero sales — that's the whole
 * point of a "needs attention" list. */
export function worstSellers(sales: Sale[], products: Product[], n = 4): [string, number][] {
  const qtyByName = qtySoldByProductName(sales);
  return products
    .map((p): [string, number] => [p.name, qtyByName.get(p.name) ?? 0])
    .sort((a, b) => a[1] - b[1])
    .slice(0, n);
}

/** YYYY-MM-DD in the browser's local timezone (not UTC — toISOString would
 * put a 6am Bangkok sale on the previous day). */
export function localDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export interface ItemSalesRow {
  name: string;
  qty: number;
  total: number;
}

/** Per-menu-item totals for one local calendar day, highest revenue first
 * (qty breaks ties). Grouped by product id where known, so a product
 * renamed mid-day still counts as one line. */
export function itemSalesForDay(sales: Sale[], dateStr: string): ItemSalesRow[] {
  const map = new Map<string, ItemSalesRow>();
  for (const s of sales) {
    if (localDateStr(new Date(s.createdAt)) !== dateStr) continue;
    for (const it of s.items) {
      const key = it.productId != null ? `id:${it.productId}` : `name:${it.productName}`;
      const row = map.get(key) ?? { name: it.productName, qty: 0, total: 0 };
      row.qty += it.qty;
      row.total += it.lineTotal;
      map.set(key, row);
    }
  }
  return Array.from(map.values()).sort((a, b) => b.total - a.total || b.qty - a.qty);
}

export function dailyRows(sales: Sale[], now = new Date()): [string, number, number][] {
  const rows: [string, number, number][] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const day = sales.filter((s) => isSameDay(new Date(s.createdAt), d));
    rows.push([WEEKDAY_LABELS[d.getDay()], revenueOf(day), day.length]);
  }
  return rows;
}

export function monthlyRows(sales: Sale[], now = new Date()): [string, number][] {
  const y = now.getFullYear();
  return MONTH_LABELS.map((label, i) => [
    label,
    revenueOf(sales.filter((s) => {
      const d = new Date(s.createdAt);
      return d.getFullYear() === y && d.getMonth() === i;
    })),
  ]);
}

export function yearlyRows(sales: Sale[], now = new Date()): [string, number][] {
  const y = now.getFullYear();
  const years = Array.from({ length: YEAR_SPAN }, (_, i) => y - YEAR_SPAN + 1 + i);
  return years.map((yy) => [
    String(yy),
    revenueOf(sales.filter((s) => new Date(s.createdAt).getFullYear() === yy)),
  ]);
}
