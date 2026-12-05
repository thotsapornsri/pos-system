import { useRef, useState } from 'react';
import { usePos } from '../store/PosContext';
import { Icon } from '../components/ui/Icon';
import { exportCSV } from '../lib/export';
import { localDateStr } from '../lib/salesStats';
import { newRowKey, readSpreadsheet, rowError, rowsFromSheet, type BackdateRow, type PaymentKey } from '../lib/backdate';

const COLS = '150px minmax(180px, 2fr) 90px 120px 130px 120px 40px';
const PAYMENTS: PaymentKey[] = ['cash', 'card', 'bank'];

export function BackdateSalesView() {
  const pos = usePos();
  const { t } = pos;
  const fileRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<BackdateRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const todayStr = localDateStr(new Date());
  const errors = rows.map((r) => rowError(r, todayStr));
  const badCount = errors.filter(Boolean).length;
  const totalQty = rows.reduce((n, r) => n + (r.qty > 0 ? r.qty : 0), 0);
  const totalAmount = rows.reduce((n, r) => n + (r.qty > 0 && r.unitPrice >= 0 ? r.qty * r.unitPrice : 0), 0);

  const patch = (key: string, p: Partial<BackdateRow>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p } : r)));

  const addRow = () => {
    // Default the new row's date to the previous row's, so keying in a run
    // of items for the same day doesn't mean re-picking the date each time.
    const last = rows[rows.length - 1];
    setRows((rs) => [
      ...rs,
      { key: newRowKey(), date: last?.date ?? todayStr, productId: null, productText: '', qty: 1, unitPrice: 0, payment: last?.payment ?? 'cash' },
    ]);
    setNotice(null);
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setNotice(null);
    try {
      const sheet = await readSpreadsheet(file);
      const loaded = rowsFromSheet(sheet, pos.products);
      const bad = loaded.filter((r) => rowError(r, todayStr)).length;
      setRows((rs) => [...rs, ...loaded]);
      setNotice({ kind: bad ? 'error' : 'ok', text: t.importedRows(loaded.length, bad) });
    } catch (err) {
      setNotice({ kind: 'error', text: t.fileReadFailed(err instanceof Error ? err.message : String(err)) });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const downloadTemplate = () => {
    const sample = pos.products.slice(0, 2);
    exportCSV(
      'backdated-sales-template.csv',
      [...t.templateHeaders],
      sample.length
        ? sample.map((p, i) => [todayStr, p.code, i + 1, p.price, 'cash'])
        : [[todayStr, 'PRD-001', 1, '', 'cash']],
    );
  };

  const save = async () => {
    if (badCount > 0 || rows.length === 0) return;
    setBusy(true);
    setNotice(null);
    const { saved, error } = await pos.recordBackdatedSales(rows);
    setBusy(false);
    if (error) {
      // Drop only what made it in, so a retry doesn't double-record them.
      setRows((rs) => rs.slice(saved));
      setNotice({ kind: 'error', text: t.backdatePartial(saved, error) });
    } else {
      setRows([]);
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
        <button type="button" className="btn btn--primary" onClick={addRow}>
          + {t.addRow}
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

      <div className="card table-list" style={{ marginBottom: 16, overflowX: 'auto' }}>
        <div className="grid-head" style={{ gridTemplateColumns: COLS, background: 'transparent', fontSize: 11.5, padding: '14px 20px' }}>
          <div>{t.colSaleDate}</div>
          <div>{t.colProduct}</div>
          <div className="num">{t.colQtySold}</div>
          <div className="num">{t.colUnitPrice}</div>
          <div>{t.colPayment}</div>
          <div className="num">{t.lineTotal}</div>
          <div />
        </div>

        {rows.map((r, i) => {
          const err = errors[i];
          return (
            <div key={r.key} style={{ borderBottom: '1px solid var(--border-hair)', background: err ? 'var(--danger-bg)' : undefined }}>
              <div style={{ display: 'grid', gridTemplateColumns: COLS, gap: 12, alignItems: 'center', padding: '10px 20px' }}>
                <input
                  className="input input--xs"
                  type="date"
                  max={todayStr}
                  value={r.date}
                  aria-label={t.colSaleDate}
                  onChange={(e) => patch(r.key, { date: e.target.value })}
                />
                <div>
                  <select
                    className="input input--xs"
                    value={r.productId ?? ''}
                    aria-label={t.colProduct}
                    onChange={(e) => {
                      const p = pos.products.find((x) => x.id === Number(e.target.value));
                      patch(r.key, { productId: p?.id ?? null, unitPrice: p?.price ?? 0 });
                    }}
                  >
                    <option value="">{t.chooseProduct}</option>
                    {pos.products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code} — {p.name}
                      </option>
                    ))}
                  </select>
                  {r.productId == null && r.productText && (
                    <div style={{ fontSize: 10.5, color: 'var(--text-dim)', marginTop: 3 }}>“{r.productText}”</div>
                  )}
                </div>
                <input
                  className="input input--xs input--right"
                  type="number"
                  min="0"
                  step="any"
                  value={Number.isNaN(r.qty) ? '' : r.qty}
                  aria-label={t.colQtySold}
                  onChange={(e) => patch(r.key, { qty: e.target.value === '' ? NaN : Number(e.target.value) })}
                />
                <input
                  className="input input--xs input--right"
                  type="number"
                  min="0"
                  step="any"
                  value={Number.isNaN(r.unitPrice) ? '' : r.unitPrice}
                  aria-label={t.colUnitPrice}
                  onChange={(e) => patch(r.key, { unitPrice: e.target.value === '' ? NaN : Number(e.target.value) })}
                />
                <select
                  className="input input--xs"
                  value={r.payment}
                  aria-label={t.colPayment}
                  onChange={(e) => patch(r.key, { payment: e.target.value as PaymentKey })}
                >
                  {PAYMENTS.map((k) => (
                    <option key={k} value={k}>
                      {t.paymentMethods[k]}
                    </option>
                  ))}
                </select>
                <div className="num" style={{ fontWeight: 700 }}>
                  {r.qty > 0 && r.unitPrice >= 0 ? pos.fmt(r.qty * r.unitPrice) : '—'}
                </div>
                <button
                  type="button"
                  className="icon-btn icon-btn--plain"
                  aria-label={`${t.actionsCol} ${i + 1}`}
                  onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                >
                  <Icon name="trash" size={14} />
                </button>
              </div>
              {err && <div style={{ fontSize: 11, color: 'var(--danger)', padding: '0 20px 8px' }}>{t.rowErrors[err]}</div>}
            </div>
          );
        })}
        {rows.length === 0 && <p className="empty">{t.noBackdateRows}</p>}

        {rows.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: COLS, gap: 12, padding: '12px 20px', fontWeight: 800, fontSize: 13.5 }}>
            <div />
            <div>{t.total}</div>
            <div className="num">{totalQty}</div>
            <div />
            <div />
            <div className="num" style={{ color: 'var(--accent)' }}>
              {pos.fmt(totalAmount)}
            </div>
            <div />
          </div>
        )}
      </div>

      {rows.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 12, marginBottom: 28 }}>
          {badCount > 0 && <span style={{ fontSize: 12, color: 'var(--danger)' }}>{t.fixRowsFirst(badCount)}</span>}
          <button type="button" className="btn btn--primary" disabled={busy || badCount > 0} onClick={() => void save()}>
            {busy ? t.savingBackdated : t.saveBackdated(rows.length)}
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
                {localDateStr(new Date(s.createdAt))} · {t.paymentMethods[s.paymentMethod]} · {s.ref}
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
