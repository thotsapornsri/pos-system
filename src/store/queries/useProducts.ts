import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabaseClient';
import type { Product } from '../../types';

export const PRODUCTS_KEY = ['products'] as const;

type ProductRow = Omit<Product, 'fullPrice' | 'discountType'> & { full_price?: number | null; discount_type?: string | null };

// full_price is snake_case in the DB; every other product column is a
// single word, so only this one needs mapping. Falls back to `price` when
// the column is missing/zero (migration 0011 not run yet, or a legacy row)
// so the UI never shows a full price lower than what's actually charged.
function fromRow(r: ProductRow): Product {
  const { full_price, discount_type, ...rest } = r;
  return {
    ...rest,
    discount: Number(r.discount ?? 0),
    discountType: discount_type === 'percent' ? 'percent' : 'amount',
    fullPrice: Number(full_price) || Number(r.price),
  };
}

function toRow(p: Partial<Omit<Product, 'id'>>): Record<string, unknown> {
  const { fullPrice, discountType, ...rest } = p;
  const row: Record<string, unknown> = { ...rest };
  if (fullPrice !== undefined) row.full_price = fullPrice;
  if (discountType !== undefined) row.discount_type = discountType;
  return row;
}

export function useProductsQuery() {
  return useQuery({
    queryKey: PRODUCTS_KEY,
    queryFn: async (): Promise<Product[]> => {
      const { data, error } = await supabase.from('products').select('*').order('code');
      if (error) throw error;
      // Natural sort by product code (PRD-2 before PRD-10, PRD-999 before
      // PRD-1000) — every screen listing products (Products, Selling, SO
      // dropdowns) reads this same order.
      return (data as ProductRow[])
        .map(fromRow)
        .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true, sensitivity: 'base' }));
    },
  });
}

export async function insertProduct(input: Omit<Product, 'id'>): Promise<void> {
  const { error } = await supabase.from('products').insert(toRow(input));
  if (error) throw error;
}

export async function updateProductRow(id: number, patch: Partial<Omit<Product, 'id'>>): Promise<void> {
  const { error } = await supabase.from('products').update(toRow(patch)).eq('id', id);
  if (error) throw error;
}

export async function deleteProductRow(id: number): Promise<void> {
  const { error } = await supabase.from('products').delete().eq('id', id);
  if (error) throw error;
}

/** Sets absolute stock (caller computes the new value from cached data — see completeSale/processRecipe). */
export async function setProductStock(id: number, stock: number): Promise<void> {
  const { error } = await supabase.from('products').update({ stock }).eq('id', id);
  if (error) throw error;
}

/** Net (actually-charged) price, rounded to satang — a percent discount is
 * capped at 100%, and the result never goes below zero even if an amount
 * discount exceeds the full price. */
export function netPrice(fullPrice: number, discount: number, discountType: 'amount' | 'percent' | string = 'amount'): number {
  const full = Number(fullPrice) || 0;
  const d = Math.max(0, Number(discount) || 0);
  const net = discountType === 'percent' ? full * (1 - Math.min(d, 100) / 100) : full - d;
  return Math.max(0, Math.round(net * 100) / 100);
}
