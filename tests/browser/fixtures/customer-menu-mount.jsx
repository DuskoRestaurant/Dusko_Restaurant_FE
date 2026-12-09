// Mounts the real customer <Menu> with a stub table store, for browser tests that only need the menu.
import { createRoot } from 'react-dom/client';
import { Menu } from '../../../apps/customer/src/Menu.jsx';

export function mountMenu(root, { products, combos = [], onAddCombo = () => {} }) {
  const state = { data: { products, sessionOpen: true }, cart: null, addingIds: [] };
  const store = { availableCombos: () => combos, addCombo: combo => { onAddCombo(combo); return Promise.resolve(true); }, changeQuantity: () => Promise.resolve(true) };
  createRoot(root).render(<Menu state={state} store={store} api="" />);
}
