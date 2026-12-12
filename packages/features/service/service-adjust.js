// Rules of the table adjustments (cancel, move, re-seat) shared by the dialogs and their tests.
// The server enforces every rule again; these only decide what the screen offers.

export const MANAGER_ROLES = ['ADMIN', 'MANAGER'];
export const CANCEL_REASONS = ['Khách đổi ý', 'Hết nguyên liệu', 'Món lỗi', 'Chờ quá lâu', 'Gọi nhầm món'];

/** Cooking, cooked or served food is written off and needs a manager; anything else releases its stock. */
export function cancelKind(item) {
  const cooked = item.kdsStatus === 'COOKING' || (item.kdsStatus === 'DONE' && item.product?.requiresPreparation !== false);
  const wasted = cooked || Boolean(item.servedAt);
  return { wasted, managerOnly: wasted };
}

/** Confirmed, unpaid lines of the session; promotion gifts can be cancelled but not moved. */
export function adjustableLines(session, { move = false } = {}) {
  return (session?.orders || [])
    .filter(order => order.status === 'PENDING')
    .flatMap(order => order.items.map(item => ({ ...item, order })))
    .filter(item => !(move && item.isGift));
}

export const pickedLines = picked => Object.entries(picked).filter(([, quantity]) => quantity > 0).map(([itemId, quantity]) => ({ itemId: Number(itemId), quantity }));

/** What a cancellation does to stock and to the bill, for the dialog summary. */
export function cancelSummary(lines, picked) {
  let released = 0, wasted = 0, amount = 0;
  for (const item of lines) {
    const quantity = picked[item.id] || 0;
    if (!quantity) continue;
    if (cancelKind(item).wasted) wasted += quantity; else released += quantity;
    amount += quantity * item.price;
  }
  return { released, wasted, amount, portions: released + wasted };
}

const naturalOrder = (a, b) => a.tableName.localeCompare(b.tableName, 'vi', { numeric: true });

/** Tables a whole session can move to: empty, not held, no unsettled legacy order. */
export function emptyTables(tables, currentId) {
  return tables.filter(table => table.id !== currentId && table.status === 'EMPTY' && !table.currentSessionId && !Number(table.pendingOrderCount)).sort(naturalOrder);
}

/** Tables dishes can move to: another open table, or an empty one that will be opened. */
export function itemTargets(tables, currentId) {
  return tables.filter(table => table.id !== currentId && (table.status === 'SERVING' && table.currentSessionId || table.status === 'EMPTY' && !table.currentSessionId && !Number(table.pendingOrderCount))).sort(naturalOrder);
}

/** Valid guest count or null. */
export function partyValue(value) {
  const count = Number(value);
  return Number.isInteger(count) && count >= 1 && count <= 200 ? count : null;
}

export const TENDER_LABELS = { CASH: 'Tiền mặt', POS_CARD: 'Thẻ' };

/** Equal shares rounded down to 1.000đ; the first guest pays the rounding. */
export function splitEvenly(due, count, method = 'CASH') {
  const n = Math.max(1, Math.min(8, Math.floor(count) || 1));
  const unit = due >= n * 1000 ? 1000 : 1;
  const share = Math.floor(due / n / unit) * unit;
  return Array.from({ length: n }, (_, i) => ({ method, amount: i ? share : due - share * (n - 1), tendered: '' }));
}

/** Totals of the payment lines being entered, and whether they settle exactly what is due. */
export function paymentState(lines, due) {
  const amount = line => Number(line.amount) || 0;
  const total = lines.reduce((sum, line) => sum + amount(line), 0);
  const tenderedOk = line => line.method !== 'CASH' || line.tendered === '' || line.tendered == null || Number(line.tendered) >= amount(line);
  const change = lines.reduce((sum, line) => sum + (line.method === 'CASH' && Number(line.tendered) > amount(line) ? Number(line.tendered) - amount(line) : 0), 0);
  const valid = lines.length > 0 && lines.length <= 8 && lines.every(line => Number.isSafeInteger(Number(line.amount)) && amount(line) > 0 && tenderedOk(line)) && total === due;
  return { total, left: due - total, change, valid };
}

/** Lines as the server expects them: whole numbers, cash handed over only when entered. */
export const paymentBody = lines => lines.map(line => ({ method: line.method, amount: Number(line.amount), ...(line.method === 'CASH' && line.tendered !== '' && line.tendered != null ? { tendered: Number(line.tendered) } : {}) }));

/** Served, confirmed lines that guests can pay for on their own. */
export const payableLines = session => adjustableLines(session).filter(item => item.kdsStatus === 'DONE' && item.servedAt);

/**
 * What the selected dishes cost, as the server bills them: an order taken whole
 * keeps its own discounts, a part of an order is billed at its line prices.
 */
export function selectionDue(lines, picked) {
  const byOrder = new Map();
  for (const item of lines) if (picked[item.id]) byOrder.set(item.order.id, item.order);
  let due = 0;
  for (const order of byOrder.values()) {
    const whole = order.items.every(item => (picked[item.id] || 0) === item.quantity);
    due += whole ? order.finalAmount : order.items.reduce((sum, item) => sum + (picked[item.id] || 0) * item.price, 0);
  }
  return due;
}

/** Tables that can join this bill: empty ones, or tables with guests of their own. */
export function mergeTargets(tables, sessionId) {
  return tables.filter(table => table.currentSessionId !== sessionId && (table.status === 'EMPTY' && !table.currentSessionId && !Number(table.pendingOrderCount) || table.status === 'SERVING' && table.currentSessionId))
    .sort((a, b) => a.tableName.localeCompare(b.tableName, 'vi', { numeric: true }));
}
