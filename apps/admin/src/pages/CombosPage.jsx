// Combo: the restaurant's own combos (metrics, search/filter, create, edit, on/off, delete) and the
// ranked suggestions from sales data (action button to FP-Growth, metrics, clean cards, centered empty state).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { money, number } from '@dusko/core/api.js';
import { confirmDialog } from '@dusko/ui/components/confirm-dialog.js';
import { ClearFiltersButton, FilterSelect, Icon, MetricCard, MetricGrid, RowMenu, SearchField, StatusBadge, Tabs } from '@dusko/ui/react/components.jsx';
import { openDialog } from '@dusko/ui/react/dialog.jsx';
import { CheckField, DialogFrame, Field } from '@dusko/ui/react/DialogFrame.jsx';
import { suggestedComboPrices } from '../fp-rules.js';
import { Btn, Empty, PageTitle, PagedTable } from './kit.jsx';

const live = c => c.approved && Number.isSafeInteger(c.price) && c.price > 0 && c.price < c.total;
const validPrice = (price, combo) => Number.isSafeInteger(price) && price > 0 && price < combo.total;
const fmtPct = value => `${number(Number(value || 0) * 100)}%`;

// One card = one decision: dishes, retail price, clear metrics (no collapsible blocks), quick discounts, combo price.
function ComboCard({ combo: c, onSave, onDirty }) {
  const [price, setPrice] = useState(c.price ?? '');
  const value = Number(price);
  const entered = price !== '' && price !== null;
  const saving = !entered ? '' : validPrice(value, c) ? `Khách tiết kiệm ${money(c.total - value)}` : 'Giá combo phải lớn hơn 0 và thấp hơn tổng giá lẻ';
  const together = c.explanation?.rule?.confidence;
  const quickPrices = suggestedComboPrices(c.total);
  const pickPrice = next => { onDirty(); setPrice(String(next)); };
  return (
    <section className="panel combo-card" data-combo-card={c.id}>
      <div className="combo-card-head">
        <h2>{c.rank ? <span className="combo-rank">{`#${c.rank}`}</span> : null}{c.items.map(i => i.name).join(' + ')}</h2>
        {live(c) ? <StatusBadge tone="success">Đang bán</StatusBadge> : <StatusBadge tone="warning">Chờ duyệt</StatusBadge>}
      </div>
      {c.tie ? <p className="combo-tie"><StatusBadge tone="info">Đồng hạng với gợi ý xếp trên</StatusBadge></p> : null}
      <dl className="combo-facts combo-facts--four">
        <div><dt>Tổng giá lẻ</dt><dd>{money(c.total)}</dd></div>
        <div><dt>Tỷ lệ gọi kèm</dt><dd>{Number.isFinite(together) ? `${fmtPct(together)} lượt` : '—'}</dd></div>
        {c.rank ? <div><dt>Tần suất</dt><dd>{fmtPct(c.support)}</dd></div> : null}
        {c.rank ? <div><dt>Mức liên hệ</dt><dd>{number(c.lift)}</dd></div> : null}
      </dl>
      <div className="combo-card-bottom">
        {quickPrices.length ? (
          <div className="combo-quick-prices" role="group" aria-label="Chọn nhanh mức giảm giá">
            <span>Giảm nhanh:</span>
            <div className="combo-quick-buttons">
              {quickPrices.map(opt => (
                <button key={opt.percent} type="button" className={`btn secondary${Number(price) === opt.price ? ' is-active' : ''}`} title={money(opt.price)} data-quick-discount={opt.percent} onClick={() => pickPrice(opt.price)}>
                  {`-${opt.percent}%`}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <label className="combo-price">
          <span>Giá combo</span>
          <input type="number" data-price="" min="1" max={c.total - 1} step="1" value={price} placeholder={`VD: ${c.total >= 2000 ? c.total - 10000 > 0 ? c.total - 10000 : Math.floor(c.total * 0.9) : Math.max(1, c.total - 1)}`} onChange={event => { onDirty(); setPrice(event.target.value); }} />
        </label>
        <p data-saving="" className={entered && !validPrice(value, c) ? 'combo-saving is-error' : 'combo-saving'}>{saving}</p>
        <div className="combo-actions">
          <button className="btn primary" data-key={c.id} data-approve="true" onClick={event => onSave(event.currentTarget, c.id, true, value)}>{c.approved ? 'Lưu giá' : 'Duyệt và bán'}</button>
          {c.approved ? <button className="btn secondary" data-key={c.id} data-approve="false" onClick={event => onSave(event.currentTarget, c.id, false)}>Ngừng bán</button> : null}
        </div>
      </div>
    </section>
  );
}

const fmtDate = value => value ? String(value).split('-').reverse().join('/') : '';

export function ComboApproval({ request, branchId, registerLiveRefresh, heading = true, goToPipeline }) {
  const [state, setState] = useState({ loading: true });
  const [all, setAll] = useState(false);
  const [datasetId, setDatasetId] = useState('');
  const [sortBy, setSortBy] = useState('lift');
  const [status, setStatus] = useState('');
  const flags = useRef({ busy: false, dirty: false, mounted: true });
  const root = useRef(null);
  const load = useCallback(async () => {
    const params = new URLSearchParams({ branchId: String(branchId), ...(all ? { all: 'true' } : {}), ...(datasetId ? { datasetId } : {}) });
    const data = await request(`/api/combos/approval?${params}`);
    if (!flags.current.mounted) return;
    flags.current.dirty = false;
    setStatus('');
    setState(current => ({ data, version: (current.version || 0) + 1 }));
  }, [request, branchId, all, datasetId]);
  const start = useCallback(() => {
    setState({ loading: true });
    load().catch(error => { if (flags.current.mounted) setState({ error: error.message }); });
  }, [load]);
  useEffect(() => {
    flags.current.mounted = true;
    start();
    // Live updates reload the list unless an edit or a save is in progress.
    registerLiveRefresh?.(async () => { if (flags.current.busy || flags.current.dirty || root.current?.querySelector('input:focus')) throw Error('busy'); await load(); });
    return () => { flags.current.mounted = false; registerLiveRefresh?.(null); };
  }, [start, load, registerLiveRefresh]);
  const save = async (button, key, approved, price) => {
    if (flags.current.busy) return;
    const combo = state.data.combos.find(c => c.id === key);
    if (approved && !validPrice(price, combo)) { setStatus('Nhập giá combo lớn hơn 0 và thấp hơn tổng giá lẻ.'); return; }
    const name = combo ? combo.items.map(i => i.name).join(' + ') : key;
    const confirmed = await confirmDialog(approved
      ? { title: combo?.approved ? 'Lưu giá combo?' : 'Duyệt và áp dụng giá combo?', message: 'Combo sẽ hiển thị cho khách với giá ưu đãi này.', details: [['Combo', name], ['Tổng giá lẻ', money(combo.total)], ['Giá combo', money(price)], ['Khách tiết kiệm', money(combo.total - price)]], confirmLabel: combo?.approved ? 'Lưu giá' : 'Duyệt và áp dụng' }
      : { title: 'Ngừng hiển thị combo?', message: 'Khách sẽ không còn thấy combo này. Đơn đã đặt không bị thay đổi.', details: [['Combo', name]], confirmLabel: 'Ngừng hiển thị', tone: 'warning' });
    if (!confirmed) return;
    flags.current.busy = true; button.disabled = true;
    try { await request('/api/combos/approval', { method: 'POST', body: { branchId, key, approved, ...(approved ? { price } : {}) } }); await load(); }
    catch (error) { setStatus(error.message); button.disabled = false; }
    finally { flags.current.busy = false; }
  };
  let content;
  if (state.loading) content = <div className="empty"><p role="status">Đang tải đề xuất combo…</p></div>;
  else if (state.error) content = <div className="empty"><p>{`Không tải được đề xuất combo: ${state.error}`}</p><p><button className="btn secondary" type="button" id="combos-retry" onClick={start}>Thử lại</button></p></div>;
  else {
    const { totalCandidates = 0, limit, datasets = [], dataset } = state.data;
    // This tab lists the ranked suggestions only; the restaurant's own combos are on the first tab.
    const rawCombos = state.data.combos.filter(c => c.rank);
    const combos = [...rawCombos].sort((a, b) => {
      if (sortBy === 'revenue') return b.total - a.total || a.rank - b.rank;
      if (sortBy === 'confidence') return b.confidence - a.confidence || b.lift - a.lift || a.rank - b.rank;
      if (sortBy === 'support') return b.support - a.support || b.lift - a.lift || a.rank - b.rank;
      if (sortBy === 'items') return a.items.length - b.items.length || b.lift - a.lift || a.rank - b.rank;
      return a.rank - b.rank;
    });
    const activeDatasetId = datasetId || dataset?.id || '';
    content = <>
      {heading ? <div className="page-head"><div><h1>Giá và ưu đãi combo</h1></div></div> : null}
      <div className="mod-filters filter-row">
        {datasets.length > 0 ? (
          <FilterSelect label="Nguồn dữ liệu bán" id="combo-dataset-picker" value={activeDatasetId} onChange={e => setDatasetId(e.target.value)}>
            {datasets.map(d => (
              <option key={d.id} value={d.id}>{`${fmtDate(d.from)} → ${fmtDate(d.to)} (${number(d.transactionCount)} lượt)${d.isLatest ? ' · Mới nhất' : ''}`}</option>
            ))}
          </FilterSelect>
        ) : null}
        <FilterSelect label="Sắp xếp theo" id="combo-sort-picker" value={sortBy} onChange={e => setSortBy(e.target.value)}>
          <option value="lift">Mức độ liên hệ</option>
          <option value="revenue">Giá trị combo cao nhất</option>
          <option value="confidence">Tỷ lệ gọi kèm cao nhất</option>
          <option value="support">Tần suất xuất hiện cao nhất</option>
          <option value="items">Ít món nhất</option>
        </FilterSelect>
        {goToPipeline ? <button type="button" className="btn primary filter-row-end" data-go-pipeline="" onClick={goToPipeline}>Phân tích dữ liệu bán</button> : null}
      </div>
      <MetricGrid className="three-metrics">
        <MetricCard label="Đề xuất combo" value={String(combos.length)} icon={<Icon name="tag" />} layout="badge" tint="teal" />
        <MetricCard label="Đang bán" value={String(combos.filter(live).length)} icon={<Icon name="eye" />} layout="badge" tint="green" />
        <MetricCard label="Chờ duyệt" value={String(combos.filter(c => !live(c)).length)} icon={<Icon name="alert" />} layout="badge" tint="amber" />
      </MetricGrid>
      {combos.length && (totalCandidates > combos.length || all) ? (
        <p className="combo-ranking">
          {`Đang hiển thị ${combos.length}/${totalCandidates} gợi ý.`}{' '}
          <button type="button" className="btn text" id="combos-all" onClick={() => setAll(value => !value)}>
            {all ? `Chỉ xem ${limit} gợi ý đầu` : 'Xem tất cả gợi ý'}
          </button>
        </p>
      ) : null}
      <p role="status" className="combo-status">{status}</p>
      <div className="combo-grid">
        {combos.length
          ? combos.map(c => <ComboCard key={`${c.id}:${state.version}`} combo={c} onSave={save} onDirty={() => { flags.current.dirty = true; }} />)
          : <div className="empty combo-empty-centered"><strong>Chưa có gợi ý combo</strong></div>}
      </div>
    </>;
  }
  return <div id="combo-approval" ref={root}>{content}</div>;
}

const STATUS = { ACTIVE: ['Đang bán', 'success'], SCHEDULED: ['Chưa đến ngày', 'info'], EXPIRED: ['Hết hạn', 'neutral'], OFF: ['Đã tắt', 'warning'] };
const day = value => value ? new Date(value).toLocaleDateString('vi-VN') : '';
const toInput = value => value ? new Date(new Date(value).getTime() - new Date(value).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
const fold = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();

/** Create or edit a combo by hand: name, dishes, price, optional selling window, on/off. */
function ComboForm({ dispose, combo, products, request, branchId, onSaved }) {
  const [form, setForm] = useState({ name: combo?.name || '', ids: combo ? combo.items.map(i => i.id) : [], price: combo?.price ?? '', startsAt: toInput(combo?.startsAt), endsAt: toInput(combo?.endsAt), active: combo ? combo.status !== 'OFF' : true });
  const [search, setSearch] = useState(''), [pending, setPending] = useState(false), [error, setError] = useState('');
  const chosen = form.ids.map(id => products.find(p => p.id === id)).filter(Boolean);
  const total = chosen.reduce((sum, p) => sum + Number(p.sellingPrice), 0), price = Number(form.price);
  const toggle = id => setForm(f => ({ ...f, ids: f.ids.includes(id) ? f.ids.filter(x => x !== id) : [...f.ids, id] }));
  const visible = products.filter(p => p.name.toLocaleLowerCase('vi').includes(search.trim().toLocaleLowerCase('vi')));
  async function submit() {
    setError('');
    if (form.ids.length < 2) return setError('Chọn ít nhất 2 món.');
    if (!Number.isSafeInteger(price) || price <= 0 || price >= total) return setError(`Giá combo phải lớn hơn 0 và thấp hơn tổng giá lẻ ${money(total)}.`);
    setPending(true);
    try {
      const body = { branchId, name: form.name.trim(), productIds: form.ids, price, startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : null, endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null, active: form.active };
      await request(combo ? `/api/combos/${combo.key}` : '/api/combos', { method: combo ? 'PATCH' : 'POST', body });
      onSaved(); document.querySelector('dialog.combo-form-dialog')?.close();
    } catch (failure) { setError(failure.message); setPending(false); }
  }
  return <DialogFrame className="combo-form-dialog" title={combo ? `Sửa combo ${combo.name}` : 'Tạo combo'} size="lg" onClose={dispose} onSubmit={submit} pending={pending} error={error} submitLabel={combo ? 'Lưu combo' : 'Tạo combo'}>
    <div className="ui-form-grid">
      <Field label="Tên combo" required wide><input value={form.name} required minLength={2} maxLength={80} placeholder="Combo trưa văn phòng" onChange={e => setForm(f => ({ ...f, name: e.target.value }))} /></Field>
      <Field label="Giá combo (đ)" required><input type="number" min="1" step="1" value={form.price} placeholder="VD: 89000" onChange={e => setForm(f => ({ ...f, price: e.target.value }))} /></Field>
      <div className="combo-form-total"><span>Tổng giá lẻ</span><strong>{money(total)}</strong>{price > 0 && price < total ? <small>{`Khách tiết kiệm ${money(total - price)}`}</small> : null}</div>
      <Field label="Bán từ (không bắt buộc)"><input type="datetime-local" value={form.startsAt} onChange={e => setForm(f => ({ ...f, startsAt: e.target.value }))} /></Field>
      <Field label="Bán đến (không bắt buộc)"><input type="datetime-local" value={form.endsAt} onChange={e => setForm(f => ({ ...f, endsAt: e.target.value }))} /></Field>
      <CheckField label="Đang bán (tắt để tạm ẩn khỏi thực đơn khách)" checked={form.active} onChange={e => setForm(f => ({ ...f, active: e.target.checked }))} />
      <fieldset className="ui-field--wide combo-form-dishes"><legend>{`Món trong combo (${form.ids.length} đã chọn, 2 đến 6 món)`}</legend>
        <input type="search" placeholder="Tìm món" aria-label="Tìm món" value={search} onChange={e => setSearch(e.target.value)} />
        <div className="combo-form-list">{visible.map(p => <label key={p.id} className={`combo-form-dish${form.ids.includes(p.id) ? ' is-on' : ''}`}><input type="checkbox" checked={form.ids.includes(p.id)} disabled={!form.ids.includes(p.id) && form.ids.length >= 6} onChange={() => toggle(p.id)} /><span>{p.name}</span><small>{money(p.sellingPrice)}</small></label>)}</div>
      </fieldset>
    </div>
  </DialogFrame>;
}

export function ManualCombos({ engine }) {
  const { api, state } = engine, branchId = state.branch;
  const [data, setData] = useState(null), [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const load = useCallback(() => api(`/api/combos?branchId=${branchId}`).then(setData, failure => setError(failure.message)), [api, branchId]);
  useEffect(() => { load(); }, [load]);
  const products = useRef(null);
  const openForm = async combo => {
    products.current ||= await api(`/api/catalog/products?branchId=${branchId}`);
    openDialog(dispose => <ComboForm dispose={dispose} combo={combo} products={products.current} request={api} branchId={branchId} onSaved={() => { engine.toast(combo ? 'Đã lưu combo.' : 'Đã tạo combo.'); load(); }} />);
  };
  const toggle = async c => { try { await api(`/api/combos/${c.key}`, { method: 'PATCH', body: { branchId, active: c.status === 'OFF' } }); load(); } catch (failure) { engine.toast(failure.message, true); } };
  const remove = async c => {
    if (!await confirmDialog({ title: `Xóa combo ${c.name}?`, message: 'Combo biến khỏi thực đơn khách. Đơn đã đặt không bị thay đổi.', details: [['Món', c.items.map(i => i.name).join(' + ')], ['Giá combo', money(c.price)]], confirmLabel: 'Xóa combo', danger: true })) return;
    try { await api(`/api/combos/${c.key}?branchId=${branchId}`, { method: 'DELETE' }); engine.toast('Đã xóa combo.'); load(); } catch (failure) { engine.toast(failure.message, true); }
  };
  const filteredList = useMemo(() => {
    const list = data || [];
    const q = fold(search.trim());
    return list.filter(c => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      const src = c.source === 'MANUAL' ? 'MANUAL' : 'SUGGESTED';
      if (sourceFilter !== 'all' && src !== sourceFilter) return false;
      if (q) {
        const hay = fold(`${c.name} ${c.items.map(i => i.name).join(' ')}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, search, statusFilter, sourceFilter]);

  if (error) return <Empty title="Không tải được combo" detail={error} />;
  if (!data) return <p role="status">Đang tải combo…</p>;
  const activeCount = data.filter(c => c.status === 'ACTIVE').length;
  const pausedCount = data.filter(c => c.status === 'OFF' || c.status === 'EXPIRED').length;
  const isFiltered = Boolean(search.trim() || statusFilter !== 'all' || sourceFilter !== 'all');
  const rows = filteredList.map(c => {
    const [label, tone] = STATUS[c.status] || STATUS.OFF;
    return { key: c.key, cellClass: [, 'mod-desktop-only', 'ui-numeric', 'ui-numeric', 'mod-desktop-only', , 'mod-actions-cell'], cells: [
      <><strong>{c.name}</strong><span className="mod-sub">{c.source === 'MANUAL' ? 'Tạo thủ công' : 'Từ gợi ý'}</span></>,
      c.items.map(i => i.name).join(' + '), money(c.total), <strong>{money(c.price)}</strong>,
      c.startsAt || c.endsAt ? `${day(c.startsAt) || 'Ngay'} → ${day(c.endsAt) || 'Không hạn'}` : 'Luôn áp dụng',
      <>{<StatusBadge tone={tone}>{label}</StatusBadge>}{c.unavailable ? <small className="mod-sub">Có món ngừng bán</small> : null}</>,
      <RowMenu label={`Thao tác cho ${c.name}`} items={[
        { action: 'combo-edit', label: 'Sửa', icon: 'edit', onSelect: () => openForm(c) },
        { action: 'combo-toggle', label: c.status === 'OFF' ? 'Bật bán' : 'Tắt bán', icon: 'power', onSelect: () => toggle(c) },
        { action: 'combo-delete', label: 'Xóa', icon: 'trash', danger: true, onSelect: () => remove(c) },
      ]} />,
    ] };
  });
  return <>
    <MetricGrid className="three-metrics">
      <MetricCard label="Tổng combo" value={String(data.length)} icon={<Icon name="tag" />} layout="badge" tint="teal" />
      <MetricCard label="Đang bán" value={String(activeCount)} icon={<Icon name="eye" />} layout="badge" tint="green" />
      <MetricCard label="Tạm tắt / Hết hạn" value={String(pausedCount)} icon={<Icon name="alert" />} layout="badge" tint="amber" />
    </MetricGrid>
    <div className="mod-filters filter-row">
      <SearchField id="combo-search" label="Tìm combo" placeholder="Tìm theo tên combo hoặc tên món" value={search} onChange={setSearch} />
      <FilterSelect label="Trạng thái" id="combo-status" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
        <option value="all">Tất cả trạng thái</option>
        {Object.entries(STATUS).map(([id, [label]]) => <option key={id} value={id}>{label}</option>)}
      </FilterSelect>
      <FilterSelect label="Nguồn" id="combo-source" value={sourceFilter} onChange={e => setSourceFilter(e.target.value)}>
        <option value="all">Tất cả nguồn</option>
        <option value="MANUAL">Tạo thủ công</option>
        <option value="SUGGESTED">Từ gợi ý</option>
      </FilterSelect>
      <ClearFiltersButton className="mod-clear" disabled={!isFiltered} onClick={() => { setSearch(''); setStatusFilter('all'); setSourceFilter('all'); }} />
      <Btn label="Tạo combo" action="combo-new" className="btn primary filter-row-end" onClick={() => openForm(null)} />
    </div>
    {rows.length
      ? <PagedTable compact headers={['Combo', 'Món', 'Giá lẻ', 'Giá combo', 'Thời gian bán', 'Trạng thái', 'Thao tác']} rows={rows} />
      : <Empty title={isFiltered ? 'Không có combo phù hợp' : 'Chưa có combo'} />}
  </>;
}

export function CombosPage({ engine }) {
  const [tab, setTab] = useState(engine.state.comboTab || 'manual');
  const change = next => { engine.state.comboTab = next; setTab(next); };
  return <>
    <PageTitle heading="Combo" />
    <Tabs className="combo-tabs" label="Combo" idPrefix="combo-tab" value={tab} onChange={change} items={[{ id: 'manual', label: 'Combo của nhà hàng' }, { id: 'suggested', label: 'Gợi ý từ dữ liệu bán' }]} />
    <section role="tabpanel" aria-labelledby={`combo-tab-${tab}`}>
      {tab === 'manual' ? <ManualCombos engine={engine} /> : <ComboApproval
        request={engine.api}
        branchId={engine.state.branch}
        registerLiveRefresh={engine.setLiveRefresh}
        heading={false}
        goToPipeline={() => engine.goTo('pipeline')}
      />}
    </section>
  </>;
}
