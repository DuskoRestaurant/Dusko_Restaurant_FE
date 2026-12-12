// Tổng quan: the branch at a glance for the manager — today's core numbers, the work waiting
// right now (each row opens the page that handles it) and how the tables are used.
import { money, number } from '@dusko/core/api.js';
import { Icon, MetricCard, MetricGrid, ToneBadge } from '@dusko/ui/react/components.jsx';
import { tableStatus } from '@dusko/features/service/service-tables.js';
import { Btn, PageTitle } from './kit.jsx';

const LATE_KITCHEN_MS = 60 * 60 * 1000; // same rule as the kitchen screen: waiting an hour needs a check
const sum = (rows, read) => rows.reduce((total, row) => total + (Number(read(row)) || 0), 0);
const percent = (part, whole) => whole ? Math.round(part * 100 / whole) : 0;

/** Work waiting now, most urgent first; rows with nothing to do are left out. */
export function overviewTasks({ dashboard = {}, batches = [], tables = null }, now = Date.now()) {
  const rows = tables || [];
  const bills = rows.filter(t => t.billRequested).length;
  const help = sum(rows, t => Math.max(0, (Number(t.serviceRequestCount) || 0) - (t.billRequested ? 1 : 0)));
  const confirm = sum(rows, t => t.unconfirmedOrderCount);
  const ready = sum(rows, t => t.readyQuantity);
  const late = batches.filter(b => b.status === 'SCHEDULED' && now - Date.parse(b.scheduledTime) >= LATE_KITCHEN_MS).length;
  const low = Number(dashboard.lowStockCount) || 0;
  const lowNames = (dashboard.lowStockItems || []).slice(0, 3).map(item => item.name).join(', ');
  return [
    { id: 'bill', count: bills, label: 'Bàn gọi thanh toán', detail: 'Thu ngân cần tính tiền', tone: 'violet', page: 'orders' },
    { id: 'help', count: help, label: 'Yêu cầu hỗ trợ tại bàn', detail: 'Khách đang chờ nhân viên', tone: 'warning', page: 'orders' },
    { id: 'confirm', count: confirm, label: 'Đơn QR chờ xác nhận', detail: 'Chưa chuyển xuống bếp', tone: 'warning', page: 'orders' },
    { id: 'ready', count: ready, label: 'Món sẵn sàng chưa mang ra', detail: 'Bếp đã làm xong', tone: 'warning', page: 'orders' },
    { id: 'kitchen', count: late, label: 'Mẻ bếp chờ quá 60 phút', detail: 'Cần kiểm tra với bếp', tone: 'danger', page: 'kitchen' },
    { id: 'stock', count: low, label: 'Nguyên liệu dưới mức nhắc', detail: lowNames || 'Cần nhập thêm', tone: 'danger', page: 'inventory' },
  ].filter(task => task.count > 0);
}

/** Tables per status, in the same palette as the service board. */
export function tableMix(tables) {
  const order = [['pay', 'Chờ thanh toán', 'violet'], ['attention', 'Cần xử lý', 'warning'], ['serving', 'Đang phục vụ', 'primary'], ['reserved', 'Đặt trước', 'info'], ['empty', 'Trống', 'neutral']];
  const counts = Object.fromEntries(order.map(([key]) => [key, 0]));
  for (const table of tables) counts[tableStatus(table, true).key]++;
  return order.map(([key, label, tone]) => ({ key, label, tone, count: counts[key] }));
}

export function OverviewPage({ engine }) {
  const { dashboard: d = {}, batches = [], tables = null } = engine.state.data;
  const revenue = Number(d.todayRevenue) || 0, paid = Number(d.totalOrdersCount) || 0;
  const busy = tables ? tables.filter(t => t.status === 'SERVING') : [];
  const seats = tables ? sum(tables, t => t.seatingCapacity) : 0, guests = sum(busy, t => t.partySize);
  const tasks = overviewTasks({ dashboard: d, batches, tables });
  const mix = tables ? tableMix(tables) : [];
  return <>
    <PageTitle heading="Tổng quan vận hành" tools={<Btn label="Làm mới" action="reload" kind="secondary" />} />
    <MetricGrid className="overview-metrics">
      <MetricCard label="Doanh thu hôm nay" value={money(revenue)} description={`${number(paid)} đơn đã thanh toán`} icon={<Icon name="wallet" />} layout="badge" tint="teal" />
      <MetricCard label="Giá trị trung bình mỗi đơn" value={paid ? money(Math.round(revenue / paid)) : '—'} description={paid ? 'Trên các đơn đã thanh toán' : 'Chưa có đơn thanh toán'} icon={<Icon name="receipt" />} layout="badge" tint="blue" />
      <MetricCard label="Bàn đang phục vụ" value={tables ? `${busy.length}/${tables.length}` : '—'} description={tables ? `${percent(busy.length, tables.length)}% số bàn` : 'Chưa đọc được danh sách bàn'} icon={<Icon name="table" />} layout="badge" tint="amber" />
      <MetricCard label="Khách đang ngồi" value={tables ? number(guests) : '—'} description={tables ? `${percent(guests, seats)}% sức chứa ${number(seats)} chỗ` : ''} icon={<Icon name="users" />} layout="badge" tint="violet" />
    </MetricGrid>
    <div className="overview-board">
      <section className="panel overview-tasks" aria-labelledby="overview-tasks-title">
        <div className="panel-head"><div><h2 id="overview-tasks-title">Việc cần xử lý</h2></div>{tasks.length ? <ToneBadge tone="warning">{`${tasks.length} mục`}</ToneBadge> : null}</div>
        {tasks.length ? <ul className="overview-task-list">{tasks.map(task => (
          <li key={task.id} className={`ui-tone--${task.tone}`} data-task={task.id}>
            <span className="overview-task-count">{number(task.count)}</span>
            <span className="overview-task-text"><strong>{task.label}</strong><small>{task.detail}</small></span>
            <Btn label="Mở" action="goto" kind="secondary" data-page={task.page} aria-label={`Mở: ${task.label}`} plain />
          </li>
        ))}</ul> : <div className="overview-clear"><Icon name="check" /><strong>Không có việc cần xử lý</strong></div>}
      </section>
      <section className="panel overview-tables" aria-labelledby="overview-tables-title">
        <div className="panel-head"><div><h2 id="overview-tables-title">Tình trạng bàn</h2></div><Btn label="Mở sơ đồ bàn" action="goto-orders" kind="text" /></div>
        {tables ? <>
          <div className="overview-mix" role="img" aria-label={mix.map(m => `${m.label}: ${m.count}`).join(', ')}>{mix.filter(m => m.count).map(m => <span key={m.key} className={`ui-tone--${m.tone}`} style={{ flexGrow: m.count }} />)}</div>
          <ul className="overview-mix-legend">{mix.map(m => <li key={m.key} className={`ui-tone--${m.tone}`}><span className="ui-chip-dot" aria-hidden="true" /><span>{m.label}</span><b>{number(m.count)}</b></li>)}</ul>
        </> : <p className="overview-muted">Chưa đọc được danh sách bàn. Bấm Làm mới để thử lại.</p>}
      </section>
    </div>
  </>;
}
