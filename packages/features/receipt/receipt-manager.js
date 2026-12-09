import {showReceipt} from './receipt.js';
import './receipt-manager.css';
import {pagerMarkup} from '@dusko/ui/components/module-kit.js';

const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const money=value=>new Intl.NumberFormat('vi-VN',{style:'currency',currency:'VND'}).format(value||0);
const date=value=>new Date(value).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'});

export function mountReceiptManager({root,request,branchId}) {
  let disposed=false, sequence=0, page=1, items=[], closeReceipt;
  const filters={q:'',from:'',to:''};
  root.innerHTML=`<div class="rm-manager"><div class="rm-heading"><div><h2>Quản lý hóa đơn</h2></div><button type="button" data-rm-refresh>Làm mới</button></div><form class="rm-filters"><label>Tìm hóa đơn<input name="q" type="search" maxlength="100" placeholder="Mã hóa đơn hoặc tên bàn"></label><label>Từ ngày<input name="from" type="date" aria-describedby="receipt-date-error"></label><label>Đến ngày<input name="to" type="date" aria-describedby="receipt-date-error"></label><p id="receipt-date-error" class="rm-date-error" role="alert" hidden></p><button type="submit">Tìm kiếm</button><button type="button" data-rm-reset>Xóa lọc</button></form><p data-rm-status role="status"></p><div data-rm-results></div><div class="rm-pagination mod-pager" data-rm-pager hidden></div></div>`;
  const status=root.querySelector('[data-rm-status]'), results=root.querySelector('[data-rm-results]');
  const form=root.querySelector('form'), pager=root.querySelector('[data-rm-pager]');
  async function load() {
    const current=++sequence;
    pager.querySelectorAll('button').forEach(button=>{button.disabled=true;});
    status.textContent='Đang tải hóa đơn…';
    results.setAttribute('aria-busy','true');
    results.innerHTML='';items=[];
    try {
      const params=new URLSearchParams({branchId:String(branchId),page:String(page),...filters});
      const data=await request(`/api/receipts/history?${params}`);
      if(disposed||current!==sequence)return;
      const pages=Math.max(1,Math.ceil(data.total/data.pageSize));
      if(page>pages){page=pages;return load();}
      items=data.items;
      status.textContent=`${data.total} hóa đơn${filters.q||filters.from||filters.to?' phù hợp bộ lọc':''} · Chi nhánh ${branchId}`;
      results.innerHTML=items.length?`<div class="rm-list"><div class="rm-table-head" aria-hidden="true"><span>Hóa đơn / thời gian</span><span>Bàn</span><span>Thu ngân</span><span>Tổng tiền</span><span>Chi tiết</span></div>${items.map((receipt,index)=>{const bill=receipt.snapshot;return `<button type="button" class="rm-row" data-rm-open="${index}"><span class="rm-reference"><strong>${escape(bill.code)}</strong><small>${escape(date(bill.issuedAt))}</small></span><span class="rm-table">${escape(bill.tableName)}</span><span class="rm-staff">${escape(bill.staffName||bill.cashier)}</span><span class="rm-amount"><strong>${money(bill.total)}</strong></span><span class="rm-open">Xem chi tiết</span></button>`;}).join('')}</div>`:'<div class="rm-empty"><h3>Không có hóa đơn</h3><p>Chưa phát hành hóa đơn hoặc không có kết quả phù hợp. Hãy thử đổi bộ lọc.</p></div>';
      // The server fixes the page size (20), so the footer shows numbered pages
      // from the total and no rows-per-page selector.
      pager.hidden=!data.total;pager.innerHTML=pagerMarkup({page,pages,total:data.total,size:data.pageSize,pageAttr:'data-rm-goto',sizes:null,unit:'hóa đơn'});
      
    }catch(error){if(disposed||current!==sequence)return;status.textContent=`Không tải được hóa đơn: ${error.message}. Nhấn Làm mới để thử lại.`;pager.hidden=true;}
    finally{if(!disposed&&current===sequence)results.removeAttribute('aria-busy');}
  }
  const dateError=root.querySelector('#receipt-date-error');
  const validateDates=()=>{const invalid=!!(form.elements.from.value&&form.elements.to.value&&form.elements.from.value>form.elements.to.value);dateError.hidden=!invalid;dateError.textContent=invalid?'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.':'';for(const name of ['from','to'])form.elements[name].setAttribute('aria-invalid',String(invalid));return !invalid;};
  form.addEventListener('input',()=>{if(!dateError.hidden)validateDates();});
  form.onsubmit=event=>{event.preventDefault();if(!validateDates())return;const fields=new FormData(form);for(const key of Object.keys(filters))filters[key]=fields.get(key).trim();page=1;load();};
  root.querySelector('[data-rm-refresh]').onclick=()=>load();
  root.querySelector('[data-rm-reset]').onclick=()=>{form.reset();validateDates();for(const key of Object.keys(filters))filters[key]='';page=1;load();};
  pager.onclick=event=>{const target=event.target.closest('[data-rm-goto]');if(target&&!target.disabled){page=Number(target.dataset.rmGoto);load();}};
  results.onclick=event=>{const button=event.target.closest('[data-rm-open]');if(button){closeReceipt?.();closeReceipt=showReceipt(items[Number(button.dataset.rmOpen)]);}};
  load();
  return {destroy(){disposed=true;++sequence;closeReceipt?.();root.replaceChildren();}};
}
