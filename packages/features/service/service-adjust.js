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
