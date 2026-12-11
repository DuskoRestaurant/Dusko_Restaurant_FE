import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { cartItemCount } from '@dusko/features/cart/cart-view.js';
import { customerBasketPricing } from './customer-basket-pricing.js';
import { CartPanel } from './CartPanel.jsx';
import { CartDialog, CartDock, CartFeedback, useCartDialog } from './CartOverlay.jsx';
import { Help } from './Help.jsx';
import { Menu } from './Menu.jsx';
import { OrderHistory } from './OrderHistory.jsx';
import { Recognition } from './Recognition.jsx';
import { ServiceActions } from './ServiceActions.jsx';
import { money } from './api.js';

/** Shown without a table token: how to reach the menu. */
export function EntryPage() {
  return (
    <main className="guest-entry"><div className="guest-entry-brand"><img className="dusko-logo" src="/dusko-logo-v1.png" alt="Dusko Restaurant" /> DUSKO</div>
      <section><span className="guest-entry-icon" aria-hidden="true">▦</span><h1>Quét mã QR tại bàn</h1><p>Mở camera điện thoại và quét mã QR được đặt trên bàn để xem thực đơn, chọn món và gửi yêu cầu.</p><ol><li>Nhân viên mở bàn khi bạn đến.</li><li>Quét QR và chọn món yêu thích.</li><li>Nhân viên xác nhận rồi chuyển món tới bếp.</li></ol><p className="guest-entry-help">Không quét được mã? Nhân viên có thể gọi món giúp bạn.</p></section>
    </main>
  );
}

const isHistoryHash = () => location.hash === '#history';

/** Menu and order history are two views of one document; the menu keeps its scroll position. */
function useHistoryView(beforeNavigate) {
  const [history, setHistory] = useState(isHistoryHash);
  const menuScroll = useRef(0), initial = useRef(true), current = useRef(history), before = useRef(beforeNavigate);
  before.current = beforeNavigate;
  useEffect(() => {
    const changed = () => {
      const next = isHistoryHash(); if (next === current.current) return;
      before.current();
      if (next) menuScroll.current = window.scrollY;
      current.current = next; setHistory(next);
    };
    window.addEventListener('hashchange', changed); window.addEventListener('popstate', changed);
    return () => { window.removeEventListener('hashchange', changed); window.removeEventListener('popstate', changed); };
  }, []);
  useLayoutEffect(() => {
    document.querySelector('#app')?.classList.toggle('guest-show-history', history);
    const first = initial.current; initial.current = false;
    if (first && history) before.current();
    window.scrollTo({ top: history ? 0 : first ? window.scrollY : menuScroll.current, behavior: 'instant' });
    if (!first) (history ? document.querySelector('#customer-history-view h1') : document.querySelector('[data-open-history]'))?.focus({ preventScroll: true });
  }, [history]);
  return {
    history,
    open(event) {
      event.preventDefault();
      window.history.pushState({ duskoHistory: true }, '', `${location.pathname}${location.search}#history`);
      before.current(); menuScroll.current = window.scrollY; current.current = true; setHistory(true);
    },
    back(event) {
      event.preventDefault();
      if (window.history.state?.duskoHistory) window.history.back();
      else { window.history.replaceState(null, '', `${location.pathname}${location.search}`); before.current(); current.current = false; setHistory(false); }
    },
  };
}

/** One table's QR ordering page. */
export function TablePage({ store, token, request, api }) {
  const state = useSyncExternalStore(store.subscribe, store.getState);
  useEffect(() => store.start(), [store]);
  const cart = useCartDialog();
  const view = useHistoryView(() => { cart.close(); document.querySelector('.guest-dish-dialog[open]')?.close(); });

  if (state.status === 'error') return <main><h1>Không mở được thực đơn</h1><p>{state.error}</p><p>Vui lòng gọi nhân viên.</p></main>;
  if (!state.data) return null;
  const { branch, table, sessionOpen } = state.data;
  const items = state.cart?.items || [];
  const panel = <CartPanel state={state} store={store} api={api} />;
  return <>
    <header className="customer-app-header"><div className="brand"><img className="dusko-logo" src="/dusko-logo-v1.png" alt="Dusko Restaurant" /><span>DUSKO RESTAURANT</span></div><p>{table.name}</p></header>
    <main>
      <div id="customer-menu-view" hidden={view.history}>
        <section className="hero"><div><h1>{branch.name}</h1></div></section>
        <p className="customer-sync" data-customer-sync="" role="status">{state.liveConnected ? 'Đã kết nối' : 'Đang kết nối lại…'}</p>
        {sessionOpen ? null : <p className="notice closed">Bàn chưa mở phục vụ. Vui lòng gọi nhân viên.</p>}
        {state.presence >= 2 ? <p className="presence-bar" title="Các khách tại bàn cùng chọn món trong một giỏ, thay đổi được đồng bộ.">{`Giỏ dùng chung · ${state.presence} khách`}</p> : null}
        <div className="guest-table-tools"><div id="service-actions"><ServiceActions sessionOpen={sessionOpen} requests={state.data.serviceRequests} busyKind={state.serviceBusy} onSend={store.sendService} /></div><button type="button" data-open-history="" className="guest-history-button" onClick={view.open}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M12 7v5l3 2M21 12a9 9 0 1 1-9-9 9 9 0 0 1 9 9" strokeLinecap="round" strokeLinejoin="round" /></svg><span>Lịch sử gọi món</span></button></div>
        <p id="customer-message" className="message" role="status" hidden={!state.message}>{state.message}</p>
        <div className="customer-layout"><Menu state={state} store={store} api={api} />{cart.open ? null : panel}</div>
        <Recognition token={token} request={request} sessionId={state.data.sessionId} store={store} />
      </div>
      <section id="customer-history-view" hidden={!view.history}><div className="guest-history-header"><button type="button" data-close-history="" onClick={view.back}>← Thực đơn</button><h1 tabIndex={-1}>Lịch sử gọi món</h1><p>Các lượt gọi trong phiên phục vụ hiện tại</p></div><div id="customer-order-history"><OrderHistory orders={state.orders} /></div></section>
    </main>
    <div className="customer-action-dock"><Help token={token} request={request} /><CartDock count={cartItemCount(items)} total={money(customerBasketPricing(state.cart).total)} busy={state.busy || state.cartPending > 0} expanded={cart.open} onOpen={cart.show} /></div>
    <CartDialog cart={cart}>{panel}</CartDialog>
    <CartFeedback added={state.added} />
  </>;
}
