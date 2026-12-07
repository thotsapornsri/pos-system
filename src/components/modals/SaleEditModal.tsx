import { useState } from 'react';
import { usePos } from '../../store/PosContext';
import { Icon } from '../ui/Icon';
import { localDateStr } from '../../lib/salesStats';
import type { Sale } from '../../store/queries/useSales';

type Line = { key: string; productId: number | null; productName: string; qty: number; unitPrice: number };
const PAYMENTS = ['cash', 'card', 'bank'] as const;
const COLS = 'minmax(160px, 2fr) 80px 110px 100px 32px';

let seq = 0;
const key = () => `l${++seq}`;

/** Owner-only correction of a recorded sale, opened from the daily report. */
export function SaleEditModal({ sale, onClose }: { sale: Sale; onClose: () => void }) {
  const pos = usePos();
  const { t } = pos;
  const orig = new Date(sale.createdAt);
  const [date, setDate] = useState(localDateStr(orig));
  const [customerName, setCustomerName] = useState(sale.customerName);
  const [note, setNote] = useState(sale.note);
  const [payment, setPayment] = useState(sale.paymentMethod);
  const [lines, setLines] = useState<Line[]>(() => sale.items.map((it) => ({ key: key(), ...it })));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const patch = (k: string, p: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === k ? { ...l, ...p } : l)));
  const total = lines.reduce((n, l) => n + (l.qty > 0 && l.unitPrice >= 0 ? l.qty * l.unitPrice : 0), 0);
  const invalid =
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    lines.length === 0 ||
    lines.some((l) => !l.productName || !(l.qty > 0) || !(l.unitPrice >= 0));

  const save = async () => {
    if (invalid) return;
    setBusy(true);
    setError(null);
    // Keep the original time of day; only the calendar date is editable.
    const [y, m, d] = date.split('-').map(Number);
    const createdAt = new Date(y, m - 1, d, orig.getHours(), orig.getMinutes(), orig.getSeconds()).toISOString();
    const err = await pos.updateSale(sale.id, {
      customerName: customerName.trim(),
      note: note.trim(),
      paymentMethod: payment,
      createdAt,
      items: lines.map(({ productId, productName, qty, unitPrice }) => ({ productId, productName, qty, unitPrice })),
    });
    setBusy(false);
    if (err) setError(err);
    else onClose();
  };

  return (
    <div className="overlay" style={{ zIndex: 60 }} role="dialog" aria-modal="true" aria-labelledby="sale-edit-title">
      <div className="modal" style={{ width: 640, maxHeight: '88vh', overflow: 'auto' }}>
        <h2 id="sale-edit-title" className="modal__title">
          {t.editOrder} · {sale.ref}
        </h2>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
          <label>
            <span className="field-label field-label--xs" style={{ display: 'block' }}>
              {t.colSaleDate}
            </span>
            <input className="input" type="date" max={localDateStr(new Date())} value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label>
            <span className="field-label field-label--xs" style={{ display: 'block' }}>
              {t.colPayment}
            </span>
            <select className="input" value={payment} onChange={(e) => setPayment(e.target.value as Sale['paymentMethod'])}>
              {PAYMENTS.map((k) => (
                <option key={k} value={k}>
                  {t.paymentMethods[k]}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="field-label field-label--xs" style={{ display: 'block' }}>
              {t.customer}
            </span>
            <input className="input" value={customerName} maxLength={100} onChange={(e) => setCustomerName(e.target.value)} />
          </label>
          <label>
            <span className="field-label field-label--xs" style={{ display: 'block' }}>
              {t.saleNote}
            </span>
            <input className="input" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
          </label>
        </div>

        <div className="field-label field-label--xs">{t.orderItems}</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 8 }}>
          {lines.map((l) => (
            <div key={l.key} style={{ display: 'grid', gridTemplateColumns: COLS, gap: 8, alignItems: 'center' }}>
              <select
                className="input input--xs"
                aria-label={t.colProduct}
                value={l.productId ?? ''}
                onChange={(e) => {
                  const p = pos.products.find((x) => x.id === Number(e.target.value));
                  if (p) patch(l.key, { productId: p.id, productName: p.name, unitPrice: p.price });
                }}
              >
                {/* An item whose product has since been deleted keeps its old name. */}
                {l.productId == null && <option value="">{l.productName || t.chooseProduct}</option>}
                {l.productId != null && !pos.products.some((p) => p.id === l.productId) && (
                  <option value={l.productId}>{l.productName}</option>
                )}
                {pos.products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
              <input
                className="input input--xs input--right"
                type="number"
                min="0"
                step="any"
                aria-label={t.colQtySold}
                value={Number.isNaN(l.qty) ? '' : l.qty}
                onChange={(e) => patch(l.key, { qty: e.target.value === '' ? NaN : Number(e.target.value) })}
              />
              <input
                className="input input--xs input--right"
                type="number"
                min="0"
                step="any"
                aria-label={t.colUnitPrice}
                value={Number.isNaN(l.unitPrice) ? '' : l.unitPrice}
                onChange={(e) => patch(l.key, { unitPrice: e.target.value === '' ? NaN : Number(e.target.value) })}
              />
              <span className="num" style={{ fontSize: 12.5, fontWeight: 700 }}>
                {l.qty > 0 && l.unitPrice >= 0 ? pos.fmt(l.qty * l.unitPrice) : '—'}
              </span>
              <button
                type="button"
                className="icon-btn icon-btn--plain"
                aria-label={t.actionsCol}
                disabled={lines.length === 1}
                onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
              >
                <Icon name="trash" size={13} />
              </button>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <button
            type="button"
            className="link-action"
            onClick={() => {
              const p = pos.products[0];
              setLines((ls) => [...ls, { key: key(), productId: p?.id ?? null, productName: p?.name ?? '', qty: 1, unitPrice: p?.price ?? 0 }]);
            }}
          >
            + {t.addRow}
          </button>
          <span style={{ fontWeight: 800 }}>
            {t.total}: <span style={{ color: 'var(--accent)' }}>{pos.fmt(total)}</span>
          </span>
        </div>

        <p style={{ fontSize: 11, color: 'var(--text-dim)', margin: '0 0 12px' }}>{t.editSaleStockNote}</p>

        {error && (
          <div role="alert" style={{ fontSize: 11.5, color: 'var(--danger)', background: 'var(--danger-bg)', padding: '9px 12px', borderRadius: 8, marginBottom: 12 }}>
            {t.saveFailed} {error}
          </div>
        )}

        <div className="modal__actions">
          <button type="button" className="btn btn--neutral" onClick={onClose} disabled={busy}>
            {t.cancel}
          </button>
          <button type="button" className="btn btn--primary" onClick={() => void save()} disabled={busy || invalid}>
            {busy ? t.savingBackdated : t.save}
          </button>
        </div>
      </div>
    </div>
  );
}
