import { useState } from 'react';
import { exportCSV, exportPDF } from '../lib/export';
import { itemSalesForDay, localDateStr } from '../lib/salesStats';
import { usePos } from '../store/PosContext';
import type { Sale } from '../store/queries/useSales';
import { SaleEditModal } from '../components/modals/SaleEditModal';
import { useSalesStats } from '../hooks/useSalesStats';
import { Icon } from '../components/ui/Icon';

function ReportTable({
  title,
  cols,
  gridTemplate,
  rows,
  align,
}: {
  title: string;
  cols: string[];
  gridTemplate: string;
  rows: (string | number)[][];
  align: ('left' | 'right')[];
}) {
  return (
    <div className="card card--pad">
      <h3 className="card-title" style={{ margin: 0, marginBottom: 12 }}>
        {title}
      </h3>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: gridTemplate,
          gap: 16,
          padding: '8px 0',
          fontSize: 11,
          fontWeight: 700,
          color: 'var(--text-dim)',
          textTransform: 'uppercase',
          borderBottom: '1px solid var(--border-soft)',
        }}
      >
        {cols.map((c, i) => (
          <div key={c} style={{ textAlign: align[i] }}>
            {c}
          </div>
        ))}
      </div>
      {rows.map((r, ri) => (
        <div
          key={ri}
          style={{
            display: 'grid',
            gridTemplateColumns: gridTemplate,
            gap: 16,
            padding: '9px 0',
            fontSize: 13,
            borderBottom: '1px solid var(--border-hair)',
          }}
        >
          {r.map((cell, ci) => (
            <div
              key={ci}
              style={{
                textAlign: align[ci],
                fontWeight: ci === 0 || ci === r.length - 1 ? 700 : 400,
                color: ci === 0 || ci === r.length - 1 ? 'var(--text)' : 'var(--text-muted)',
              }}
            >
              {cell}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Delivery-platform orders stand out in the report: Grab in green,
 * LINE MAN in blue. Matches loosely (case, spaces, hyphens, Thai spelling)
 * since the name is typed freely at checkout. */
function customerStyle(name: string): { color?: string; fontWeight?: number } {
  const n = name.toLowerCase().replace(/[\s\-_.]/g, '');
  if (n.includes('grab') || n.includes('แกร็บ') || n.includes('แกรบ')) return { color: '#00B14F', fontWeight: 700 };
  if (n.includes('lineman') || n.includes('ไลน์แมน') || n.includes('ไลน์แมน')) return { color: '#1E6BD6', fontWeight: 700 };
  return {};
}

/** One order (sale) inside an expanded day — click to see its items. */
function OrderRow({ sale }: { sale: Sale }) {
  const pos = usePos();
  const { t } = pos;
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  // Matches RLS: only the Owner may delete (sales_delete) or edit (update_sale).
  const isOwner = pos.currentUser?.role === 'Owner';
  const d = new Date(sale.createdAt);
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const qty = sale.items.reduce((n, it) => n + it.qty, 0);

  return (
    <div style={{ borderTop: '1px solid var(--border-hair)' }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        style={{
          display: 'grid',
          gridTemplateColumns: '16px 56px 1.2fr 1.4fr 0.9fr 0.6fr 1fr',
          gap: 12,
          alignItems: 'center',
          width: '100%',
          padding: '9px 12px 9px 36px',
          border: 0,
          background: open ? 'var(--bg-subtle)' : 'none',
          textAlign: 'left',
          cursor: 'pointer',
          fontSize: 12.5,
          color: 'var(--text)',
        }}
      >
        <Icon name="chevronRight" size={11} strokeWidth={2} style={{ transform: open ? 'rotate(90deg)' : 'none' }} />
        <span style={{ color: 'var(--text-muted)' }}>{time}</span>
        <span style={{ fontWeight: 700 }}>{sale.ref}</span>
        <span style={{ minWidth: 0 }}>
          <span className="truncate" style={{ display: 'block', ...customerStyle(sale.customerName) }}>{sale.customerName || '—'}</span>
          {sale.note && (
            <span className="truncate" style={{ display: 'block', fontSize: 11, color: 'var(--text-dim)' }}>
              {t.saleNote}: {sale.note}
            </span>
          )}
        </span>
        <span style={{ color: 'var(--text-muted)' }}>{t.paymentMethods[sale.paymentMethod]}</span>
        <span className="num" style={{ color: 'var(--text-muted)' }}>{qty}</span>
        <span className="num" style={{ fontWeight: 700 }}>{pos.fmt(sale.total)}</span>
      </button>

      {open && (
        <div style={{ padding: '4px 12px 12px 72px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase' }}>{t.orderItems}</div>
            {isOwner && (
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setEditing(true)}>
                  <Icon name="edit" size={12} />
                  {t.editOrder}
                </button>
                <button type="button" className="btn btn--danger-outline btn--sm" onClick={() => pos.deleteSale(sale.id)}>
                  <Icon name="trash" size={12} />
                  {t.deleteOrder}
                </button>
              </div>
            )}
          </div>
          {sale.items.map((it, i) => (
            <div
              key={i}
              style={{ display: 'grid', gridTemplateColumns: '2fr 0.6fr 1fr 1fr', gap: 12, padding: '5px 0', fontSize: 12.5, borderBottom: '1px dashed var(--border-hair)' }}
            >
              <span>{it.productName}</span>
              <span className="num">× {it.qty}</span>
              <span className="num" style={{ color: 'var(--text-muted)' }}>{pos.fmt(it.unitPrice)}</span>
              <span className="num" style={{ fontWeight: 700 }}>{pos.fmt(it.lineTotal)}</span>
            </div>
          ))}
        </div>
      )}
      {editing && <SaleEditModal sale={sale} onClose={() => setEditing(false)} />}
    </div>
  );
}

/** One day in the daily report — click to list that day's orders. */
function DayRow({ date, sales }: { date: string; sales: Sale[] }) {
  const pos = usePos();
  const [open, setOpen] = useState(false);
  const revenue = sales.reduce((n, s) => n + s.total, 0);
  const [y, m, dd] = date.split('-').map(Number);
  const weekday = new Date(y, m - 1, dd).toLocaleDateString(pos.lang === 'th' ? 'th-TH' : 'en-GB', { weekday: 'short' });

  return (
    <div style={{ borderBottom: '1px solid var(--border-hair)' }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        disabled={sales.length === 0}
        style={{
          display: 'grid',
          gridTemplateColumns: '16px 1fr 1fr 1fr',
          gap: 16,
          alignItems: 'center',
          width: '100%',
          padding: '11px 12px',
          border: 0,
          background: 'none',
          textAlign: 'left',
          cursor: sales.length ? 'pointer' : 'default',
          fontSize: 13,
          color: 'var(--text)',
        }}
      >
        <Icon
          name="chevronRight"
          size={12}
          strokeWidth={2}
          style={{ transform: open ? 'rotate(90deg)' : 'none', opacity: sales.length ? 1 : 0.25 }}
        />
        <span style={{ fontWeight: 700 }}>
          {date} <span style={{ fontWeight: 400, color: 'var(--text-dim)' }}>({weekday})</span>
        </span>
        <span className="num" style={{ color: 'var(--text-muted)' }}>{sales.length}</span>
        <span className="num" style={{ fontWeight: 700 }}>{pos.fmt(revenue)}</span>
      </button>
      {open && sales.map((s) => <OrderRow key={s.id} sale={s} />)}
    </div>
  );
}

export function ReportsView() {
  const pos = usePos();
  const { t } = pos;
  const isOwner = pos.currentUser?.role === 'Owner';
  const showFull = pos.currentUser?.role !== 'Cashier';
  const tab = (pos.reportTab === 'monthly' || pos.reportTab === 'yearly') && !showFull ? 'daily' : pos.reportTab;

  const stats = useSalesStats();
  // Daily report: 7 days ending on dailyEnd (newest first), each with
  // that day's orders, newest first — drives both the drill-down and CSV.
  const [dailyEnd, setDailyEnd] = useState(() => localDateStr(new Date()));
  const todayStr = localDateStr(new Date());
  const dailyDays = Array.from({ length: 7 }, (_, i) => {
    const [y, m, d] = dailyEnd.split('-').map(Number);
    const date = localDateStr(new Date(y, m - 1, d - i));
    const sales = pos.sales
      .filter((s) => localDateStr(new Date(s.createdAt)) === date)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    return { date, sales };
  });
  const shiftDailyEnd = (days: number) => {
    const [y, m, d] = dailyEnd.split('-').map(Number);
    const next = localDateStr(new Date(y, m - 1, d + days));
    setDailyEnd(next > todayStr ? todayStr : next);
  };
  const dailyRows = dailyDays.map(({ date, sales }) => [date, sales.length, pos.fmt(sales.reduce((n, s) => n + s.total, 0))]);
  const monthlyRows = stats.monthlyRows.map(([m, rev]) => [m, pos.fmt(rev)]);
  const yearlyRows = stats.yearlyRows.map(([y, rev]) => [y, pos.fmt(rev)]);
  const stockRows = pos.products.map((p) => [p.name, `${p.stock} ${p.unit}`, pos.fmt(p.price * p.stock)]);
  const movementRows = pos.movements.slice(0, 20);

  const [itemDate, setItemDate] = useState(() => localDateStr(new Date()));
  const itemSales = itemSalesForDay(pos.sales, itemDate);
  const itemTotalQty = itemSales.reduce((n, r) => n + r.qty, 0);
  const itemTotalSales = itemSales.reduce((n, r) => n + r.total, 0);
  const shiftItemDate = (days: number) => {
    const [y, m, d] = itemDate.split('-').map(Number);
    setItemDate(localDateStr(new Date(y, m - 1, d + days)));
  };

  const exportCurrent = () => {
    const map = {
      daily: [t.dailySales, [t.colDate, t.colOrders, t.colRevenue], dailyRows],
      items: [
        `${t.itemSalesReport} ${itemDate}`,
        ['#', t.colItem, t.colQtySold, t.colTotalSales],
        itemSales.map((r, i) => [i + 1, r.name, r.qty, r.total.toFixed(2)]),
      ],
      monthly: [t.monthlySales, [t.colMonth, t.colRevenue], monthlyRows],
      yearly: [t.yearlySales, [t.colYear, t.colRevenue], yearlyRows],
      stock: [t.stockReport, [t.colItem, t.colQty, t.colValue], stockRows],
      movement: [
        t.movementReport,
        [t.colTime, t.colItem, t.colType, t.colQty],
        movementRows.map((m) => [m.ts, m.item, m.qty >= 0 ? t.moveIn : t.moveOut, `${m.qty >= 0 ? '+' : ''}${m.qty} ${m.unit}`]),
      ],
    } as const;
    const [name, headers, rows] = map[tab];
    exportCSV(`${name.replace(/\s+/g, '_')}.csv`, [...headers], rows as (string | number)[][]);
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginBottom: 14 }}>
        {isOwner && (
          <button
            type="button"
            className="btn btn--danger-outline"
            onClick={() => pos.requestConfirm(t.confirmResetMsg, pos.resetData)}
          >
            <Icon name="reset" size={14} />
            {t.resetData}
          </button>
        )}
        <button type="button" className="btn btn--ghost" onClick={exportPDF}>
          <Icon name="doc" size={14} />
          PDF
        </button>
        <button type="button" className="btn btn--ghost" onClick={exportCurrent}>
          <Icon name="sheet" size={14} />
          Excel
        </button>
      </div>

      {tab === 'daily' && (
        <div className="card card--pad">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
            <h3 className="card-title" style={{ margin: 0 }}>
              {t.dailySales}
            </h3>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: 'var(--text-muted)' }}>
              <button type="button" className="icon-btn" aria-label={t.prevWeek} onClick={() => shiftDailyEnd(-7)}>
                <Icon name="chevronLeft" size={14} />
              </button>
              <span>
                {dailyDays[6].date} – {dailyDays[0].date}
              </span>
              <button type="button" className="icon-btn" aria-label={t.nextWeek} disabled={dailyEnd >= todayStr} onClick={() => shiftDailyEnd(7)}>
                <Icon name="chevronRight" size={14} />
              </button>
            </div>
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '16px 1fr 1fr 1fr',
              gap: 16,
              padding: '8px 12px',
              fontSize: 11,
              fontWeight: 700,
              color: 'var(--text-dim)',
              textTransform: 'uppercase',
              borderBottom: '1px solid var(--border-soft)',
            }}
          >
            <span />
            <span>{t.colDate}</span>
            <span className="num">{t.colOrders}</span>
            <span className="num">{t.colRevenue}</span>
          </div>
          {dailyDays.map(({ date, sales }) => (
            <DayRow key={date} date={date} sales={sales} />
          ))}
        </div>
      )}
      {tab === 'items' && (
        <div className="card card--pad">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
            <h3 className="card-title" style={{ margin: 0 }}>
              {t.itemSalesReport}
            </h3>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button type="button" className="icon-btn" aria-label={t.prevDay} onClick={() => shiftItemDate(-1)}>
                <Icon name="chevronLeft" size={14} />
              </button>
              <input className="input input--sm" type="date" value={itemDate} onChange={(e) => e.target.value && setItemDate(e.target.value)} />
              <button type="button" className="icon-btn" aria-label={t.nextDay} onClick={() => shiftItemDate(1)}>
                <Icon name="chevronRight" size={14} />
              </button>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '40px 2fr 1fr 1fr',
              gap: 16,
              padding: '8px 0',
              fontSize: 11,
              fontWeight: 700,
              color: 'var(--text-dim)',
              textTransform: 'uppercase',
              borderBottom: '1px solid var(--border-soft)',
            }}
          >
            <div>#</div>
            <div>{t.colItem}</div>
            <div className="num">{t.colQtySold}</div>
            <div className="num">{t.colTotalSales}</div>
          </div>
          {itemSales.map((r, i) => (
            <div
              key={r.name + i}
              style={{ display: 'grid', gridTemplateColumns: '40px 2fr 1fr 1fr', gap: 16, padding: '9px 0', fontSize: 13, borderBottom: '1px solid var(--border-hair)' }}
            >
              <div style={{ color: 'var(--text-dim)', fontWeight: 700 }}>{i + 1}</div>
              <div style={{ fontWeight: 700 }}>{r.name}</div>
              <div className="num">{r.qty}</div>
              <div className="num" style={{ fontWeight: 700 }}>
                {pos.fmt(r.total)}
              </div>
            </div>
          ))}
          {itemSales.length === 0 ? (
            <p className="empty">{t.noSalesYet}</p>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: '40px 2fr 1fr 1fr', gap: 16, padding: '12px 0 0', fontSize: 13.5, fontWeight: 800 }}>
              <div />
              <div>{t.total}</div>
              <div className="num">{itemTotalQty}</div>
              <div className="num" style={{ color: 'var(--accent)' }}>
                {pos.fmt(itemTotalSales)}
              </div>
            </div>
          )}
        </div>
      )}
      {tab === 'monthly' && (
        <ReportTable title={t.monthlySales} cols={[t.colMonth, t.colRevenue]} gridTemplate="1fr 1fr" rows={monthlyRows} align={['left', 'right']} />
      )}
      {tab === 'yearly' && (
        <ReportTable title={t.yearlySales} cols={[t.colYear, t.colRevenue]} gridTemplate="1fr 1fr" rows={yearlyRows} align={['left', 'right']} />
      )}
      {tab === 'stock' && (
        <ReportTable title={t.stockReport} cols={[t.colItem, t.colQty, t.colValue]} gridTemplate="2fr 1fr 1fr" rows={stockRows} align={['left', 'right', 'right']} />
      )}
      {tab === 'movement' && (
        <div className="card card--pad">
          <h3 className="card-title" style={{ margin: 0, marginBottom: 12 }}>
            {t.movementReport}
          </h3>
          {movementRows.map((m, i) => {
            const color = m.qty >= 0 ? 'var(--success)' : 'var(--danger)';
            return (
              <div key={i} className="rank-row">
                <div>
                  <div style={{ fontSize: 12.5, fontWeight: 700 }}>{m.item}</div>
                  <div style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>
                    {m.ts} · <span style={{ color }}>{m.qty >= 0 ? t.moveIn : t.moveOut}</span>
                  </div>
                </div>
                <div style={{ fontSize: 12.5, fontWeight: 700, color, textAlign: 'right' }}>
                  {m.qty >= 0 ? '+' : ''}
                  {m.qty} {m.unit}
                </div>
              </div>
            );
          })}
          {movementRows.length === 0 && <p className="empty">{t.noCompletedDocs}</p>}
        </div>
      )}
    </div>
  );
}
