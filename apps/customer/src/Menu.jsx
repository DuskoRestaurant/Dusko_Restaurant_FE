import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { customerMenuGroups } from './customer-menu-data.js';
import { categoryScrollTarget } from './customer-category-scroll.js';
import { categoryAtReadingLine } from './customer-category-spy.js';
import { customerDishBadges } from './customer-dish-details.js';
import { cartItemsById, comboSelectionsFromCart } from '@dusko/features/cart/cart-view.js';
import { DishDialog } from './DishDialog.jsx';
import { SearchField, ClearFiltersButton, FilterChips } from '@dusko/ui/react/components.jsx';
import { imageSrc, money } from './api.js';

const motion = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth');
const comboProduct = combo => ({ id: `combo:${combo.id}`, combo, name: `Combo ${combo.items.map(i => i.name).join(' + ')}`, category: { name: 'Combo' }, sellingPrice: combo.price, imageUrl: combo.items.find(i => i.imageUrl)?.imageUrl });

function ComboCard({ p, api, sessionOpen, chosen, onAdd }) {
  return (
    <article className="guest-dish guest-menu-combo">
      <div className="guest-dish-photo">{p.imageUrl ? <img src={imageSrc(p.imageUrl, api)} alt="" loading="lazy" /> : <span>Combo</span>}</div>
      <div className="guest-dish-info"><div className="guest-dish-title"><h4>{p.name}</h4><span className="guest-badge guest-badge-popular">Ưu đãi</span></div><p className="guest-dish-description">{`${p.combo.items.length} món · Mỗi món 1 suất`}</p>
        <div className="guest-dish-order"><div className="guest-dish-price"><strong>{money(p.sellingPrice)}</strong><del>{money(p.combo.originalTotal)}</del><small data-combo-counter={p.combo.id}>{chosen ? `Đã chọn ${chosen} gói` : `Tiết kiệm ${money(p.combo.discountAmount)}`}</small></div><button type="button" data-menu-combo={p.combo.id} aria-label={`Thêm ${p.name}`} disabled={!sessionOpen} onClick={onAdd}>+</button></div></div>
    </article>
  );
}

/**
 * One dish. A dish without options is added straight from the card: "+" adds one portion and, once
 * it is in the shared basket, a − n + stepper changes the quantity in place, with no popup. A dish
 * with options (doneness, size…) still opens its details to pick them. Tapping the photo or the
 * name always opens the details.
 */
export function DishCard({ p, api, sessionOpen, quantity, adding, open, change }) {
  const unavailable = !p.canOrder;
  const hasOptions = (p.options || []).length > 0;
  const max = Math.max(0, p.maxOrderQuantity ?? 1000);
  const stepper = !unavailable && !hasOptions && quantity > 0;
  return (
    <article className={`guest-dish ${unavailable ? 'guest-dish-unavailable' : ''}`}>
      <button type="button" className="guest-dish-photo" data-menu-detail={p.id} aria-label={`Xem ${p.name}`} onClick={open}>{p.imageUrl ? <img src={imageSrc(p.imageUrl, api)} alt="" loading="lazy" /> : <span>Chưa có ảnh</span>}</button>
      <div className="guest-dish-info"><div className="guest-dish-title"><h4><button type="button" data-menu-detail={p.id} onClick={open}>{p.name}</button></h4><div className="guest-dish-badges">{customerDishBadges(p).map(badge => <span key={badge.key} className={`guest-badge guest-badge-${badge.tone}`}>{badge.label}</span>)}</div></div>
        {p.description ? <p className="guest-dish-description">{p.description}</p> : null}
        <div className="guest-dish-order"><div className="guest-dish-price"><strong>{money(p.sellingPrice)}</strong>{unavailable ? <small>{p.availabilityReason || 'Tạm hết'}</small> : <span className="guest-dish-counter" hidden={!quantity || stepper}>Đã chọn <b data-quantity={p.id}>{quantity}</b></span>}</div>
          {unavailable ? null : stepper
            ? <div className="cart-stepper guest-dish-stepper" role="group" aria-label={`Số lượng ${p.name}`}>
                <button type="button" data-menu-minus={p.id} aria-label={`Bớt một ${p.name}`} disabled={!sessionOpen || adding} onClick={() => change(-1)}>−</button>
                <output data-quantity={p.id} aria-live="polite">{quantity}</output>
                <button type="button" data-menu-plus={p.id} aria-label={`Thêm một ${p.name}`} disabled={!sessionOpen || adding || quantity >= max} onClick={() => change(1)}>+</button>
              </div>
            : <button type="button" data-menu-add={p.id} aria-label={hasOptions ? `Chọn tùy chọn và thêm ${p.name}` : `Thêm ${p.name}`} disabled={!sessionOpen || adding || max < 1} aria-busy={adding ? 'true' : undefined} onClick={hasOptions ? open : () => change(1)}>+</button>}</div></div>
    </article>
  );
}

/** Searchable menu with tag filters, sticky category pills that follow the reading position, and dish details. */
export function Menu({ state, store, api }) {
  const { products, sessionOpen } = state.data;
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState('');
  const [detail, setDetail] = useState(null);
  const [active, setActive] = useState({ index: -1, force: 0 });
  const root = useRef(null), nav = useRef(null), sections = useRef(null);
  const spyState = useRef({ frame: 0, intent: null, active: -1, pending: -1, timer: 0, centered: null, width: 0 });

  const combosJson = JSON.stringify(store.availableCombos(state));
  const combos = useMemo(() => JSON.parse(combosJson), [combosJson]);
  const tags = useMemo(() => [...new Map(products.flatMap(customerDishBadges).map(badge => [badge.key, badge])).values()], [products]);
  const currentTag = tags.some(badge => badge.key === tag) ? tag : '';
  const groups = useMemo(() => customerMenuGroups([...products, ...combos.map(comboProduct)], { search: query, tag: currentTag }), [products, combos, query, currentTag]);
  const lines = cartItemsById(state.cart?.items);
  const comboCounts = comboSelectionsFromCart(state.cart);

  const activate = (index, force = false) => { spyState.current.active = index; setActive(a => ({ index, force: force ? a.force + 1 : a.force })); };
  // Center the active pill once it is marked; measured after the attribute applies.
  useLayoutEffect(() => {
    const s = spyState.current, current = nav.current?.querySelector('[aria-current]');
    if (current && (active.force || current !== s.centered || nav.current.clientWidth !== s.width)) {
      s.centered = current; s.width = nav.current.clientWidth;
      nav.current.scrollTo({ left: categoryScrollTarget(current.offsetLeft, current.offsetWidth, nav.current.clientWidth, nav.current.scrollWidth), behavior: motion() });
    }
  }, [active]);

  const spy = useRef(null);
  spy.current = () => {
    const s = spyState.current; s.frame = 0;
    if (!nav.current || !sections.current) return;
    if (s.intent) {
      const { index, target } = s.intent;
      if (s.active !== index) activate(index);
      if (Math.abs(window.scrollY - target) > 2) return;
      s.intent = null;
    }
    const elements = [...sections.current.querySelectorAll('.guest-menu-group')];
    const maxScroll = document.documentElement.scrollHeight - innerHeight;
    const index = categoryAtReadingLine(elements.map(element => element.getBoundingClientRect().top), nav.current.getBoundingClientRect().bottom + 24, s.active, { atEnd: maxScroll > 24 && window.scrollY >= maxScroll - 3 });
    if (index < 0) return;
    if (s.active < 0) { activate(index); return; }
    if (index === s.active) { clearTimeout(s.timer); s.pending = -1; return; }
    if (s.pending !== index) {
      clearTimeout(s.timer); s.pending = index;
      s.timer = setTimeout(() => { const next = s.pending; s.pending = -1; if (next >= 0 && !s.intent) activate(next); }, 160);
    }
  };

  useEffect(() => {
    const s = spyState.current;
    const onScroll = () => { if (!s.frame) s.frame = requestAnimationFrame(() => spy.current()); };
    const header = document.querySelector('#app>header');
    const measure = () => root.current?.style.setProperty('--guest-header-offset', `${Math.ceil(header?.getBoundingClientRect().height || 64)}px`);
    const observer = new ResizeObserver(() => { measure(); onScroll(); });
    if (header) observer.observe(header);
    measure();
    const cancel = () => { s.intent = null; };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    window.addEventListener('wheel', cancel, { passive: true });
    window.addEventListener('touchstart', cancel, { passive: true });
    window.addEventListener('keydown', cancel);
    return () => {
      clearTimeout(s.timer); cancelAnimationFrame(s.frame); s.frame = 0; observer.disconnect();
      window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll);
      window.removeEventListener('wheel', cancel); window.removeEventListener('touchstart', cancel); window.removeEventListener('keydown', cancel);
    };
  }, []);

  // A new list (search, filter, menu refresh) starts the spy over.
  useLayoutEffect(() => {
    const s = spyState.current;
    s.intent = null; clearTimeout(s.timer); s.pending = -1; s.active = -1;
    setActive(a => ({ index: -1, force: a.force }));
    spy.current();
  }, [groups]);

  function go(index) {
    const s = spyState.current;
    clearTimeout(s.timer); s.pending = -1;
    const section = sections.current.children[index]; if (!section) return;
    const header = document.querySelector('#app>header');
    const offset = (header?.getBoundingClientRect().height || 64) + nav.current.getBoundingClientRect().height + 12;
    const target = Math.max(0, Math.min(document.documentElement.scrollHeight - innerHeight, window.scrollY + section.getBoundingClientRect().top - offset));
    s.intent = { index, target };
    activate(index, true);
    window.scrollTo({ top: target, behavior: motion() });
  }

  function openDetail(product, trigger) {
    if (document.querySelector('dialog[open]')) return;
    const line = lines.get(product.id);
    setDetail({ key: `${product.id}-${Date.now()}`, product, trigger, line, max: Math.min(1000, Math.max(0, (product.maxOrderQuantity ?? 1000) - (line?.quantity || 0))) });
  }

  return (
    <section className="customer-menu" id="customer-menu" ref={root}>
      <div className="guest-menu-heading"><h2>Thực đơn</h2><SearchField className="guest-menu-search" label="Tìm món ăn" placeholder="Tìm theo tên món" value={query} onChange={setQuery} /><ClearFiltersButton disabled={!query && !currentTag} onClick={() => { setQuery(''); setTag(''); }} /></div>
      {tags.length ? <FilterChips className="guest-tag-filters" label="Đặc trưng món ăn" value={currentTag} onChange={setTag} items={[{ id: '', label: 'Tất cả' }, ...tags.map(badge => ({ id: badge.key, label: badge.label }))]} chipProps={id => ({ 'data-tag': id })} /> : null}
      <div className="guest-menu-layout">
        <nav className="guest-categories" aria-label="Danh mục món ăn" ref={nav}>{groups.map((group, index) => <button key={index} type="button" id={`guest-category-tab-${index}`} data-category={index} aria-controls={`guest-category-${index}`} aria-current={active.index === index ? 'true' : undefined} onClick={() => go(index)}><span>{group.name}</span></button>)}</nav>
        <div className="guest-menu-sections" ref={sections}>{groups.length ? groups.map((group, index) => (
          <section key={index} className="guest-menu-group" id={`guest-category-${index}`} aria-labelledby={`guest-category-title-${index}`}><h3 className="guest-category-title" id={`guest-category-title-${index}`}>{group.name}</h3><div className="guest-dishes">{group.items.map(p => p.combo
            ? <ComboCard key={p.id} p={p} api={api} sessionOpen={sessionOpen} chosen={comboCounts.find(c => c.key === p.combo.id)?.quantity || 0} onAdd={() => store.addCombo(combos.find(c => c.id === p.combo.id))} />
            : <DishCard key={p.id} p={p} api={api} sessionOpen={sessionOpen} quantity={state.cart ? lines.get(p.id)?.quantity || 0 : 0} adding={state.addingIds.includes(p.id)} open={event => openDetail(p, event.currentTarget)} change={delta => store.changeQuantity(p.id, delta)} />)}</div></section>
        )) : <p className="guest-menu-empty" role="status">Không tìm thấy món. Thử tên khác nhé.</p>}</div>
      </div>
      <p className="guest-menu-image-note">Ảnh món ăn mang tính minh họa · <a href="/menu-image-credits.html" target="_blank" rel="noopener">Nguồn ảnh</a></p>
      <DishDialog detail={detail} api={api} canAdd={sessionOpen} add={(id, quantity, note, options) => store.changeQuantity(id, quantity, note, options ? { options } : {})} onClosed={() => setDetail(null)} />
    </section>
  );
}
