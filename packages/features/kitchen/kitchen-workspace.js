import '../service/operational-notices.css';
import {dispatchNotice,readDispatchStatus} from './kitchen-dispatch.js';
import {watchChanges} from '@dusko/core/live-updates.js';
import {escapeHtml as e} from '@dusko/core/api.js';
import {kitchenAgeText} from './kitchen-view.js';
import { kitchenAssignments, kitchenScheduleNotice, kitchenTiming, readKitchenSchedule, sortKitchenBatches } from './kitchen-scheduling.js';
import './kitchen-workspace.css';

// Match the existing management KDS policy: scheduled batches waiting at least
// 60 minutes need verification. This is elapsed time, not a promised cook time.
function receivedTime(batch) {
  if (batch.status === 'COMPLETED') return '';
  const received = Date.parse(batch.scheduledTime);
  if (!Number.isFinite(received)) return '<p class="kw-wait">Chưa có giờ nhận mẻ.</p>';
  const elapsed = Math.max(0, Date.now() - received);
  const late = batch.status === 'SCHEDULED' && elapsed >= 60 * 60 * 1000;
  return `<p class="kw-wait${late?' is-late':''}">Từ lúc nhận: <strong>${kitchenAgeText(elapsed)}</strong>${late?'<span>Chờ lâu · Cần kiểm tra</span>':''}</p>`;
}

export function mountKitchen({root,request,branchId,pollMs=15000}) {
  let disposed=false,pending=null,busy=false,again=false,batches=[],finished=[],filter='SCHEDULED',updated=null,live=false,failed=false;
  const controller=new AbortController();
  let schedule = null, dispatch = null;
  root.innerHTML='<section class="kw-workspace"><div class="kw-heading"><div><h2>Nhà bếp</h2></div><button type="button" data-kw-refresh>Làm mới</button></div><p data-kw-sync role="status"></p><p data-kw-error role="alert" hidden></p><div data-kw-dispatch></div><div data-ks-notice></div><div class="kw-tabs" aria-label="Trạng thái mẻ bếp"></div><div class="kw-list"></div></section>';
  const status=root.querySelector('[data-kw-sync]'), error=root.querySelector('[data-kw-error]');
  const sync=()=>{status.textContent=`${failed?'Chưa cập nhật được dữ liệu':updated?'Đã cập nhật':'Đang tải dữ liệu…'}${updated?` · Lần cuối ${updated.toLocaleTimeString('vi-VN')}`:''}`;};
  function render(){
    const tabs=[['SCHEDULED','Chờ làm'],['COOKING','Đang làm'],['COMPLETED','Đã hoàn thành']];
    root.querySelector('.kw-tabs').innerHTML=tabs.map(([id,label])=>`<button type="button" data-kw-filter="${id}" aria-pressed="${filter===id}">${label} <b>${id==='COMPLETED'?finished.length:batches.filter(b=>b.status===id).length}</b></button>`).join('');
    const assignments = kitchenAssignments(schedule, batches);
    const selected=filter==='COMPLETED'?finished:sortKitchenBatches(batches.filter(b=>b.status===filter), assignments);
    root.querySelector('[data-kw-dispatch]').innerHTML=dispatchNotice(dispatch);
    root.querySelector('[data-ks-notice]').innerHTML=kitchenScheduleNotice(schedule, assignments);
    root.querySelector('.kw-list').innerHTML=(filter==='COMPLETED'?'<p class="kw-history-note">Hoàn thành trong phiên này · Tối đa 30 mẻ</p>':'')+(selected.map(batch=>`<article class="kw-ticket"><div class="kw-ticket-heading"><h3>${e(batch.product?.name||'Món ăn')}</h3><strong>${batch.totalQuantity} suất</strong></div><p>Mẻ ${e(batch.batchCode||batch.id)} · ${e({SCHEDULED:'Chờ làm',COOKING:'Đang làm',COMPLETED:'Đã hoàn thành'}[batch.status])}</p>${receivedTime(batch)}${kitchenTiming(assignments.get(batch.id),batch.status==='COOKING')}<ul>${(batch.orderItems||[]).map(item=>`<li><strong>${e(item.order?.table?.tableName||'Mang đi')} · ${item.quantity} suất${item.isGift?' · Quà tặng':''}</strong>${item.note?`<p>${e(item.note)}</p>`:''}</li>`).join('')}</ul>${batch.status!=='COMPLETED'?`<button type="button" data-kw-batch="${batch.id}" data-next="${batch.status==='SCHEDULED'?'COOKING':'COMPLETED'}" ${busy?'disabled':''}>${batch.status==='SCHEDULED'?'Bắt đầu nấu':'Đã làm xong'}</button>`:''}</article>`).join('')||'<p class="kw-empty">Không có mẻ ở trạng thái này.</p>');
    sync();
  }
  function refresh(){
    if(disposed)return Promise.resolve();
    if(busy){again=true;return Promise.resolve();}
    if(pending){again=true;return pending;}
    pending=(async()=>{
      try{
        const data=await request(`/api/kds/batches?branchId=${branchId}`,{signal:controller.signal});
        const [latestSchedule,latestDispatch] = await Promise.all([readKitchenSchedule(request, branchId, controller.signal),readDispatchStatus(request,branchId)]);
        if(disposed)return;
        batches=data;schedule=latestSchedule;dispatch=latestDispatch;updated=new Date();if(failed)error.hidden=true;failed=false;render();
      }catch(err){if(disposed)return;failed=true;schedule=null;error.textContent=`${err.message} Dữ liệu cũ vẫn được giữ lại. Nhấn Làm mới để thử lại.`;error.hidden=false;render();}
      finally{pending=null;if(again&&!disposed&&!busy){again=false;refresh();}}
    })();return pending;
  }
  root.onclick=async event=>{
    const button=event.target.closest('button');if(!button||disposed)return;
    if(button.hasAttribute('data-kw-refresh')){error.hidden=true;return refresh();}
    if(button.dataset.kwFilter){filter=button.dataset.kwFilter;render();return;}
    if(!button.dataset.kwBatch||busy)return;
    busy=true;if(pending)await pending;if(disposed)return;
    const batch=batches.find(b=>String(b.id)===button.dataset.kwBatch);if(!batch){busy=false;return refresh();}
    render();error.hidden=true;
    try{
      await request(`/api/kds/batches/${batch.id}/status`,{method:'PATCH',body:{branchId,status:button.dataset.next},signal:controller.signal});
      if(disposed)return;
      if(button.dataset.next==='COMPLETED')finished=[{...batch,status:'COMPLETED'},...finished.filter(b=>b.id!==batch.id)].slice(0,30);
    }catch(err){if(!disposed){error.textContent=err.message;error.hidden=false;}}
    finally{busy=false;if(!disposed){render();refresh();}}
  };
  const stopLive=watchChanges(request,refresh,'/api/live',{onEvent:refresh,onStatus:connected=>{live=connected;if(!disposed)sync();}});
  const timer=setInterval(()=>{if(!document.hidden)refresh();},pollMs);
  const onVisible=()=>{if(!document.hidden)refresh();};document.addEventListener('visibilitychange',onVisible);
  render();refresh();
  return {destroy(){disposed=true;controller.abort();stopLive();clearInterval(timer);document.removeEventListener('visibilitychange',onVisible);root.onclick=null;}};
}
