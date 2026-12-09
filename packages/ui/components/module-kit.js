// Small building blocks that bring the Backup page's patterns to the other
// management modules: icons, a search field with a centred icon, a ⋮ row menu,
// detail-list markup and a client-side table footer (rows per page, total,
// 28px pagination). Markup only; callers keep their own data and API calls.
import { escapeHtml as e } from './escape-html.js';
import { PAGE_SIZE_OPTIONS, normalizePageSize } from './admin-components.js';
import { bindRowMenus } from './row-menu.js';

export const ICON_PATHS = {
  refresh: '<path d="M20 11a8 8 0 0 0-14.9-3.9M4 5v4h4"/><path d="M4 13a8 8 0 0 0 14.9 3.9M20 19v-4h-4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  upload: '<path d="M12 20V9M7 14l5-5 5 5M5 4h14"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  power: '<path d="M12 3v9"/><path d="M6.3 7.3a8 8 0 1 0 11.4 0"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  logout: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h11"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3"/>',
  back: '<path d="M15 6l-6 6 6 6"/>',
  next: '<path d="M9 6l6 6-6 6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>',
  userCheck: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 11l2 2 4-4"/>',
  ban: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>',
  shield: '<path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/>',
  wallet: '<path d="M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 7l12-4v4M16 13h2"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  chef: '<path d="M7 14h10v6H7z"/><path d="M7 14a4 4 0 1 1 2.4-7.2A4 4 0 0 1 17 9a3 3 0 0 1 0 5"/>',
  alert: '<path d="M12 8v5M12 16.5v.5"/><path d="M10.3 3.9L2.6 17.3A2 2 0 0 0 4.3 20.3h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
  box: '<path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  percent: '<path d="M19 5L5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>',
  database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>',
  play: '<path d="M7 4l13 8-13 8z"/>',
};
export function icon(name) {
  const path = ICON_PATHS[name];
  return path ? `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${path}</svg>` : '';
}

// Icon for a header/toolbar button, chosen from its data-action.
export function actionIcon(action = '') {
  if (action === 'reload') return 'refresh';
  if (/^(new-|create-|add-)/.test(action)) return 'plus';
  if (/^export|template$/.test(action)) return 'download';
  if (/import/.test(action)) return 'upload';
  if (action === 'goto-backups') return 'database';
  if (action === 'kitchen-fullscreen') return 'expand';
  return '';
}

export function searchField({ id, placeholder = 'Tìm kiếm', value = '', label = placeholder }) {
  return `<label class="mod-search"><span class="ui-sr-only">${e(label)}</span>${icon('search')}<input id="${e(id)}" type="search" placeholder="${e(placeholder)}" value="${e(value)}" autocomplete="off"></label>`;
}

// ⋮ menu for a table row. items: [{action, label, icon, danger, attrs}]
export function rowMenu(items, { label = 'Thao tác' } = {}) {
  const dots = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg>';
  return `<details class="mod-row-menu"><summary aria-label="${e(label)}" title="${e(label)}">${dots}</summary><div class="mod-menu-items" role="menu" data-row-menu-panel>${items.filter(Boolean).map(item => `<button type="button" role="menuitem" data-action="${e(item.action)}" class="${item.danger ? 'mod-menu-danger' : ''}" ${item.attrs || ''}>${icon(item.icon)}<span>${e(item.label)}</span></button>`).join('')}</div></details>`;
}

// <dl> of [label, valueHtml] pairs. Values are markup: escape before passing.
export const detailList = pairs => `<dl class="mod-detail-list">${pairs.map(([label, value]) => `<div><dt>${e(label)}</dt><dd>${value}</dd></div>`).join('')}</dl>`;

let menusBound = false;
// Place ⋮ menus beside their trigger (flipping near the viewport edge), and
// close them on an outside click, Escape, or after an item is chosen.
export function bindModuleMenus() {
  if (menusBound || typeof document === 'undefined') return;
  menusBound = true;
  bindRowMenus(document, { menuSelector: '.mod-row-menu' });
  document.addEventListener('click', event => {
    document.querySelectorAll('.mod-row-menu[open]').forEach(menu => {
      if (!menu.contains(event.target) || event.target.closest('.mod-menu-items button')) menu.open = false;
    });
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const open = document.querySelector('.mod-row-menu[open]');
    if (open) { open.open = false; open.querySelector('summary')?.focus(); }
  });
}

export function pageList(page, pages) {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const list = [1];
  const from = Math.max(2, Math.min(page - 1, pages - 4)), to = Math.min(pages - 1, Math.max(page + 1, 5));
  if (from > 2) list.push('…');
  for (let n = from; n <= to; n++) list.push(n);
  if (to < pages - 1) list.push('…');
  list.push(pages);
  return list;
}

// Footer markup shared by client- and server-paged lists: rows per page,
// "Tổng: N dòng" and numbered 28px pages. pageAttr names the data attribute
// carrying the target page; sizeAttrs is added to the rows-per-page select
// (pass sizes: null to hide it when the server fixes the page size).
export function pagerMarkup({ page, pages, total, size, pageAttr = 'data-pager-page', sizeAttrs = 'data-pager-size', sizes = PAGE_SIZE_OPTIONS, unit = 'dòng' }) {
  return `<div class="mod-pager-meta">${sizes ? `<label>Số dòng mỗi trang <select ${sizeAttrs} aria-label="Số dòng mỗi trang">${sizes.map(n => `<option value="${n}" ${n === size ? 'selected' : ''}>${n}</option>`).join('')}</select></label>` : ''}<span data-pager-total>Tổng: ${total} ${unit}</span></div>`
    + `<nav aria-label="Phân trang"><button type="button" ${pageAttr}="${page - 1}" aria-label="Trang trước" ${page <= 1 ? 'disabled' : ''}>${icon('back')}</button>`
    + pageList(page, pages).map(n => n === '…' ? '<span aria-hidden="true">…</span>' : `<button type="button" ${pageAttr}="${n}" aria-label="Trang ${n}" ${n === page ? 'aria-current="page"' : ''}>${n}</button>`).join('')
    + `<button type="button" ${pageAttr}="${page + 1}" aria-label="Trang sau" ${page >= pages ? 'disabled' : ''}>${icon('next')}</button></nav>`;
}

// Client-side footer for a .ui-table-frame: rows marked data-filtered="1"
// are left out (search/filter), the rest are shown one page at a time.
export function paginateTable(frame, { pageSize = PAGE_SIZE_OPTIONS[0] } = {}) {
  if (frame.pager) return frame.pager;
  const tbody = frame.querySelector('tbody');
  if (!tbody) return null;
  let size = normalizePageSize(pageSize), page = 1;
  const footer = document.createElement('div');
  footer.className = 'mod-pager';
  frame.append(footer);
  const draw = () => {
    const visible = [...tbody.rows].filter(row => row.dataset.filtered !== '1');
    const pages = Math.max(1, Math.ceil(visible.length / size));
    page = Math.min(Math.max(1, page), pages);
    [...tbody.rows].forEach(row => { row.hidden = true; });
    visible.slice((page - 1) * size, page * size).forEach(row => { row.hidden = false; });
    footer.hidden = visible.length === 0;
    footer.innerHTML = pagerMarkup({ page, pages, total: visible.length, size });
  };
  footer.addEventListener('change', event => { if (event.target.matches('[data-pager-size]')) { size = normalizePageSize(event.target.value); page = 1; draw(); } });
  footer.addEventListener('click', event => { const button = event.target.closest('[data-pager-page]'); if (button && !button.disabled) { page = Number(button.dataset.pagerPage); draw(); } });
  frame.pager = { refresh({ reset = true } = {}) { if (reset) page = 1; draw(); } };
  draw();
  return frame.pager;
}

export function enhanceTables(root) {
  root?.querySelectorAll('.ui-table-frame.mod-paged').forEach(frame => paginateTable(frame));
}
