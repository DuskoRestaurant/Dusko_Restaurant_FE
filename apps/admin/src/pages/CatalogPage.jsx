// Thực đơn: one list of dishes (tab "Món ăn") and one of groups (tab "Nhóm món"), both in the shared table.
// Adding, editing, recipes and selling on/off stay engine actions (data-action + data-id).
import { useRef, useState } from 'react';
import { money } from '@dusko/core/api.js';
import { normalizePageSize } from '@dusko/ui/components/admin-components.js';
import { DataTable, Icon, MetricCard, MetricGrid, Pager, RowMenu, SearchField, StatusBadge, Tabs, FilterSelect, ClearFiltersButton } from '@dusko/ui/react/components.jsx';
import { ProductPhoto } from '@dusko/features/service/ProductPhoto.jsx';
import { catalogStatus, selectCatalog } from '../catalog-manager.js';
import { Btn, PageTitle } from './kit.jsx';

const STATUS = { ready: ['Đang bán', 'success'], stock: ['Thiếu nguyên liệu', 'warning'], recipe: ['Chưa có công thức', 'danger'], inactive: ['Ngừng bán', 'neutral'] };
const withId = id => ({ 'data-id': id });
const DESKTOP = 'mod-desktop-only';

function ProductRow({ product: p, admin, chef }) {
  const status = catalogStatus(p);
  const [label, tone] = STATUS[status];
  return (
    <tr className="ma-product" data-product-id={p.id}>
      <td><div className="ma-product-name"><ProductPhoto product={p} className="product-photo ma-photo" /><div><span className="ma-name">{p.name}</span><small>{p.code}</small><small className="mod-mobile-only">{`${p.category?.name || 'Chưa phân nhóm'} · ${money(p.sellingPrice)}`}</small></div></div></td>
      <td className={DESKTOP}>{p.category?.name || 'Chưa phân nhóm'}</td>
      <td className={`${DESKTOP} ui-numeric`}>{money(p.sellingPrice)}</td>
      <td className={DESKTOP}>{p.requiresPreparation ? 'Bếp chế biến' : 'Phục vụ ngay'}</td>
      <td><StatusBadge tone={tone}>{label}</StatusBadge></td>
      <td className="mod-actions-cell">{admin || chef ? <RowMenu label={`Thao tác cho ${p.name}`} items={[
        admin && { action: 'edit-product', label: 'Sửa món', icon: 'edit', props: withId(p.id) },
        { action: 'recipe', label: 'Công thức', icon: 'file', props: withId(p.id) },
        admin && { action: 'toggle-product', label: p.isActive ? 'Ngừng bán' : 'Bán lại', icon: 'power', danger: p.isActive, props: withId(p.id) },
      ]} /> : null}</td>
    </tr>
  );
}

/** viewState: the engine keeps tab, search, filters, page and scroll per user and branch across reloads. */
export function MenuCatalog({ categories, products, admin, chef, viewState = {} }) {
  const [view, setView] = useState(() => {
    const initial = { tab: viewState.tab === 'groups' ? 'groups' : 'dishes', search: viewState.search || '', category: viewState.category || 'all', status: viewState.status || 'all', page: viewState.page || 1, pageSize: normalizePageSize(viewState.pageSize) };
    if (initial.category !== 'all' && !categories.some(c => String(c.id) === String(initial.category))) initial.category = 'all';
    return initial;
  });
  const top = useRef(null);
  const selected = selectCatalog(products, view);
  Object.assign(viewState, view, { page: selected.page });
  const change = patch => setView(current => ({ ...current, page: 1, ...patch }));
  const counts = { ready: 0, stock: 0, recipe: 0, inactive: 0 };
  for (const p of products) counts[catalogStatus(p)]++;
  const inGroup = c => products.filter(p => String(p.categoryId) === String(c.id));
  const filtered = view.search || view.status !== 'all' || view.category !== 'all';
  return (
    <div id="menu-admin" ref={top}>
      <MetricGrid>
        <MetricCard label="Đang bán" value={String(counts.ready)} description={`Trên ${products.length} món`} icon={<Icon name="check" />} layout="badge" tint="green" />
        <MetricCard label="Thiếu nguyên liệu" value={String(counts.stock)} icon={<Icon name="box" />} layout="badge" tint="amber" />
        <MetricCard label="Chưa có công thức" value={String(counts.recipe)} icon={<Icon name="file" />} layout="badge" tint="rose" />
        <MetricCard label="Ngừng bán" value={String(counts.inactive)} icon={<Icon name="power" />} layout="badge" tint="blue" />
      </MetricGrid>
      <Tabs className="ma-tabs" label="Thực đơn" idPrefix="catalog-tab" value={view.tab} onChange={tab => setView(current => ({ ...current, tab }))}
        items={[{ id: 'dishes', label: `Món ăn (${products.length})` }, { id: 'groups', label: `Nhóm món (${categories.length})` }]} />
      {view.tab === 'dishes' ? <section className="ma-panel" role="tabpanel" aria-labelledby="catalog-tab-dishes">
        <div className="mod-filters filter-row">
          <SearchField id="catalog-search" label="Tìm món" placeholder="Tìm theo tên hoặc mã món" value={view.search} onChange={search => change({ search })} />
          <FilterSelect label="Nhóm món" id="catalog-category" value={view.category} onChange={event => change({ category: event.target.value })}><option value="all">Tất cả nhóm</option>{categories.map(c => <option key={c.id} value={String(c.id)}>{c.name}</option>)}</FilterSelect>
          <FilterSelect label="Tình trạng" id="catalog-filter" value={view.status} onChange={event => change({ status: event.target.value })}><option value="all">Tất cả trạng thái</option>{Object.entries(STATUS).map(([id, [label]]) => <option key={id} value={id}>{label}</option>)}</FilterSelect>
          <ClearFiltersButton className="mod-clear" disabled={!filtered} onClick={() => change({ search: '', status: 'all', category: 'all' })} />
          {admin ? <Btn label="Thêm món" action="new-product" data-id="" className="btn primary filter-row-end" /> : null}
        </div>
        <DataTable className="mod-paged" tableClassName="mod-compact" scrollClassName="table-scroll" headers={['Món ăn', 'Nhóm', 'Giá bán', 'Cách phục vụ', 'Tình trạng', 'Thao tác']}
          footer={<Pager className="mod-pager ma-pager" id="catalog-pager" hidden={selected.total === 0} page={selected.page} pages={selected.pages} total={selected.total} size={view.pageSize} pageAttr="data-menu-goto" sizeProps={{ id: 'catalog-page-size' }}
            onPage={page => { setView(current => ({ ...current, page })); top.current?.scrollIntoView?.({ block: 'nearest' }); }}
            onSize={size => change({ pageSize: normalizePageSize(size) })} />}>
          {selected.items.map(p => <ProductRow key={p.id} product={p} admin={admin} chef={chef} />)}
        </DataTable>
        <p id="catalog-empty" className="ma-empty" hidden={selected.total > 0}>Không có món phù hợp.</p>
      </section> : <section className="ma-panel" role="tabpanel" aria-labelledby="catalog-tab-groups">
        {admin ? <div className="mod-filters filter-row"><Btn label="Thêm nhóm món" action="new-category" data-id="" className="btn primary filter-row-end" /></div> : null}
        {categories.length ? <DataTable className="mod-paged" tableClassName="mod-compact" scrollClassName="table-scroll" headers={['Nhóm món', 'Số món', 'Đang bán', 'Thao tác']}>
          {categories.map(c => {
            const items = inGroup(c), total = c._count?.products ?? items.length;
            return <tr key={c.id} className="ma-group">
              <td><button type="button" className="mod-code" data-menu-category={c.id} onClick={() => setView(current => ({ ...current, tab: 'dishes', page: 1, category: String(c.id) }))}>{c.name}</button></td>
              <td>{String(total)}</td>
              <td>{String(items.filter(p => catalogStatus(p) === 'ready').length)}</td>
              <td className="mod-actions-cell">{admin ? <RowMenu label={`Thao tác cho nhóm ${c.name}`} items={[
                { action: 'edit-category', label: 'Sửa nhóm', icon: 'edit', props: withId(c.id) },
                { action: 'delete-category', label: 'Xóa nhóm', icon: 'trash', danger: true, props: withId(c.id) },
              ]} /> : null}</td>
            </tr>;
          })}
        </DataTable> : <p className="ma-empty">Chưa có nhóm món.</p>}
      </section>}
    </div>
  );
}

export function CatalogPage({ engine }) {
  const { state } = engine;
  return <>
    <PageTitle heading="Thực đơn" tools={<Btn label="Làm mới" action="reload" kind="secondary" />} />
    <MenuCatalog key={`${state.user?.id}:${state.branch}`} categories={state.data.categories} products={state.data.products} admin={engine.access(['ADMIN'])} chef={engine.access(['ADMIN', 'MANAGER', 'CHEF'])} viewState={engine.catalogView()} />
  </>;
}
