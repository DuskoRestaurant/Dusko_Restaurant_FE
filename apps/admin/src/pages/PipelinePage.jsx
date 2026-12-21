import { DateRangeField } from '@dusko/ui/react/components.jsx';
// Luồng FP-Growth: 3-step manager workflow (date range → sensitivity preset → suggested rules),
// with the academic pipeline details (source orders, 0/1 matrix, snapshot history) tucked below.
import { useEffect, useRef, useState } from 'react';
import { number } from '@dusko/core/api.js';
import {
  DEFAULT_THRESHOLDS, MAX_LENGTH_OPTIONS, PRESET_THRESHOLDS,
  parseThresholdForm, relaxOptions, withRelaxedThresholds, sortRules, barWidth,
  toFormValues, matchPreset, recentDateRange,
} from '../fp-rules.js';
import { RuleEvidence } from './ai.jsx';

/** Invoices per page, for both the source table and the matrix. */
const PAGE_SIZE = 20;
const QUICK_RANGES = [30, 60, 90];
const pct = value => `${(Number(value || 0) * 100).toFixed(1)}%`;
const fmtDate = value => value ? value.split('-').reverse().join('/') : '';
const Bar = ({ value, scale = 1 }) => <span className="fp-bar"><i style={{ width: `${barWidth(value, scale)}%` }}></i></span>;
const totalRowsOf = ds => ds?.pagination?.totalRows ?? ds?.rows.length ?? 0;
const sameThresholds = (a, b) => !!a && !!b
  && Math.abs(Number(a.support) - Number(b.support)) < 1e-6
  && Math.abs(Number(a.confidence) - Number(b.confidence)) < 1e-6
  && Math.abs(Number(a.lift) - Number(b.lift)) < 1e-6
  && Number(a.maxLength) === Number(b.maxLength);

function Table({ headers, rows }) {
  return <div className="fp-scroll"><table><thead><tr>{headers.map((x, i) => <th key={i}>{x}</th>)}</tr></thead><tbody>{rows.map((cells, i) => <tr key={i}>{cells.map((x, j) => <td key={j}>{x}</td>)}</tr>)}</tbody></table></div>;
}

/**
 * retained: kept by the engine per user and branch, so leaving and coming back shows the last result.
 * options: { canApproveCombos, goToCombos }
 */
export function FpPipeline({ request, branchId, retained = {}, canApproveCombos = false, goToCombos }) {
  const [s, setS] = useState(() => ({
    dataset: null, result: null, page: 0, busy: true, snapshots: [], message: 'Đang kiểm tra dữ liệu đã lưu của chi nhánh…',
    thresholds: { ...DEFAULT_THRESHOLDS, ...(retained.thresholds || {}) }, savedThresholds: null,
    sort: { key: 'lift', dir: 'desc' },
    // Kept blank on initial render until the user picks a date or clicks a quick-range button.
    from: '', to: '',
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
        const snapshotsLoad = loadSnapshots();
        const settingsLoad = request(`/api/settings?branchId=${branchId}`).catch(() => null);
        const data = await request(`/api/fp-pipeline?branchId=${branchId}&page=1`);
        const settingsData = await settingsLoad;
        patch.dataset = data.dataset;
        if (settingsData?.settings) {
          const fromSettings = {
            support: settingsData.settings.fpSupport,
            confidence: settingsData.settings.fpConfidence,
            lift: settingsData.settings.fpLift,
            maxLength: settingsData.settings.fpMaxLength,
          };
          patch.savedThresholds = fromSettings;
          if (!retained.thresholds) patch.thresholds = fromSettings;
        }
        if (data.dataset && String(retained.datasetId) === String(data.dataset._id)) patch.result = retained.result || null;
        patch.snapshots = await snapshotsLoad;
        patch.message = data.dataset ? '' : 'Chưa có dữ liệu bán hàng.';
      } catch (err) { patch.message = `Không kết nối được: ${err.message}`; }
      set({ ...patch, busy: false });
    })();
    return () => { mounted.current = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function saveThresholdsToBranch(thresholds) {
    const body = {
      branchId,
      settings: {
        fpSupport: thresholds.support,
        fpConfidence: thresholds.confidence,
        fpLift: thresholds.lift,
        fpMaxLength: thresholds.maxLength,
      },
    };
    await request('/api/settings', { method: 'PUT', body });
    set({ savedThresholds: { ...thresholds } });
  }

  async function run(action, overrides = {}) {
    const st = { ...current.current, ...overrides };
    if (st.busy) return;
    if ((action === 'refine' || action === 'refine-and-mine') && (!st.from || !st.to || st.from > st.to)) {
      set({ message: 'Vui lòng chọn khoảng ngày hợp lệ (hoặc bấm 30 / 60 / 90 ngày qua).' });
      return;
    }
    if (action === 'mine' && !st.dataset) {
      set({ ...overrides, message: 'Chưa có bộ dữ liệu phân tích. Hãy hoàn thành Bước 1 trước.' });
      return;
    }
    set({
      ...overrides,
      busy: true,
      message: action === 'mine' ? 'Đang tìm các món thường gọi cùng…' : 'Đang tổng hợp dữ liệu bán hàng…',
    });
    const patch = {};
    try {
      let { dataset, result } = st;
      if (action === 'refine' || action === 'refine-and-mine') {
        const refined = await request('/api/fp-pipeline/refine?page=1', { method: 'POST', body: { branchId, from: st.from, to: st.to } });
        dataset = refined.dataset;
        result = null;
        patch.page = 0;
        patch.dataset = dataset;
        if (action === 'refine-and-mine') {
          set({ ...patch, message: 'Đang tìm các món thường gọi cùng…' });
          result = await request('/api/fp-pipeline/mine', { method: 'POST', body: { branchId, datasetId: dataset._id, thresholds: st.thresholds } });
        }
      } else {
        result = await request('/api/fp-pipeline/mine', { method: 'POST', body: { branchId, datasetId: dataset._id, thresholds: st.thresholds } });
      }
      Object.assign(patch, { dataset, result });
      retained.result = result; retained.datasetId = dataset._id; retained.thresholds = st.thresholds;
      patch.message = action === 'refine'
        ? 'Đã tạo bộ dữ liệu bán hàng.'
        : `Đã phân tích xong: tìm thấy ${number(result.ruleCount)} gợi ý món gọi kèm.`;
      patch.snapshots = await loadSnapshots();
    } catch (err) { patch.message = `Không hoàn tất: ${err.message}`; }
    set({ ...patch, busy: false });
  }

  async function applyAndGoToCombos() {
    const st = current.current;
    if (st.busy) return;
    if (canApproveCombos && !sameThresholds(st.thresholds, st.savedThresholds)) {
      set({ busy: true, message: 'Đang lưu mức lọc cho trang Gợi ý combo…' });
      try {
        await saveThresholdsToBranch(st.thresholds);
      } catch (err) {
        set({ busy: false, message: `Chưa lưu được mức lọc mặc định: ${err.message}. Bạn vẫn có thể kiểm tra lại ở trang Cấu hình chi nhánh.` });
        return;
      }
      set({ busy: false, message: '' });
    }
    goToCombos?.();
  }

  async function persistOnly() {
    const st = current.current;
    if (st.busy) return;
    set({ busy: true, message: 'Đang lưu mức lọc mặc định cho trang Combo…' });
    try {
      await saveThresholdsToBranch(st.thresholds);
      set({ message: 'Đã lưu mức lọc này làm mặc định cho tab Gợi ý từ dữ liệu bán.' });
    } catch (err) {
      set({ message: `Không lưu được mức lọc: ${err.message}` });
    }
    set({ busy: false });
  }

  async function selectSnapshot(id) {
    const st = current.current;
    if (st.busy) return;
    set({ busy: true, message: 'Đang mở bộ dữ liệu đã chọn…' });
    try {
      const data = await request(`/api/fp-pipeline?branchId=${branchId}&page=1&datasetId=${encodeURIComponent(id)}`);
      if (!data.dataset) throw new Error('Không tìm thấy bộ dữ liệu này.');
      retained.datasetId = data.dataset._id;
      retained.result = null;
      set({ dataset: data.dataset, result: null, page: 0, message: 'Đã mở bộ dữ liệu.' });
    } catch (err) { set({ message: `Không hoàn tất: ${err.message}` }); }
    set({ busy: false });
  }

  async function removeSnapshot(id) {
    if (current.current.busy) return;
    set({ busy: true, message: 'Đang xóa bộ dữ liệu…' });
    const patch = {};
    try {
      await request(`/api/fp-pipeline/dataset?branchId=${branchId}&datasetId=${encodeURIComponent(id)}`, { method: 'DELETE' });
      const st = current.current;
      if (st.dataset && String(st.dataset._id) === String(id)) Object.assign(patch, { dataset: null, result: null, page: 0 });
      patch.snapshots = st.snapshots.filter(x => String(x.id) !== String(id));
      patch.message = 'Đã xóa bộ dữ liệu.';
    } catch (err) { patch.message = `Không hoàn tất: ${err.message}`; }
    set({ ...patch, busy: false });
  }

  async function changePage(next) {
    const st = current.current;
    if (st.busy || !st.dataset) return;
    if (!st.dataset.pagination) { set({ page: Math.max(0, next) }); return; }
    if (next < 0 || (next + 1) * PAGE_SIZE > totalRowsOf(st.dataset)) return;
    set({ busy: true, message: 'Đang tải hóa đơn…' });
    const patch = {};
    try {
      const data = await request(`/api/fp-pipeline?branchId=${branchId}&page=${next + 1}&datasetId=${encodeURIComponent(st.dataset._id)}`);
      if (!data.dataset || String(data.dataset._id) !== String(st.dataset._id)) throw new Error('Bộ dữ liệu không còn tồn tại. Mở lại trang để tải dữ liệu mới.');
      Object.assign(patch, { dataset: data.dataset, page: next, message: 'Đã tải hóa đơn.' });
    } catch (err) { patch.message = `Không hoàn tất: ${err.message}`; }
    set({ ...patch, busy: false });
  }

  const { dataset, result, page, busy, snapshots, message, thresholds, savedThresholds, sort, from, to } = s;
  const names = ids => (ids || []).map(id => dataset?.columns.find(c => String(c.id) === String(id))?.name || id).join(' + ');
  const rows = dataset ? (dataset.pagination ? dataset.rows : dataset.rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)) : [];
  const totalRows = totalRowsOf(dataset);
  const totalPages = Math.max(1, Math.ceil(totalRows / PAGE_SIZE));
  const rules = sortRules(result?.rules, sort);
  const minCount = result?.minCount ?? 0;
  const values = toFormValues(thresholds);
  const activePreset = matchPreset(thresholds);
  const latestSnapshotId = snapshots[0]?.id;
  const thresholdsSynced = sameThresholds(thresholds, savedThresholds);
  const sortHeader = (key, label) => <button type="button" className="fp-sort" data-sort={key} onClick={() => set({ sort: { key, dir: sort.key === key && sort.dir === 'desc' ? 'asc' : 'desc' } })}>{label}{sort.key === key ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ''}</button>;
  const relaxHint = () => {
    const suggestions = relaxOptions(thresholds);
    if (!suggestions.length) return <p className="fp-warn">Không có luật nào đạt ngưỡng hiện tại. Thử mở rộng khoảng ngày bán ở Bước 1.</p>;
    const relax = (key, value) => run('mine', { thresholds: withRelaxedThresholds(thresholds, key, value) });
    return <div className="fp-empty"><p><b>Chưa tìm thấy gợi ý nào với mức lọc hiện tại.</b>{` Đã tìm thấy ${number(result.patternCount)} nhóm món nhưng chưa đủ độ chắc chắn để thành gợi ý.`}</p>
      <p>Bạn có thể bấm nhanh để mở rộng mức lọc:</p><div className="fp-actions">{suggestions.map(x => <button key={x.key} type="button" className="btn secondary" data-relax={x.key} data-value={x.value} onClick={() => relax(x.key, Number(x.value))}>{x.label}</button>)}
      <button type="button" className="btn secondary" data-relax="all" data-value="0" onClick={() => relax('all', 0)}>Nới tất cả</button></div></div>;
  };
  const choosePreset = preset => {
    if (dataset) run('mine', { thresholds: { ...preset.thresholds } });
    else set({ thresholds: { ...preset.thresholds }, message: `Đã chọn mức “${preset.label}”. Tiếp theo hãy chọn khoảng ngày ở Bước 1.` });
  };

  return (
    <div id="fp-root"><div className="fp-pipeline">
      <header className="page-head">
        <div>
          <h1>Phân tích & gợi ý combo</h1>
        </div>
      </header>

      <section className="panel">
        <h2 className="fp-step-title"><span className="fp-step-badge">1</span>Chọn khoảng ngày bán hàng</h2>
        <div className="fp-quick-dates" aria-label="Chọn nhanh khoảng ngày">
          <span>Chọn nhanh:</span>
          {QUICK_RANGES.map(days => (
            <button key={days} type="button" className="btn secondary" data-quick-range={days} disabled={busy}
              onClick={() => { const range = recentDateRange(days); set({ from: range.from, to: range.to, message: '' }); }}>
              {`${days} ngày qua`}
            </button>
          ))}
        </div>
        {/* Uncontrolled like before: dates are read on submit; remounted when quick-range changes them. */}
        <form id="fp-form" className="filter-row" key={`${from}|${to}`} onSubmit={event => { event.preventDefault(); const form = new FormData(event.target); run('refine-and-mine', { from: form.get('from'), to: form.get('to') }); }}>
          <DateRangeField label="Khoảng ngày phân tích" fromName="from" toName="to" defaultValue={{ from, to }} required clearable disabled={busy} />
          <div className="filter-row-end fp-form-actions">
            <button className="btn primary" disabled={busy}>Tạo & phân tích</button>
            <button type="button" className="btn secondary" id="fp-mine" disabled={busy || !dataset} onClick={() => run('mine')}>Phân tích lại</button>
          </div>
        </form>
        {dataset ? (
          <div className="fp-summary">
            <strong>{`Dữ liệu đang dùng: ${fmtDate(dataset.from)} → ${fmtDate(dataset.to)}`}</strong>
            <span>{`${number(totalRows)} lượt bàn`}</span>
            <span>{`${number(dataset.columns.length)} món khác nhau`}</span>
            {minCount ? <span>{`Ít nhất ${number(minCount)} lượt cùng gọi`}</span> : null}
          </div>
        ) : null}
        <p role="status" aria-live="polite" hidden={!message}>{message}</p>
      </section>

      <section className="panel">
        <h2 className="fp-step-title"><span className="fp-step-badge">2</span>Chọn mức độ gợi ý</h2>
        <div className="fp-presets" role="group" aria-label="Mức độ gợi ý combo">
          {PRESET_THRESHOLDS.map(preset => (
            <button key={preset.id} type="button" className={`fp-preset${activePreset === preset.id ? ' is-active' : ''}`}
              data-preset={preset.id} disabled={busy} onClick={() => choosePreset(preset)}>
              <strong>{preset.label}</strong>
              <small>{`Xuất hiện ≥ ${pct(preset.thresholds.support)} · Đi kèm ≥ ${pct(preset.thresholds.confidence)} · Liên hệ ≥ ${preset.thresholds.lift}`}</small>
            </button>
          ))}
        </div>
        <details className="fp-advanced">
          <summary>{`Tùy chỉnh nâng cao (đang dùng: ${pct(thresholds.support)} / ${pct(thresholds.confidence)} / lift ${thresholds.lift} / tối đa ${thresholds.maxLength} món)`}</summary>
          <form id="fp-threshold-form" key={JSON.stringify(values)} onSubmit={event => {
            event.preventDefault();
            let next;
            try { next = parseThresholdForm(Object.fromEntries(new FormData(event.target))); } catch (error) { set({ message: error.message }); return; }
            run('mine', { thresholds: next });
          }}>
            <div className="fp-thresholds">
              <label>Support tối thiểu (%)<input type="number" name="support" min="0.1" max="100" step="0.1" defaultValue={values.support} disabled={busy} /></label>
              <label>Confidence tối thiểu (%)<input type="number" name="confidence" min="0" max="100" step="1" defaultValue={values.confidence} disabled={busy} /></label>
              <label>Lift tối thiểu<input type="number" name="lift" min="0" max="100" step="0.1" defaultValue={values.lift} disabled={busy} /></label>
              <label>Số món tối đa mỗi combo<select name="maxLength" defaultValue={values.maxLength} disabled={busy}>{MAX_LENGTH_OPTIONS.map(v => <option key={v} value={v}>{`${v} món`}</option>)}</select></label>
            </div>
            <div className="fp-actions">
              <button type="submit" className="btn primary" disabled={busy || !dataset}>Áp dụng ngưỡng</button>
              {canApproveCombos ? <button type="button" className="btn secondary" disabled={busy || thresholdsSynced} onClick={persistOnly}>{thresholdsSynced ? 'Đã đồng bộ với trang Combo' : 'Lưu làm mặc định cho trang Combo'}</button> : null}
            </div>
          </form>
        </details>
      </section>

      <section className="panel">
        <div className="fp-result-head">
          <h2 className="fp-step-title"><span className="fp-step-badge">3</span>Kết quả gợi ý món gọi kèm</h2>
          {canApproveCombos && goToCombos ? (
            <button type="button" className="btn primary" id="fp-go-combos" disabled={busy} onClick={applyAndGoToCombos}>
              {thresholdsSynced ? 'Sang duyệt combo đề xuất' : 'Áp dụng mức lọc & sang duyệt combo'}
            </button>
          ) : null}
        </div>
        {result ? <>
          <p>
            <b>{`Tìm thấy ${number(result.ruleCount)} gợi ý từ ${number(result.transactions)} lượt bàn.`}</b>
            {result.ruleCount > (result.returnedRuleCount ?? result.rules.length) ? ` (Hiển thị ${number(result.returnedRuleCount ?? result.rules.length)} gợi ý mạnh nhất)` : ''}
          </p>
          {rules.length ? <Table
            headers={['Gợi ý bán kèm', sortHeader('confidence', 'Tỷ lệ gọi kèm'), sortHeader('support', 'Tần suất xuất hiện'), sortHeader('lift', 'Độ liên kết')]}
            rows={rules.map(r => [
              <><strong>{names(r.antecedents)}</strong> <span className="fp-arrow">→</span> <strong>{names(r.consequents)}</strong>
                <details><summary>Xem số liệu chứng minh</summary><RuleEvidence rule={r} /></details></>,
              <>{pct(r.confidence)}<Bar value={r.confidence} /></>,
              <>{pct(r.support)}<Bar value={r.support} /></>,
              <>{Number(r.lift).toFixed(2)}<Bar value={Math.min(1, r.lift / 3)} /></>,
            ])}
          /> : result.ruleCount ? <p>Không có luật nào đạt ngưỡng.</p> : relaxHint()}
        </> : <p>Chưa có kết quả phân tích.</p>}
      </section>

      <details className="panel fp-tech">
        <summary>Chi tiết thuật toán FP-Growth (dành cho kiểm tra kỹ thuật)</summary>
        {result ? (
          <div className="fp-tech-block">
            <p className="fp-hint">{`Nguồn: ${result.source} · Bộ dữ liệu ${result.datasetId} · ${Number(result.elapsedMs).toFixed(1)} ms · ${number(result.patternCount)} nhóm món phổ biến · ${number(result.ruleCount)} luật.`}</p>
            <h3>Nhóm món phổ biến</h3>
            {result.patterns.length ? <Table headers={['Nhóm món', 'Số lượt bàn', 'Support', '']} rows={result.patterns.map(p => [names(p.items), number(p.supportCount), pct(p.support), <Bar value={p.support} />])} /> : <p>Không có tập phổ biến nào đạt ngưỡng.</p>}
          </div>
        ) : null}

        <div className="fp-tech-block">
          <h3>Hóa đơn nguồn</h3>
          {dataset ? <><p className="fp-hint">{`Mã snapshot: ${dataset._id} · Bỏ ${number(dataset.emptyOrders)} hóa đơn rỗng`}</p><Table headers={['Hóa đơn', 'Nguồn', 'Món × số lượng']} rows={rows.map(r => [r.orderCode || r.orderId, r.origin, r.raw.map((i, k) => <span key={k}>{k ? <br /> : null}{`${names([i.productId])} × ${i.quantity}`}</span>)])} /></> : <p>Chưa có dữ liệu.</p>}
        </div>

        <div className="fp-tech-block">
          <h3>Ma trận mua kèm (0/1)</h3>
          {dataset ? <Table headers={['Hóa đơn', ...dataset.columns.map(c => <>{c.name}<br /><small>{`ID ${c.id}`}</small></>)]} rows={rows.map(r => [r.orderCode || r.orderId, ...r.bits.map(b => <span className={`fp-bit ${b ? 'one' : ''}`}>{b}</span>)])} /> : <p>Chưa có bộ dữ liệu.</p>}
          {dataset ? <div className="fp-pager"><button id="fp-prev" className="btn secondary" disabled={page === 0 || busy} onClick={() => changePage(page - 1)}>Trang trước</button><span>{`Trang ${page + 1}/${totalPages} · ${PAGE_SIZE} lượt bàn/trang`}</span><button id="fp-next" className="btn secondary" disabled={(page + 1) * PAGE_SIZE >= totalRows || busy} onClick={() => changePage(page + 1)}>Trang sau</button></div> : null}
        </div>

        <div className="fp-tech-block">
          <h3>Lịch sử bộ dữ liệu đã lưu</h3>
          {snapshots.length ? <Table headers={['Ngày bán', 'Số lượt bàn', 'Số món', 'Đã lưu lúc', 'Thao tác']} rows={snapshots.map(x => [
            <>{`${fmtDate(x.from)} → ${fmtDate(x.to)}`}{String(x.id) === String(latestSnapshotId) ? <> <small className="fp-hint">(trang Combo đang dùng)</small></> : null}</>,
            number(x.transactionCount), number(x.columnCount), new Date(x.createdAt).toLocaleString('vi-VN'),
            <div className="fp-actions">
              <button type="button" className="btn secondary" data-select-dataset={x.id} disabled={busy || String(dataset?._id) === String(x.id)} onClick={() => selectSnapshot(x.id)}>{String(dataset?._id) === String(x.id) ? 'Đang xem' : 'Xem'}</button>
              <button type="button" className="btn secondary fp-delete" data-dataset={x.id} disabled={busy} onClick={() => removeSnapshot(x.id)}>Xóa</button>
            </div>,
          ])} /> : busy ? <p role="status">Đang tải lịch sử bộ dữ liệu…</p> : <p>Chưa có bộ dữ liệu nào được lưu.</p>}
        </div>
      </details>
    </div></div>
  );
}

export function PipelinePage({ engine }) {
  const { state } = engine;
  return <FpPipeline
    request={engine.api}
    branchId={state.branch}
    retained={engine.pipelineView()}
    canApproveCombos={engine.access(['ADMIN', 'MANAGER'])}
    goToCombos={() => { state.comboTab = 'suggested'; engine.goTo('combos'); }}
  />;
}
