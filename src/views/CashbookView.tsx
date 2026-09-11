import { useState } from 'react';
import { usePos } from '../store/PosContext';
import { drillLevelsFor, groupIntoBuckets, totalsFor, type CashBucket, type CashPeriodKey, type DrillLevel } from '../lib/cashbookStats';
import { today } from '../lib/format';
import { Icon } from '../components/ui/Icon';
import { EditDeleteActions } from '../components/ui/primitives';
import type { CashEntry } from '../types';

const PERIODS: CashPeriodKey[] = ['day', 'week', 'month', 'year'];
const BUCKET_COLS = '1.6fr 1fr 1fr 1fr';
const ENTRY_COLS = '1fr 1fr 1.4fr 1.4fr 1fr auto';

function AddEntryForm({ onClose }: { onClose: () => void }) {
  const pos = usePos();
  const { t } = pos;
  const [date, setDate] = useState(today());
  const [type, setType] = useState<'income' | 'expense'>('income');
  const [category, setCategory] = useState('');
  const [note, setNote] = useState('');
  const [amount, setAmount] = useState(0);

  const categoryOptions = pos.cashCategories.filter((c) => c.type === type);

  return (
    <form
      className="card card--pad"
      style={{ marginBottom: 16, display: 'flex', flexDirection: 'column', gap: 12 }}
      onSubmit={(e) => {
        e.preventDefault();
        if (amount <= 0) return;
        pos.addCashEntry({ date, type, category, note, amount });
        onClose();
      }}
    >
      <div style={{ display: 'flex', gap: 8 }}>
        <button
          type="button"
          className={`pill pill--sm${type === 'income' ? ' pill--active' : ''}`}
          onClick={() => {
            setType('income');
            setCategory('');
          }}
        >
          {t.income}
        </button>
        <button
          type="button"
          className={`pill pill--sm${type === 'expense' ? ' pill--active' : ''}`}
          onClick={() => {
            setType('expense');
            setCategory('');
          }}
        >
          {t.expense}
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <label>
          <span className="field-label field-label--xs" style={{ display: 'block' }}>
            {t.entryDate}
          </span>
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </label>
        <label>
          <span className="field-label field-label--xs" style={{ display: 'block' }}>
            {t.entryAmount}
          </span>
          <input
            className="input"
            type="number"
            step="any"
            min="0"
            value={amount}
            onChange={(e) => setAmount(Number(e.target.value))}
            required
          />
        </label>
        <label>
          <span className="field-label field-label--xs" style={{ display: 'block' }}>
            {t.entryCategory}
          </span>
          <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">—</option>
            {categoryOptions.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="field-label field-label--xs" style={{ display: 'block' }}>
            {t.entryNote}
          </span>
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
      </div>

      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
        <button type="button" className="btn btn--neutral" onClick={onClose}>
          {t.cancel}
        </button>
        <button type="submit" className="btn btn--primary">
          {t.save}
        </button>
      </div>
    </form>
  );
}

/** The flat, detailed entry table — used for the "day" period tab directly,
 * and nested inside the innermost expanded day row when drilling down from
 * week/month/year. */
function EntryList({ entries }: { entries: CashEntry[] }) {
  const pos = usePos();
  const { t } = pos;
  const canManage = pos.hasPerm('cashbook');
  const sorted = [...entries].sort((a, b) => (a.date < b.date ? 1 : -1));

  return (
    <div className="card table-list">
      <div className="grid-head" style={{ gridTemplateColumns: ENTRY_COLS, background: 'transparent', fontSize: 11.5, padding: '14px 20px' }}>
        <div>{t.entryDate}</div>
        <div>{t.entryType}</div>
        <div>{t.entryCategory}</div>
        <div>{t.entryNote}</div>
        <div className="num">{t.entryAmount}</div>
        {canManage && <div>{t.actionsCol}</div>}
      </div>

      {sorted.map((e) => (
        <div key={e.id} className="grid-row" style={{ gridTemplateColumns: ENTRY_COLS }}>
          <div style={{ color: 'var(--text-muted)' }}>{e.date}</div>
          <div style={{ color: e.type === 'income' ? 'var(--success)' : 'var(--danger)', fontWeight: 700 }}>
            {e.type === 'income' ? t.income : t.expense}
          </div>
          <div>{e.category || '—'}</div>
          <div className="truncate" style={{ color: 'var(--text-muted)' }}>
            {e.note || '—'}
          </div>
          <div className="num" style={{ fontWeight: 700 }}>
            {pos.fmt(e.amount)}
          </div>
          {canManage && (
            <button
              type="button"
              className="icon-btn icon-btn--danger"
              aria-label={`${t.actionsCol} ${e.category || e.date}`}
              onClick={() => pos.deleteCashEntry(e.id)}
            >
              <Icon name="trash" size={14} />
            </button>
          )}
        </div>
      ))}
      {sorted.length === 0 && <p className="empty">{t.noEntriesYet}</p>}
    </div>
  );
}

/** One row of a drill-down bucket (a month, week, or day summed total).
 * Clicking it expands into the next level down — either finer buckets
 * (indented, same grid) or, at the bottom, the actual entries. */
function BucketRow({ bucket, entries, levels, depth }: { bucket: CashBucket; entries: CashEntry[]; levels: DrillLevel[]; depth: number }) {
  const pos = usePos();
  const [expanded, setExpanded] = useState(false);
  const bucketEntries = entries.filter((e) => {
    const d = new Date(e.date);
    return d >= bucket.start && d < bucket.end;
  });
  const nextLevels = levels.slice(1);

  return (
    <>
      <button
        type="button"
        className="grid-row grid-row--hover"
        style={{ gridTemplateColumns: BUCKET_COLS, width: '100%', textAlign: 'left', border: 0, background: 'none', cursor: 'pointer', paddingLeft: 20 + depth * 18 }}
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
          <Icon name="chevronRight" size={12} strokeWidth={2} style={{ transform: expanded ? 'rotate(90deg)' : 'none', flex: 'none' }} />
          {bucket.label}
        </div>
        <div className="num" style={{ color: 'var(--success)' }}>
          {pos.fmt(bucket.income)}
        </div>
        <div className="num" style={{ color: 'var(--danger)' }}>
          {pos.fmt(bucket.expense)}
        </div>
        <div className="num" style={{ fontWeight: 700, color: bucket.net >= 0 ? 'var(--accent)' : 'var(--danger)' }}>
          {pos.fmt(bucket.net)}
        </div>
      </button>

      {expanded &&
        (nextLevels.length > 0 ? (
          groupIntoBuckets(bucketEntries, bucket.start, bucket.end, nextLevels[0]).map((b) => (
            <BucketRow key={b.key} bucket={b} entries={bucketEntries} levels={nextLevels} depth={depth + 1} />
          ))
        ) : (
          <div style={{ padding: '4px 20px 14px', paddingLeft: 20 + depth * 18 + 14 }}>
            <EntryList entries={bucketEntries} />
          </div>
        ))}
    </>
  );
}

function CashEntriesPanel() {
  const pos = usePos();
  const { t } = pos;
  const canManage = pos.hasPerm('cashbook');
  const [period, setPeriod] = useState<CashPeriodKey>('day');
  const [showForm, setShowForm] = useState(false);

  const totals = totalsFor(pos.cashEntries, period);
  const levels = drillLevelsFor(period);
  const rangeStart = (() => {
    const now = new Date();
    if (period === 'day') return new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (period === 'week') {
      const s = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      s.setDate(s.getDate() - ((s.getDay() + 6) % 7));
      return s;
    }
    if (period === 'month') return new Date(now.getFullYear(), now.getMonth(), 1);
    return new Date(now.getFullYear(), 0, 1);
  })();
  const rangeEnd = (() => {
    const now = new Date();
    if (period === 'day') {
      const e = new Date(rangeStart);
      e.setDate(e.getDate() + 1);
      return e;
    }
    if (period === 'week') {
      const e = new Date(rangeStart);
      e.setDate(e.getDate() + 7);
      return e;
    }
    if (period === 'month') return new Date(now.getFullYear(), now.getMonth() + 1, 1);
    return new Date(now.getFullYear() + 1, 0, 1);
  })();
  const entriesInRange = pos.cashEntries.filter((e) => {
    const d = new Date(e.date);
    return d >= rangeStart && d < rangeEnd;
  });

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 20, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 8 }}>
          {PERIODS.map((key) => (
            <button
              key={key}
              type="button"
              className={`pill${period === key ? ' pill--active' : ''}`}
              onClick={() => setPeriod(key)}
            >
              {t.periods[key]}
            </button>
          ))}
        </div>
        {canManage && (
          <button type="button" className="btn btn--primary" onClick={() => setShowForm((v) => !v)}>
            <Icon name="wallet" size={14} />+ {t.addEntry}
          </button>
        )}
      </div>

      {showForm && canManage && <AddEntryForm onClose={() => setShowForm(false)} />}

      <div className="kpis" style={{ marginBottom: 16 }}>
        <div className="card" style={{ padding: '18px 20px' }}>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '.03em', marginBottom: 8 }}>
            {t.totalIncome}
          </div>
          <div className="display" style={{ fontSize: 20, color: 'var(--success)' }}>
            {pos.fmt(totals.income)}
          </div>
        </div>
        <div className="card" style={{ padding: '18px 20px' }}>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '.03em', marginBottom: 8 }}>
            {t.totalExpense}
          </div>
          <div className="display" style={{ fontSize: 20, color: 'var(--danger)' }}>
            {pos.fmt(totals.expense)}
          </div>
        </div>
        <div className="card" style={{ padding: '18px 20px' }}>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '.03em', marginBottom: 8 }}>
            {t.netCashflow}
          </div>
          <div className="display" style={{ fontSize: 20, color: totals.net >= 0 ? 'var(--accent)' : 'var(--danger)' }}>
            {pos.fmt(totals.net)}
          </div>
        </div>
      </div>

      {levels.length === 0 ? (
        <EntryList entries={entriesInRange} />
      ) : (
        <div className="card table-list">
          <div className="grid-head" style={{ gridTemplateColumns: BUCKET_COLS, background: 'transparent', fontSize: 11.5, padding: '14px 20px' }}>
            <div>{t.periodCol}</div>
            <div className="num">{t.totalIncome}</div>
            <div className="num">{t.totalExpense}</div>
            <div className="num">{t.netCashflow}</div>
          </div>
          {groupIntoBuckets(entriesInRange, rangeStart, rangeEnd, levels[0]).map((b) => (
            <BucketRow key={b.key} bucket={b} entries={entriesInRange} levels={levels} depth={0} />
          ))}
        </div>
      )}
    </>
  );
}

function CashCategoriesPanel() {
  const pos = usePos();
  const { t } = pos;
  const canManage = pos.hasPerm('cashbook');
  const cols = canManage ? '2fr 1fr 1fr' : '2fr 1fr';

  return (
    <>
      {canManage && (
        <button
          type="button"
          className="btn btn--primary"
          style={{ marginBottom: 16, fontSize: 13 }}
          onClick={() => pos.openModal({ type: 'cashCategory', mode: 'add', data: { name: '', type: 'expense' } })}
        >
          + {t.addCashCategory}
        </button>
      )}

      <div className="card table-list">
        <div className="grid-head" style={{ gridTemplateColumns: cols, background: 'transparent', fontSize: 11.5, padding: '14px 20px' }}>
          <div>{t.categoryName}</div>
          <div>{t.entryType}</div>
          {canManage && <div>{t.actionsCol}</div>}
        </div>

        {pos.cashCategories.map((c) => (
          <div key={c.id} className="grid-row" style={{ gridTemplateColumns: cols }}>
            <div style={{ fontWeight: 700 }}>{c.name}</div>
            <div style={{ color: c.type === 'income' ? 'var(--success)' : 'var(--danger)', fontWeight: 700 }}>
              {c.type === 'income' ? t.income : t.expense}
            </div>
            {canManage && (
              <EditDeleteActions
                editLabel={`${t.save} ${c.name}`}
                deleteLabel={`${t.actionsCol} ${c.name}`}
                onEdit={() => pos.openModal({ type: 'cashCategory', mode: 'edit', data: { id: c.id, name: c.name, type: c.type } })}
                onDelete={() => pos.deleteCashCategory(c.id)}
              />
            )}
          </div>
        ))}
        {pos.cashCategories.length === 0 && <p className="empty">{t.noCashCategoriesYet}</p>}
      </div>
    </>
  );
}

export function CashbookView() {
  const pos = usePos();
  return pos.cashbookTab === 'entries' ? <CashEntriesPanel /> : <CashCategoriesPanel />;
}
