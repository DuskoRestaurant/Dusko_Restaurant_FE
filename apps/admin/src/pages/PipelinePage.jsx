// Luồng FP-Growth: list view of saved datasets (metrics + search/filter + CTA button)
// opening a 4-step StepPage wizard matching DishPage, with zero collapsible <details> blocks.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ClearFiltersButton, DateRangeField, FilterSelect, Icon, MetricCard, MetricGrid, RowMenu, SearchField, StatusBadge } from '@dusko/ui/react/components.jsx';
import { StepPage, StepSection } from '@dusko/ui/react/StepPage.jsx';
import { number } from '@dusko/core/api.js';
import {
  DEFAULT_THRESHOLDS, MAX_LENGTH_OPTIONS, PRESET_THRESHOLDS,
  parseThresholdForm, relaxOptions, withRelaxedThresholds, sortRules, barWidth,
  toFormValues, matchPreset, recentDateRange,
} from '../fp-rules.js';
import { OrdersLineChart } from './OrdersLineChart.jsx';
import { PageTitle } from './kit.jsx';

const PAGE_SIZE = 20;
const QUICK_RANGES = [30, 60, 90];
const STEPS = [
  { key: 'range', label: 'Chọn ngày bán' },
  { key: 'matrix', label: 'Dữ liệu & ma trận' },
  { key: 'thresholds', label: 'Mức độ gợi ý' },
  { key: 'results', label: 'Kết quả & áp dụng' },
];
const PRESET_LABELS = { strict: 'Chặt', balanced: 'Cân bằng', broad: 'Mở rộng', custom: 'Tùy chỉnh' };

const pct = value => `${(Number(value || 0) * 100).toFixed(1)}%`;
const fmtDate = value => value ? String(value).split('-').reverse().join('/') : '';
const Bar = ({ value, scale = 1 }) => <span className="fp-bar"><i style={{ width: `${barWidth(value, scale)}%` }}></i></span>;
const totalRowsOf = ds => ds?.pagination?.totalRows ?? ds?.rows?.length ?? 0;
const miningKey = (datasetId, t) => datasetId && t ? `${datasetId}|${Number(t.support)}|${Number(t.confidence)}|${Number(t.lift)}|${Number(t.maxLength)}` : '';
const sameThresholds = (a, b) => !!a && !!b
  && Math.abs(Number(a.support) - Number(b.support)) < 1e-6
  && Math.abs(Number(a.confidence) - Number(b.confidence)) < 1e-6
  && Math.abs(Number(a.lift) - Number(b.lift)) < 1e-6
  && Number(a.maxLength) === Number(b.maxLength);

function Table({ headers, rows, className = '' }) {
  return <div className={`fp-scroll${className ? ` ${className}` : ''}`}><table><thead><tr>{headers.map((x, i) => <th key={i}>{x}</th>)}</tr></thead><tbody>{rows.map((cells, i) => <tr key={i}>{cells.map((x, j) => <td key={j}>{x}</td>)}</tr>)}</tbody></table></div>;
}

/**
 * retained: kept by the engine per user and branch, so leaving and coming back keeps the last result.
 * options: { canApproveCombos, goToCombos }
 */
export function FpPipeline({ request, branchId, retained = {}, canApproveCombos = false, goToCombos }) {
  const [s, setS] = useState(() => ({
    mode: 'list', // 'list' | 'wizard'
    step: 0,
    reached: 0,
    loading: true,
    busy: '', // '' | 'draft' | 'finish' | 'delete' | 'page'
    error: '',
    notice: '',
    snapshots: [],
    dataset: null,
    refinedRange: '',
    result: null,
    minedKey: '',
    page: 0,
    thresholds: { ...DEFAULT_THRESHOLDS, ...(retained.thresholds || {}) },
    savedThresholds: null,
    formValues: toFormValues({ ...DEFAULT_THRESHOLDS, ...(retained.thresholds || {}) }),
    sort: { key: 'lift', dir: 'desc' },
    from: '',
    to: '',
    coverage: null,
    // List view filters
    search: '',
    listFilter: 'all',
  }));
  const current = useRef(s); current.current = s;
  const mounted = useRef(true);
  const set = patch => { if (mounted.current) setS(prev => ({ ...prev, ...(typeof patch === 'function' ? patch(prev) : patch) })); };
  const loadSnapshots = async () => { try { return (await request(`/api/fp-pipeline/datasets?branchId=${branchId}`)).datasets || []; } catch { return []; } };

  useEffect(() => {
    mounted.current = true;
    (async () => {
      const patch = {};
      try {
        const [snapshots, settingsData, latest] = await Promise.all([
          loadSnapshots(),
          request(`/api/settings?branchId=${branchId}`).catch(() => null),
          request(`/api/fp-pipeline?branchId=${branchId}&page=1`).catch(() => ({ dataset: null })),
        ]);
        patch.snapshots = snapshots;
        patch.dataset = latest.dataset || null;
        if (latest.dataset) {
          patch.refinedRange = `${latest.dataset.from}|${latest.dataset.to}`;
          patch.from = latest.dataset.from;
          patch.to = latest.dataset.to;
        }
        if (settingsData?.settings) {
          const fromSettings = {
            support: settingsData.settings.fpSupport,
            confidence: settingsData.settings.fpConfidence,
            lift: settingsData.settings.fpLift,
            maxLength: settingsData.settings.fpMaxLength,
          };
          patch.savedThresholds = fromSettings;
          if (!retained.thresholds) {
            patch.thresholds = fromSettings;
            patch.formValues = toFormValues(fromSettings);
          }
        }
        if (latest.dataset && String(retained.datasetId) === String(latest.dataset._id) && retained.result) {
          patch.result = retained.result;
          patch.minedKey = miningKey(latest.dataset._id, retained.result.thresholds || patch.thresholds || DEFAULT_THRESHOLDS);
        }
      } catch (err) {
        patch.error = `Không kết nối được: ${err.message}`;
      }
      set({ ...patch, loading: false });
    })();
    return () => { mounted.current = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function saveThresholdsToBranch(thresholds) {
    await request('/api/settings', {
      method: 'PUT',
      body: {
        branchId,
        settings: {
          fpSupport: thresholds.support,
          fpConfidence: thresholds.confidence,
          fpLift: thresholds.lift,
          fpMaxLength: thresholds.maxLength,
        },
      },
    });
    set({ savedThresholds: { ...thresholds } });
  }

  function startNewWizard() {
    const st = current.current;
    set({
      mode: 'wizard',
      step: 0,
      reached: st.dataset ? (st.result ? 3 : 2) : 0,
      error: '',
      notice: '',
    });
  }

  async function openSnapshotAtStep(id, targetStep) {
    set({ busy: 'draft', error: '', notice: '' });
    try {
      const data = await request(`/api/fp-pipeline?branchId=${branchId}&page=1&datasetId=${encodeURIComponent(id)}`);
      if (!data.dataset) throw new Error('Không tìm thấy bộ dữ liệu này.');
      const ds = data.dataset;
      const rangeKey = `${ds.from}|${ds.to}`;
      const sameDs = String(retained.datasetId) === String(ds._id) && Boolean(retained.result);
      const nextResult = sameDs ? retained.result : null;
      retained.datasetId = ds._id;
      retained.result = nextResult;
      set({
        mode: 'wizard',
        dataset: ds,
        from: ds.from,
        to: ds.to,
        refinedRange: rangeKey,
        page: 0,
        result: nextResult,
        minedKey: nextResult ? miningKey(ds._id, nextResult.thresholds || current.current.thresholds) : '',
        step: targetStep,
        reached: nextResult ? 3 : 2,
        busy: '',
      });
    } catch (err) {
      set({ busy: '', error: err.message });
    }
  }

  async function removeSnapshot(id) {
    if (current.current.busy) return;
    set({ busy: 'delete', error: '', notice: '' });
    try {
      await request(`/api/fp-pipeline/dataset?branchId=${branchId}&datasetId=${encodeURIComponent(id)}`, { method: 'DELETE' });
      const st = current.current;
      const nextSnapshots = st.snapshots.filter(x => String(x.id) !== String(id));
      const cleared = st.dataset && String(st.dataset._id) === String(id);
      if (cleared) { retained.datasetId = null; retained.result = null; }
      set({
        snapshots: nextSnapshots,
        ...(cleared ? { dataset: null, refinedRange: '', result: null, minedKey: '', page: 0, reached: 0 } : {}),
        notice: 'Đã xóa bộ dữ liệu.',
        busy: '',
      });
    } catch (err) {
      set({ busy: '', error: `Không xóa được: ${err.message}` });
    }
  }

  async function changePage(next) {
    const st = current.current;
    if (st.busy || !st.dataset) return;
    if (!st.dataset.pagination) { set({ page: Math.max(0, next) }); return; }
    if (next < 0 || (next + 1) * PAGE_SIZE > totalRowsOf(st.dataset)) return;
    set({ busy: 'page', error: '' });
    try {
      const data = await request(`/api/fp-pipeline?branchId=${branchId}&page=${next + 1}&datasetId=${encodeURIComponent(st.dataset._id)}`);
      if (!data.dataset || String(data.dataset._id) !== String(st.dataset._id)) throw new Error('Bộ dữ liệu không còn tồn tại.');
      set({ dataset: data.dataset, page: next, busy: '' });
    } catch (err) {
      set({ busy: '', error: err.message });
    }
  }

  async function runMine(nextThresholds, advanceToResults = false) {
    const st = current.current;
    if (!st.dataset) return set({ error: 'Chưa có dữ liệu bán hàng.' });
    set({ busy: 'finish', error: '', thresholds: nextThresholds, formValues: toFormValues(nextThresholds) });
    try {
      const result = await request('/api/fp-pipeline/mine', {
        method: 'POST',
        body: { branchId, datasetId: st.dataset._id, thresholds: nextThresholds },
      });
      const key = miningKey(st.dataset._id, nextThresholds);
      retained.result = result;
      retained.datasetId = st.dataset._id;
      retained.thresholds = nextThresholds;
      set(prev => ({
        result,
        minedKey: key,
        busy: '',
        reached: 3,
        step: advanceToResults ? 3 : prev.step,
      }));
    } catch (err) {
      set({ busy: '', error: err.message });
    }
  }

  async function handleNext() {
    const st = current.current;
    set({ error: '' });

    // Step 1: create or reuse dataset snapshot
    if (st.step === 0) {
      if (!st.from || !st.to || st.from > st.to) {
        return set({ error: 'Chọn đầy đủ ngày bắt đầu và ngày kết thúc hợp lệ.' });
      }
      const rangeKey = `${st.from}|${st.to}`;
      if (st.dataset && st.refinedRange === rangeKey) {
        return set({ step: 1, reached: Math.max(st.reached, 1) });
      }
      set({ busy: 'finish', error: '' });
      try {
        const refined = await request('/api/fp-pipeline/refine?page=1', {
          method: 'POST',
          body: { branchId, from: st.from, to: st.to },
        });
        const ds = refined.dataset;
        const snapshots = await loadSnapshots();
        retained.datasetId = ds._id;
        retained.result = null;
        set({
          dataset: ds,
          refinedRange: `${ds.from}|${ds.to}`,
          page: 0,
          result: null,
          minedKey: '',
          snapshots,
          step: 1,
          reached: 2,
          busy: '',
        });
      } catch (err) {
        set({ busy: '', error: err.message });
      }
      return;
    }

    // Step 2: matrix inspection → go straight to thresholds
    if (st.step === 1) {
      return set({ step: 2, reached: Math.max(st.reached, 2) });
    }

    // Step 3: parse thresholds, run or reuse mining result
    if (st.step === 2) {
      let next;
      try {
        next = parseThresholdForm(st.formValues);
      } catch (err) {
        return set({ error: err.message });
      }
      const desiredKey = miningKey(st.dataset?._id, next);
      if (st.result && st.minedKey === desiredKey) {
        return set({ thresholds: next, step: 3, reached: 3 });
      }
      await runMine(next, true);
    }
  }

  async function handleFinish() {
    const st = current.current;
    if (st.busy) return;
    if (canApproveCombos && !sameThresholds(st.thresholds, st.savedThresholds)) {
      set({ busy: 'finish', error: '' });
      try {
        await saveThresholdsToBranch(st.thresholds);
      } catch (err) {
        return set({ busy: '', error: `Chưa lưu được mức lọc: ${err.message}` });
      }
      set({ busy: '' });
    }
    goToCombos?.();
  }

  const {
    mode, step, reached, loading, busy, error, notice, snapshots, dataset,
    refinedRange, result, minedKey, page, thresholds, formValues, sort,
    from, to, coverage, search, listFilter,
  } = s;

  const latestSnapshotId = snapshots[0]?.id;
  const activePreset = matchPreset(thresholds);
  const currentRangeKey = from && to ? `${from}|${to}` : '';
  const step1State = !dataset ? 'none' : refinedRange === currentRangeKey ? 'done' : 'dirty';
  let step3Parsed = null;
  try { step3Parsed = parseThresholdForm(formValues); } catch { step3Parsed = null; }
  const step3Key = step3Parsed ? miningKey(dataset?._id, step3Parsed) : '';
  const step3State = !result ? 'none' : minedKey && minedKey === step3Key ? 'done' : 'dirty';

  const filteredSnapshots = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshots.filter(x => {
      const isLatest = String(x.id) === String(latestSnapshotId);
      if (listFilter === 'latest' && !isLatest) return false;
      if (listFilter === 'old' && isLatest) return false;
      if (q) {
        const hay = `${x.from} ${x.to} ${fmtDate(x.from)} ${fmtDate(x.to)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [snapshots, latestSnapshotId, search, listFilter]);

  const names = ids => (ids || []).map(id => dataset?.columns.find(c => String(c.id) === String(id))?.name || id).join(' + ');
  const rows = dataset ? (dataset.pagination ? dataset.rows : dataset.rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)) : [];
  const totalRows = totalRowsOf(dataset);
  const totalPages = Math.max(1, Math.ceil(totalRows / PAGE_SIZE));
  const rules = sortRules(result?.rules, sort);
  const sortHeader = (key, label) => (
    <button type="button" className="fp-sort" data-sort={key} onClick={() => set({ sort: { key, dir: sort.key === key && sort.dir === 'desc' ? 'asc' : 'desc' } })}>
      {label}{sort.key === key ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ''}
    </button>
  );

  // List view (default)
  if (mode === 'list') {
    const isFiltered = Boolean(search.trim() || listFilter !== 'all');
    const latestSnap = snapshots[0];
    return (
      <div id="fp-root"><div className="fp-pipeline">
        <PageTitle heading="Phân tích dữ liệu bán (FP-Growth)" />
        <MetricGrid className="three-metrics">
          <MetricCard label="Bộ dữ liệu đã lưu" value={String(snapshots.length)} icon={<Icon name="file" />} layout="badge" tint="teal" />
          <MetricCard label="Lượt bàn mới nhất" value={latestSnap ? number(latestSnap.transactionCount) : '0'} description={latestSnap ? `${fmtDate(latestSnap.from)} → ${fmtDate(latestSnap.to)}` : ''} icon={<Icon name="receipt" />} layout="badge" tint="green" />
          <MetricCard label="Mức lọc hiện tại" value={PRESET_LABELS[activePreset] || 'Cân bằng'} description={`Tần suất ${pct(thresholds.support)} · Gọi kèm ${pct(thresholds.confidence)} · Liên hệ ${thresholds.lift}`} icon={<Icon name="tag" />} layout="badge" tint="amber" />
        </MetricGrid>
        <div className="mod-filters filter-row">
          <SearchField id="fp-list-search" label="Tìm bộ dữ liệu" placeholder="Tìm theo ngày bán (VD: 01/07/2026)" value={search} onChange={val => set({ search: val })} />
          <FilterSelect label="Trạng thái" id="fp-list-filter" value={listFilter} onChange={e => set({ listFilter: e.target.value })}>
            <option value="all">Tất cả bản lưu</option>
            <option value="latest">Đang dùng cho Combo</option>
            <option value="old">Bản lưu cũ</option>
          </FilterSelect>
          <ClearFiltersButton className="mod-clear" disabled={!isFiltered} onClick={() => set({ search: '', listFilter: 'all' })} />
          <button type="button" className="btn primary filter-row-end" data-fp-start="" onClick={startNewWizard}>Phân tích dữ liệu bán</button>
        </div>
        {error ? <p className="ui-alert ui-alert--danger" role="alert">{error}</p> : null}
        {notice ? <p role="status" className="mod-sub">{notice}</p> : null}
        <section className="panel">
          {loading ? <p role="status">Đang tải lịch sử bộ dữ liệu…</p>
            : filteredSnapshots.length ? (
              <Table
                headers={['Khoảng ngày bán', 'Lượt bàn', 'Số món', 'Đã lưu lúc', 'Thao tác']}
                rows={filteredSnapshots.map(x => {
                  const isLatest = String(x.id) === String(latestSnapshotId);
                  return [
                    <div className="fp-snap-range"><strong>{`${fmtDate(x.from)} → ${fmtDate(x.to)}`}</strong>{isLatest ? <StatusBadge tone="success">Đang dùng</StatusBadge> : null}</div>,
                    number(x.transactionCount),
                    number(x.columnCount),
                    new Date(x.createdAt).toLocaleString('vi-VN'),
                    <RowMenu label={`Thao tác cho ${fmtDate(x.from)} - ${fmtDate(x.to)}`} items={[
                      { action: 'fp-remine', label: 'Phân tích lại', icon: 'refresh', onSelect: () => openSnapshotAtStep(x.id, 2) },
                      { action: 'fp-view', label: 'Xem dữ liệu & ma trận', icon: 'eye', onSelect: () => openSnapshotAtStep(x.id, 1) },
                      { action: 'fp-delete', label: 'Xóa', icon: 'trash', danger: true, onSelect: () => removeSnapshot(x.id) },
                    ]} />,
                  ];
                })}
              />
            ) : <div className="empty"><strong>{isFiltered ? 'Không có bộ dữ liệu phù hợp' : 'Chưa có bộ dữ liệu đã lưu'}</strong></div>}
        </section>
      </div></div>
    );
  }

  // 4-step wizard (StepPage — same shell as DishPage, zero collapsible <details>)
  const nextLabel = step === 0
    ? (step1State === 'dirty' ? 'Tạo lại & tiếp tục' : step1State === 'none' ? 'Tạo dữ liệu & tiếp tục' : 'Tiếp tục')
    : step === 2
      ? (step3State === 'dirty' ? 'Phân tích & tiếp tục' : step3State === 'none' ? 'Phân tích & tiếp tục' : 'Tiếp tục')
      : 'Tiếp tục';
  const stepStatus = step === 0 && step1State !== 'none'
    ? <StatusBadge tone={step1State === 'done' ? 'success' : 'warning'}>{step1State === 'done' ? 'Đã tạo dữ liệu' : 'Đã thay đổi'}</StatusBadge>
    : step === 2 && step3State !== 'none'
      ? <StatusBadge tone={step3State === 'done' ? 'success' : 'warning'}>{step3State === 'done' ? 'Đã phân tích' : 'Đã thay đổi'}</StatusBadge>
      : null;

  const relaxHint = () => {
    const suggestions = relaxOptions(thresholds);
    if (!suggestions.length) return <p className="fp-warn">Không có luật nào đạt ngưỡng hiện tại.</p>;
    const relax = (key, value) => runMine(withRelaxedThresholds(thresholds, key, value), false);
    return (
      <div className="fp-empty">
        <p><b>Chưa tìm thấy gợi ý nào với mức lọc hiện tại.</b>{` (${number(result.patternCount)} nhóm món)`}</p>
        <div className="fp-actions">
          {suggestions.map(x => (
            <button key={x.key} type="button" className="btn secondary" data-relax={x.key} data-value={x.value} onClick={() => relax(x.key, Number(x.value))}>{x.label}</button>
          ))}
          <button type="button" className="btn secondary" data-relax="all" data-value="0" onClick={() => relax('all', 0)}>Nới tất cả</button>
        </div>
      </div>
    );
  };

  return (
    <div id="fp-root"><div className="fp-pipeline">
      <StepPage
        title="Phân tích dữ liệu bán"
        status={stepStatus}
        steps={STEPS}
        current={step}
        reached={reached}
        onStep={index => set({ step: index, error: '' })}
        onBack={() => set({ mode: 'list', error: '' })}
        onPrev={() => set({ step: Math.max(0, step - 1), error: '' })}
        onNext={handleNext}
        onFinish={canApproveCombos && goToCombos ? handleFinish : () => set({ mode: 'list', error: '' })}
        nextLabel={nextLabel}
        finishLabel={canApproveCombos && goToCombos ? 'Áp dụng sang Combo' : 'Hoàn tất'}
        busy={busy === 'finish' ? 'finish' : busy === 'draft' ? 'draft' : ''}
        error={error}
      >
        {step === 0 ? (
          <StepSection title="Chọn khoảng ngày hóa đơn">
            <OrdersLineChart
              request={request}
              branchId={branchId}
              title="Mật độ hóa đơn theo ngày"
              coverageMode
              onCoverageLoaded={info => {
                if (info?.firstDate && info?.lastDate) set({ coverage: info });
              }}
            />
            <div className="fp-quick-dates" role="group" aria-label="Chọn nhanh khoảng ngày">
              <span>Chọn nhanh:</span>
              {coverage?.firstDate && coverage?.lastDate ? (
                <button type="button" className="btn secondary" data-quick-range="all" disabled={Boolean(busy)}
                  onClick={() => set({ from: coverage.firstDate, to: coverage.lastDate, error: '' })}>
                  {`Toàn bộ có dữ liệu (${fmtDate(coverage.firstDate)} → ${fmtDate(coverage.lastDate)})`}
                </button>
              ) : null}
              {QUICK_RANGES.map(days => (
                <button key={days} type="button" className="btn secondary" data-quick-range={days} disabled={Boolean(busy)}
                  onClick={() => { const r = recentDateRange(days); set({ from: r.from, to: r.to, error: '' }); }}>
                  {`${days} ngày qua`}
                </button>
              ))}
            </div>
            <div className="fp-date-inputs" id="fp-form">
              <DateRangeField
                label="Khoảng ngày phân tích"
                fromName="from"
                toName="to"
                value={{ from, to }}
                onChange={range => set({ from: range.from || '', to: range.to || '', error: '' })}
                clearable
                disabled={Boolean(busy)}
              />
            </div>
            {dataset ? (
              <div className="fp-summary">
                <strong>{`Bản đang mở: ${fmtDate(dataset.from)} → ${fmtDate(dataset.to)}`}</strong>
                <span>{`${number(totalRows)} lượt bàn`}</span>
                <span>{`${number(dataset.columns.length)} món`}</span>
              </div>
            ) : null}
          </StepSection>
        ) : null}

        {step === 1 ? (
          <StepSection title="Dữ liệu nguồn & ma trận mua kèm (0/1)">
            {dataset ? <>
              <div className="fp-summary">
                <strong>{`${fmtDate(dataset.from)} → ${fmtDate(dataset.to)}`}</strong>
                <span>{`${number(totalRows)} lượt bàn`}</span>
                <span>{`${number(dataset.columns.length)} cột món`}</span>
                <span>{`Bỏ ${number(dataset.emptyOrders)} hóa đơn rỗng`}</span>
              </div>
              <div className="fp-tech-block">
                <h3>Hóa đơn nguồn</h3>
                <Table
                  className="fp-source-table"
                  headers={['Hóa đơn', 'Nguồn', 'Món × số lượng']}
                  rows={rows.map(r => [
                    <strong>{r.orderCode || r.orderId}</strong>,
                    <StatusBadge tone={r.origin === 'REAL' ? 'success' : 'neutral'}>{r.origin === 'REAL' ? 'Thực tế' : 'Mô phỏng'}</StatusBadge>,
                    <div className="fp-item-chips">{r.raw.map((i, k) => <span key={k} className="fp-item-chip">{`${names([i.productId])} × ${i.quantity}`}</span>)}</div>,
                  ])}
                />
              </div>
              <div className="fp-tech-block">
                <h3>Ma trận mua kèm (0/1)</h3>
                <Table
                  headers={['Hóa đơn', ...dataset.columns.map(c => <>{c.name}<br /><small>{`ID ${c.id}`}</small></>)]}
                  rows={rows.map(r => [r.orderCode || r.orderId, ...r.bits.map(b => <span className={`fp-bit ${b ? 'one' : ''}`}>{b}</span>)])}
                />
                <div className="fp-pager">
                  <button id="fp-prev" type="button" className="btn secondary" disabled={page === 0 || Boolean(busy)} onClick={() => changePage(page - 1)}>Trang trước</button>
                  <span>{`Trang ${page + 1}/${totalPages} · ${PAGE_SIZE} lượt bàn/trang`}</span>
                  <button id="fp-next" type="button" className="btn secondary" disabled={(page + 1) * PAGE_SIZE >= totalRows || Boolean(busy)} onClick={() => changePage(page + 1)}>Trang sau</button>
                </div>
              </div>
            </> : <p>Chưa có bộ dữ liệu.</p>}
          </StepSection>
        ) : null}

        {step === 2 ? (
          <StepSection title="Chọn mức độ gợi ý">
            <div className="fp-presets" role="group" aria-label="Mức độ gợi ý combo">
              {PRESET_THRESHOLDS.map(preset => {
                const isActive = matchPreset(step3Parsed) === preset.id;
                return (
                  <button key={preset.id} type="button" className={`fp-preset${isActive ? ' is-active' : ''}`}
                    data-preset={preset.id} disabled={Boolean(busy)}
                    onClick={() => set({ formValues: toFormValues(preset.thresholds), error: '' })}>
                    <strong>{preset.label}</strong>
                    <small>{`Tần suất ≥ ${pct(preset.thresholds.support)} · Gọi kèm ≥ ${pct(preset.thresholds.confidence)} · Liên hệ ≥ ${preset.thresholds.lift}`}</small>
                  </button>
                );
              })}
            </div>
            <div className="fp-thresholds fp-thresholds--even">
              <label>
                Tần suất xuất hiện (%)
                <input type="number" name="support" min="0.1" max="100" step="0.1" placeholder="VD: 5 (0,1–100)"
                  value={formValues.support} disabled={Boolean(busy)}
                  onChange={e => set({ formValues: { ...formValues, support: e.target.value }, error: '' })} />
              </label>
              <label>
                Tỷ lệ gọi kèm (%)
                <input type="number" name="confidence" min="0" max="100" step="1" placeholder="VD: 30 (0–100)"
                  value={formValues.confidence} disabled={Boolean(busy)}
                  onChange={e => set({ formValues: { ...formValues, confidence: e.target.value }, error: '' })} />
              </label>
              <label>
                Mức độ liên hệ
                <input type="number" name="lift" min="0" max="100" step="0.1" placeholder="VD: 1.2 (> 1 là tốt)"
                  value={formValues.lift} disabled={Boolean(busy)}
                  onChange={e => set({ formValues: { ...formValues, lift: e.target.value }, error: '' })} />
              </label>
              <label>
                Số món tối đa / combo
                <select name="maxLength" value={formValues.maxLength} disabled={Boolean(busy)}
                  onChange={e => set({ formValues: { ...formValues, maxLength: e.target.value }, error: '' })}>
                  {MAX_LENGTH_OPTIONS.map(v => <option key={v} value={v}>{`${v} món`}</option>)}
                </select>
              </label>
            </div>
          </StepSection>
        ) : null}

        {step === 3 ? (
          <StepSection title="Kết quả phân tích & luật gợi ý">
            {result ? <>
              <div className="fp-summary">
                <strong>{`${number(result.ruleCount)} luật gợi ý`}</strong>
                <span>{`${number(result.patternCount)} nhóm món phổ biến`}</span>
                <span>{`${number(result.transactions)} lượt bàn`}</span>
                <span>{`Ít nhất ${number(result.minCount)} lượt cùng gọi`}</span>
                <span>{`${Number(result.elapsedMs).toFixed(1)} ms`}</span>
              </div>
              <div className="fp-tech-block">
                <h3>Luật gợi ý</h3>
                {rules.length ? (
                  <Table
                    headers={['Gợi ý bán kèm', 'Căn cứ số liệu', sortHeader('confidence', 'Tỷ lệ gọi kèm'), sortHeader('support', 'Tần suất'), sortHeader('lift', 'Mức liên hệ')]}
                    rows={rules.map(r => [
                      <><strong>{names(r.antecedents)}</strong> <span className="fp-arrow">→</span> <strong>{names(r.consequents)}</strong></>,
                      r.evidence ? `${number(r.evidence.together)}/${number(r.evidence.antecedent)} lượt (tổng ${number(r.evidence.total)})` : '—',
                      <>{pct(r.confidence)}<Bar value={r.confidence} /></>,
                      <>{pct(r.support)}<Bar value={r.support} /></>,
                      <>{Number(r.lift).toFixed(2)}<Bar value={Math.min(1, r.lift / 3)} /></>,
                    ])}
                  />
                ) : result.ruleCount ? <p>Không có luật nào đạt ngưỡng.</p> : relaxHint()}
              </div>
              <div className="fp-tech-block">
                <h3>Nhóm món phổ biến</h3>
                {result.patterns.length ? (
                  <Table
                    headers={['Nhóm món', 'Số lượt bàn', 'Tần suất xuất hiện', '']}
                    rows={result.patterns.map(p => [names(p.items), number(p.supportCount), pct(p.support), <Bar value={p.support} />])}
                  />
                ) : <p>Không có tập phổ biến nào đạt ngưỡng.</p>}
              </div>
            </> : <p>Chưa có kết quả phân tích.</p>}
          </StepSection>
        ) : null}
      </StepPage>
    </div></div>
  );
}

export function PipelinePage({ engine }) {
  const { state } = engine;
  return (
    <FpPipeline
      request={engine.api}
      branchId={state.branch}
      retained={engine.pipelineView()}
      canApproveCombos={engine.access(['ADMIN', 'MANAGER'])}
      goToCombos={() => { state.comboTab = 'suggested'; engine.goTo('combos'); }}
    />
  );
}
