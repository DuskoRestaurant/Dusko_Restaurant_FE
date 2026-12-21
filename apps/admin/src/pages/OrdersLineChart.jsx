// Shared responsive SVG line chart of paid orders / revenue over time (no external chart library).
import { useEffect, useMemo, useState } from 'react';
import { DateRangeField, FilterSelect } from '@dusko/ui/react/components.jsx';
import { money, number } from '@dusko/core/api.js';
import { recentDateRange } from '../fp-rules.js';

const W = 680;
const H = 220;
const PAD = { top: 18, right: 20, bottom: 30, left: 52 };
const PLOT_W = W - PAD.left - PAD.right;
const PLOT_H = H - PAD.top - PAD.bottom;

const RANGE_OPTIONS = [
  ['7d', '7 ngày qua'],
  ['30d', '30 ngày qua'],
  ['90d', '90 ngày qua'],
  ['12m', '12 tháng qua'],
  ['custom', 'Tùy chỉnh'],
];

const fmtDate = value => value ? String(value).split('-').reverse().join('/') : '—';
const compactAxis = (val, metric) => {
  if (metric !== 'revenue') return number(val);
  if (val >= 1_000_000) return `${number(val / 1_000_000)}tr`;
  if (val >= 1_000) return `${number(val / 1_000)}k`;
  return number(val);
};

function rangeParams(preset, custom, coverageMode) {
  if (coverageMode) return new URLSearchParams({ coverage: 'true' });
  if (preset === 'custom' && custom.from && custom.to && custom.from <= custom.to) {
    return new URLSearchParams({ from: custom.from, to: custom.to });
  }
  const days = preset === '7d' ? 7 : preset === '90d' ? 90 : preset === '12m' ? 365 : 30;
  const { from, to } = recentDateRange(days);
  return new URLSearchParams({ from, to, ...(preset === '12m' ? { groupBy: 'month' } : {}) });
}

export function OrdersLineChart({
  request,
  branchId,
  title = 'Hóa đơn đã thanh toán',
  coverageMode = false,
  onCoverageLoaded,
  className = '',
}) {
  const [preset, setPreset] = useState('30d');
  const [custom, setCustom] = useState({ from: '', to: '' });
  const [metric, setMetric] = useState('orderCount');
  const [hoverIdx, setHoverIdx] = useState(null);
  const [state, setState] = useState({ loading: true, data: null, error: '' });

  const queryKey = coverageMode
    ? `${branchId}:coverage`
    : `${branchId}:${preset}:${preset === 'custom' ? `${custom.from}|${custom.to}` : ''}`;

  useEffect(() => {
    if (!request || !branchId) return undefined;
    if (!coverageMode && preset === 'custom' && (!custom.from || !custom.to || custom.from > custom.to)) {
      return undefined;
    }
    let alive = true;
    const params = rangeParams(preset, custom, coverageMode);
    params.set('branchId', String(branchId));
    setState(curr => ({ ...curr, loading: true, error: '' }));
    request(`/api/analytics/daily-orders?${params}`)
      .then(data => {
        if (!alive) return;
        setState({ loading: false, data, error: '' });
        setHoverIdx(null);
        if (onCoverageLoaded) onCoverageLoaded({ firstDate: data.firstDate, lastDate: data.lastDate, totalAllOrders: data.totalAllOrders });
      })
      .catch(err => { if (alive) setState({ loading: false, data: null, error: err.message }); });
    return () => { alive = false; };
  }, [request, branchId, queryKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const points = state.data?.points || [];
  const maxVal = useMemo(() => {
    const raw = Math.max(0, ...points.map(p => Number(p[metric]) || 0));
    if (raw === 0) return 4;
    if (metric === 'orderCount') return Math.max(4, Math.ceil(raw / 4) * 4);
    const step = 10 ** Math.max(2, Math.floor(Math.log10(raw)) - 1);
    return Math.ceil(raw / (step * 4)) * (step * 4);
  }, [points, metric]);

  const coords = useMemo(() => points.map((p, i) => {
    const x = PAD.left + (points.length <= 1 ? PLOT_W / 2 : (i / (points.length - 1)) * PLOT_W);
    const y = PAD.top + PLOT_H - ((Number(p[metric]) || 0) / maxVal) * PLOT_H;
    return { x, y, point: p };
  }), [points, metric, maxVal]);

  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const areaPath = coords.length
    ? `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${(PAD.top + PLOT_H).toFixed(1)} L${coords[0].x.toFixed(1)},${(PAD.top + PLOT_H).toFixed(1)} Z`
    : '';
  const xStep = Math.max(1, Math.ceil(points.length / 7));
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map(ratio => ({ value: maxVal * ratio, y: PAD.top + PLOT_H - ratio * PLOT_H }));
  const active = hoverIdx !== null && coords[hoverIdx] ? coords[hoverIdx] : null;
  const customIncomplete = !coverageMode && preset === 'custom' && (!custom.from || !custom.to || custom.from > custom.to);

  return (
    <section className={`panel orders-chart${className ? ` ${className}` : ''}`}>
      <div className="orders-chart__head">
        <div>
          <h2>{title}</h2>
          {state.data?.firstDate && state.data?.lastDate ? (
            <p className="orders-chart__meta">{`Có dữ liệu: ${fmtDate(state.data.firstDate)} → ${fmtDate(state.data.lastDate)} · ${number(state.data.totalOrders)} đơn trong khoảng xem`}</p>
          ) : null}
        </div>
        <div className="orders-chart__controls">
          <div className="orders-chart__metric" role="group" aria-label="Chỉ số biểu đồ">
            <button type="button" className={metric === 'orderCount' ? 'is-active' : ''} onClick={() => setMetric('orderCount')}>Số hóa đơn</button>
            <button type="button" className={metric === 'revenue' ? 'is-active' : ''} onClick={() => setMetric('revenue')}>Doanh thu</button>
          </div>
          {!coverageMode ? (
            <FilterSelect label="Khoảng thời gian" value={preset} onChange={e => setPreset(e.target.value)}>
              {RANGE_OPTIONS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </FilterSelect>
          ) : null}
        </div>
      </div>

      {!coverageMode && preset === 'custom' ? (
        <div className="orders-chart__custom">
          <DateRangeField label="Chọn khoảng ngày tùy chỉnh" value={custom} onChange={setCustom} clearable />
        </div>
      ) : null}

      {state.error ? <p className="orders-chart__empty">{`Không tải được biểu đồ: ${state.error}`}</p>
        : customIncomplete ? <p className="orders-chart__empty">Chọn đầy đủ ngày bắt đầu và ngày kết thúc hợp lệ.</p>
          : state.loading && !state.data ? <p className="orders-chart__empty" role="status">Đang tải biểu đồ…</p>
            : !points.length || !state.data?.totalOrders ? (
              <p className="orders-chart__empty">Chưa có hóa đơn đã thanh toán trong khoảng thời gian này.</p>
            ) : (
              <div className="orders-chart__wrap" onMouseLeave={() => setHoverIdx(null)}>
                <svg className="orders-chart__svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
                  {yTicks.map((t, i) => (
                    <g key={i}>
                      <line className="orders-chart__grid" x1={PAD.left} y1={t.y} x2={W - PAD.right} y2={t.y} />
                      <text className="orders-chart__axis" x={PAD.left - 8} y={t.y + 4} textAnchor="end">{compactAxis(t.value, metric)}</text>
                    </g>
                  ))}
                  <path className="orders-chart__area" d={areaPath} />
                  <path className="orders-chart__line" d={linePath} />
                  {coords.map((c, i) => (
                    <g key={c.point.key}>
                      {(i % xStep === 0 || i === coords.length - 1) ? (
                        <text className="orders-chart__axis" x={c.x} y={H - 8} textAnchor="middle">{c.point.label}</text>
                      ) : null}
                      <circle className={`orders-chart__dot${hoverIdx === i ? ' is-active' : ''}`} cx={c.x} cy={c.y} r={hoverIdx === i ? 5 : points.length <= 35 ? 2.5 : 0} />
                      <rect x={c.x - Math.max(4, PLOT_W / Math.max(points.length, 1) / 2)} y={PAD.top} width={Math.max(8, PLOT_W / Math.max(points.length, 1))} height={PLOT_H} fill="transparent"
                        onMouseEnter={() => setHoverIdx(i)} onFocus={() => setHoverIdx(i)} />
                    </g>
                  ))}
                  {active ? <line className="orders-chart__cursor" x1={active.x} y1={PAD.top} x2={active.x} y2={PAD.top + PLOT_H} /> : null}
                </svg>
                {active ? (
                  <div className="orders-chart__tooltip" role="status">
                    <strong>{state.data.groupBy === 'month' ? `Tháng ${active.point.label}` : fmtDate(active.point.key)}</strong>
                    <span>{`${number(active.point.orderCount)} hóa đơn · ${money(active.point.revenue)}`}</span>
                  </div>
                ) : null}
              </div>
            )}
    </section>
  );
}
