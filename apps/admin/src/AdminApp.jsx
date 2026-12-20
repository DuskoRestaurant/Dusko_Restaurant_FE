import { FilterSelect } from '@dusko/ui/react/components.jsx';
// Management console frame in React: sign-in, startup screens, header, sidebar navigation, notices
// and the account menu. Pages are React components (pages/*.jsx) over the engine (admin-engine.js),
// which keeps data, navigation and actions. Markup and class names are those of the previous vanilla shell.
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { navIcon } from '@dusko/ui/components/ui-icons.js';
import { LoginPage } from '@dusko/features/auth/LoginPage.jsx';
import { PhotoFallback } from '@dusko/features/service/ProductPhoto.jsx';
import { staffUrl } from '@dusko/features/auth/entry-urls.js';
import { BusyButton } from './pages/kit.jsx';
import { OverviewPage } from './pages/OverviewPage.jsx';
import { OrdersPage } from './pages/OrdersPage.jsx';
import { KitchenPage } from './pages/KitchenPage.jsx';
import { ReceiptsPage } from './pages/ReceiptsPage.jsx';
import { CatalogPage } from './pages/CatalogPage.jsx';
import { LocationsPage } from './pages/LocationsPage.jsx';
import { InventoryPage } from './pages/InventoryPage.jsx';
import { ForecastPage } from './pages/ForecastPage.jsx';
import { AnalyticsPage } from './pages/AnalyticsPage.jsx';
import { CombosPage } from './pages/CombosPage.jsx';
import { SettingsPage } from './pages/SettingsPage.jsx';
import { PipelinePage } from './pages/PipelinePage.jsx';
import { AccountsPage } from './pages/AccountsPage.jsx';
import { BackupsPage } from './pages/BackupsPage.jsx';
import { ErrorPage, LoadingPage } from './pages/StatusPages.jsx';
import { CustomersPage, PromotionsPage, TiersPage } from './pages/CustomerPages.jsx';

const ROLE_LABELS = { ADMIN: 'Quản trị viên', MANAGER: 'Quản lý', CASHIER: 'Thu ngân', WAITER: 'Phục vụ', CHEF: 'Bếp' };
// First and last word, e.g. "Nguyễn Văn Tòng" -> "NT".
const initials = name => { const parts = String(name || '').trim().split(/\s+/).filter(Boolean); return ((parts[0]?.[0] || 'K') + (parts.length > 1 ? parts.at(-1)[0] : '')).toUpperCase(); };
const NAV_GROUPS = [[null, ['overview']], ['Vận hành', ['orders', 'receipts', 'kitchen', 'locations', 'catalog']], ['Kho', ['inventory']], ['Khách hàng & ưu đãi', ['customers', 'tiers', 'promotions', 'combos']], ['Phân tích', ['forecast', 'analytics', 'pipeline']], ['Hệ thống', ['settings', 'users', 'backups']]];
const Svg = ({ html, as: Tag = 'span', ...props }) => <Tag {...props} dangerouslySetInnerHTML={{ __html: html }} />;

/**
 * What the engine tells the frame. Every change commits synchronously, so the page the engine just
 * asked for is in the document when its next statement runs.
 */
export function createShellStore() {
  let view = { screen: 'boot', message: '', key: 0, page: null, pageKey: 0, busy: null, navOpen: false, returnFocus: false, notices: [], unread: false, dataNotice: null, version: 0 };
  const listeners = new Set();
  const emit = patch => { view = { ...view, ...patch, version: view.version + 1 }; flushSync(() => listeners.forEach(listener => listener())); };
  return {
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    getSnapshot: () => view,
    show(screen, { message = '' } = {}) { emit({ screen, message, key: view.key + 1, navOpen: false, returnFocus: false }); },
    update() { emit({}); },
    isShell: () => view.screen === 'shell',
    setNavigation(open, { returnFocus = false } = {}) { if (open !== view.navOpen) emit({ navOpen: open, returnFocus }); },
    notice(item) { emit({ notices: [item, ...view.notices].slice(0, 8), unread: view.screen === 'shell' ? true : view.unread }); },
    readNotices() { if (view.unread) emit({ unread: false }); },
    /** The React page of that name. Every call starts the page afresh (as the HTML pages were
     * rebuilt on each render); live updates in between go through update(). */
    page(name) { emit({ page: name, pageKey: view.pageKey + 1 }); },
    /** "Có dữ liệu mới" above the page: { text, tone, heading }, or null to hide it. */
    dataNotice(notice) { if (notice !== view.dataNotice) emit({ dataNotice: notice }); },
    /** The React button whose action is running (Btn shows "Đang xử lý…"). */
    busy(element) { if (element !== view.busy) emit({ busy: element }); },
  };
}


const PAGES = { overview: OverviewPage, orders: OrdersPage, kitchen: KitchenPage, receipts: ReceiptsPage, catalog: CatalogPage, locations: LocationsPage, inventory: InventoryPage, forecast: ForecastPage, analytics: AnalyticsPage, combos: CombosPage, settings: SettingsPage, pipeline: PipelinePage, customers: CustomersPage, tiers: TiersPage, promotions: PromotionsPage, users: AccountsPage, backups: BackupsPage, loading: LoadingPage, error: ErrorPage };
/** #page stays mounted; the page inside is remounted on every showPage(), as the HTML pages were rebuilt. */
function Page({ engine, view }) {
  const Current = view.page && PAGES[view.page];
  const notice = view.dataNotice;
  return <BusyButton.Provider value={view.busy}><PhotoFallback.Provider value>{notice ? <div id="data-refresh-notice" role="status" className={`data-refresh-notice ui-alert ui-alert--${notice.tone}`}><div><strong className="ui-alert__title">{notice.heading}</strong><p className="ui-alert__message">{notice.text}</p></div><button className="btn secondary" data-action="reload">Cập nhật dữ liệu</button></div> : null}<div id="page">{Current ? <Current key={`${view.page}:${view.pageKey}`} engine={engine} view={view} /> : null}</div></PhotoFallback.Provider></BusyButton.Provider>;
}

function BranchSelect({ engine, header }) {
  const { state } = engine;
  if (!engine.canAdminister()) return <span>{state.user?.branchName || state.branches.find(b => b.id === state.branch)?.name || 'Chi nhánh'}</span>;
  return (
    <FilterSelect label="Chi nhánh" id={header ? 'branch' : undefined} data-branch-select="" value={state.branch} onChange={event => engine.changeBranch(event.target.value)}>
      {state.branches.map(branch => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
    </FilterSelect>
  );
}

function AccountMenu({ engine }) {
  const user = engine.state.user;
  const role = ROLE_LABELS[user.role] || user.role;
  const button = (label, action) => <button className="btn text" data-action={action}>{label}</button>;
  return (
    <details className="account-menu user-chip">
      <summary aria-label="Tài khoản"><span className="avatar" aria-hidden="true">{initials(user.fullName)}</span><span className="user-chip-text"><strong>{user.fullName}</strong><small>{role}</small></span></summary>
      <div><strong>{user.fullName}</strong><small>{role}</small>{engine.canAdminister() ? button('Authenticator', 'mfa-settings') : null}{['ADMIN', 'MANAGER'].some(role => user.role === role || user.roles?.includes(role)) ? button('Mã PIN duyệt', 'approval-pin') : null}{button('Đổi mật khẩu', 'password')}{button('Đăng xuất', 'logout')}</div>
    </details>
  );
}

function Notices({ view, shell }) {
  const time = at => at.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  return (
    <details className="app-notices">
      <Svg as="summary" html={navIcon('bell')} className="app-icon-button" data-notice-bell="" data-unread={view.unread ? 'true' : undefined} aria-label="Thông báo" onClick={() => shell.readNotices()} />
      <div className="app-popover"><strong>Thông báo</strong><ul data-notice-list="">
        {view.notices.length ? view.notices.map((item, index) => <li key={index}><strong>{item.title}</strong>{item.message ? <span>{item.message}</span> : null}<small>{time(item.at)}</small></li>) : <li className="app-notice-empty">Chưa có thông báo mới</li>}
      </ul></div>
    </details>
  );
}

function Navigation({ engine }) {
  const { state } = engine;
  const allowed = engine.allowedPages();
  return NAV_GROUPS.map(([label, keys], index) => {
    const items = engine.nav.filter(([key]) => keys.includes(key) && allowed.includes(key));
    if (!items.length) return null;
    return (
      <div key={index} className="nav-group" role={label ? 'group' : undefined} aria-label={label || undefined}>
        {label ? <p className="nav-group-label">{label}</p> : null}
        <div>{items.map(([key, title]) => (
          <button key={key} className={`nav-item${state.page === key ? ' active' : ''}`} data-page={key} aria-current={state.page === key ? 'page' : undefined}
            onClick={() => engine.goTo(key)} onPointerEnter={() => engine.prefetchPage(key)} onFocus={() => engine.prefetchPage(key)} onTouchStart={() => engine.prefetchPage(key)}>
            <Svg className="nav-icon" html={navIcon(key)} />{title}
          </button>
        ))}</div>
      </div>
    );
  });
}

function AdminShell({ engine, shell, view }) {
  const { state } = engine;
  const toggle = useRef(null);
  const sidebar = useRef(null);
  const wasOpen = useRef(false);
  // Phone drawer: focus moves into it when it opens and back to the menu button when dismissed.
  useLayoutEffect(() => {
    if (view.navOpen && !wasOpen.current) (sidebar.current.querySelector('.nav-item.active') || sidebar.current.querySelector('.nav-item'))?.focus({ preventScroll: true });
    if (!view.navOpen && wasOpen.current && view.returnFocus) toggle.current?.focus();
    wasOpen.current = view.navOpen;
  }, [view.navOpen, view.returnFocus]);
  // The page list scrolls inside the sidebar; keep the current page in view (e.g. Tài khoản under Hệ thống at 900px tall).
  useEffect(() => {
    const list = sidebar.current?.querySelector('#management-navigation'), item = list?.querySelector('.nav-item.active');
    if (!item || list.scrollHeight <= list.clientHeight) return;
    const box = list.getBoundingClientRect(), at = item.getBoundingClientRect();
    if (at.top < box.top) list.scrollTop -= box.top - at.top + 8;
    else if (at.bottom > box.bottom) list.scrollTop += at.bottom - box.bottom + 8;
  }, [state.page]);
  useEffect(() => {
    const onKey = event => { if (event.key === 'Escape' && shell.getSnapshot().navOpen) shell.setNavigation(false, { returnFocus: true }); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [shell]);
  return (
    <div className={`layout app-shell${state.page === 'orders' ? ' service-layout' : ''}`}>
      <header className="app-header">
        <Svg as="button" html={navIcon('menu')} ref={toggle} type="button" className="mobile-nav-toggle" data-navigation-toggle="" aria-expanded={String(view.navOpen)} aria-controls="management-sidebar" aria-label={view.navOpen ? 'Đóng menu' : 'Mở menu'} onClick={() => shell.setNavigation(!view.navOpen)} />
        <div className="brand"><span className="brand-logo"><img className="dusko-logo" src="/dusko-logo-v1.png" alt="" /></span><div><strong>DUSKO</strong><small>Quản lý nhà hàng</small></div></div>
        <div className="top-actions app-header-actions">
          <label className="branch-picker"><span className="ui-sr-only">Chi nhánh</span><BranchSelect engine={engine} header /></label>
          <span className="date-pill">{new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium' }).format(new Date())}</span>
          <Notices view={view} shell={shell} />
          <AccountMenu engine={engine} />
        </div>
      </header>
      <div className="app-body">
        <aside className="sidebar" id="management-sidebar" data-nav-open={String(view.navOpen)} ref={sidebar}>
          <label className="branch-picker sidebar-branch"><span>Chi nhánh</span><BranchSelect engine={engine} /></label>
          <nav id="management-navigation" aria-label="Điều hướng quản lý">
            <Navigation engine={engine} />
            <div className="nav-group"><div><a className="nav-item staff-entry-link" href={staffUrl}><Svg className="nav-icon" html={navIcon('staff')} />App nhân viên ↗</a></div></div>
          </nav>
          <button type="button" className="nav-item nav-logout" data-action="logout"><Svg className="nav-icon" html={navIcon('logout')} />Đăng xuất</button>
        </aside>
        <div className="nav-scrim" data-nav-scrim="" hidden={!view.navOpen} onClick={() => shell.setNavigation(false, { returnFocus: true })} />
        <main className="main"><div className="content"><Page engine={engine} view={view} /><footer className="app-footer">{`© ${new Date().getFullYear()} Dusko Restaurant`}</footer></div></main>
      </div>
    </div>
  );
}

export function AdminApp({ engine, shell }) {
  const view = useSyncExternalStore(shell.subscribe, shell.getSnapshot);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    // After this commit: the engine commits the frame synchronously, which React cannot do inside an effect.
    queueMicrotask(engine.start);
  }, [engine]);
  switch (view.screen) {
    case 'login': return <LoginPage key={view.key} message={view.message} submit={engine.login} />;
    case 'loading': return <div className="loading" role="status">DUSKO · Đang tải không gian làm việc…</div>;
    case 'startup-error': return <div className="loading" role="alert">{view.message} <button id="startup-retry" className="btn" onClick={() => engine.start()}>Thử lại</button><button id="startup-logout" className="btn" onClick={() => engine.signOut()}>Đăng xuất</button></div>;
    case 'denied': {
      const user = engine.state.user;
      return <main className="entry-page"><section className="entry-form-panel"><div className="entry-form-box"><h2>Tài khoản vận hành</h2><p>{`Xin chào ${user.fullName} (${user.role}). Trang quản lý chỉ dành cho Quản trị viên và Quản lý. Vui lòng làm việc trên App nhân viên.`}</p><p><a className="btn" href={staffUrl}>Mở App nhân viên →</a></p><p><button className="btn secondary" data-action="logout">Đăng xuất</button></p></div></section></main>;
    }
    case 'shell': return <AdminShell engine={engine} shell={shell} view={view} />;
    default: return null;
  }
}
