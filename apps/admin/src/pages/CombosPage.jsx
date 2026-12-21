// Combo: the restaurant's own combos (create, edit, selling window, on/off, delete) and the ranked
// suggestions from sales data, approved with a price below the item total.
import { useCallback, useEffect, useRef, useState } from 'react';
import { money, number } from '@dusko/core/api.js';
import { confirmDialog } from '@dusko/ui/components/confirm-dialog.js';
import { Icon, MetricCard, MetricGrid, RowMenu, StatusBadge, Tabs } from '@dusko/ui/react/components.jsx';
import { openDialog } from '@dusko/ui/react/dialog.jsx';
import { CheckField, DialogFrame, Field } from '@dusko/ui/react/DialogFrame.jsx';
import { suggestedComboPrices } from '../fp-rules.js';
import { Btn, Empty, PageTitle, PagedTable } from './kit.jsx';

const live = c => c.approved && Number.isSafeInteger(c.price) && c.price > 0 && c.price < c.total;
const validPrice = (price, combo) => Number.isSafeInteger(price) && price > 0 && price < combo.total;
const fmtDate = value => value ? String(value).split('-').reverse().join('/') : '';
const fmtPct = value => `${number(Number(value || 0) * 100)}%`;

// One card = one decision: the dishes, what they cost apart, plain-language sales backing,
// quick discount suggestions, the combo price and the saving.
function ComboCard({ combo: c, onSave, onDirty }) {
  const [price, setPrice] = useState(c.price ?? '');
  const value = Number(price);
  const entered = price !== '' && price !== null;
  const saving = !entered ? '' : validPrice(value, c) ? `Khách tiết kiệm ${money(c.total - value)}` : 'Giá combo phải lớn hơn 0 và thấp hơn tổng giá lẻ';
  const together = c.explanation?.rule?.confidence;
  const rule = c.explanation?.rule;
  const quickPrices = suggestedComboPrices(c.total);
  const pickPrice = next => { onDirty(); setPrice(String(next)); };
  return (
    <section className="panel combo-card" data-combo-card={c.id}>
      <div className="combo-card-head"><h2>{c.rank ? <span className="combo-rank">{`#${c.rank}`}</span> : null}{c.items.map(i => i.name).join(' + ')}</h2>{live(c) ? <StatusBadge tone="success">Đang bán</StatusBadge> : <StatusBadge tone="warning">Chờ duyệt</StatusBadge>}</div>
      {c.tie ? <p className="combo-tie"><StatusBadge tone="info">Cùng chỉ số với combo xếp trên</StatusBadge></p> : null}
      <dl className="combo-facts">
        <div><dt>Tổng giá lẻ</dt><dd>{money(c.total)}</dd></div>
        <div><dt>Khách gọi kèm</dt><dd>{Number.isFinite(together) ? `${number(together * 100)}% lượt` : '—'}</dd></div>
        {c.rank ? <div><dt>Xuất hiện</dt><dd>{`${number(c.support * 100)}% lượt bàn`}</dd></div> : null}
      </dl>
      {rule ? (
        <details className="combo-tech">
          <summary>Xem chi tiết số liệu gợi ý</summary>
          <p>{`Khi gọi ${(rule.antecedents || []).join(' + ')}, ${fmtPct(rule.confidence)} lượt cũng gọi ${(rule.consequents || []).join(' + ')}.`}</p>
          <p className="mod-sub">{`Support ${fmtPct(c.support)} · Confidence ${fmtPct(c.confidence)} · Lift ${number(c.lift)}`}</p>
        </details>
      ) : null}
      {quickPrices.length ? (
        <div className="combo-quick-prices" role="group" aria-label="Chọn nhanh mức giảm giá">
          <span>Gợi ý giá:</span>
          {quickPrices.map(opt => (
            <button key={opt.percent} type="button" className="btn secondary" data-quick-discount={opt.percent} onClick={() => pickPrice(opt.price)}>
              {`-${opt.percent}% (${money(opt.price)})`}
            </button>
          ))}
        </div>
      ) : null}
      <label className="combo-price"><span>Giá combo</span><input type="number" data-price="" min="1" max={c.total - 1} step="1" value={price} placeholder="Nhập giá hoặc chọn nhanh" onChange={event => { onDirty(); setPrice(event.target.value); }} /></label>
      <p data-saving="" className={entered && !validPrice(value, c) ? 'combo-saving is-error' : 'combo-saving'}>{saving}</p>
      <div className="combo-actions"><button className="btn primary" data-key={c.id} data-approve="true" onClick={event => onSave(event.currentTarget, c.id, true, value)}>{c.approved ? 'Lưu giá' : 'Duyệt và bán'}</button>
      {c.approved ? <button className="btn secondary" data-key={c.id} data-approve="false" onClick={event => onSave(event.currentTarget, c.id, false)}>Ngừng bán</button> : null}</div>
    </section>
  );
}

function SuggestionEmptyState({ diagnostics, message, busy, onWiden, goToPipeline, goToMenu, goToInventory }) {
  const reason = diagnostics?.emptyReason;
  const samples = diagnostics?.unavailableSamples || [];
  const headline = reason === 'NO_DATASET'
    ? 'Chưa có dữ liệu bán hàng để gợi ý'
    : reason === 'NO_RULES'
      ? 'Chưa tìm thấy cặp món đủ mạnh'
      : reason === 'ALL_UNAVAILABLE'
        ? 'Các cặp món phù hợp hiện chưa thể bán làm combo'
        : reason === 'ALL_DRINKS_ONLY'
          ? 'Các cặp món đạt ngưỡng đều chỉ gồm đồ uống'
          : 'Chưa có gợi ý phù hợp';
  return (
    <div className="empty combo-diagnostics" data-empty-reason={reason || 'UNKNOWN'}>
      <strong>{headline}</strong>
      <p>{message || 'Vào mục Phân tích & gợi ý combo để chọn khoảng ngày bán và điều chỉnh mức lọc.'}</p>
      {diagnostics?.hasDataset && diagnostics.rawRuleCount > 0 ? (
        <ul className="combo-diagnostic-list">
          <li>{`Đã tìm thấy ${number(diagnostics.rawRuleCount)} luật mua kèm trước khi lọc.`}</li>
          {diagnostics.skippedNoRecipe > 0 ? <li>{`${number(diagnostics.skippedNoRecipe)} nhóm bị ẩn vì có món chưa có định lượng (công thức).`}</li> : null}
          {diagnostics.skippedOutOfStock > 0 ? <li>{`${number(diagnostics.skippedOutOfStock)} nhóm bị ẩn vì có món đang thiếu nguyên liệu tại chi nhánh.`}</li> : null}
          {diagnostics.skippedInactive > 0 ? <li>{`${number(diagnostics.skippedInactive)} nhóm bị ẩn vì có món đã ngừng bán.`}</li> : null}
          {diagnostics.skippedDrinksOnly > 0 ? <li>{`${number(diagnostics.skippedDrinksOnly)} nhóm bị ẩn vì chỉ gồm đồ uống.`}</li> : null}
        </ul>
      ) : null}
      {samples.length ? (
        <p className="mod-sub">{`Ví dụ món đang chặn gợi ý: ${samples.map(s => `${s.name} (${s.reason})`).join(' · ')}`}</p>
      ) : null}
      <div className="fp-actions combo-empty-actions">
        {reason === 'NO_RULES' ? (
          <button type="button" className="btn primary" data-widen-settings="" disabled={busy} onClick={onWiden}>Mở mức lọc rộng hơn (2% / 20% / 1,0)</button>
        ) : null}
        {goToPipeline ? (
          <button type="button" className={reason === 'NO_DATASET' ? 'btn primary' : 'btn secondary'} data-go-pipeline="" disabled={busy} onClick={goToPipeline}>
            {reason === 'NO_DATASET' ? 'Phân tích dữ liệu bán ngay' : 'Chỉnh dữ liệu / mức lọc'}
          </button>
        ) : null}
        {diagnostics?.skippedNoRecipe > 0 && goToMenu ? (
          <button type="button" className="btn secondary" onClick={goToMenu}>Mở Thực đơn</button>
        ) : null}
        {diagnostics?.skippedOutOfStock > 0 && goToInventory ? (
          <button type="button" className="btn secondary" onClick={goToInventory}>Mở Kho</button>
        ) : null}
      </div>
    </div>
  );
}

export function ComboApproval({ request, branchId, registerLiveRefresh, heading = true, goToPipeline, goToMenu, goToInventory }) {
  const [state, setState] = useState({ loading: true });
  const [all, setAll] = useState(false);
  const [status, setStatus] = useState('');
  const [widening, setWidening] = useState(false);
  const flags = useRef({ busy: false, dirty: false, mounted: true });
  const root = useRef(null);
  const load = useCallback(async () => {
    const data = await request(`/api/combos/approval?branchId=${branchId}${all ? '&all=true' : ''}`);
    if (!flags.current.mounted) return;
    flags.current.dirty = false;
    setStatus('');
    setState(current => ({ data, version: (current.version || 0) + 1 }));
  }, [request, branchId, all]);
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
  const widenSettings = async () => {
    if (widening || flags.current.busy) return;
    setWidening(true);
    setStatus('Đang mở rộng mức lọc gợi ý…');
    try {
      await request('/api/settings', { method: 'PUT', body: { branchId, settings: { fpSupport: 0.02, fpConfidence: 0.2, fpLift: 1.0 } } });
      await load();
    } catch (error) {
      if (flags.current.mounted) setStatus(error.message);
    } finally {
      if (flags.current.mounted) setWidening(false);
    }
  };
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
    const { totalCandidates = 0, limit, dataset, thresholds, diagnostics, message } = state.data;
    // This tab lists the ranked suggestions only; the restaurant's own combos are on the first tab.
    const combos = state.data.combos.filter(c => c.rank);
    const suggested = combos;
    content = <>
      {heading ? <div className="page-head"><div><h1>Giá và ưu đãi combo</h1></div></div> : null}
      {(dataset || thresholds) ? (
        <div className="combo-context">
          <span>
            {dataset
              ? <><strong>{`Dữ liệu bán: ${fmtDate(dataset.from)} → ${fmtDate(dataset.to)}`}</strong>{` · ${number(dataset.transactions)} lượt bàn`}</>
              : <strong>Chưa có bộ dữ liệu bán hàng</strong>}
            {thresholds ? <> {`· Mức lọc: xuất hiện ≥ ${fmtPct(thresholds.support)}, gọi kèm ≥ ${fmtPct(thresholds.confidence)}, liên hệ ≥ ${number(thresholds.lift)}`}</> : null}
          </span>
          {goToPipeline ? <button type="button" className="btn secondary" onClick={goToPipeline}>Đổi dữ liệu / mức lọc</button> : null}
        </div>
      ) : null}
      {combos.length && (totalCandidates > suggested.length || all) ? <p className="combo-ranking">{`Đang hiển thị ${suggested.length}/${totalCandidates} gợi ý.`} <button type="button" className="btn text" id="combos-all" onClick={() => setAll(value => !value)}>{all ? `Chỉ xem ${limit} gợi ý đầu` : 'Xem tất cả gợi ý'}</button></p> : null}
      <MetricGrid className="three-metrics">
        <MetricCard label="Đề xuất combo" value={String(combos.length)} icon={<Icon name="tag" />} layout="badge" tint="teal" />
        <MetricCard label="Đang bán" value={String(combos.filter(live).length)} icon={<Icon name="eye" />} layout="badge" tint="green" />
        <MetricCard label="Chờ duyệt" value={String(combos.filter(c => !live(c)).length)} icon={<Icon name="alert" />} layout="badge" tint="amber" />
      </MetricGrid>
      <p role="status" className="combo-status">{status}</p>
      <div className="combo-grid">{combos.length
        ? combos.map(c => <ComboCard key={`${c.id}:${state.version}`} combo={c} onSave={save} onDirty={() => { flags.current.dirty = true; }} />)
        : <SuggestionEmptyState diagnostics={diagnostics} message={message} busy={widening} onWiden={widenSettings} goToPipeline={goToPipeline} goToMenu={goToMenu} goToInventory={goToInventory} />}</div>
    </>;
  }
  return <div id="combo-approval" ref={root}>{content}</div>;
}

const STATUS = { ACTIVE: ['Đang bán', 'success'], SCHEDULED: ['Chưa đến ngày', 'info'], EXPIRED: ['Hết hạn', 'neutral'], OFF: ['Đã tắt', 'warning'] };
const day = value => value ? new Date(value).toLocaleDateString('vi-VN') : '';
const toInput = value => value ? new Date(new Date(value).getTime() - new Date(value).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';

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
      <Field label="Giá combo (đ)" required><input type="number" min="1" step="1" value={form.price} onChange={e => setForm(f => ({ ...f, price: e.target.value }))} /></Field>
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

function ManualCombos({ engine }) {
  const { api, state } = engine, branchId = state.branch;
  const [data, setData] = useState(null), [error, setError] = useState('');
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
  if (error) return <Empty title="Không tải được combo" detail={error} />;
  if (!data) return <p role="status">Đang tải combo…</p>;
  const rows = data.map(c => {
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
    <div className="mod-filters filter-row"><Btn label="Tạo combo" action="combo-new" className="btn primary filter-row-end" onClick={() => openForm(null)} /></div>
    {rows.length ? <PagedTable compact headers={['Combo', 'Món', 'Giá lẻ', 'Giá combo', 'Thời gian bán', 'Trạng thái', 'Thao tác']} rows={rows} /> : <Empty title="Chưa có combo" />}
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
        goToMenu={() => engine.goTo('catalog')}
        goToInventory={() => engine.goTo('inventory')}
      />}
    </section>
  </>;
}
