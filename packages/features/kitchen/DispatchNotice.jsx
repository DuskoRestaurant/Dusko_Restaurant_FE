import { Alert } from '@dusko/ui/react/components.jsx';

/** Same notice as dispatchNotice(): orders saved but still on their way to the kitchen. */
export function DispatchNotice({ status }) {
  if (!status) return <Alert tone="warning" title="Chưa kiểm tra được các đơn đang chuyển bếp" className="kitchen-alert operational-notice">Bấm Làm mới; các mẻ đã nhận vẫn có thể xử lý.</Alert>;
  if (!status.pendingOrders) return null;
  return (
    <Alert tone="warning" title={`${status.pendingOrders} lượt gọi món đang chuyển tới bếp${status.delayed ? ' · Chậm hơn bình thường' : ''}`} className="kitchen-alert operational-notice">
      {`Đơn đã được lưu. Hệ thống tự thử lại, không cần gửi lại món.${status.delayed ? ' Nhân viên phục vụ cần đối chiếu với bếp trước khi xử lý thủ công để tránh làm trùng.' : ''}`}
    </Alert>
  );
}
