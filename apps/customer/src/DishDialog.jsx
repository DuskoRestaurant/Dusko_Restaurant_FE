import { useEffect, useRef, useState } from 'react';
import { customerDishBadges, customerDishImages, dishNotePlaceholder, nextDishQuantity } from './customer-dish-details.js';
import { imageSrc, money } from './api.js';

const motion = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth');
const outside = (event, dialog) => {
  if (event.target !== dialog) return false;
  const rect = dialog.getBoundingClientRect();
  return event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
};

function Gallery({ product, api }) {
  const images = customerDishImages(product), track = useRef(null);
  const [index, setIndex] = useState(0);
  if (!images.length) return null;
  const many = images.length > 1;
  const move = delta => { const el = track.current; el.scrollTo({ left: Math.max(0, Math.min(images.length - 1, Math.round(el.scrollLeft / el.clientWidth) + delta)) * el.clientWidth, behavior: motion() }); };
  return (
    <div className="guest-detail-gallery">
      <div ref={track} className="guest-gallery-track" {...(many ? { tabIndex: 0, role: 'group', 'aria-label': 'Ảnh món ăn, vuốt hoặc dùng phím mũi tên để xem' } : {})}
        onScroll={many ? event => setIndex(Math.round(event.currentTarget.scrollLeft / event.currentTarget.clientWidth)) : undefined}
        onKeyDown={many ? event => { if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); move(event.key === 'ArrowLeft' ? -1 : 1); } } : undefined}>
        {images.map((url, i) => <img key={url} className="guest-detail-photo" src={imageSrc(url, api)} alt={`${product.name} · Ảnh ${i + 1}`} loading={i ? 'lazy' : undefined} />)}
      </div>
      {many ? <div className="guest-gallery-navigation"><button type="button" data-gallery-prev="" aria-label="Ảnh trước" disabled={index === 0} onClick={() => move(-1)}>‹</button><span data-gallery-position="" aria-live="polite">{`${index + 1} / ${images.length}`}</span><button type="button" data-gallery-next="" aria-label="Ảnh tiếp theo" disabled={index === images.length - 1} onClick={() => move(1)}>›</button></div> : null}
    </div>
  );
}

/** Dish details in a native modal dialog: gallery, quantity, note, add to the shared basket. */
export function DishDialog({ detail, api, canAdd, add, onClosed }) {
  const dialog = useRef(null), overflow = useRef(''), source = useRef(null);
  const [pending, setPending] = useState(false);
  useEffect(() => {
    const el = dialog.current; if (!detail || el.open) return;
    source.current = detail.trigger; overflow.current = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; el.showModal();
  }, [detail]);
  useEffect(() => () => { if (dialog.current?.open) { dialog.current.close(); document.body.style.overflow = overflow.current; } }, []);
  const close = force => { if (force === true || !pending) dialog.current?.close(); };
  function closed() {
    document.body.style.overflow = overflow.current;
    if (source.current?.isConnected) source.current.focus({ preventScroll: true });
    setPending(false); onClosed();
  }
  const p = detail?.product;
  return (
    <dialog ref={dialog} className="guest-dish-dialog" aria-labelledby="guest-detail-title" onClose={closed} onCancel={event => { if (pending) event.preventDefault(); }} onClick={event => { if (outside(event, dialog.current)) close(); }}>
      {p ? <DialogBody key={detail.key} detail={detail} api={api} canAdd={canAdd} add={add} close={close} pending={pending} setPending={setPending} /> : null}
    </dialog>
  );
}

function DialogBody({ detail, api, canAdd, add, close, pending, setPending }) {
  const { product: p, line, max } = detail;
  const [quantity, setQuantity] = useState(1);
  const groups = p.options || [];
  const [note, setNote] = useState(groups.length ? '' : line?.note || '');
  // One choice per option group, starting on each group's default.
  const [picks, setPicks] = useState(() => Object.fromEntries(groups.map(group => [group.id, (group.choices.find(c => c.isDefault) || group.choices[0])?.id])));
  const [error, setError] = useState('');
  const able = Boolean(canAdd && p.canOrder && max);
  async function submit(event) {
    event.preventDefault(); if (pending || !able) return;
    setPending(true);
    try {
      const options = groups.length ? groups.map(group => ({ groupId: group.id, choiceId: picks[group.id] })) : undefined;
      const success = await add(p.id, quantity, note.trim(), options);
      if (success === false) throw Error('Chưa thêm được món. Vui lòng thử lại.');
      close(true);
    } catch (failure) { setError(failure.message); setPending(false); }
  }
  const label = !canAdd ? 'Bàn chưa mở phục vụ' : pending ? 'Đang thêm…' : !max ? 'Đã đạt số lượng còn lại' : `Thêm vào giỏ · ${money(p.sellingPrice * (p.canOrder ? quantity : 1))}`;
  return <>
    <div className="guest-detail-top"><h2 id="guest-detail-title">{p.name}</h2><button type="button" data-detail-close="" aria-label="Đóng chi tiết món" autoFocus disabled={pending} onClick={() => close()}>✕</button></div>
    <div className="guest-detail-scroll"><Gallery product={p} api={api} /><div className="guest-detail-body"><div className="guest-dish-badges">{customerDishBadges(p).map(tag => <span key={tag.key} className={`guest-badge guest-badge-${tag.tone}`}>{tag.label}</span>)}</div>{p.description ? <p>{p.description}</p> : null}<strong>{`${money(p.sellingPrice)} / suất`}</strong>
      <form id="guest-detail-form" onSubmit={submit}>
        <span id="guest-detail-quantity-label">Số lượng thêm</span>
        <div className="cart-stepper guest-detail-stepper" role="group" aria-labelledby="guest-detail-quantity-label"><button type="button" data-detail-minus="" aria-label="Giảm số lượng" disabled={pending || quantity <= 1} onClick={() => setQuantity(q => nextDishQuantity(q, -1, max))}>−</button><output id="guest-detail-quantity" aria-live="polite">{quantity}</output><button type="button" data-detail-plus="" aria-label="Tăng số lượng" disabled={pending || quantity >= max || !canAdd || !p.canOrder} onClick={() => setQuantity(q => nextDishQuantity(q, 1, max))}>+</button></div>
        {groups.map(group => (
          <fieldset key={group.id} className="guest-detail-options" data-option-group={group.id}>
            <legend>{group.name}</legend>
            <div className="guest-option-chips">{group.choices.map(choice => (
              <label key={choice.id} className={`guest-option-chip${picks[group.id] === choice.id ? ' is-on' : ''}`}>
                <input type="radio" name={`guest-option-${group.id}`} value={choice.id} checked={picks[group.id] === choice.id} disabled={pending} onChange={() => setPicks(current => ({ ...current, [group.id]: choice.id }))} />{choice.name}
              </label>
            ))}</div>
          </fieldset>
        ))}
        <label htmlFor="guest-detail-note">{groups.length ? 'Ghi chú khác' : 'Ghi chú cho món'} <small>(không bắt buộc)</small></label>
        <textarea id="guest-detail-note" maxLength={500} rows={2} placeholder={dishNotePlaceholder(p)} value={note} onChange={event => setNote(event.target.value)} />
        <p className="guest-note-hint">{(line && !groups.length ? `Món này đã có ${line.quantity} suất trong giỏ chung. Ghi chú áp dụng cho toàn bộ món này. Để trống sẽ giữ ghi chú hiện tại. ` : '') + 'Nhân viên sẽ xác nhận khả năng đáp ứng yêu cầu. Phụ thu, nếu có, cần được xác nhận riêng.'}</p>
        <p className="guest-detail-error" role="alert" hidden={!error}>{error}</p>
      </form>
    </div></div>
    <div className="guest-detail-footer"><button className="primary" type="submit" form="guest-detail-form" disabled={pending || !able}>{label}</button></div>
  </>;
}
