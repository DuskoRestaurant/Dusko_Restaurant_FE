// Opens one popup of the service, cashier and account screens with fixture data, for screenshots.
// Loaded into the staff app's Vite server by tests/browser/dialog-shots.mjs: window.__showDialog(name).
import '../../../apps/staff/src/styles.js';
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { openCancelItems, openMoveItems, openMoveTable, openPartySize, openPayment, openPayItems, openAdjustBill, openMerge, openWalkOut } from '@dusko/features/service/AdjustDialogs.jsx';
import { ReservationsPanel } from '@dusko/features/service/ReservationsPanel.jsx';
import { openRefund, openFixPayments } from '@dusko/features/receipt/SettlementDialogs.jsx';
import { approvalPinDialog, passwordDialog } from '@dusko/features/auth/accounts.js';
import { confirmDialog } from '@dusko/ui/components/confirm-dialog.js';

const now = new Date('2026-12-09T05:00:00Z');
const product = (id, name, requiresPreparation = true) => ({ id, name, requiresPreparation });
const tables = [
  { id: 1, tableName: 'Bàn 01', status: 'SERVING', seatingCapacity: 4, currentSessionId: 'session', partySize: 3, sessionTotal: 385000 },
  { id: 2, tableName: 'Bàn 02', status: 'EMPTY', seatingCapacity: 2, currentSessionId: null },
  { id: 3, tableName: 'Bàn 03', status: 'SERVING', seatingCapacity: 4, currentSessionId: 'other', partySize: 2, sessionTotal: 212000 },
  { id: 4, tableName: 'Bàn 04', status: 'EMPTY', seatingCapacity: 6, currentSessionId: null },
];
const session = {
  id: 'session', status: 'OPEN', partySize: 3, openedAt: now.toISOString(), linkedTables: [],
  orders: [{ id: 'order', status: 'PENDING', createdAt: now.toISOString(), totalAmount: 385000, finalAmount: 385000, items: [
    { id: 11, quantity: 2, price: 129000, kdsStatus: 'IN_BATCH', product: product(1, 'Cơm chiên hải sản') },
    { id: 12, quantity: 1, price: 89000, kdsStatus: 'COOKING', product: product(2, 'Gỏi ngó sen tôm thịt') },
    { id: 13, quantity: 1, price: 39000, kdsStatus: 'DONE', servedAt: now.toISOString(), product: product(3, 'Trà đào cam sả', false) },
  ], itemVoids: [] }],
};
const request = async path => {
  if (path.includes('/tables')) return tables;
  if (path.includes('/approvers')) return [{ id: 2, fullName: 'Ngô Thanh Tùng' }, { id: 9, fullName: 'Châu Minh Quân' }];
  if (path.includes('/reservations')) return [{ id: 5, customerName: 'Nguyễn Thị Lan', phone: '0912345678', partySize: 4, reservedAt: new Date(now.getTime() + 3600000).toISOString(), status: 'BOOKED', tableId: 4, tableName: 'Bàn 04', durationMinutes: 90, note: 'Sinh nhật' }];
  return {};
};
const store = {
  request, branchId: 1, role: 'WAITER', isManager: false, refresh: async () => {},
  getState: () => ({ table: tables[0], session, paymentMethod: 'CASH' }),
  actions: new Proxy({}, { get: () => async () => {} }),
};
const settlement = { id: 7, code: 'HD-20261209-CN01-014', total: 645000, payments: [{ method: 'CASH', amount: 400000, tendered: 500000 }, { method: 'POS_CARD', amount: 245000 }] };

const dialogs = {
  'cancel-items': () => openCancelItems(store),
  'move-items': () => openMoveItems(store),
  'move-table': () => openMoveTable(store),
  'party-size': () => openPartySize(store),
  payment: () => openPayment(store),
  'pay-items': () => openPayItems(store),
  'adjust-bill': () => openAdjustBill(store),
  merge: () => openMerge(store),
  walkout: () => openWalkOut(store),
  refund: () => openRefund({ request, branchId: 1, manager: false, settlement }),
  'fix-payments': () => openFixPayments({ request, branchId: 1, manager: false, settlement }),
  password: () => passwordDialog(request, () => {}),
  'approval-pin': () => approvalPinDialog(request, () => {}),
  'confirm-primary': () => confirmDialog({ title: 'Lưu thay đổi tài khoản?', message: 'Tài khoản sẽ bị đăng xuất khỏi các thiết bị đang dùng.', details: [['Tài khoản', 'thungan.q1'], ['Vai trò', 'Thu ngân → Quản lý']], confirmLabel: 'Lưu thay đổi' }),
  'confirm-warning': () => confirmDialog({ title: 'Khách không đến?', message: 'Nguyễn Thị Lan · 13:00 · 4 khách', confirmLabel: 'Khách không đến', tone: 'warning' }),
  'confirm-danger': () => confirmDialog({ title: 'Cập nhật tồn theo file đếm?', message: '24 dòng sẽ thay số tồn hiện tại bằng số đếm trong file.', details: [['Tệp', 'dem-kho-0912.xlsx'], ['Số dòng', '24']], confirmLabel: 'Cập nhật số đếm', danger: true }),
};
const panel = async action => {
  const host = document.createElement('div'); host.className = 'service-workspace'; document.body.append(host);
  createRoot(host).render(createElement(ReservationsPanel, { store, tables, onClose() {} }));
  const pick = () => document.querySelector(action);
  for (let i = 0; i < 50 && !pick(); i++) await new Promise(r => setTimeout(r, 50));
  pick().click();
};
dialogs.booking = () => panel('[data-sw="booking-add"]');
dialogs.seat = () => panel('[data-booking-action="seat"]');

window.__dialogNames = Object.keys(dialogs);
window.__showDialog = name => dialogs[name]();
