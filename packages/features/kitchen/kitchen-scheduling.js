import '@dusko/core/api.js';
import './kitchen-scheduling.css';

export const kitchenStations = {
  WOK_STATION: 'Bếp xào',
  STEAM_STATION: 'Bếp hấp',
  FRY_STATION: 'Bếp chiên',
  BAR_STATION: 'Quầy pha chế',
  COLD_DISH: 'Món nguội',
};

const time = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' });
export const kitchenClock = value => time.format(new Date(value));

export async function readKitchenSchedule(request, branchId, signal) {
  try {
    const timeout = AbortSignal.timeout(2500);
    const scheduleSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
    return await request(`/api/kds/branches/${branchId}/schedules/current`, { signal: scheduleSignal, cache: 'no-store' });
  } catch (error) {
    if (error.status === 404 || signal?.aborted) return null;
    return { status: 'FALLBACK', reason: 'Chưa cập nhật được lịch đề xuất. Bếp hiển thị theo thứ tự tiếp nhận.' };
  }
}

export function kitchenAssignments(schedule, batches) {
  if (schedule?.mode !== 'ADVISORY' || schedule.status !== 'READY' || schedule.validUntil <= Date.now()) {
    return new Map();
  }
  const assignments = new Map(schedule.assignments?.map(item => [item.batchId, item]));
  const byId = new Map(batches.map(batch => [batch.id, batch]));
  for (const item of assignments.values()) {
    const batch = byId.get(item.batchId);
    if (!batch || batch.status !== item.status || batch.totalQuantity !== item.quantity) return new Map();
  }
  if (batches.some(batch => batch.status === 'SCHEDULED' &&
      batch.orderItems?.some(item => item.order?.status === 'PENDING') && !assignments.has(batch.id))) return new Map();
  return assignments;
}

export function sortKitchenBatches(batches, assignments) {
  return [...batches].sort((a, b) => {
    const start = batch => batch.status === 'SCHEDULED'
      ? Date.parse(assignments.get(batch.id)?.startAt ?? '') : NaN;
    return (Number.isFinite(start(a)) ? start(a) : Infinity) -
      (Number.isFinite(start(b)) ? start(b) : Infinity) ||
      Date.parse(a.scheduledTime) - Date.parse(b.scheduledTime) || a.id - b.id;
  });
}
