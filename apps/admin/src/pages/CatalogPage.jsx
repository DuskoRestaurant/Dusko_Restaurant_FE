// Thực đơn: categories and dishes with search, status filter and paging.
// Adding, editing, recipes and selling on/off stay engine actions (data-action + data-id).
import { useRef, useState } from 'react';
import { money } from '@dusko/core/api.js';
import { normalizePageSize } from '@dusko/ui/components/admin-components.js';
import { Icon, Pager, RowMenu, SearchField, FilterSelect, ClearFiltersButton } from '@dusko/ui/react/components.jsx';
import { ProductPhoto } from '@dusko/features/service/ProductPhoto.jsx';
import { catalogStatus, selectCatalog } from '../catalog-manager.js';
import { Btn, PageTitle } from './kit.jsx';

const STATUS_LABEL = { ready: 'Sẵn sàng bán', inactive: 'Ngừng bán', recipe: 'Chưa có công thức', stock: 'Thiếu nguyên liệu' };
const Action = ({ label, action, extra = '' }) => <Btn plain type="button" className={`ma-action ${extra}`} action={action} data-id="" label={<><Icon name="plus" />{label}</>} />;
const withId = id => ({ 'data-id': id });

function ProductRow({ product: p, admin, chef }) {
  const status = catalogStatus(p);
  return (
    <article className="ma-product" data-product-id={p.id}>
      <div className="ma-product-name"><ProductPhoto product={p} className="product-photo ma-photo" /><div><h3>{p.name}</h3><p>{`${p.category?.name || 'Chưa phân nhóm'} · ${p.code} · ${p.requiresPreparation ? 'Cần chế biến' : 'Phục vụ trực tiếp'}`}</p></div></div>
      <strong className="ma-price">{money(p.sellingPrice)}</strong>
      <div className="ma-product-status"><span className={`ma-status ma-${status}`}>{STATUS_LABEL[status]}</span>{status === 'ready' ? <small>{`Tối đa ${p.maxOrderQuantity ?? '—'} suất`}</small> : null}</div>
      <div className="ma-product-actions">{admin || chef ? <RowMenu label={`Thao tác cho ${p.name}`} items={[
        admin && { action: 'edit-product', label: 'Sửa món', icon: 'edit', props: withId(p.id) },
        { action: 'recipe', label: 'Công thức', icon: 'file', props: withId(p.id) },
        admin && { action: 'toggle-product', label: p.isActive ? 'Ngừng bán' : 'Bán lại', icon: 'power', danger: p.isActive, props: withId(p.id) },
      ]} /> : null}</div>
    </article>
  );
}

/** viewState: the engine keeps search, filters, page and scroll per user and branch across reloads. */
export function MenuCatalog({ categories, products, admin, chef, viewState = {} }) {
  const [view, setView] = useState(() => {
    const initial = { search: viewState.search || '', category: viewState.category || 'all', status: viewState.status || 'all', page: viewState.page || 1, pageSize: normalizePageSize(viewState.pageSize) };
    if (initial.category !== 'all' && !categories.some(c => String(c.id) === String(initial.category))) initial.category = 'all';
    return initial;
  });
  const heading = useRef(null);
  const selected = selectCatalog(products, view);
  Object.assign(viewState, view, { page: selected.page });
  const change = patch => setView(current => ({ ...current, page: 1, ...patch }));
  const count = c => c._count?.products ?? products.filter(p => p.categoryId === c.id).length;
  const ready = products.filter(p => catalogStatus(p) === 'ready').length, missing = products.filter(p => catalogStatus(p) === 'recipe').length;
  const group = (id, label, total) => {
    const active = String(id) === view.category;
    return <button type="button" className={`ma-group-filter${active ? ' is-selected' : ''}`} data-menu-category={id} aria-pressed={String(active)} onClick={() => change({ category: String(id) })}><span>{label}</span><b>{total}</b></button>;
  };
  return (
    <div id="menu-admin">
      <div className="ma-summary"><div><strong>{products.length}</strong><span>Món trong thực đơn</span></div><div><strong>{ready}</strong><span>Sẵn sàng phục vụ</span></div><div><strong>{categories.length}</strong><span>Nhóm món</span></div><div className={missing ? 'ma-attention' : ''}><strong>{missing}</strong><span>Cần thêm công thức</span></div></div>
      <div className="ma-layout">
        <aside className="ma-groups"><header><h2>Nhóm món</h2>{admin ? <Action label="Thêm" action="new-category" /> : null}</header>
          {group('all', 'Tất cả món', products.length)}
          <div className="ma-group-list">{categories.length ? categories.map(c => (
            <div key={c.id} className="ma-group">{group(c.id, c.name, count(c))}{admin ? <div className="ma-group-actions"><RowMenu label={`Thao tác cho nhóm ${c.name}`} items={[
              { action: 'edit-category', label: 'Sửa nhóm', icon: 'edit', props: withId(c.id) },
              { action: 'delete-category', label: 'Xóa nhóm', icon: 'trash', danger: true, props: withId(c.id) },
            ]} /></div> : null}</div>
          )) : <p className="ma-empty">Chưa có nhóm món.</p>}</div>
        </aside>
        <section className="ma-products"><header><div><h2 id="catalog-heading" ref={heading}>{categories.find(c => String(c.id) === view.category)?.name || 'Tất cả món'}</h2></div>{admin ? <Action label="Thêm món" action="new-product" extra="ma-primary" /> : null}</header>
          <div className="ma-toolbar">
            <SearchField id="catalog-search" label="Tìm món" placeholder="Tìm theo tên hoặc mã món" value={view.search} onChange={search => change({ search })} />
            <FilterSelect label="Tình trạng" id="catalog-filter" value={view.status} onChange={event => change({ status: event.target.value })}><option value="all">Tất cả trạng thái</option><option value="ready">Sẵn sàng bán</option><option value="recipe">Chưa có công thức</option><option value="stock">Thiếu nguyên liệu</option><option value="inactive">Ngừng bán</option></FilterSelect>
            <ClearFiltersButton disabled={!view.search && view.status === 'all' && view.category === 'all'} onClick={() => change({ search: '', status: 'all', category: 'all' })} />
          </div>
          <div className="ma-table-head" aria-hidden="true"><span>Món ăn</span><span>Giá bán</span><span>Tình trạng</span><span></span></div>
          <div id="catalog-results">{selected.items.map(p => <ProductRow key={p.id} product={p} admin={admin} chef={chef} />)}</div>
          <p id="catalog-empty" className="ma-empty" hidden={selected.total > 0}>Không tìm thấy món phù hợp. Thử tên khác hoặc đổi bộ lọc.</p>
          <Pager as="footer" className="mod-pager ma-pager" id="catalog-pager" page={selected.page} pages={selected.pages} total={selected.total} size={view.pageSize} pageAttr="data-menu-goto" sizeProps={{ id: 'catalog-page-size' }}
            onPage={page => { setView(current => ({ ...current, page })); heading.current?.scrollIntoView?.({ block: 'nearest' }); }}
            onSize={size => change({ pageSize: normalizePageSize(size) })} />
        </section>
      </div>
    </div>
  );
}

export function CatalogPage({ engine }) {
  const { state } = engine;
  return <>
    <PageTitle heading="Món & nhóm món" tools={<Btn label="Làm mới" action="reload" kind="secondary" />} />
    <MenuCatalog key={`${state.user?.id}:${state.branch}`} categories={state.data.categories} products={state.data.products} admin={engine.access(['ADMIN'])} chef={engine.access(['ADMIN', 'MANAGER', 'CHEF'])} viewState={engine.catalogView()} />
  </>;
}
