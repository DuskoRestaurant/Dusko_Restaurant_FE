// Hiệu quả thực đơn: food cost per dish and the revenue report export (engine action).
import { useState } from 'react';
import { money, number } from '@dusko/core/api.js';
import { Icon, MetricCard, MetricGrid, StatusBadge, DateRangeField } from '@dusko/ui/react/components.jsx';
import { Btn, Empty, PageTitle, PagedTable } from './kit.jsx';


export function AnalyticsPage({ engine }) {
  const products = engine.state.data.products;
  // No range is chosen for the user; export stays off until one is applied.
  const [range, setRange] = useState({ from: '', to: '' });
  const rows = products.map((p, index) => ({ key: p.productId ?? index, cells: [
    <strong>{p.productName}</strong>, money(p.sellingPrice), p.costPrice === null ? 'Chưa nhập giá vốn' : money(p.costPrice), p.grossProfit === null ? '—' : money(p.grossProfit),
    p.foodCostRatioPct === null ? '—' : <StatusBadge tone={p.isHighFoodCost ? 'warning' : 'success'} className={`ratio ${p.isHighFoodCost ? 'high' : ''}`}>{`${number(p.foodCostRatioPct)}%`}</StatusBadge>,
  ] }));
  return <>
    <PageTitle heading="Hiệu quả thực đơn" tools={<Btn label="Làm mới" action="reload" kind="secondary" />} />
    <section className="panel revenue-export"><div className="panel-head"><div><h2>Xuất báo cáo doanh thu</h2></div></div>
      <div className="inventory-toolbar filter-row"><DateRangeField label="Khoảng ngày báo cáo doanh thu" fromId="revenue-from" toId="revenue-to" value={range} onChange={setRange} required clearable /><Btn label="Xuất file Excel" action="export-revenue" kind="primary" className="btn primary filter-row-end" disabled={!range.from || !range.to} /></div>
    </section>
    <MetricGrid className="two-metrics">
      <MetricCard label="Số món đang phân tích" value={String(products.length)} icon={<Icon name="chart" />} layout="badge" tint="teal" />
      <MetricCard label="Món có giá vốn cao" value={String(products.filter(p => p.isHighFoodCost).length)} description="Giá vốn trên 35% giá bán" icon={<Icon name="alert" />} layout="badge" tone="warning" />
    </MetricGrid>
    <section className="panel">{products.length ? <PagedTable headers={['Món ăn', 'Giá bán', 'Giá vốn', 'Lợi nhuận gộp', 'Tỷ lệ giá vốn']} rows={rows} /> : <Empty title="Chưa có dữ liệu món" detail="Nhập sản phẩm trong backend để xem phân tích." />}</section>
  </>;
}
