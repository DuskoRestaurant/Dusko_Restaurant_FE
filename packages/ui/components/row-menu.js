// Row action menus (<details> with a <summary> trigger and a menu panel).
// The panel is laid out with position: fixed so a table card's overflow never
// clips it. It opens beside the trigger (or under it on narrow screens) and
// flips upward when there is not enough room below it in the viewport.
const GAP = 4, MARGIN = 8;

export function placeRowMenu(details, panelSelector = '[data-row-menu-panel]') {
  const trigger = details?.querySelector('summary'), panel = details?.querySelector(panelSelector);
  if (!trigger || !panel || !details.open) return;
  panel.classList.add('ui-row-menu__panel--floating');
  Object.assign(panel.style, { position: 'fixed', top: '0px', left: '0px', right: 'auto', bottom: 'auto', maxHeight: '' });
  // A container with layout containment becomes the containing block of fixed
  // elements; measure where (0,0) lands and correct for it.
  const origin = panel.getBoundingClientRect(), anchor = trigger.getBoundingClientRect();
  const width = panel.offsetWidth, height = panel.offsetHeight;
  // Beside the trigger (to its left) when there is room, so the trigger column
  // stays clickable; otherwise under/over it, right-aligned.
  const beside = anchor.left - GAP - width >= MARGIN;
  let left = beside ? anchor.left - GAP - width : Math.min(Math.max(MARGIN, anchor.right - width), innerWidth - width - MARGIN);
  let top, up;
  if (beside) {
    up = anchor.top + height > innerHeight - MARGIN && anchor.bottom - height >= MARGIN;
    top = up ? anchor.bottom - height : anchor.top;
  } else {
    const below = innerHeight - anchor.bottom - MARGIN, above = anchor.top - MARGIN;
    up = height + GAP > below && above > below;
    top = up ? anchor.top - GAP - height : anchor.bottom + GAP;
  }
  const limit = innerHeight - MARGIN;
  if (top + height > limit || top < MARGIN) { const room = limit - MARGIN; if (height > room) panel.style.maxHeight = `${room}px`; top = Math.max(MARGIN, Math.min(top, limit - Math.min(height, room))); }
  panel.style.top = `${Math.round(top - origin.top)}px`;
  panel.style.left = `${Math.round(left - origin.left)}px`;
  panel.dataset.placement = up ? 'top' : 'bottom';
}

// Keep open menus placed while the page scrolls or resizes. Returns a cleanup.
export function bindRowMenus(root, { menuSelector = 'details', panelSelector = '[data-row-menu-panel]' } = {}) {
  const placeOpen = () => root.querySelectorAll(`${menuSelector}[open]`).forEach(menu => placeRowMenu(menu, panelSelector));
  const onToggle = event => { if (event.target.matches?.(menuSelector) && event.target.open) placeRowMenu(event.target, panelSelector); };
  let frame = 0;
  const onMove = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(placeOpen); };
  root.addEventListener('toggle', onToggle, true);
  addEventListener('scroll', onMove, true);
  addEventListener('resize', onMove);
  return { place: placeOpen, destroy() { cancelAnimationFrame(frame); root.removeEventListener('toggle', onToggle, true); removeEventListener('scroll', onMove, true); removeEventListener('resize', onMove); } };
}
