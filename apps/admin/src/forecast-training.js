import {escapeHtml as e} from '@dusko/core/api.js';
import {modelQualityMarkup} from './forecast-quality.js';

export function mountForecastTraining(root, request, branchId, products) {
  root.innerHTML=`<details class="panel ai-training"><summary>Kiểm chứng mô hình dự báo theo món</summary><label>Món cần kiểm tra<select data-training-product><option value="">Chọn món</option>${products.map(p=>`<option value="${p.id}">${e(p.name)}</option>`).join('')}</select></label><button class="btn secondary" data-training-check>Kiểm tra dữ liệu</button><div data-training-status role="status" aria-live="polite"></div></details>`;
  const select=root.querySelector('select'), output=root.querySelector('[data-training-status]'), check=root.querySelector('[data-training-check]');
  let readyProduct=null, busy=false;
  select.onchange=()=>{readyProduct=null;output.textContent='';};
  check.onclick=async()=>{
    if(busy||!select.value){if(!select.value)output.textContent='Chọn món cần kiểm tra trước.';return;}
    busy=true;check.disabled=true;
    const product=select.value;output.textContent='Đang kiểm tra hóa đơn thật đã thanh toán…';
    try{
      const result=await request(`/api/forecast/training-readiness?branchId=${branchId}&productId=${product}`);
      if(!root.isConnected||product!==select.value)return;
      if(result.training?.running){output.innerHTML='<p>Đang kiểm chứng mô hình.</p>';return;}
      readyProduct=result.ready?product:null;
      output.innerHTML=`<p>${e(result.consecutiveDays)} / ${e(result.requiredDays)} ngày bán thật liên tiếp đã hoàn tất.${result.observedThrough?` Dữ liệu gần nhất: ${e(result.observedThrough)}.`:''}</p>${result.ready?'<button class="btn" data-training-start>Học và kiểm chứng mô hình</button>':'<p>Chưa đủ dữ liệu để kiểm chứng.</p>'}${result.latestEvaluation?`<p><strong>Lần kiểm chứng gần nhất: ${result.latestEvaluation.activated?'đạt yêu cầu':'chưa kích hoạt'}</strong></p>${modelQualityMarkup(result.latestEvaluation.evaluation)}`:''}`;
    }catch(error){if(root.isConnected)output.textContent=error.message;}
    finally{busy=false;check.disabled=false;}
  };
  output.onclick=async event=>{
    const button=event.target.closest('[data-training-start]');if(!button||busy||readyProduct!==select.value)return;
    busy=true;button.disabled=true;check.disabled=true;select.disabled=true;
    const product=select.value;
    output.innerHTML='<p>Đang học và kiểm chứng mô hình…</p>';
    try{
      const result=await request('/api/forecast/train',{method:'POST',body:{branchId,productId:Number(product),epochs:50}});
      if(!root.isConnected)return;
      output.innerHTML=`<p><strong>${result.activated?'Mô hình đạt kiểm chứng và đã được kích hoạt':'Chưa kích hoạt mô hình mới'}</strong></p><p>${e(result.message)}</p>${modelQualityMarkup(result.evaluation)}<p>Chạy lại ước tính nhu cầu để lấy kết quả hiện hành.</p>`;
    }catch(error){if(root.isConnected)output.textContent=`${error.message} Chưa xác nhận hoàn tất; không bấm gửi liên tục. Dự báo hiện tại vẫn có thể sử dụng.`;}
    finally{busy=false;check.disabled=false;select.disabled=false;readyProduct=null;}
  };
}
