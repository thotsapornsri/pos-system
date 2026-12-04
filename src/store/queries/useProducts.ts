import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabaseClient';
import type { Product } from '../../types';

export const PRODUCTS_KEY = ['products'] as const;

type ProductRow = Omit<Product, 'fullPrice'> & { full_price?: number | null };

// full_price is snake_case in the DB; every other product column is a
// single word, so only this one needs mapping. Falls back to `price` when
// the column is missing/zero (migration 0011 not run yet, or a legacy row)
// so the UI never shows a full price lower than what's actually charged.
function fromRow(r: ProductRow): Product {
  const { full_price, ...rest } = r;
  return { ...rest, discount: Number(r.discount ?? 0), fullPrice: Number(full_price) || Number(r.price) };
}

function toRow(p: Partial<Omit<Product, 'id'>>): Record<string, unknown> {
  const { fullPrice, ...rest } = p;
  return fullPrice === undefined ? rest : { ...rest, full_price: fullPrice };
}

export function useProductsQuery() {
  return useQuery({
    queryKey: PRODUCTS_KEY,
    queryFn: async (): Promise<Product[]> => {
      const { data, error } = await supabase.from('products').select('*').order('id');
      if (error) throw error;
      return (data as ProductRow[]).map(fromRow);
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

/** Net (actually-charged) price — never below zero even if the discount
 * entered exceeds the full price. */
export function netPrice(fullPrice: number, discount: number): number {
  return Math.max(0, (Number(fullPrice) || 0) - (Number(discount) || 0));
}
