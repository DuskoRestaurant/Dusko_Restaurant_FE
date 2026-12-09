# Kích thước giao diện dùng chung

Nguồn giá trị là packages/ui/styles/tokens.css; primitive nằm trong packages/ui/styles/foundation.css. Các CSS nghiệp vụ dùng biến này, không thêm lớp ghi đè kích thước cuối trang. Thay đổi bố cục riêng vẫn thuộc component hiện tại.

Khung nội dung và sidebar do apps/admin/src/style.css quản lý. Một module không được tự đổi sidebar, lề trang hoặc thu hẹp khung chung của nó; màn hóa đơn, sao lưu và phân tích dùng cùng khung với tổng quan. Chỉ biểu mẫu, hộp thoại và bố cục chuyên biệt bên trong mới có giới hạn riêng.

| Vai trò | Giá trị |
| --- | --- |
| Tiêu đề trang | 24px |
| Tiêu đề khu vực / thẻ | 18px / 16px |
| Nội dung / nhãn nút | 14px |
| Thông tin phụ / metadata | 13px / 12px |
| Giá món / chỉ số tổng quan | 16px / 28px |
| Điều khiển chuẩn (quản lý) | 36px desktop, 44px ở viewport ≤760px |
| Điều khiển gọn trong bảng (quản lý) | 28px desktop, 44px trên điện thoại |
| Phân trang: chọn số dòng, nút trang | 32px, nút 32×32, chữ 13px; 44px trên điện thoại |
| Số dòng mỗi trang | 10 / 20 / 50, mặc định 10 |
| App nhân viên, trang gọi món của khách (`data-ui-density="touch"`) | 44px / 32px desktop, 48px trên điện thoại |
| Thao tác bếp, vùng bấm trang khách | 48px |
| Bảng: tiêu đề / ô dữ liệu | 14px / 13px |
| Chữ ô nhập | 14px desktop, 16px trên điện thoại |
| Padding trang / panel | 24px desktop, 16px trên điện thoại |
| Padding thẻ / khoảng cách lưới | 16px |
| Khoảng cách giữa khu vực | 24px desktop, 16px trên điện thoại |
| Bo điều khiển / thẻ | 8px / 12px |

Thẻ chỉ số dùng nền nhạt để phân biệt: teal (tiền), amber (chờ xử lý), blue (vận hành/bếp), violet (kho, dung lượng), rose (nguy cơ). Phản hồi: cảnh báo vàng, lỗi đỏ, thành công xanh lá, thông tin teal; mọi thông báo inline (`packages/ui/components/feedback.js`) và toast đều có tiêu đề đậm và nội dung. Lỗi luôn hiện toast đỏ.

Nút nhiều dòng được phép cao hơn kích thước tối thiểu. Không cố định chiều cao để cắt nội dung. Checkbox/radio, biểu tượng và ảnh không phải ô nhập. Kích thước hóa đơn in nhiệt vẫn do receipt-format.js quản lý, không đổi theo tỷ lệ màn hình.

Chạy Vite và mở /tools/ui-reference.html để duyệt mẫu dùng CSS thật. Đây là công cụ phát triển; không thêm mục kỹ thuật vào luồng sử dụng nhà hàng.

Chạy npm run ui:reference để xuất bản HTML độc lập, có nhúng font và CSS hiện hành. npm run check:ui-scale được chạy trong CI để bắt cỡ chữ cố định hoặc CSS nghiệp vụ ghi đè sidebar.

tests/browser/ui-scale-contract.mjs đo kích thước sau toàn bộ cascade, kiểm tra ô nhập, vùng bấm điện thoại và cỡ chữ. design-system.mjs chạy qua cả ba ứng dụng; service-layout.mjs kiểm tra bố cục bàn. Kiểm tra các luồng catalog, hóa đơn, backup, dự báo khi thay đổi token chung.

Các tài liệu kiến trúc cũ mô tả palette hoặc runtime theme trước lần chuẩn hóa có thể là tư liệu lịch sử. Quy tắc hiện hành nằm trong tài liệu này và docs/ai/frontend-governance.md.
