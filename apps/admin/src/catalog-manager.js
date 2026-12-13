// Catalog search and filtering (the page itself is pages/CatalogPage.jsx).
import {normalizePageSize} from '@dusko/ui/components/admin-components.js';
export const catalogSearch=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase().trim();
// draft (Bản nháp) and inactive (Ngừng bán) are the admin's choice; recipe and stock are what keeps a dish on sale from being ordered.
export const catalogStatus=p=>p.status==='DRAFT'?'draft':!p.isActive?'inactive':p._count?.recipes===0?'recipe':p.canOrder===false?'stock':'ready';
export function selectCatalog(products,{search='',category='all',status='all',page=1,pageSize=10}={}){
  pageSize=normalizePageSize(pageSize);
  const query=catalogSearch(search);
  const matches=products.filter(p=>(category==='all'||String(p.categoryId)===String(category))&&(status==='all'||catalogStatus(p)===status)&&catalogSearch(`${p.name} ${p.code}`).includes(query));
  const pages=Math.max(1,Math.ceil(matches.length/pageSize)),current=Math.max(1,Math.min(page,pages));
  return {items:matches.slice((current-1)*pageSize,current*pageSize),total:matches.length,page:current,pages};
}
