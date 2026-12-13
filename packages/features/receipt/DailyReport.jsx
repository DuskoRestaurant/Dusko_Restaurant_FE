// End-of-day summary at the cashier desk: money by method, refunds, bills written off and
// cancelled dishes for one day of the branch.
import './daily-report.css';
import { useEffect, useState } from 'react';
import { DataTable, Icon, MetricCard, MetricGrid, Tabs } from '@dusko/ui/react/components.jsx';

const money = value => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value || 0);
const clock = value => new Date(value).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
const METHODS = { CASH: 'Tiền mặt', POS_CARD: 'Thẻ', QR_BANKING: 'VNPay / chuyển khoản' };

export function DailyReport({ request, branchId }) {
  const [day, setDay] = useState(today), [reload, setReload] = useState(0), [tab, setTab] = useState('voids');
  const [state, setState] = useState({ loading: true, report: null, error: '' });
  useEffect(() => {
    let live = true;
    setState(current => ({ ...current, loading: true, error: '' }));
    request(`/api/staff/reports/daily?branchId=${branchId}&day=${day}`)
      .then(report => { if (live) setState({ loading: false, report, error: '' }); })
      .catch(error => { if (live) setState({ loading: false, report: null, error: error.message }); });
    return () => { live = false; };
  }, [request, branchId, day, reload]);
  const r = state.report;
  return (
    <section className="dr-report" aria-busy={state.loading ? 'true' : undefined}>
      <div className="dr-heading"><h2>Tổng kết ngày</h2>
        <div className="dr-controls"><input type="date" aria-label="Ngày tổng kết" data-dr="day" value={day} max={today()} onChange={event => event.target.value && setDay(event.target.value)} />
          <button type="button" data-dr="refresh" onClick={() => setReload(n => n + 1)}><Icon name="refresh" />Làm mới</button></div>
      </div>
      {state.error ? <p className="dr-error" role="alert">{state.error}</p> : null}
      {r ? <>
        <MetricGrid className="dr-metrics">
          <MetricCard label="Đã thu" value={money(r.collected)} layout="badge" tone="success" icon={<Icon name="wallet" />} />
          <MetricCard label="Hoàn tiền" value={money(r.refunded)} layout="badge" tone="warning" icon={<Icon name="receipt" />} />
          <MetricCard label="Thực thu" value={money(r.net)} layout="badge" tone="primary" icon={<Icon name="wallet" />} />
          <MetricCard label="Khách bỏ về" value={money(r.writtenOff)} layout="badge" tone="danger" icon={<Icon name="receipt" />} />
        </MetricGrid>
        <div className="dr-columns">
          <DataTable headers={['Phương thức', 'Số khoản', 'Số tiền']} caption="Thu theo phương thức">
            {r.methods.length ? r.methods.map(row => <tr key={row.method} data-dr-method={row.method}><td>{METHODS[row.method] || row.method}</td><td>{row.count}</td><td>{money(row.amount)}</td></tr>) : <tr><td colSpan={3}>Chưa có khoản thu</td></tr>}
          </DataTable>
          <dl className="dr-facts">
            <div><dt>Hóa đơn</dt><dd>{`${r.bills}${r.partialBills ? ` (${r.partialBills} trả riêng)` : ''}`}</dd></div>
            <div><dt>Tiền thối đã trả</dt><dd>{money(r.change)}</dd></div>
            <div><dt>Giảm giá</dt><dd>{money(r.discount)}</dd></div>
            <div><dt>Phụ thu</dt><dd>{money(r.surcharge)}</dd></div>
            <div><dt>Món hủy</dt><dd>{`${r.voids.portions} phần · ${money(r.voids.amount)}`}</dd></div>
            <div><dt>Ghi hao hụt</dt><dd>{`${r.voids.wastedPortions} phần`}</dd></div>
          </dl>
        </div>
        <Tabs label="Chi tiết trong ngày" idPrefix="dr-tab" panelId="dr-panel" value={tab} onChange={setTab}
          items={[{ id: 'voids', label: `Món hủy (${r.voids.items.length})` }, { id: 'refunds', label: `Hoàn tiền (${r.refunds.length})` }, { id: 'writeoffs', label: `Khách bỏ về (${r.writeOffs.length})` }]} />
        <div id="dr-panel" role="tabpanel" aria-labelledby={`dr-tab-${tab}`}>
          {tab === 'voids' ? <DataTable headers={['Giờ', 'Món', 'SL', 'Lý do', 'Người hủy', 'Thành tiền']}>
            {r.voids.items.length ? r.voids.items.map((row, i) => <tr key={i}><td>{clock(row.at)}</td><td>{row.product}{row.wasted ? <small> · hao hụt</small> : null}</td><td>{row.quantity}</td><td>{row.reason}</td><td>{row.by}</td><td>{money(row.amount)}</td></tr>) : <tr><td colSpan={6}>Không có món hủy</td></tr>}
          </DataTable> : null}
          {tab === 'refunds' ? <DataTable headers={['Giờ', 'Lý do', 'Hoàn bằng', 'Người làm', 'Duyệt', 'Số tiền']}>
            {r.refunds.length ? r.refunds.map(row => <tr key={row.id}><td>{clock(row.at)}</td><td>{row.reason}</td><td>{METHODS[row.method] || row.method}</td><td>{row.by}</td><td>{row.approvedBy}</td><td>{money(row.amount)}</td></tr>) : <tr><td colSpan={6}>Không có hoàn tiền</td></tr>}
          </DataTable> : null}
          {tab === 'writeoffs' ? <DataTable headers={['Giờ', 'Người ghi nhận', 'Duyệt', 'Số tiền']}>
            {r.writeOffs.length ? r.writeOffs.map(row => <tr key={row.id}><td>{clock(row.at)}</td><td>{row.by}</td><td>{row.approvedBy}</td><td>{money(row.amount)}</td></tr>) : <tr><td colSpan={4}>Không có khách bỏ về</td></tr>}
          </DataTable> : null}
        </div>
      </> : state.loading ? <p className="dr-loading">Đang tải tổng kết…</p> : null}
    </section>
  );
}
