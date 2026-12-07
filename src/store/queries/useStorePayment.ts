import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabaseClient';

export const STORE_PAYMENT_KEY = ['storePayment'] as const;

export interface StorePayment {
  promptPayId: string;
  bankName: string;
  accountNo: string;
  accountName: string;
}

export const EMPTY_STORE_PAYMENT: StorePayment = { promptPayId: '', bankName: '', accountNo: '', accountName: '' };

export function useStorePaymentQuery(enabled: boolean) {
  return useQuery({
    queryKey: STORE_PAYMENT_KEY,
    enabled,
    queryFn: async (): Promise<StorePayment> => {
      const { data, error } = await supabase
        .from('store_payment')
        .select('promptPayId:promptpay_id, bankName:bank_name, accountNo:account_no, accountName:account_name')
        .maybeSingle();
      // Table not created yet (migration 0014 not run): behave as unset
      // rather than surfacing an app-wide error banner.
      if (error?.code === '42P01' || error?.code === 'PGRST205') return EMPTY_STORE_PAYMENT;
      if (error) throw error;
      return (data as StorePayment | null) ?? EMPTY_STORE_PAYMENT;
    },
  });
}

export async function upsertStorePayment(storeId: string, p: StorePayment): Promise<void> {
  const { error } = await supabase.from('store_payment').upsert(
    {
      store_id: storeId,
      promptpay_id: p.promptPayId.trim(),
      bank_name: p.bankName.trim(),
      account_no: p.accountNo.trim(),
      account_name: p.accountName.trim(),
    },
    { onConflict: 'store_id' },
  );
  if (error) throw error;
}
