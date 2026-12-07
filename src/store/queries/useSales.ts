import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabaseClient';

export const SALES_KEY = ['sales'] as const;

export interface SaleItem {
  productId: number | null;
  productName: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
}

export interface Sale {
  id: string;
  ref: string;
  cashierName: string;
  paymentMethod: 'cash' | 'card' | 'bank';
  subtotal: number;
  tax: number;
  total: number;
  createdAt: string;
  customerName: string;
  note: string;
  items: SaleItem[];
}

interface SaleRow {
  id: string;
  ref: string;
  cashierName: string;
  paymentMethod: 'cash' | 'card' | 'bank';
  subtotal: number;
  tax: number;
  total: number;
  createdAt: string;
  customerName?: string | null;
  note?: string | null;
  sale_items: SaleItem[];
}

const ITEMS = 'sale_items(productId:product_id, productName:product_name, qty, unitPrice:unit_price, lineTotal:line_total)';
const BASE = 'id, ref, cashierName:cashier_name, paymentMethod:payment_method, subtotal, tax, total, createdAt:created_at';
const SELECT = `${BASE}, customerName:customer_name, note, ${ITEMS}`;
// Used if migration 0013 hasn't been run yet, so a missing column degrades
// to "no customer/note shown" instead of breaking every sales report.
const SELECT_LEGACY = `${BASE}, ${ITEMS}`;

const isMissingColumn = (e: { code?: string } | null) => e?.code === '42703';

// Newest first, no extra range filter yet — PostgREST's own default row cap
// (1000) is far beyond what a single café POS needs for the foreseeable
// future. Revisit with a date-range filter if that ever changes.
export function useSalesQuery() {
  return useQuery({
    queryKey: SALES_KEY,
    queryFn: async (): Promise<Sale[]> => {
      const first = await supabase.from('sales').select(SELECT).order('created_at', { ascending: false });
      const { data, error } = isMissingColumn(first.error)
        ? await supabase.from('sales').select(SELECT_LEGACY).order('created_at', { ascending: false })
        : first;
      if (error) throw error;
      return (data as unknown as SaleRow[]).map((r) => ({
        id: r.id,
        ref: r.ref,
        cashierName: r.cashierName,
        paymentMethod: r.paymentMethod,
        subtotal: r.subtotal,
        tax: r.tax,
        total: r.total,
        createdAt: r.createdAt,
        customerName: r.customerName ?? '',
        note: r.note ?? '',
        items: r.sale_items,
      }));
    },
  });
}

export async function insertSale(input: {
  ref: string;
  cashierName: string;
  paymentMethod: 'cash' | 'card' | 'bank';
  subtotal: number;
  tax: number;
  total: number;
  items: { productId: number; productName: string; qty: number; unitPrice: number; lineTotal: number }[];
  /** ISO timestamp for a backdated sale; omitted = now (DB default). */
  createdAt?: string;
  customerName?: string;
  note?: string;
}): Promise<void> {
  const base = {
    ref: input.ref,
    cashier_name: input.cashierName,
    payment_method: input.paymentMethod,
    subtotal: input.subtotal,
    tax: input.tax,
    total: input.total,
    ...(input.createdAt ? { created_at: input.createdAt } : {}),
  };
  const extra = {
    ...(input.customerName ? { customer_name: input.customerName } : {}),
    ...(input.note ? { note: input.note } : {}),
  };
  let { data, error } = await supabase.from('sales').insert({ ...base, ...extra }).select('id').single();
  // Migration 0013 not run yet: still record the sale itself rather than
  // lose it just because the customer/note columns don't exist.
  if (isMissingColumn(error) && Object.keys(extra).length > 0) {
    ({ data, error } = await supabase.from('sales').insert(base).select('id').single());
  }
  if (error || !data) throw error ?? new Error('Sale insert returned no row');

  const { error: itemsErr } = await supabase.from('sale_items').insert(
    input.items.map((it) => ({
      sale_id: data.id,
      product_id: it.productId,
      product_name: it.productName,
      qty: it.qty,
      unit_price: it.unitPrice,
      line_total: it.lineTotal,
    })),
  );
  if (itemsErr) {
    // Don't leave a header-only sale (counted in reports with no items).
    await supabase.from('sales').delete().eq('id', data.id);
    throw itemsErr;
  }
}

/** Owner-only per RLS (sales_delete); sale_items cascade. */
export async function deleteSaleRow(id: string): Promise<void> {
  const { error } = await supabase.from('sales').delete().eq('id', id);
  if (error) throw error;
}

export interface SaleEdit {
  customerName: string;
  note: string;
  paymentMethod: 'cash' | 'card' | 'bank';
  createdAt: string;
  items: { productId: number | null; productName: string; qty: number; unitPrice: number }[];
}

/** Owner-only, atomic: replaces the items and recomputes the totals in one
 * transaction (see migration 0015's update_sale). */
export async function updateSaleRpc(saleId: string, e: SaleEdit): Promise<void> {
  const { error } = await supabase.rpc('update_sale', {
    p_sale_id: saleId,
    p_customer_name: e.customerName,
    p_note: e.note,
    p_payment_method: e.paymentMethod,
    p_created_at: e.createdAt,
    p_items: e.items,
  });
  if (error) throw error;
}
