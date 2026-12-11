// Giá và ưu đãi combo: set a price below the item total, approve to show the combo to customers.
import { useCallback, useEffect, useRef, useState } from 'react';
import { money } from '@dusko/core/api.js';
import { confirmDialog } from '@dusko/ui/components/confirm-dialog.js';
import { Icon, MetricCard, MetricGrid, StatusBadge } from '@dusko/ui/react/components.jsx';
import { RuleEvidence } from './ai.jsx';

const live = c => c.approved && Number.isSafeInteger(c.price) && c.price > 0 && c.price < c.total;
const validPrice = (price, combo) => Number.isSafeInteger(price) && price > 0 && price < combo.total;

function ComboCard({ combo: c, onSave, onDirty }) {
  const [price, setPrice] = useState(c.price ?? '');
  const value = Number(price);
  const saving = price === (c.price ?? '') ? (c.price ? `Khách tiết kiệm ${money(c.total - c.price)}` : 'Nhập giá để xem mức giảm')
    : validPrice(value, c) ? `Khách tiết kiệm ${money(c.total - value)}` : 'Giá combo phải lớn hơn 0 và thấp hơn tổng giá lẻ';
  return (
    <section className="panel combo-card" data-combo-card={c.id}>
      <div className="combo-card-head"><h2>{c.items.map(i => i.name).join(' + ')}</h2>{live(c) ? <StatusBadge tone="success">Đang hiển thị</StatusBadge> : <StatusBadge tone="warning">Chờ duyệt</StatusBadge>}</div>
      <p>Tổng giá lẻ: <strong>{money(c.total)}</strong> · Mỗi món 1 suất</p>
      <details className="ai-evidence"><summary>Vì sao đề xuất nhóm món này?</summary>
        {c.explanation ? <><p>{`Đơn đã thanh toán, tạo từ ${c.explanation.from} đến ${c.explanation.to} (UTC+7). A: ${c.explanation.rule.antecedents.join(' + ')}; B: ${c.explanation.rule.consequents.join(' + ')}.`}</p><RuleEvidence rule={c.explanation.rule} /></>
          : <p>Combo đã lưu không có căn cứ từ bộ dữ liệu hiện tại; không coi tỷ lệ cũ là thống kê mới.</p>}
        <p>Chỉ chọn món còn bán và còn hàng. Giá combo do quản trị viên đặt, không phải giá do thuật toán dự báo.</p>
      </details>
      <label>Giá combo (đ)<input type="number" data-price="" min="1" max={c.total - 1} step="1" value={price} placeholder="Nhập giá ưu đãi" onChange={event => { onDirty(); setPrice(event.target.value); }} /></label>
      <p data-saving="">{saving}</p>
      <p>{live(c) ? 'Đang hiển thị cho khách' : 'Chưa hiển thị · cần giá ưu đãi hợp lệ và duyệt combo'}</p>
      <div className="combo-actions"><button className="btn primary" data-key={c.id} data-approve="true" onClick={event => onSave(event.currentTarget, c.id, true, value)}>{c.approved ? 'Lưu giá combo' : 'Duyệt và áp dụng giá'}</button>
      {c.approved ? <button className="btn secondary" data-key={c.id} data-approve="false" onClick={event => onSave(event.currentTarget, c.id, false)}>Ngừng hiển thị</button> : null}</div>
    </section>
  );
}

export function ComboApproval({ request, branchId, registerLiveRefresh }) {
  const [state, setState] = useState({ loading: true });
  const [status, setStatus] = useState('');
  const flags = useRef({ busy: false, dirty: false, mounted: true });
  const root = useRef(null);
  const load = useCallback(async () => {
    const data = await request(`/api/combos/approval?branchId=${branchId}`);
    if (!flags.current.mounted) return;
    flags.current.dirty = false;
    setStatus('');
    setState(current => ({ data, version: (current.version || 0) + 1 }));
  }, [request, branchId]);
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
    const { combos, saved } = state.data;
    content = <>
      <div className="page-head"><div><h1>Giá và ưu đãi combo</h1><p>Đặt giá ưu đãi thấp hơn tổng giá lẻ rồi duyệt để hiển thị cho khách.</p></div></div>
      <MetricGrid className="three-metrics">
        <MetricCard label="Đề xuất combo" value={String(combos.length)} description="Từ bộ dữ liệu FP-Growth" icon={<Icon name="tag" />} layout="badge" tint="teal" />
        <MetricCard label="Đang hiển thị" value={String(combos.filter(live).length)} description="Khách đang thấy" icon={<Icon name="eye" />} layout="badge" tint="green" />
        <MetricCard label="Chờ duyệt" value={String(combos.filter(c => !live(c)).length)} description="Cần giá ưu đãi hợp lệ" icon={<Icon name="alert" />} layout="badge" tint="amber" />
      </MetricGrid>
      <p role="status" className="combo-status">{status}</p>
      <div className="combo-grid">{combos.length ? combos.map(c => <ComboCard key={`${c.id}:${state.version}`} combo={c} onSave={save} onDirty={() => { flags.current.dirty = true; }} />)
        : <div className="empty"><strong>Chưa có đề xuất phù hợp</strong><p>Tạo bộ dữ liệu tại mục Luồng FP-Growth.</p></div>}</div>
      {saved.filter(s => s.approved && !combos.some(c => c.id === s.key)).map(s => <section key={s.key} className="panel"><p>{`Combo đã duyệt: ${s.key}`}</p><button className="btn secondary" data-key={s.key} data-approve="false" onClick={event => save(event.currentTarget, s.key, false)}>Ngừng hiển thị</button></section>)}
    </>;
  }
  return <div id="combo-approval" ref={root}>{content}</div>;
}

export function CombosPage({ engine }) {
  return <ComboApproval request={engine.api} branchId={engine.state.branch} registerLiveRefresh={engine.setLiveRefresh} />;
}
