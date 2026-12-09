// Isolated visual fixture: the real customer page and table store over an in-memory API.
// No fetch, no order submission, no restaurant data. ?theme=light, ?stress (10 lines), ?review (2 lines).
import '../apps/customer/src/styles.js';
import '../apps/admin/src/pos-theme.css';
import tokens from '@dusko/ui/styles/tokens.css?raw';
import { createRoot } from 'react-dom/client';
import { createToast } from '@dusko/ui/components/toast.js';
import { TablePage } from '../apps/customer/src/App.jsx';
import { createTableStore } from '../apps/customer/src/table-store.js';

const params = new URLSearchParams(location.search);
if (params.get('theme') === 'light') {
  const theme = document.createElement('style');
  theme.textContent = tokens.match(/:root\s*\{[^}]*\}/)[0];
  document.head.append(theme);
}

const base = [
  ['Khai vị', 'Gỏi cuốn', 49000, 'goi-cuon'],
  ['Món chính', 'Cơm chiên hải sản', 89000, 'com-chien'],
  ['Rau & canh', 'Rau muống xào tỏi', 49000, 'rau-muong-xao'],
  ['Lẩu', 'Lẩu Thái hải sản', 289000, 'lau-thai'],
  ['Ăn nhẹ', 'Khoai tây chiên', 39000, 'khoai-tay-chien'],
  ['Tráng miệng', 'Dưa hấu', 29000, 'dua-hau'],
  ['Đồ uống', 'Bia Tiger', 25000, 'bia-tiger'],
];
const products = base.flatMap(([category, name, sellingPrice, image], group) => Array.from({ length: 13 }, (_, i) => ({
  id: group * 100 + i + 1, name: i === 0 ? name : `${name} ${i + 1}`, sellingPrice, imageUrl: `/dishes/${image}.webp`, category: { name: category },
  canOrder: i !== 12, availabilityReason: 'Tạm hết', maxOrderQuantity: 30, description: '',
  tags: group === 0 && i < 2 || group === 1 && i === 0 ? ['BEST_SELLER'] : group === 2 ? ['VEGETARIAN'] : group === 3 ? ['SPICY'] : [],
})));
// Two existing rice photos are fixture-only gallery data. Production keeps its own images.
products.find(p => p.id === 101).imageUrls = ['/dishes/com-chien.webp', '/dishes/seafood-fried-rice.webp'];
const combo = { id: '1-101', price: 115000, originalTotal: 138000, discountAmount: 23000, items: [products[0], products.find(p => p.id === 101)] };

const quantities = new Map(params.has('stress') ? products.slice(0, 10).map(p => [p.id, 1]) : params.has('review') ? [[1, 2], [601, 1]] : []);
const notes = new Map(), combos = new Map(), requests = [];
let version = 1;
let orders = [{ id: 'preview', createdAt: '2026-10-29T12:30:00Z', status: 'PENDING', source: 'CUSTOMER_QR', finalAmount: 212000, items: [{ product: { name: 'Gỏi cuốn' }, quantity: 2, servedAt: '2026-10-29T12:35:00Z' }, { product: { name: 'Cơm chiên hải sản' }, quantity: 1, kdsStatus: 'COOKING' }, { product: { name: 'Bia Tiger' }, quantity: 1, kdsStatus: 'DONE' }] }];
const product = id => products.find(p => p.id === id);
const cart = () => {
  const items = [...quantities].map(([id, quantity]) => ({ ...product(id), productId: id, quantity, lineTotal: product(id).sellingPrice * quantity, note: notes.get(id) || '' }));
  return { sessionId: 'preview', version, items, combos: [...combos].map(([key, quantity]) => ({ key, quantity, price: combo.price })), itemCount: items.reduce((s, i) => s + i.quantity, 0) };
};
const add = (id, delta) => { const next = Math.max(0, (quantities.get(id) || 0) + delta); if (next) quantities.set(id, next); else quantities.delete(id); };
const changed = () => { version++; return cart(); };

async function request(path, options = {}) {
  await new Promise(resolve => setTimeout(resolve, 120));
  const route = path.replace(/^\/api\/public\/tables\/[^/]+/, ''), method = options.method || 'GET', body = options.body ? JSON.parse(options.body) : {};
  if (route === '' ) return { sessionId: 'preview', sessionOpen: true, presence: 1, branch: { name: 'Chi nhánh Quận 1 · Bản xem thử' }, table: { name: 'Bàn 02' }, products, serviceRequests: requests };
  if (route === '/cart' && method === 'GET') return cart();
  if (route === '/cart' && method === 'DELETE') { quantities.clear(); combos.clear(); return changed(); }
  if (route === '/cart/items') { add(body.productId, body.quantity); if (body.note) notes.set(body.productId, body.note); return changed(); }
  if (route.startsWith('/cart/items/')) { const id = Number(route.split('/').pop()); if (method === 'DELETE') quantities.delete(id); else notes.set(id, body.note); return changed(); }
  if (route === '/cart/combos/change') {
    const applied = body.delta > 0 ? body.delta : -Math.min(-body.delta, combos.get(body.key) || 0);
    combo.items.forEach(item => add(item.id, applied));
    const next = (combos.get(body.key) || 0) + applied; if (next > 0) combos.set(body.key, next); else combos.delete(body.key);
    return changed();
  }
  if (route === '/cart/checkout') {
    const { items } = cart();
    orders = [{ id: `preview-${version}`, createdAt: new Date().toISOString(), status: 'AWAITING_CONFIRMATION', items: items.map(i => ({ product: { name: i.name }, quantity: i.quantity })) }, ...orders];
    quantities.clear(); combos.clear(); changed();
    return { isDuplicate: false };
  }
  if (route === '/orders') return orders;
  if (route === '/combos') return { combos: [combo] };
  if (route === '/customer') return { verified: false };
  if (route === '/service-requests') { const call = { kind: body.kind }; requests.push(call); return call; }
  if (route === '/chat') return { answer: 'Bản xem thử không gọi trợ lý thật.' };
  throw Error('Bản xem thử không có kết nối trực tiếp');
}

const token = '0'.repeat(64);
const store = createTableStore({ token, request, toast: createToast() });
createRoot(document.querySelector('#app')).render(<TablePage store={store} token={token} request={request} api="" />);
