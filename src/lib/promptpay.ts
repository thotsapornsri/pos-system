/**
 * Thai PromptPay QR payload (EMVCo merchant-presented QR, as used by every
 * Thai banking app). Built from a PromptPay ID — a mobile number or a
 * 13-digit national/tax ID registered to the receiving account — NOT a
 * bank account number, which the standard has no field for.
 */

function tlv(id: string, value: string): string {
  return id + String(value.length).padStart(2, '0') + value;
}

/** CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF), as the spec requires. */
function crc16(s: string): string {
  let crc = 0xffff;
  for (let i = 0; i < s.length; i++) {
    crc ^= s.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export type PromptPayKind = 'phone' | 'nationalId' | 'ewallet';

/** Normalises what the shop typed; null when it isn't a valid PromptPay ID. */
export function parsePromptPayId(raw: string): { kind: PromptPayKind; target: string } | null {
  const digits = raw.replace(/\D/g, '');
  if (/^0\d{9}$/.test(digits)) return { kind: 'phone', target: `0066${digits.slice(1)}` };
  if (/^66\d{9}$/.test(digits)) return { kind: 'phone', target: `00${digits}` };
  if (/^\d{13}$/.test(digits)) return { kind: 'nationalId', target: digits };
  if (/^\d{15}$/.test(digits)) return { kind: 'ewallet', target: digits };
  return null;
}

/** Payload string to encode as a QR. `amount` > 0 makes it a one-time
 * (dynamic) QR with the amount pre-filled in the payer's app. */
export function promptPayPayload(promptPayId: string, amount?: number): string | null {
  const id = parsePromptPayId(promptPayId);
  if (!id) return null;
  const subTag = id.kind === 'phone' ? '01' : id.kind === 'nationalId' ? '02' : '03';
  const hasAmount = typeof amount === 'number' && amount > 0;
  const body =
    tlv('00', '01') +
    tlv('01', hasAmount ? '12' : '11') +
    tlv('29', tlv('00', 'A000000677010111') + tlv(subTag, id.target)) +
    tlv('53', '764') +
    (hasAmount ? tlv('54', amount.toFixed(2)) : '') +
    tlv('58', 'TH');
  const toSign = body + '6304';
  return toSign + crc16(toSign);
}
