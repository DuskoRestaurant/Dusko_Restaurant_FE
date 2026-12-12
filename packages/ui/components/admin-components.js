import {escapeHtml as e} from './escape-html.js';

// Text props are escaped; *Html slots accept only markup rendered by the module.
const classes=value=>String(value||'').split(/\s+/).filter(value=>/^[\w-]+$/.test(value)).join(' ');
const TONE_TINT={primary:'teal',warning:'amber',accent:'blue',danger:'rose',success:'green'};
const TINTS=['teal','blue','amber','violet','rose','green'];
// Each card carries a light tint so a row of summaries is quick to tell apart.
// The tint follows the tone unless the caller picks one (money=teal, pending=amber,
// kitchen/operations=blue, inventory/storage=violet, danger=rose).
// layout 'badge': white card with a tinted icon badge beside the label.
export function metricCard({label,value,description='',icon='',iconHtml='',detailHtml='',tone='primary',tint='',layout='',className=''}){
 const variant=['primary','warning','accent','danger','success'].includes(tone)?tone:'primary';
 const shade=TINTS.includes(tint)?tint:TONE_TINT[variant];
 if(layout==='badge')return `<article class="ui-metric ui-metric--badge ui-metric--${variant} ui-metric--badge-${shade} ${classes(className)}"><div class="ui-metric-head"><span class="ui-metric-icon" aria-hidden="true">${iconHtml||e(icon)}</span><span class="ui-metric-label">${e(label)}</span></div><strong>${e(value)}</strong>${description?`<small>${e(description)}</small>`:''}${detailHtml?`<div class="ui-metric-detail">${detailHtml}</div>`:''}</article>`;
 return `<article class="ui-metric ui-metric--${variant} ui-metric--tint-${shade} ${classes(className)}"><span>${e(label)}</span><strong>${e(value)}</strong>${description?`<small>${e(description)}</small>`:''}${detailHtml?`<div class="ui-metric-detail">${detailHtml}</div>`:''}<i aria-hidden="true">${iconHtml||e(icon)}</i></article>`;
}
// Every paginated table offers the same row counts; ten rows is the floor.
export const PAGE_SIZE_OPTIONS=[10,20,50];
export const normalizePageSize=value=>PAGE_SIZE_OPTIONS.includes(Number(value))?Number(value):PAGE_SIZE_OPTIONS[0];
export function pageSizeSelect({value,attributes=''}={}){
 const current=normalizePageSize(value);
 return `<select class="ui-page-size" ${attributes} aria-label="Số dòng mỗi trang">${PAGE_SIZE_OPTIONS.map(n=>`<option value="${n}" ${n===current?'selected':''}>${n}</option>`).join('')}</select>`;
}
export const metricGrid=(cards,{className=''}={})=>`<div class="ui-metric-grid ${classes(className)}">${cards.join('')}</div>`;
export const numericHeader=label=>/^(?:giá(?:\s|$)|thành tiền|tổng(?: tiền| cộng|$)|tạm tính|doanh thu|lợi nhuận|tỷ lệ|tồn|định mức|đã bán|còn lại|dung lượng|số lượng|số đơn|đang giữ|còn dùng|mức nhắc|nhu cầu|nên mua|đã nhận|số món|lượt ghé|tổng chi tiêu|số suất|số ngày|suất|sl\b)/iu.test(label);
export function tableMarkup({headers,rowsHtml='',className='',caption='',responsive=false}){
 const numeric=headers.map(numericHeader);
 const labeledRows=rowsHtml.replace(/<tr\b([^>]*)>([\s\S]*?)<\/tr>/gi,(_,attributes,cells)=>{
   let column=0;
   return `<tr${attributes}>${cells.replace(/<td\b([^>]*)>/gi,(_,attributes)=>{
     const index=column++;
     if(/\bcolspan\s*=/.test(attributes))return `<td${attributes}>`;
     if(!/\bdata-label\s*=/.test(attributes))attributes+=` data-label="${e(headers[index]||'')}"`;
     if(numeric[index])attributes=/\bclass="/.test(attributes)?attributes.replace(/\bclass="/,'class="ui-numeric '):attributes+' class="ui-numeric"';
     return `<td${attributes}>`;
   })}</tr>`;
 });
 return `<table class="ui-table ${responsive?'ui-responsive ':''}${classes(className)}">${caption?`<caption class="ui-sr-only">${e(caption)}</caption>`:''}<thead><tr>${headers.map((label,index)=>`<th scope="col"${numeric[index]?' class="ui-numeric"':''}>${e(label)}</th>`).join('')}</tr></thead><tbody>${labeledRows}</tbody></table>`;
}
export function tableFrame({contentHtml,footerHtml='',className=''}){
 return `<div class="ui-table-frame ${classes(className)}">${contentHtml}${footerHtml}</div>`;
}
export function dataTable({headers,rowsHtml,caption='',className='',tableClassName='',scrollClassName='',footerHtml=''}){
 return tableFrame({className,footerHtml,contentHtml:`<div class="ui-table-scroll ${classes(scrollClassName)}">${tableMarkup({headers,rowsHtml,caption,className:tableClassName,responsive:true})}</div>`});
}
export function statusBadge(label,{tone='neutral',className=''}={}){
 const variant=['neutral','success','warning','danger','info'].includes(tone)?tone:'neutral';
 return `<span class="ui-status ui-status--${variant} ${classes(className)}">${e(label)}</span>`;
}
