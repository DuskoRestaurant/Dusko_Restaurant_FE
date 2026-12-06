import assert from 'node:assert/strict';

// User-facing invariants, measured after the complete application cascade.
export async function assertUiScale(page, name) {
  const measured=await page.evaluate(()=>{
    const visible=el=>el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden';
    const read=el=>{
      const css=getComputedStyle(el),box=el.getBoundingClientRect();
      return {text:(el.innerText||el.getAttribute('aria-label')||el.type||el.tagName).trim().slice(0,60),
        height:box.height,font:parseFloat(css.fontSize),radius:parseFloat(css.borderTopLeftRadius),
        minHeight:parseFloat(css.minHeight),target:parseFloat(css.getPropertyValue('--control-height')),
        compact:parseFloat(css.getPropertyValue('--control-compact')),inputFont:parseFloat(css.getPropertyValue('--input-font')),
        pager:parseFloat(css.getPropertyValue('--pager-size')),pagerFont:parseFloat(css.getPropertyValue('--pager-font')),
        isPager:Boolean(el.closest('.bk-pagination,.ma-pagination')||el.matches('.ui-page-size'))};
    };
    return {width:innerWidth,
      fields:[...document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=hidden]),select,textarea')].filter(visible).map(read),
      buttons:[...document.querySelectorAll('.btn,.sw-button,.entry-submit,.staff-app-header button,.kw-workspace button')].filter(visible).map(read)};
  });
  // Pagination is its own compact scale: 32px select and page buttons at 13px on
  // desktop, the 44px touch target on phones.
  for(const control of [...measured.fields,...measured.buttons].filter(item=>item.isPager)) {
    assert.ok(Math.abs(control.height-control.pager)<=1,name+' pager size: '+JSON.stringify(control));
    assert.equal(control.font,control.pagerFont,name+' pager typography: '+JSON.stringify(control));
  }
  measured.fields=measured.fields.filter(item=>!item.isPager);measured.buttons=measured.buttons.filter(item=>!item.isPager);
  for(const field of measured.fields) {
    assert.ok(field.height>=field.target-1,name+' field too short: '+JSON.stringify(field));
    assert.equal(field.font,field.inputFont,name+' field typography: '+JSON.stringify(field));
    assert.equal(field.radius,8,name+' field radius: '+JSON.stringify(field));
  }
  for(const button of measured.buttons) {
    assert.equal(button.font,14,name+' button label: '+JSON.stringify(button));
    assert.ok(button.height>=Math.min(button.target,button.compact)-1,name+' button too short: '+JSON.stringify(button));
    // Phones: 44px for management, 48px where the app uses touch density.
    if(measured.width<=760)assert.ok(button.height>=Math.max(44,button.target)-1,name+' touch target too short: '+JSON.stringify(button));
  }
  return measured;
}
