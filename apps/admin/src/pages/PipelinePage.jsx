// Luồng FP-Growth: invoices (PostgreSQL) → 0/1 matrix (MongoDB) → frequent item sets and rules.
// Same screens as the previous fp-pipeline.js; thresholds are chosen by the user.
import { useEffect, useRef, useState } from 'react';
import { number } from '@dusko/core/api.js';
import { DEFAULT_THRESHOLDS, MAX_LENGTH_OPTIONS, parseThresholdForm, relaxOptions, withRelaxedThresholds, sortRules, barWidth, toFormValues } from '../fp-rules.js';
import { RuleEvidence } from './ai.jsx';

/** Invoices per page, for both the source table and the matrix. */
const PAGE_SIZE = 20;
const pct = value => `${(Number(value || 0) * 100).toFixed(2)}%`;
const Bar = ({ value, scale = 1 }) => <span className="fp-bar"><i style={{ width: `${barWidth(value, scale)}%` }}></i></span>;
const totalRowsOf = ds => ds?.pagination?.totalRows ?? ds?.rows.length ?? 0;

function Table({ headers, rows }) {
  return <div className="fp-scroll"><table><thead><tr>{headers.map((x, i) => <th key={i}>{x}</th>)}</tr></thead><tbody>{rows.map((cells, i) => <tr key={i}>{cells.map((x, j) => <td key={j}>{x}</td>)}</tr>)}</tbody></table></div>;
}

/**
 * retained: kept by the engine per user and branch, so leaving and coming back shows the last result.
 * options: { canApproveCombos, goToCombos }
 */
export function FpPipeline({ request, branchId, retained = {}, canApproveCombos = false, goToCombos }) {
  const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
  const [s, setS] = useState(() => ({
    dataset: null, result: null, page: 0, busy: true, snapshots: [], message: 'Đang tìm bộ dữ liệu đã lưu của chi nhánh…',
    thresholds: { ...DEFAULT_THRESHOLDS, ...(retained.thresholds || {}) }, sort: { key: 'lift', dir: 'desc' },
    from: new Date(Date.parse(today) - 59 * 86400000).toISOString().slice(0, 10), to: today,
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
        const data = await request(`/api/fp-pipeline?branchId=${branchId}&page=1`);
        patch.dataset = data.dataset;
        if (data.dataset) { patch.from = data.dataset.from; patch.to = data.dataset.to; if (String(retained.datasetId) === String(data.dataset._id)) patch.result = retained.result || null; }
        patch.snapshots = await snapshotsLoad;
        patch.message = data.dataset ? 'Đã tải bộ dữ liệu gần nhất.' : 'Chưa có bộ dữ liệu.';
      } catch (err) { patch.message = `Không kết nối được: ${err.message}`; }
      set({ ...patch, busy: false });
    })();
    return () => { mounted.current = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function run(action, overrides = {}) {
    const st = { ...current.current, ...overrides };
    if (st.busy) return;
    if (action === 'mine' && !st.dataset) { set({ ...overrides, message: 'Chưa có bộ dữ liệu phân tích.' }); return; }
    set({ ...overrides, busy: true, message: action === 'refine' ? 'Đang tạo bộ dữ liệu…' : 'Đang phân tích mua kèm…' });
    const patch = {};
    try {
      const body = action === 'refine' ? { branchId, from: st.from, to: st.to } : { branchId, datasetId: st.dataset._id, thresholds: st.thresholds };
      const data = await request(`/api/fp-pipeline/${action}${action === 'refine' ? '?page=1' : ''}`, { method: 'POST', body });
      let { dataset, result } = st;
      if (action === 'refine') { dataset = data.dataset; result = null; patch.page = 0; } else result = data;
      Object.assign(patch, { dataset, result });
      retained.result = result; retained.datasetId = dataset._id; retained.thresholds = st.thresholds;
      patch.message = action === 'refine' ? 'Đã tạo bộ dữ liệu.' : 'Đã phân tích xong.';
      patch.snapshots = await loadSnapshots();
    } catch (err) { patch.message = `Không hoàn tất: ${err.message}`; }
    set({ ...patch, busy: false });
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
      if (!data.dataset || String(data.dataset._id) !== String(st.dataset._id)) throw new Error('Bộ dữ liệu không còn tồn tại. Mở lại Luồng FP-Growth để tải dữ liệu mới.');
      Object.assign(patch, { dataset: data.dataset, page: next, message: 'Đã tải hóa đơn.' });
    } catch (err) { patch.message = `Không hoàn tất: ${err.message}`; }
    set({ ...patch, busy: false });
  }

  const { dataset, result, page, busy, snapshots, message, thresholds, sort, from, to } = s;
  const names = ids => (ids || []).map(id => dataset?.columns.find(c => String(c.id) === String(id))?.name || id).join(' + ');
  const rows = dataset ? (dataset.pagination ? dataset.rows : dataset.rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)) : [];
  const totalRows = totalRowsOf(dataset);
  const totalPages = Math.max(1, Math.ceil(totalRows / PAGE_SIZE));
  const rules = sortRules(result?.rules, sort);
  const minCount = result?.minCount ?? 0;
  const values = toFormValues(thresholds);
  const sortHeader = (key, label) => <button type="button" className="fp-sort" data-sort={key} onClick={() => set({ sort: { key, dir: sort.key === key && sort.dir === 'desc' ? 'asc' : 'desc' } })}>{label}{sort.key === key ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ''}</button>;
  const relaxHint = () => {
    const suggestions = relaxOptions(thresholds);
    if (!suggestions.length) return <p className="fp-warn">Không có luật nào đạt ngưỡng hiện tại.</p>;
    const relax = (key, value) => run('mine', { thresholds: withRelaxedThresholds(thresholds, key, value) });
    return <div className="fp-empty"><p><b>Không có luật nào đạt ngưỡng.</b>{` Đã tìm ${number(result.patternCount)} tập phổ biến nhưng chưa tập nào sinh ra luật đủ tin cậy.`}</p>
      <p>Thử nới ngưỡng:</p><div className="fp-actions">{suggestions.map(x => <button key={x.key} type="button" className="btn secondary" data-relax={x.key} data-value={x.value} onClick={() => relax(x.key, Number(x.value))}>{x.label}</button>)}
      <button type="button" className="btn secondary" data-relax="all" data-value="0" onClick={() => relax('all', 0)}>Nới tất cả</button></div></div>;
  };

  return (
    <div id="fp-root"><div className="fp-pipeline"><header className="page-head"><div><h1>Phân tích mua kèm</h1><p>Tạo bộ dữ liệu hóa đơn, chọn ngưỡng và tìm nhóm món thường được mua cùng (FP-Growth).</p></div></header>
      <section className="panel">
        {/* Uncontrolled like before: the dates are read when the form is sent; remounted when they change. */}
        <form id="fp-form" key={`${from}|${to}`} onSubmit={event => { event.preventDefault(); const form = new FormData(event.target); run('refine', { from: form.get('from'), to: form.get('to') }); }}>
          <label>Từ ngày<input type="date" name="from" required defaultValue={from} disabled={busy} /></label><label>Đến ngày<input type="date" name="to" required defaultValue={to} disabled={busy} /></label>
          <button className="btn primary" disabled={busy}>Tạo bộ dữ liệu</button><button type="button" className="btn secondary" id="fp-mine" disabled={busy || !dataset} onClick={() => run('mine')}>Phân tích</button>
        </form>
        <p role="status" aria-live="polite">{message}</p>
      </section>
      {dataset ? <><div className="fp-summary"><strong>{`${number(totalRows)} hóa đơn`}</strong><strong>{`${number(dataset.columns.length)} cột món`}</strong>{minCount ? <strong>{`Ngưỡng thực tế: ít nhất ${number(minCount)} giỏ`}</strong> : null}</div><p>Bộ dữ liệu: <code>{dataset._id}</code>{` · Ngày bán ${dataset.from} → ${dataset.to} · Bỏ ${number(dataset.emptyOrders)} hóa đơn rỗng`}</p></> : null}

      <section className="panel"><h2>Hóa đơn nguồn</h2>{dataset ? <Table headers={['Hóa đơn', 'Nguồn', 'Món × số lượng']} rows={rows.map(r => [r.orderCode || r.orderId, r.origin, r.raw.map((i, k) => <span key={k}>{k ? <br /> : null}{`${names([i.productId])} × ${i.quantity}`}</span>)])} /> : <p>Chưa có dữ liệu.</p>}</section>
      <section className="panel"><h2>Ma trận mua kèm</h2><p>Mỗi dòng là một hóa đơn, mỗi cột là một mã món. <b>1 = có món</b>, 0 = không có. Kéo ngang để xem các cột.</p>
        {dataset ? <Table headers={['Hóa đơn', ...dataset.columns.map(c => <>{c.name}<br /><small>{`ID ${c.id}`}</small></>)]} rows={rows.map(r => [r.orderCode || r.orderId, ...r.bits.map(b => <span className={`fp-bit ${b ? 'one' : ''}`}>{b}</span>)])} /> : <p>Chưa có bộ dữ liệu.</p>}
        {dataset ? <div className="fp-pager"><button id="fp-prev" className="btn secondary" disabled={page === 0 || busy} onClick={() => changePage(page - 1)}>Trang trước</button><span>{`Trang ${page + 1}/${totalPages} · ${PAGE_SIZE} hóa đơn/trang cho cả hai bảng`}</span><button id="fp-next" className="btn secondary" disabled={(page + 1) * PAGE_SIZE >= totalRows || busy} onClick={() => changePage(page + 1)}>Trang sau</button></div> : null}
      </section>

      <section className="panel"><h2>Bộ lọc phân tích</h2>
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
            <label>Số món tối đa mỗi tập<select name="maxLength" defaultValue={values.maxLength} disabled={busy}>{MAX_LENGTH_OPTIONS.map(v => <option key={v} value={v}>{`${v} món`}</option>)}</select></label>
          </div>
          <button type="submit" className="btn primary" disabled={busy || !dataset}>Áp dụng ngưỡng</button>
        </form>
      </section>

      <section className="panel"><h2>Kết quả phân tích</h2>{result ? <>
        <p><b>{`${number(result.patternCount)} tập phổ biến · ${number(result.ruleCount)} luật`}</b>{` · ${Number(result.elapsedMs).toFixed(1)} ms phân tích.`}</p>
        <p>{`Nguồn: ${result.source} · Bộ dữ liệu ${result.datasetId} · ${number(result.transactions)} giỏ hàng · Ngưỡng: support ${pct(result.thresholds.support)} · confidence ${pct(result.thresholds.confidence)} · lift ${result.thresholds.lift} · tối đa ${result.thresholds.maxLength} món/tập.`}</p>
        <p className="fp-hint">{`Hiển thị tối đa ${number(result.returnedPatternCount ?? result.patterns.length)}/${number(result.patternCount)} tập và ${number(result.returnedRuleCount ?? result.rules.length)}/${number(result.ruleCount)} luật.`}</p>
        <h3>Nhóm món phổ biến</h3>{result.patterns.length ? <Table headers={['Nhóm món', 'Số giỏ', 'Support', '']} rows={result.patterns.map(p => [names(p.items), number(p.supportCount), pct(p.support), <Bar value={p.support} />])} /> : <p>Không có tập phổ biến nào đạt ngưỡng.</p>}
        <h3>Luật gợi ý</h3>{rules.length ? <Table headers={[sortHeader('support', 'Support'), sortHeader('confidence', 'Confidence'), sortHeader('lift', 'Lift'), 'Nhóm món']} rows={rules.map(r => [
          <>{pct(r.support)}<Bar value={r.support} /></>, <>{pct(r.confidence)}<Bar value={r.confidence} /></>, <>{Number(r.lift).toFixed(3)}<Bar value={Math.min(1, r.lift / 3)} /></>,
          <>{names(r.antecedents)} <span className="fp-arrow">→</span> {names(r.consequents)}<details><summary>Căn cứ số liệu</summary><RuleEvidence rule={r} /></details></>,
        ])} /> : result.ruleCount ? <p>Không có luật nào đạt ngưỡng.</p> : relaxHint()}
        {canApproveCombos && goToCombos ? <div className="fp-actions"><button type="button" className="btn primary" id="fp-go-combos" onClick={goToCombos}>Duyệt combo từ các luật này</button></div> : null}
      </> : <p>Chọn ngưỡng rồi nhấn “Áp dụng ngưỡng”.</p>}</section>

      <section className="panel"><h2>Lịch sử bộ dữ liệu</h2>
        {snapshots.length ? <Table headers={['Ngày bán', 'Số hóa đơn', 'Số món', 'Đã lưu lúc', '']} rows={snapshots.map(x => [`${x.from} → ${x.to}`, number(x.transactionCount), number(x.columnCount), new Date(x.createdAt).toLocaleString('vi-VN'), <button type="button" className="btn secondary fp-delete" data-dataset={x.id} disabled={busy} onClick={() => removeSnapshot(x.id)}>Xóa</button>])} />
          : busy ? <p role="status">Đang tải lịch sử bộ dữ liệu…</p> : <p>Chưa có snapshot nào.</p>}
      </section>
    </div></div>
  );
}

export function PipelinePage({ engine }) {
  const { state } = engine;
  return <FpPipeline request={engine.api} branchId={state.branch} retained={engine.pipelineView()} canApproveCombos={engine.access(['ADMIN'])} goToCombos={() => engine.goTo('combos')} />;
}
