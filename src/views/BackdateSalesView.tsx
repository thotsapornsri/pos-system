import { useRef, useState } from 'react';
import { usePos } from '../store/PosContext';
import { Icon } from '../components/ui/Icon';
import { exportCSV } from '../lib/export';
import { localDateStr } from '../lib/salesStats';
import {
  firstError,
  lineError,
  newRowKey,
  orderError,
  ordersFromSheet,
  readSpreadsheet,
  type BackdateLine,
  type BackdateOrder,
  type PaymentKey,
} from '../lib/backdate';

const LINE_COLS = 'minmax(200px, 2fr) 90px 120px 120px 36px';
const PAYMENTS: PaymentKey[] = ['cash', 'card', 'bank'];

const lineTotal = (l: BackdateLine) => (l.qty > 0 && l.unitPrice >= 0 ? l.qty * l.unitPrice : 0);

function OrderCard({
  index,
  order,
  onChange,
  onRemove,
  todayStr,
}: {
  index: number;
  order: BackdateOrder;
  onChange: (o: BackdateOrder) => void;
  onRemove: () => void;
  todayStr: string;
}) {
  const pos = usePos();
  const { t } = pos;
  const oErr = orderError(order, todayStr);
  const total = order.lines.reduce((n, l) => n + lineTotal(l), 0);
  const set = (p: Partial<BackdateOrder>) => onChange({ ...order, ...p });
  const setLine = (key: string, p: Partial<BackdateLine>) => set({ lines: order.lines.map((l) => (l.key === key ? { ...l, ...p } : l)) });
  const addLine = () =>
    set({ lines: [...order.lines, { key: newRowKey(), productId: null, productText: '', qty: 1, unitPrice: 0 }] });

  return (
    <div
      className="card"
      style={{ padding: 16, marginBottom: 12, border: firstError(order, todayStr) ? '1.5px solid var(--danger)' : undefined }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <div style={{ fontWeight: 800, fontSize: 13.5 }}>{t.orderN(index + 1)}</div>
        <button type="button" className="icon-btn icon-btn--danger" aria-label={t.removeOrder} title={t.removeOrder} onClick={onRemove}>
          <Icon name="trash" size={13} />
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '150px 140px 1fr 1fr', gap: 10, marginBottom: 6 }}>
        <label>
          <span className="field-label field-label--xs" style={{ display: 'block' }}>
            {t.colSaleDate}
          </span>
          <input className="input input--xs" type="date" max={todayStr} value={order.date} onChange={(e) => set({ date: e.target.value })} />
        </label>
        <label>
          <span className="field-label field-label--xs" style={{ display: 'block' }}>
            {t.colPayment}
          </span>
          <select className="input input--xs" value={order.payment} onChange={(e) => set({ payment: e.target.value as PaymentKey })}>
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
          <input className="input input--xs" maxLength={100} value={order.customerName} onChange={(e) => set({ customerName: e.target.value })} />
        </label>
        <label>
          <span className="field-label field-label--xs" style={{ display: 'block' }}>
            {t.saleNote}
          </span>
          <input className="input input--xs" maxLength={200} value={order.note} onChange={(e) => set({ note: e.target.value })} />
        </label>
      </div>
      {oErr && <div style={{ fontSize: 11, color: 'var(--danger)', marginBottom: 6 }}>{t.rowErrors[oErr]}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: LINE_COLS, gap: 8, fontSize: 10.5, fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', padding: '8px 0 4px' }}>
        <span>{t.colProduct}</span>
        <span className="num">{t.colQtySold}</span>
        <span className="num">{t.colUnitPrice}</span>
        <span className="num">{t.lineTotal}</span>
        <span />
      </div>
      {order.lines.map((l) => {
        const err = lineError(l);
        return (
          <div key={l.key} style={{ marginBottom: 6 }}>
            <div style={{ display: 'grid', gridTemplateColumns: LINE_COLS, gap: 8, alignItems: 'center' }}>
              <div>
                <select
                  className="input input--xs"
                  aria-label={t.colProduct}
                  value={l.productId ?? ''}
                  style={err === 'unknownProduct' ? { borderColor: 'var(--danger)' } : undefined}
                  onChange={(e) => {
                    const p = pos.products.find((x) => x.id === Number(e.target.value));
                    setLine(l.key, { productId: p?.id ?? null, unitPrice: p?.price ?? 0 });
                  }}
                >
                  <option value="">{t.chooseProduct}</option>
                  {pos.products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.name}
                    </option>
                  ))}
                </select>
                {l.productId == null && l.productText && (
                  <div style={{ fontSize: 10.5, color: 'var(--text-dim)', marginTop: 2 }}>“{l.productText}”</div>
                )}
              </div>
              <input
                className="input input--xs input--right"
                type="number"
                min="0"
                step="any"
                aria-label={t.colQtySold}
                value={Number.isNaN(l.qty) ? '' : l.qty}
                onChange={(e) => setLine(l.key, { qty: e.target.value === '' ? NaN : Number(e.target.value) })}
              />
              <input
                className="input input--xs input--right"
                type="number"
                min="0"
                step="any"
                aria-label={t.colUnitPrice}
                value={Number.isNaN(l.unitPrice) ? '' : l.unitPrice}
                onChange={(e) => setLine(l.key, { unitPrice: e.target.value === '' ? NaN : Number(e.target.value) })}
              />
              <span className="num" style={{ fontWeight: 700, fontSize: 12.5 }}>
                {lineTotal(l) > 0 || l.unitPrice === 0 ? pos.fmt(lineTotal(l)) : '—'}
              </span>
              <button
                type="button"
                className="icon-btn icon-btn--plain"
                aria-label={t.actionsCol}
                onClick={() => set({ lines: order.lines.filter((x) => x.key !== l.key) })}
              >
                <Icon name="trash" size={13} />
              </button>
            </div>
            {err && <div style={{ fontSize: 11, color: 'var(--danger)', marginTop: 2 }}>{t.rowErrors[err]}</div>}
          </div>
        );
      })}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
        <button type="button" className="link-action" onClick={addLine}>
          + {t.addItem2}
        </button>
        <span style={{ fontWeight: 800, fontSize: 13 }}>
          {t.total}: <span style={{ color: 'var(--accent)' }}>{pos.fmt(total)}</span>
        </span>
      </div>
    </div>
  );
}

export function BackdateSalesView() {
  const pos = usePos();
  const { t } = pos;
  const fileRef = useRef<HTMLInputElement>(null);
  const [orders, setOrders] = useState<BackdateOrder[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const todayStr = localDateStr(new Date());
  const badCount = orders.filter((o) => firstError(o, todayStr)).length;
  const grandTotal = orders.reduce((n, o) => n + o.lines.reduce((m, l) => m + lineTotal(l), 0), 0);

  const addOrder = () => {
    // New order defaults to the previous order's date/payment, so keying in
    // a run of orders for the same day doesn't mean re-picking each time.
    const last = orders[orders.length - 1];
    setOrders((os) => [
      ...os,
      {
        key: newRowKey(),
        date: last?.date ?? todayStr,
        payment: last?.payment ?? 'cash',
        customerName: '',
        note: '',
        lines: [{ key: newRowKey(), productId: null, productText: '', qty: 1, unitPrice: 0 }],
      },
    ]);
    setNotice(null);
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setNotice(null);
    try {
      const loaded = ordersFromSheet(await readSpreadsheet(file), pos.products);
      const bad = loaded.filter((o) => firstError(o, todayStr)).length;
      setOrders((os) => [...os, ...loaded]);
      setNotice({ kind: bad ? 'error' : 'ok', text: t.importedRows(loaded.length, bad) });
    } catch (err) {
      setNotice({ kind: 'error', text: t.fileReadFailed(err instanceof Error ? err.message : String(err)) });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const downloadTemplate = () => {
    const [a, b] = pos.products;
    const rows: (string | number)[][] = a
      ? [
          // Two lines with order no. 1 = one order with two items.
          [todayStr, a.code, 2, a.price, 'cash', 1, 'Grab', ''],
          ...(b ? [[todayStr, b.code, 1, b.price, 'cash', 1, 'Grab', '']] : []),
          [todayStr, a.code, 1, a.price, 'bank', 2, '', ''],
        ]
      : [[todayStr, 'PRD-001', 1, '', 'cash', 1, '', '']];
    exportCSV('backdated-sales-template.csv', [...t.templateHeaders], rows);
  };

  const save = async () => {
    if (badCount > 0 || orders.length === 0) return;
    setBusy(true);
    setNotice(null);
    const { saved, error } = await pos.recordBackdatedSales(orders);
    setBusy(false);
    if (error) {
      // Drop only the orders that made it in, so a retry can't double-record them.
      setOrders((os) => os.slice(saved));
      setNotice({ kind: 'error', text: t.backdatePartial(saved, error) });
    } else {
      setOrders([]);
      setNotice({ kind: 'ok', text: t.backdateSaved(saved) });
    }
  };

  const history = pos.sales
    .filter((s) => s.ref.startsWith('BK-'))
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .slice(0, 50);
  const canDelete = pos.currentUser?.role === 'Owner';

  return (
    <>
      <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: 0, marginBottom: 16 }}>{t.backdateIntro}</p>

      <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        <button type="button" className="btn btn--primary" onClick={addOrder}>
          + {t.addOrder}
        </button>
        <button type="button" className="btn btn--ghost" onClick={() => fileRef.current?.click()}>
          <Icon name="sheet" size={14} />
          {t.uploadSheet}
        </button>
        <button type="button" className="btn btn--ghost" onClick={downloadTemplate}>
          <Icon name="doc" size={14} />
          {t.downloadTemplate}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
          hidden
          onChange={(e) => void onFile(e.target.files?.[0])}
        />
      </div>

      {notice && (
        <div
          role={notice.kind === 'error' ? 'alert' : 'status'}
          style={{
            fontSize: 12,
            padding: '9px 12px',
            borderRadius: 8,
            marginBottom: 14,
            color: notice.kind === 'error' ? 'var(--danger)' : 'var(--success)',
            background: notice.kind === 'error' ? 'var(--danger-bg)' : 'var(--success-bg)',
          }}
        >
          {notice.text}
        </div>
      )}

      {orders.map((o, i) => (
        <OrderCard
          key={o.key}
          index={i}
          order={o}
          todayStr={todayStr}
          onChange={(next) => setOrders((os) => os.map((x) => (x.key === o.key ? next : x)))}
          onRemove={() => setOrders((os) => os.filter((x) => x.key !== o.key))}
        />
      ))}
      {orders.length === 0 && (
        <div className="card" style={{ marginBottom: 16 }}>
          <p className="empty">{t.noBackdateRows}</p>
        </div>
      )}

      {orders.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 14, marginBottom: 28 }}>
          {badCount > 0 && <span style={{ fontSize: 12, color: 'var(--danger)' }}>{t.fixRowsFirst(badCount)}</span>}
          <span style={{ fontWeight: 800 }}>
            {t.total}: <span style={{ color: 'var(--accent)' }}>{pos.fmt(grandTotal)}</span>
          </span>
          <button type="button" className="btn btn--primary" disabled={busy || badCount > 0} onClick={() => void save()}>
            {busy ? t.savingBackdated : t.saveBackdated(orders.length)}
          </button>
        </div>
      )}

      <div className="card card--pad">
        <h3 className="card-title" style={{ margin: 0, marginBottom: 12 }}>
          {t.backdateHistory}
        </h3>
        {history.map((s) => (
          <div key={s.id} className="rank-row">
            <div>
              <div style={{ fontSize: 12.5, fontWeight: 700 }}>
                {s.items.map((it) => `${it.productName} × ${it.qty}`).join(', ')}
              </div>
              <div style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>
                {localDateStr(new Date(s.createdAt))} · {t.paymentMethods[s.paymentMethod]}
                {s.customerName ? ` · ${s.customerName}` : ''} · {s.ref}
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 12.5, fontWeight: 700 }}>{pos.fmt(s.total)}</span>
              {canDelete && (
                <button type="button" className="icon-btn icon-btn--danger" aria-label={`${t.actionsCol} ${s.ref}`} onClick={() => pos.deleteSale(s.id)}>
                  <Icon name="trash" size={13} />
                </button>
              )}
            </div>
          </div>
        ))}
        {history.length === 0 && <p className="empty">{t.noBackdateHistory}</p>}
      </div>
    </>
  );
}
