import { useEffect, useState } from 'react';
import { usePos } from '../store/PosContext';
import { parsePromptPayId } from '../lib/promptpay';
import { PromptPayQr } from '../components/PromptPayQr';
import type { StorePayment } from '../store/queries/useStorePayment';

export function PaymentSettingsCard() {
  const pos = usePos();
  const { t } = pos;
  const canEdit = pos.hasPerm('settings');
  const [form, setForm] = useState<StorePayment>(pos.storePayment);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Re-sync once the saved values arrive from the server.
  useEffect(() => setForm(pos.storePayment), [pos.storePayment]);

  const dirty = JSON.stringify(form) !== JSON.stringify(pos.storePayment);
  const ppInvalid = form.promptPayId.trim() !== '' && !parsePromptPayId(form.promptPayId);
  const field = (key: keyof StorePayment, label: string, inputMode?: 'numeric') => (
    <label>
      <span className="field-label" style={{ display: 'block' }}>
        {label}
      </span>
      <input
        className="input"
        value={form[key]}
        inputMode={inputMode}
        disabled={!canEdit}
        onChange={(e) => {
          setForm((f) => ({ ...f, [key]: e.target.value }));
          setMsg(null);
        }}
      />
    </label>
  );

  return (
    <section className="card card--pad-lg" style={{ gridColumn: '1 / -1' }}>
      <h2 className="card-title" style={{ margin: 0, marginBottom: 4 }}>
        {t.paymentSettings}
      </h2>
      <p className="card-sub" style={{ margin: 0, marginBottom: 16 }}>
        {t.paymentSettingsDesc}
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 200px', gap: 20, alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {field('promptPayId', t.promptPayIdLabel, 'numeric')}
          {ppInvalid && <div style={{ fontSize: 11.5, color: 'var(--danger)', marginTop: -6 }}>{t.promptPayInvalid}</div>}
          {field('accountName', t.accountNameLabel)}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            {field('bankName', t.bankNameLabel)}
            {field('accountNo', t.accountNoLabel, 'numeric')}
          </div>
          {msg && (
            <div style={{ fontSize: 12, color: msg.ok ? 'var(--success)' : 'var(--danger)' }} role={msg.ok ? 'status' : 'alert'}>
              {msg.text}
            </div>
          )}
          {canEdit && dirty && (
            <button
              type="button"
              className="btn btn--primary"
              disabled={busy || ppInvalid}
              onClick={async () => {
                setBusy(true);
                const err = await pos.saveStorePayment(form);
                setBusy(false);
                setMsg(err ? { ok: false, text: `${t.saveFailed} ${err}` } : { ok: true, text: t.savedOk });
              }}
            >
              {t.save}
            </button>
          )}
        </div>
        <div style={{ textAlign: 'center' }}>
          <PromptPayQr promptPayId={form.promptPayId} size={180} />
          {parsePromptPayId(form.promptPayId) && <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 6 }}>{t.qrPreview}</div>}
        </div>
      </div>
    </section>
  );
}
