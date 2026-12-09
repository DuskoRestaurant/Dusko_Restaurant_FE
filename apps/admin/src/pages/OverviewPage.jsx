// Tổng quan: the day's revenue, orders, kitchen and low stock for the branch.
import { dateTime, money, number } from '@dusko/core/api.js';
import { DataTable, Icon, MetricCard, MetricGrid } from '@dusko/ui/react/components.jsx';
import { Badge, Btn, Empty, PageTitle } from './kit.jsx';

// "HD-CN01-20261209-0007" may wrap before the date, never inside the date or the number.
function OrderCode({ code }) {
  const text = String(code ?? ''), match = text.match(/^(.*-)(\d{8}-\d+)$/);
  return match ? <><span>{match[1]}</span><span>{match[2]}</span></> : text;
}

export function OverviewPage({ engine }) {
  const { dashboard: d, orders, batches } = engine.state.data;
  return <>
    <PageTitle heading="Tổng quan vận hành" text="Doanh thu, đơn hàng, bếp và kho của chi nhánh trong ngày." tools={<Btn label="Làm mới" action="reload" kind="secondary" />} />
    <MetricGrid className="overview-metrics">
      <MetricCard label="Doanh thu đơn tạo hôm nay" value={money(d.todayRevenue)} description={`${number(d.totalOrdersCount)} đơn đã thanh toán · ngày tạo đơn UTC+7`} icon={<Icon name="wallet" />} layout="badge" tint="teal" />
      <MetricCard label="Đơn chờ thanh toán" value={String(orders.filter(o => o.status === 'PENDING').length)} description="Cần thu ngân xử lý" icon={<Icon name="receipt" />} layout="badge" tone="warning" />
      <MetricCard label="Mẻ bếp đang hoạt động" value={String(batches.length)} description={`${batches.filter(b => b.status === 'SCHEDULED').length} chờ nấu · ${batches.filter(b => b.status === 'COOKING').length} đang nấu`} icon={<Icon name="chef" />} layout="badge" tone="accent" />
      <MetricCard label="Nguyên liệu sắp hết" value={String(d.lowStockCount)} description="Dưới mức nhắc bổ sung" icon={<Icon name="alert" />} layout="badge" tone="danger" />
    </MetricGrid>
    <div className="two-col">
      <section className="panel overview-recent">
        <div className="panel-head"><div><h2>Đơn hàng gần đây</h2></div><Btn label="Xem tất cả →" action="goto-orders" kind="text" /></div>
        {orders.length ? (
          <DataTable headers={['Mã đơn', 'Thời gian', 'Giá trị', 'Trạng thái']} scrollClassName="table-scroll" tableClassName="mod-compact">
            {orders.slice(0, 5).map(o => (
              <tr key={o.id}><td><span className="order-ref mod-code"><OrderCode code={o.orderCode} /></span><span className="mod-mobile-only">{`${dateTime(o.createdAt)} · ${money(o.finalAmount)}`}</span></td><td className="mod-desktop-only">{dateTime(o.createdAt)}</td><td className="mod-desktop-only">{money(o.finalAmount)}</td><td><Badge status={o.status} /></td></tr>
            ))}
          </DataTable>
        ) : <Empty title="Chưa có đơn hàng" detail="Đơn mới sẽ xuất hiện tại đây." />}
      </section>
      <section className="panel">
        <div className="panel-head"><div><h2>Nguyên liệu cần bổ sung</h2></div></div>
        {d.lowStockItems?.length ? d.lowStockItems.slice(0, 5).map((i, index) => (
          <div key={index} className="notice"><span className="notice-icon" aria-hidden="true"><Icon name="alert" /></span><div><strong>{i.name}</strong><small>{`Còn ${number(i.availableStock ?? i.currentStock)} ${i.unit} khả dụng · mức tối thiểu ${number(i.minStock)}`}</small></div></div>
        )) : <Empty title="Kho đang ổn định" detail="Không có nguyên liệu dưới ngưỡng tối thiểu." />}
      </section>
    </div>
  </>;
}
