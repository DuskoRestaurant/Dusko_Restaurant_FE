import {escapeHtml as e} from './escape-html.js';

// Inline feedback shared by every app. Each alert has a bold title and a
// message body; tone picks the color: success green, warning yellow,
// danger red, info teal. Text is escaped; messageHtml accepts module markup.
const TONES=['success','warning','danger','info'];
const ROLE={danger:'alert',warning:'status',success:'status',info:'status'};
export function alertMarkup({tone='info',title,message='',messageHtml='',className='',tag='aside'}={}){
 const variant=TONES.includes(tone)?tone:'info';
 const element=['aside','div','p'].includes(tag)?tag:'aside';
 const extra=String(className||'').split(/\s+/).filter(value=>/^[\w-]+$/.test(value)).join(' ');
 const body=messageHtml||(message?e(message):'');
 const inner=element==='p'
  ?`<strong class="ui-alert__title">${e(title)}</strong>${body?` <span class="ui-alert__message">${body}</span>`:''}`
  :`<strong class="ui-alert__title">${e(title)}</strong>${body?`<p class="ui-alert__message">${body}</p>`:''}`;
 return `<${element} class="ui-alert ui-alert--${variant}${extra?' '+extra:''}" role="${ROLE[variant]}">${inner}</${element}>`;
}
