import { kitchenClock } from './kitchen-scheduling.js';

/** Same markup as kitchenTiming(): suggested start and finish of one batch. */
export function KitchenTiming({ assignment, cooking }) {
  if (!assignment) return null;
  return <p className="ks-timing">{cooking ? null : <>Nấu lúc <strong>{kitchenClock(assignment.startAt)}</strong>{' · '}</>}Dự kiến xong <strong>{kitchenClock(assignment.endAt)}</strong></p>;
}

/** Same message as kitchenScheduleNotice(). */
export function KitchenScheduleNotice({ schedule, assignments }) {
  if (!schedule || ['OFF', 'EMPTY'].includes(schedule.status)) return null;
  let message;
  if (schedule.status === 'FALLBACK') message = schedule.reason;
  else if (schedule.mode === 'SHADOW') message = 'Đang chạy thử điều phối. Danh sách bếp giữ thứ tự tiếp nhận.';
  else if (!assignments.size) message = 'Đang cập nhật lịch đề xuất. Bếp vẫn có thể bắt đầu mẻ.';
  else message = schedule.lateOrders ? `Theo lịch đề xuất, ${schedule.lateOrders} lượt có thể vượt mục tiêu thời gian.` : 'Lịch đề xuất đã sắp các mẻ chờ theo giờ nấu dự kiến.';
  return <p className="ks-notice">{message}</p>;
}
