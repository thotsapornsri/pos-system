import { useEffect, useState } from 'react';
import { promptPayPayload } from '../lib/promptpay';

/** Renders a PromptPay QR for `promptPayId` (+ amount, if given). Renders
 * nothing when the ID isn't a valid PromptPay ID. */
export function PromptPayQr({ promptPayId, amount, size = 220 }: { promptPayId: string; amount?: number; size?: number }) {
  const [src, setSrc] = useState<string | null>(null);
  const payload = promptPayPayload(promptPayId, amount);

  useEffect(() => {
    let cancelled = false;
    if (!payload) {
      setSrc(null);
      return;
    }
    // Lazy-loaded so the QR encoder only ships to the bank-transfer step.
    void import('qrcode').then((QR) =>
      QR.toDataURL(payload, { width: size * 2, margin: 1, errorCorrectionLevel: 'M' }).then((url) => {
        if (!cancelled) setSrc(url);
      }),
    );
    return () => {
      cancelled = true;
    };
  }, [payload, size]);

  if (!payload || !src) return null;
  return <img src={src} width={size} height={size} alt="PromptPay QR" style={{ display: 'block', imageRendering: 'pixelated' }} />;
}
