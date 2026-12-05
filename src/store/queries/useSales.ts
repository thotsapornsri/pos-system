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
  sale_items: SaleItem[];
}

const SELECT =
  'id, ref, cashierName:cashier_name, paymentMethod:payment_method, subtotal, tax, total, createdAt:created_at, ' +
  'sale_items(productId:product_id, productName:product_name, qty, unitPrice:unit_price, lineTotal:line_total)';

// Newest first, no extra range filter yet — PostgREST's own default row cap
// (1000) is far beyond what a single café POS needs for the foreseeable
// future. Revisit with a date-range filter if that ever changes.
export function useSalesQuery() {
  return useQuery({
    queryKey: SALES_KEY,
    queryFn: async (): Promise<Sale[]> => {
      const { data, error } = await supabase.from('sales').select(SELECT).order('created_at', { ascending: false });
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
}): Promise<void> {
  const { data, error } = await supabase
    .from('sales')
    .insert({
      ref: input.ref,
      cashier_name: input.cashierName,
      payment_method: input.paymentMethod,
      subtotal: input.subtotal,
      tax: input.tax,
      total: input.total,
      ...(input.createdAt ? { created_at: input.createdAt } : {}),
    })
    .select('id')
    .single();
  if (error) throw error;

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
