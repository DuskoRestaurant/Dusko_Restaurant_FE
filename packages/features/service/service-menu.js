// Keep large catalogs filterable without hiding or changing cart/API behavior.
export function filterServiceMenu(products, { search = '', category = 'ALL' } = {}) {
  const query = search.trim().toLocaleLowerCase('vi');
  return products.filter(product => product.isActive &&
    product.name.toLocaleLowerCase('vi').includes(query) &&
    (category === 'ALL' || product.category?.name === category));
}

// Keep large catalogs bounded without changing the cart or backend API.
export function serviceMenuPage(products, {search = '', category = 'ALL', page = 1, pageSize = 8} = {}) {
  const matches = filterServiceMenu(products, { search, category });
  const pages = Math.max(1, Math.ceil(matches.length / pageSize));
  const current = Math.min(pages, Math.max(1, Math.trunc(page) || 1));
  const start = (current - 1) * pageSize;
  return {items: matches.slice(start, start + pageSize), total: matches.length,
    page: current, pages, start: matches.length ? start + 1 : 0,
    end: Math.min(start + pageSize, matches.length)};
}
