import { useEffect, useState } from 'react';
import { cartItemCount, cartBlockingItems, cartCheckoutable, cartLineKey } from '@dusko/features/cart/cart-view.js';
import { customerBasketPricing } from './customer-basket-pricing.js';
import { customerCartGroups } from './customer-cart-lines.js';
import { dishNotePlaceholder } from './customer-dish-details.js';
import { imageSrc, money } from './api.js';

function Photo({ product, api }) {
  const url = product?.imageUrl;
  return url ? <img className="guest-cart-photo" src={imageSrc(url, api)} alt="" loading="lazy" /> : <span className="guest-cart-photo guest-cart-photo-empty" aria-hidden="true">♧</span>;
}
const Trash = () => <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7M14 10v7" strokeLinecap="round" strokeLinejoin="round" /></svg>;

/** Note field saved on change and on blur (uncontrolled so typing never fights a refresh). */
function NoteInput({ item, product, busy, onSave }) {
  const save = event => onSave(item.productId, event.target.value.trim(), item.optionKey || '');
  return <input key={item.note || ''} data-note={item.productId} aria-label={`Ghi chú ${item.name}`} maxLength={500} defaultValue={item.note || ''} placeholder={dishNotePlaceholder(product || item)} disabled={busy} onBlur={save} onKeyDown={event => { if (event.key === 'Enter') save(event); }} />;
}

function StepperInput({ value, max = 1000, label, disabled, onCommit }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => { setDraft(String(value)); }, [value]);
  const commit = raw => {
    const num = Math.floor(Number(String(raw).trim()));
    if (!Number.isFinite(num) || num < 1) { setDraft(String(value)); return; }
    const next = Math.min(max, num);
    setDraft(String(next));
    if (next !== value) onCommit(next);
  };
  return <input type="number" className="cart-qty-input" inputMode="numeric" min={1} max={max} step={1} aria-label={label} disabled={disabled} value={draft}
    onChange={e => setDraft(e.target.value)} onBlur={e => commit(e.target.value)}
    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); commit(e.currentTarget.value); e.currentTarget.blur(); } }} />;
}

/** Shared basket lines: whole combos first, then loose dishes. Same markup as customerCartLines(). */
export function CartLines({ entries, productById = () => null, busy = false, combos = [], api = '', actions = {} }) {
  const grouped = customerCartGroups(entries, combos);
  const { onPlus, onMinus, onSetQty, onRemove, onComboChange, onNote = () => {} } = actions;
  return (
    <div className="guest-cart-items">
      {grouped.combos.map(combo => (
        <article key={'combo-' + combo.key} className="cart-item guest-cart-combo">
          <div className="guest-cart-item-heading"><Photo product={productById(combo.items[0].productId)} api={api} /><div><span className="guest-badge guest-badge-popular">Giá combo</span><strong>{combo.name}</strong></div><button type="button" data-combo-remove={combo.key} className="cart-remove guest-cart-delete" aria-label={`Bỏ ${combo.name} khỏi giỏ`} disabled={busy} onClick={() => onComboChange?.(combo.key, -1000, combo.price)}><Trash /></button></div>
          <p className="guest-combo-contents">{combo.items.map(item => `${item.name} × 1`).join(' · ') + ' / gói'}</p>
          <div className="guest-cart-item-controls"><div className="cart-stepper" role="group" aria-label={`Số gói ${combo.name}`}><button type="button" data-combo-minus={combo.key} aria-label={`Giảm ${combo.name}`} disabled={busy} onClick={() => onComboChange?.(combo.key, -1, combo.price)}>−</button><span>{combo.quantity}</span><button type="button" data-combo-plus={combo.key} aria-label={`Tăng ${combo.name}`} disabled={busy} onClick={() => onComboChange?.(combo.key, 1, combo.price)}>+</button></div><strong>{money(combo.lineTotal)}</strong></div>
          <details className="guest-combo-notes"><summary>Ghi chú từng món</summary>{combo.items.map(item => <label key={item.productId}>{item.name}<NoteInput item={item} product={productById(item.productId)} busy={busy} onSave={onNote} /></label>)}</details>
        </article>
      ))}
      {grouped.items.map(item => (
        <article key={cartLineKey(item)} className="cart-item" data-line={cartLineKey(item)}>
          <div className="guest-cart-item-heading"><Photo product={productById(item.productId) || item} api={api} /><div className="guest-cart-name"><strong>{item.name}</strong>{item.optionLabel ? <small className="guest-cart-options">{item.optionLabel}</small> : null}</div><button type="button" data-remove={item.productId} className="cart-remove guest-cart-delete" aria-label={`Bỏ ${item.name} khỏi giỏ`} title="Bỏ món khỏi giỏ" disabled={busy} onClick={() => onRemove?.(item)}><Trash /></button></div>
          {item.canOrder ? null : <small className="guest-cart-availability">{item.availabilityReason || 'Món không còn sẵn sàng'}</small>}
          <div className="guest-cart-item-controls"><div className="cart-stepper" role="group" aria-label={`Số lượng ${item.name}`}><button type="button" data-cart-minus={item.productId} aria-label={`Giảm ${item.name}`} disabled={busy} onClick={() => onMinus?.(item)}>−</button><StepperInput value={item.quantity} max={Math.min(1000, item.maxOrderQuantity ?? 1000)} label={`Số lượng ${item.name}`} disabled={busy} onCommit={next => onSetQty?.(item, next)} /><button type="button" data-cart-plus={item.productId} aria-label={`Tăng ${item.name}`} disabled={busy} onClick={() => onPlus?.(item)}>+</button></div><strong>{money(item.lineTotal)}</strong></div>
          <NoteInput item={item} product={productById(item.productId)} busy={busy} onSave={onNote} />
        </article>
      ))}
    </div>
  );
}

/** The #customer-cart section: heading, lines, clear confirmation, total and send button. */
export function CartPanel({ state, store, api }) {
  const { sessionOpen } = state.data;
  const entries = state.cart?.items || [];
  const pricing = customerBasketPricing(state.cart);
  const blocking = cartBlockingItems(entries);
  const busy = state.busy || state.cartPending > 0;
  const canSend = !state.cartIntent && cartCheckoutable(entries, { sessionOpen, busy });
  const actions = {
    onPlus: item => store.changeQuantity(item.productId, 1, undefined, { optionKey: item.optionKey }), onMinus: item => store.changeQuantity(item.productId, -1, undefined, { optionKey: item.optionKey }),
    onSetQty: (item, next) => store.changeQuantity(item.productId, next - item.quantity, undefined, { optionKey: item.optionKey }),
    onRemove: item => store.removeLine(item.productId, item.optionKey || ''), onComboChange: (key, delta, price) => store.changeCombo(key, delta, price),
    onNote: (id, note, optionKey) => store.saveNote(id, note, optionKey),
  };
  return (
    <section className="cart" id="customer-cart">
      <div className="guest-cart-heading"><h2 id="customer-cart-title">Giỏ món <span>{`${cartItemCount(entries)} món${state.presence > 1 ? ' · dùng chung' : ''}`}</span></h2>{entries.length ? <button type="button" data-clear-cart="" className="guest-cart-clear" disabled={busy} onClick={store.askClear}>Xóa tất cả</button> : null}</div>
      <div className="guest-cart-scroll">{entries.length ? <CartLines entries={entries} productById={store.productById} busy={busy} combos={pricing.valid} api={api} actions={actions} /> : <p>Giỏ món trống.</p>}</div>
      <div className="guest-cart-footer">
        {state.cartIntent === 'clear' ? <div className="guest-cart-confirm" role="group" aria-labelledby="guest-clear-title"><strong id="guest-clear-title">Xóa tất cả món của bàn?</strong><p>Mọi khách tại bàn đều thấy thay đổi này.</p><div><button type="button" data-cancel-clear="" autoFocus onClick={store.cancelClear}>Giữ lại</button><button type="button" data-confirm-clear="" onClick={store.clearCart}>Xóa tất cả</button></div></div> : null}
        <div className="total">Tạm tính <b>{money(pricing.total)}</b></div>
        <button id="submit" className="primary" disabled={!canSend} onClick={store.checkout}>{state.busy ? 'Đang gửi…' : busy ? 'Đang cập nhật…' : 'Gửi yêu cầu cho nhân viên'}</button>
        {blocking.length ? <small className="cart-warning">Giỏ có món thiếu nguyên liệu hoặc vượt số suất còn lại. Hãy điều chỉnh trước khi gửi.</small> : null}
      </div>
    </section>
  );
}
