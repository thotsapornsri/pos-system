import type { Product } from '../types';
import { localDateStr } from './salesStats';

export type PaymentKey = 'cash' | 'card' | 'bank';

/** One item line inside a backdated order. */
export interface BackdateLine {
  key: string;
  productId: number | null;
  /** What the file said, kept so an unmatched item can be shown/fixed. */
  productText: string;
  qty: number;
  unitPrice: number;
}

/** One backdated order — keyed in by hand or grouped from uploaded rows.
 * Becomes one `sales` record with one sale_items row per line. */
export interface BackdateOrder {
  key: string;
  date: string; // YYYY-MM-DD ('' when unparseable)
  payment: PaymentKey;
  customerName: string;
  note: string;
  lines: BackdateLine[];
}

export type RowError = 'badDate' | 'futureDate' | 'unknownProduct' | 'badQty' | 'badPrice' | 'noLines';

let seq = 0;
export function newRowKey(): string {
  seq += 1;
  return `r${Date.now().toString(36)}${seq}`;
}

export function orderError(o: BackdateOrder, todayStr = localDateStr(new Date())): RowError | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(o.date)) return 'badDate';
  if (o.date > todayStr) return 'futureDate';
  if (o.lines.length === 0) return 'noLines';
  return null;
}

export function lineError(l: BackdateLine): RowError | null {
  if (l.productId == null) return 'unknownProduct';
  if (!(l.qty > 0)) return 'badQty';
  if (!(l.unitPrice >= 0) || Number.isNaN(l.unitPrice)) return 'badPrice';
  return null;
}

/** Order-level problem first, else the first bad line's. */
export function firstError(o: BackdateOrder, todayStr?: string): RowError | null {
  return orderError(o, todayStr) ?? o.lines.map(lineError).find(Boolean) ?? null;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function validYmd(y: number, m: number, d: number): string {
  if (y > 2400) y -= 543; // Thai Buddhist-era year typed by hand
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return '';
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** Accepts an Excel date cell (Date, or a raw serial number), "2026-12-01",
 * or day-first "1/12/2026" / "01-12-2569" (Thai convention, BE years ok). */
export function parseDateCell(v: unknown): string {
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    // Excel stores calendar dates with no timezone; the reader hands them
    // back as UTC midnight, so read the UTC fields to avoid an off-by-one.
    return validYmd(v.getUTCFullYear(), v.getUTCMonth() + 1, v.getUTCDate());
  }
  if (typeof v === 'number' && v > 20000 && v < 80000) {
    const d = new Date(Math.round((v - 25569) * 86400000));
    return validYmd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }
  const s = String(v ?? '').trim();
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s);
  if (m) return validYmd(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/.exec(s);
  if (m) return validYmd(+m[3], +m[2], +m[1]);
  return '';
}

function parseNum(v: unknown): number {
  if (typeof v === 'number') return v;
  const s = String(v ?? '').replace(/[,\s฿บาท]/g, '');
  return s === '' ? NaN : Number(s);
}

function parsePayment(v: unknown): PaymentKey {
  const s = String(v ?? '').trim().toLowerCase();
  if (s.startsWith('card') || s.includes('บัตร')) return 'card';
  if (s.startsWith('bank') || s.includes('โอน') || s.includes('transfer')) return 'bank';
  return 'cash';
}

export function matchProduct(text: string, products: Product[]): Product | undefined {
  const s = text.trim().toLowerCase();
  if (!s) return undefined;
  return products.find((p) => p.code.toLowerCase() === s) ?? products.find((p) => p.name.trim().toLowerCase() === s);
}

/** Column order (header row optional, auto-skipped):
 *   A date · B product code or menu name · C qty · D unit price (blank =
 *   current net price) · E payment (blank = cash) · F order no. · G customer
 *   · H note
 * Rows sharing the same non-blank order no. become one order with several
 * items (date/payment/customer/note taken from that order's first row);
 * a blank order no. makes the row its own one-item order, which is how
 * files from the earlier one-row-per-sale template still import. */
export function ordersFromSheet(sheet: unknown[][], products: Product[]): BackdateOrder[] {
  const orders: BackdateOrder[] = [];
  const byNo = new Map<string, BackdateOrder>();
  sheet.forEach((cells, i) => {
    const [dateC, prodC, qtyC, priceC, payC, orderC, custC, noteC] = cells;
    if (cells.every((c) => c == null || String(c).trim() === '')) return;
    const date = parseDateCell(dateC);
    if (i === 0 && !date) return; // header row
    const productText = String(prodC ?? '').trim();
    const product = matchProduct(productText, products);
    const price = parseNum(priceC);
    const line: BackdateLine = {
      key: newRowKey(),
      productId: product?.id ?? null,
      productText,
      qty: parseNum(qtyC),
      unitPrice: Number.isNaN(price) ? (product?.price ?? 0) : price,
    };
    const orderNo = String(orderC ?? '').trim();
    const existing = orderNo ? byNo.get(orderNo) : undefined;
    if (existing) {
      existing.lines.push(line);
      return;
    }
    const order: BackdateOrder = {
      key: newRowKey(),
      date,
      payment: parsePayment(payC),
      customerName: String(custC ?? '').trim(),
      note: String(noteC ?? '').trim(),
      lines: [line],
    };
    orders.push(order);
    if (orderNo) byNo.set(orderNo, order);
  });
  return orders;
}

/** Minimal RFC-4180 CSV reader (quotes, escaped quotes, CRLF), for the
 * template CSV and for anyone who saves the sheet as .csv. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

export async function readSpreadsheet(file: File): Promise<unknown[][]> {
  if (/\.csv$/i.test(file.name) || file.type === 'text/csv') {
    return parseCsv(await file.text());
  }
  const { readSheet } = await import('read-excel-file/browser');
  return (await readSheet(file)) as unknown[][];
}

/** Noon local time on that date — far from midnight, so the sale always
 * lands on the intended day in every date-bucketing report. */
export function createdAtFor(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0).toISOString();
}
