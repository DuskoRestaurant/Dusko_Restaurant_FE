import { useEffect, useRef, useState } from 'react';

const COMPACT = '(max-width: 1050px)';

/** Compact-screen cart: whether the shared basket currently lives in the modal. */
export function useCartDialog() {
  const [open, setOpen] = useState(false);
  const dialog = useRef(null), overflow = useRef('');
  useEffect(() => {
    const query = matchMedia(COMPACT);
    const change = () => { if (!query.matches && dialog.current?.open) dialog.current.close(); };
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);
  useEffect(() => {
    const el = dialog.current;
    if (open && el && !el.open) { overflow.current = document.body.style.overflow; document.body.style.overflow = 'hidden'; el.showModal(); }
  }, [open]);
  return {
    open, dialog,
    show() { if (!matchMedia(COMPACT).matches || open || document.querySelector('#app dialog[open]')) return; setOpen(true); },
    close() { if (dialog.current?.open) dialog.current.close(); },
    closed() { document.body.style.overflow = overflow.current ?? ''; setOpen(false); },
  };
}

/** Native modal that holds the cart on compact screens: one set of controls, native focus trap and Escape. */
export function CartDialog({ cart, children }) {
  return (
    <dialog id="customer-cart-dialog" className="customer-cart-dialog" aria-labelledby="customer-cart-title" ref={cart.dialog} onClose={cart.closed}
      onClick={event => {
        const el = cart.dialog.current; if (event.target !== el) return;
        const rect = el.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) cart.close();
      }}>
      <div className="customer-cart-dialog-bar"><button type="button" autoFocus aria-label="Đóng giỏ món" onClick={cart.close}>✕</button></div>
      {cart.open ? children : null}
    </dialog>
  );
}

export function CartDock({ count, total, busy, expanded, onOpen }) {
  return (
    <button type="button" className="customer-cart-dock" aria-haspopup="dialog" aria-controls="customer-cart-dialog" aria-label={`Xem giỏ món · ${count} món · ${total}${busy ? ' · Đang cập nhật' : ''}`} title={`Giỏ món · ${count} món · ${total}`} aria-busy={String(Boolean(busy))} aria-expanded={String(expanded)} onClick={onOpen}>
      <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M3 4h2l2.2 11h11.5l2-8H6" strokeLinecap="round" strokeLinejoin="round" /><circle cx="9" cy="20" r="1" /><circle cx="18" cy="20" r="1" /></svg>
      <span className="customer-cart-badge">{count > 99 ? '99+' : String(count)}</span>
      <span className="customer-cart-dock-summary"><span data-cart-dock-count="">{`${count} món`}</span><strong data-cart-dock-total="">{total}</strong></span>
      <span className="customer-cart-dock-action">Xem giỏ</span>
    </button>
  );
}

/** "Added to basket" notice, shown for 2.4 s after each addition. */
export function CartFeedback({ added }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!added) return undefined;
    setVisible(true);
    const timer = setTimeout(() => setVisible(false), 2400);
    return () => clearTimeout(timer);
  }, [added]);
  return <div className={`customer-cart-feedback${visible ? ' is-visible' : ''}`} role="status" aria-live="polite">{added?.text || ''}</div>;
}
