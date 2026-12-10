# Chuyển FE sang React — kế hoạch và quy tắc

Tong duyệt ngày 2026-12-09: chuyển cả 3 app (admin, staff, customer) sang React và sắp xếp lại
thư mục. Tài liệu này là nguồn quy tắc cho mọi thay đổi trong lúc chuyển; nó thay thế các điều
cấm React trong `docs/ai/frontend-governance.md`, `architecture.md` và `FE_REFACTOR_PLAN.md`.

## Công nghệ

- React 19 + JSX (không TypeScript), React Router, TanStack Query 5.
- Vite 8 + `@vitejs/plugin-react`.
- Test: `node --test` cho hàm thuần (giữ nguyên), Vitest + Testing Library + jsdom cho component.
- Giao diện giữ nguyên: `tokens.css`, `font.css` (Inter), `ui-foundation.css`, các file CSS hiện
  có; component sinh đúng class và `data-*` mà CSS và browser test đang dùng.
- Cấm: Tailwind, CSS-in-JS, `style={{}}` cho cỡ chữ/màu, thiết kế lại giao diện trong lúc chuyển.

## Cấu trúc thư mục đích (npm workspaces, một repo)

```
apps/admin/      admin.dusko.io.vn   (thay src/ gốc + index.html gốc)
apps/staff/      staff.dusko.io.vn   (thay staff-app/)
apps/customer/   order.dusko.io.vn   (thay customer-web/)
packages/ui/       @dusko/ui        tokens, foundation CSS, component dùng chung
packages/core/     @dusko/core      api, live-events, storage, permissions, thời gian, định dạng
packages/features/ @dusko/features  nghiệp vụ dùng chung admin + staff (phục vụ, bếp, giỏ, hóa đơn, MFA…)
tests/           node --test + browser test (tests/browser)
```

Phụ thuộc một chiều: `apps/*` → `features` → `ui` + `core`. `ui` không import `core`/`features`;
app không import chéo app khác.

Đầu ra build: `apps/admin/dist`, `apps/staff/dist`, `apps/customer/dist` (từ 10/12; trước đó giữ
đường dẫn cũ `dist`, `staff-app/dist`, `customer-web/dist` qua `build.outDir`).

## Các bước

Mỗi bước: nhánh `work/react-<n>-<mô-tả>` từ main mới nhất, một PR vào main. Chỉ merge khi
`npm test`, `npm run check:ui-scale`, `npm run build:all`, `npm audit --audit-level=high`, browser
test liên quan và CI đều đạt; sau merge Vercel phải báo Production success cho 3 project và 3 domain
trả HTTP 200.

| Bước | Nội dung |
| --- | --- |
| 0 | Mốc `pre-react-baseline`, đo bundle, sửa tài liệu cho phép React |
| 1 | Dời thư mục sang `apps/` + `packages/` (chưa có React) |
| 2 | Nền React: Vite 8, React 19, Router, Query, Vitest; app khởi động code cũ qua `LegacyBoot` |
| 3 | `@dusko/ui` bằng React (sinh đúng class hiện có) |
| 4 | customer chuyển hẳn sang React |
| 5 | `@dusko/features` + staff chuyển hẳn sang React |
| 6a | Shell admin React + adapter `LegacyPage` cho trang chưa chuyển |
| 6b | Tổng quan, Phục vụ, Bếp |
| 6c | Thực đơn, Hóa đơn, Chi nhánh & bàn |
| 6d–6f | Các trang admin còn lại (nếu còn thời gian) |
| 7 | Dọn code vanilla, bỏ `LegacyPage` |

## Rollback

- Mỗi bước là một merge riêng: lỗi thì `git revert` merge đó, production dùng Vercel Instant Rollback.
- Tag `pre-react-baseline` là điểm quay về toàn bộ.
- Trong Bước 6, trang React lỗi có thể trỏ route về `LegacyPage` ngay.

## Số đo mốc (Bước 0, commit `01ec7ec`)

| App | JS | CSS |
| --- | --- | --- |
| admin | 314.40 kB (gzip 100.82) + exceljs 940.37 kB tải lười | 224.63 kB (gzip 32.53) |
| staff | 99.77 kB (gzip 33.05) | 89.42 kB (gzip 14.31) |
| customer | 56.89 kB (gzip 19.14) | 66.10 kB (gzip 11.44) |

Kiểm thử mốc: `npm test` 117/117, `check:ui-scale` 33 stylesheet, `build:all` đạt.

Browser test trên mốc: 16 test đạt. Ba test đã lỗi sẵn trước khi chuyển (không do React):
`operational-trust` (không thấy chữ "Chỉ dùng hóa đơn thật đã thanh toán"), `operations-workflows`
(lỗi trang trong fixture) và `service-flow` (cần fixture backend `DUSKO_TEST_FIXTURE`).

So ảnh: `node tests/browser/visual-baseline.mjs capture <nhãn>` chụp 3 app ở 1440/1024/390 với API
giả vào `../output/visual/<nhãn>`; `compare baseline <nhãn>` đếm điểm ảnh khác nhau.

## Tiến độ

- Bước 0 (PR #32), Bước 1 (PR #33): xong. Ảnh 3 app khớp mốc 0 điểm ảnh khác.
- Bước 2: Vite 8 + `@vitejs/plugin-react`, React 19, React Router 8, TanStack Query 5, Vitest 5 +
  Testing Library + jsdom. Mỗi app có `src/main.jsx` render `<LegacyBoot start={bootLegacy}/>`;
  code vanilla nằm trong `src/legacy-main.js` (hàm `bootLegacy`, chạy đúng một lần). `npm test`
  chạy `node --test` rồi `vitest run`. Vite 8 rút gọn CSS bằng Lightning CSS: CSS nhỏ hơn ~1%,
  ảnh bản build khác tối đa 30 điểm ảnh khử răng cưa ở một ảnh (không thấy bằng mắt).
  JS tăng vì có React: admin 314→526 kB (gzip 101→165), staff 100→316 kB, customer 57→273 kB.
- Bước 3 (PR #35): `packages/ui/react` có các component React cùng markup với helper vanilla
  (Icon, MetricCard/Grid, StatusBadge, Alert, Table/TableFrame/DataTable, PageSizeSelect, SearchField,
  RowMenu, DetailList, Pager) và `useToast`/`confirmDialog`. Test so DOM với helper cũ.
- Bước 4: app khách viết lại hoàn toàn bằng React, không còn code vanilla.
  - `table-store.js`: trạng thái bàn (menu, giỏ chung, lượt gọi, kết nối live) là external store đọc bằng
    `useSyncExternalStore`; giữ nguyên hàng đợi thay đổi số lượng, mã idempotency khi gửi, poll 15 giây khi
    mất kết nối live, và cách xử lý từng sự kiện live.
  - Component: `App.jsx` (TablePage, EntryPage, lịch sử theo `#history`), `Menu.jsx` (tìm, lọc, scroll spy),
    `DishDialog.jsx`, `CartPanel.jsx`, `CartOverlay.jsx` (dock, dialog giỏ ≤1050px, thông báo đã thêm),
    `ServiceActions.jsx`, `OrderHistory.jsx`, `Help.jsx`, `Recognition.jsx`. CSS nạp qua `styles.js` đúng thứ tự cũ.
  - Khác biệt nhỏ có chủ ý: bộ đếm combo khi chưa chọn luôn hiện "Tiết kiệm …" (bản cũ đổi thành
    "Giá ưu đãi theo gói" sau lần cập nhật giỏ đầu tiên).
  - Kiểm chứng: so DOM từng component với hàm render chuỗi cũ trước khi xóa (10/10 giống hệt); ảnh 9 màn
    khách khớp mốc (1 điểm ảnh ở 390); `tests/browser/customer-react-flow.mjs` chạy luồng khách thật trên
    `tools/customer-cart-preview.html` (API giả trong bộ nhớ) ở 1440 và 390.
- Bước 5: app nhân viên viết lại hoàn toàn bằng React (`apps/staff/src/StaffApp.jsx`: đăng nhập, chọn khu vực,
  thanh đầu trang, chi nhánh, tab Thu ngân). `legacy-main.js` của staff đã xóa.
  - `@dusko/features`: `ServiceWorkspace.jsx` + `service-store.js` (external store, giữ nguyên poll 12 giây,
    nháp gửi món trong localStorage, khuyến mãi, VNPay), `KitchenWorkspace.jsx`, `ReceiptManager.jsx`,
    `CustomerLookup.jsx`, `LoginPage.jsx`, `AuthDialogs.jsx` (đổi mật khẩu, Authenticator, mã cấp quyền).
  - Admin vẫn gọi API cũ (`createServiceWorkspace`, `mountKitchen`, `mountReceiptManager`, `mountLogin`,
    `passwordDialog`, `authenticatorLogin`…): các hàm này giờ chỉ gắn component React qua
    `@dusko/ui/react/mount.js` / `dialog.jsx`. `mountReact` chịu được trang cũ đã ghi đè `innerHTML`.
  - CSS staff và admin sau build trùng từng byte với main (`apps/staff/src/styles.js` giữ thứ tự nạp cũ).
  - Ảnh design-system (đăng nhập, bàn, gọi món, bếp ở 1440/390) chỉ khác giờ "Lần cuối hh:mm:ss".
- Bước 6a: khung admin bằng React (`apps/admin/src/AdminApp.jsx`): đăng nhập, màn tải/lỗi khởi động,
  màn "Tài khoản vận hành", đầu trang (chi nhánh, ngày, chuông thông báo, menu tài khoản), thanh điều hướng
  theo vai trò, ngăn kéo trên điện thoại (Escape, bấm nền, trả focus). `legacy-main.js` của admin thành
  `admin-engine.js` (`createAdminEngine(ui)`): giữ dữ liệu, các trang và thao tác; thay vì ghi khung bằng
  `innerHTML`, nó báo cho khung qua `ui` (`createShellStore`, commit đồng bộ). Trang chưa viết lại hiển thị
  trong `<LegacyPage/>` (`#page`, React không quản nội dung bên trong). Đã bỏ `LegacyBoot` vì không app nào dùng.
  CSS admin sau build trùng từng byte; ảnh design-system admin chỉ khác giờ đơn hàng.
- Bước 6b: trang Tổng quan, Phục vụ & thu ngân, Màn hình bếp của admin viết bằng React
  (`apps/admin/src/pages/OverviewPage.jsx`, `OrdersPage.jsx`, `KitchenPage.jsx`, khối dùng chung `pages/kit.jsx`).
  - Engine giữ dữ liệu và thao tác (thanh toán, hóa đơn, tạo đơn, đồng bộ offline, bắt đầu/xong mẻ, làm mới) qua
    `data-action` như cũ; khi dữ liệu đổi, engine gọi `ui.update()` thay vì tự ghi DOM. `render(html)` của engine chuyển
    `#page` về `LegacyPage`; `showPage(name)` hiện trang React.
  - Nút đang xử lý: `busy()` của engine không sửa chữ trong nút do React vẽ nữa mà báo `ui.busy(nút)`; `Btn` tự hiện
    "Đang xử lý…". Phần "Mục tiêu và năng lực bếp" vẫn là form vanilla gắn trong trang React (`mountPolicy`).
  - Workspace phục vụ tại bàn dùng thẳng `ServiceWorkspace` + `createServiceStore`. Thời gian chờ của mẻ bếp tự đếm
    trong component `Age` (bỏ vòng lặp `setInterval` toàn trang của engine).
  - CSS admin vẫn trùng từng byte; 54 ảnh (service-layout, operations-layout/workflows, visual-baseline) giống bản cũ
    trừ giờ hiển thị.
- Bước 6c: trang Thực đơn (`pages/CatalogPage.jsx`), Hóa đơn (`pages/ReceiptsPage.jsx`, dùng thẳng `ReceiptManager`) và
  Chi nhánh, bàn & QR (`pages/LocationsPage.jsx`) bằng React. Bỏ `menuCatalogHtml`/`bindCatalog`/`locationsHtml`/
  `bindLocations`; `selectCatalog` giữ nguyên (có test node). `RowMenu` nhận `props` cho từng mục (vd `data-id`), `Pager`
  nhận `sizeProps` và `as` để giữ đúng markup cũ (`#catalog-page-size`, `<footer id="catalog-pager">`).
  - Thêm/sửa/xóa nhóm món, món, công thức, bật/tắt bán, chi nhánh, bàn, QR vẫn là thao tác của engine qua `data-action`.
  - Bộ lọc thực đơn vẫn nhớ theo người dùng + chi nhánh (`engine.catalogView()`), kể cả vị trí cuộn.
  - Trang admin còn dùng `LegacyPage`: Kho hiện tại, Dự báo AI, Duyệt combo, Luồng FP-Growth, Phân tích món, Tài khoản, Khách hàng, Hạng thành viên, Khuyến mãi, Sao lưu dữ liệu.
- Bước 6d: Kho hiện tại (`pages/InventoryPage.jsx`), Dự báo & combo (`pages/ForecastPage.jsx`, phần giải thích AI và
  kiểm chứng mô hình trong `pages/ai.jsx`) và Hiệu quả thực đơn (`pages/AnalyticsPage.jsx`) bằng React. Bảng phân trang
  phía client dùng `PagedTable` (cùng markup `paginateTable`). Bỏ `forecast-training.js`.
  - Mỗi lần engine hiện lại một trang React (`showPage`), trang được dựng mới như khi engine ghi lại HTML (vd chạy dự báo
    xong thì các mục "Nguồn dự báo" đóng lại); phần tử `#page` giữ nguyên để trình duyệt không nhảy vị trí cuộn.
  - Mọi nút gọi thao tác engine trong trang React đều dùng `Btn`, nên vẫn hiện "Đang xử lý…" khi đang chạy.
- Bước 6e: Duyệt combo (`pages/CombosPage.jsx`) và Luồng FP-Growth (`pages/PipelinePage.jsx`) bằng React; bỏ
  `combo-approval.js`, `fp-pipeline.js`, `ai-explanations.js` và các hàm dựng HTML trong `forecast-quality.js`
  (chỉ còn `forecastCanPlan`). Test hiển thị phần giải thích chuyển sang `pages/ai.test.jsx` với cùng kiểm tra.
  - Cập nhật trực tiếp trên trang combo: trang đăng ký hàm tải lại qua `engine.setLiveRefresh` (không còn gắn vào DOM).
- Bước 6f: Khách hàng, Hạng thành viên, Khuyến mãi (`pages/CustomerPages.jsx`, biểu mẫu khuyến mãi ở
  `pages/promotion-form.js`) và Tài khoản nhân viên (`pages/AccountsPage.jsx`) bằng React; bỏ `customer-admin.js`
  và `mountAccounts`. `@dusko/features/auth/accounts.js` chỉ còn `passwordDialog` (dùng chung với staff) và giữ
  các import kèm CSS theo đúng thứ tự cũ.
- Bước 6g: Sao lưu dữ liệu bằng React: `pages/backup-view.jsx` (giao diện: tổng quan, lưu ý, ba tab, trang
  chi tiết bản sao) và `pages/BackupsPage.jsx` (cập nhật định kỳ, theo dõi khôi phục, hộp xác nhận có mã
  Authenticator). Bỏ `backup-admin.js`, `backup-status.js` và các hàm dựng HTML trong `backup-console.js`,
  `backup-management.js`; mã theo dõi khôi phục ở `backup-monitor.js`. Test hiển thị chuyển sang
  `pages/backup-view.test.jsx` với cùng kiểm tra.
- Bước 7a: mọi trang admin là React. Bỏ `LegacyPage` và `render()` trong engine; trạng thái "Đang tải dữ liệu…"
  và trang lỗi tải là `pages/StatusPages.jsx`; thông báo "Có dữ liệu mới" do shell React hiển thị (`ui.dataNotice`).
  Bỏ các hàm dựng HTML không còn ai dùng: `title/btn`-kiểu bảng trong engine, `enhanceTables`, `paginateTable`,
  `bindModuleMenus` (module-kit), bảng bếp HTML cũ (`kitchenPanel`…), `showRecentReceipts`. Các hàm chuỗi trong
  `packages/ui/components` còn lại là bản đối chiếu của component React và vẫn có test.
- Bước 7b: các hộp thoại quản lý cũ của engine là React (`apps/admin/src/dialogs.jsx`), cùng markup và class:
  form chung (`openFormDialog`, chi nhánh, bàn, nhóm món, món, nguyên liệu, nhập/đếm kho, khuyến mãi), định lượng
  món (`openRecipeDialog`), nhập kho từ Excel (`openInventoryImportDialog`) và kết quả dự trù AI (`IngredientPlan`).
  Bỏ `openModal`/`closeModal`/`btn` và `showAiActionResult`/`ingredientPlanMarkup`. Hộp xác nhận dùng chung
  (`confirmDialog`) và hộp thao tác sao lưu vẫn là `<dialog>` dựng bằng `confirmBodyHtml`, có test riêng.
- Bước 7c: form "Mục tiêu và năng lực bếp" là React (`packages/features/kitchen/KitchenPolicy.jsx`, cùng markup).
  Engine chỉ đưa `policyProps()`; bỏ `mountKitchenPolicy` và hai hàm chuỗi `kitchenTiming`/`kitchenScheduleNotice`
  (đã có `KitchenTiming`/`KitchenScheduleNotice` trong `KitchenSchedule.jsx`).
- Bước 8b: hộp thoại dùng chung admin + staff là React, giữ nguyên hàm gọi: `showQrPreview` (`qr-preview.jsx`),
  `showVnpayPayment` (`vnpay-payment.jsx`), `showReceipt`/`openReceipt` và hộp lỗi hóa đơn (`receipt.jsx`).
  Tờ hóa đơn vẫn là tài liệu in từ `receiptMarkup` (core), vẽ trong shadow root như trước.
- Bước 8c: hộp xác nhận dùng chung là React (`packages/ui/react/ConfirmDialog.jsx`: `ConfirmBody` + `confirmDialog`);
  `components/confirm-dialog.js` chỉ còn giữ đường import và vị trí CSS. Hộp thao tác sao lưu (mã Authenticator,
  CONFIRM, lịch) là `BackupOperation` trong `BackupsPage.jsx`, dùng chung `ConfirmBody`. Bỏ `confirmBodyHtml`,
  `showConfirmError` và hai tuỳ chọn không ai dùng của confirmDialog (`reason`, `onConfirm`).
- Bước 8d: thông báo toast (admin, staff, khách) là React (`packages/ui/react/Toasts.jsx`); `components/toast.js`
  chỉ còn giữ đường import và vị trí CSS. API giữ nguyên: `createToast()`, `sharedToast()`, `show/success/error/warning/info/dismiss`.
- Bước 8e: dọn phần còn lại của lớp cũ. Ảnh món lỗi trong console là React (`PhotoFallback` trong `ProductPhoto.jsx`)
  thay cho bộ nghe `error` toàn trang; `busy()` của engine chỉ còn nhánh React. Xóa `productPhoto()` (chuỗi),
  `mountLogin`/`app-entry.js`, `mountCustomerLookup`, `mountReceiptManager`; `mountReact` bỏ phần vá cho trang dựng
  bằng innerHTML. Còn giữ `mountKitchen` và `createServiceWorkspace` vì browser test gắn workspace qua chúng.
- Bước 9: mỗi app build vào `apps/<app>/dist`; Output Directory của 3 project Vercel đổi theo. Hết thư mục
  `staff-app/`, `customer-web/` và `dist/` ở gốc.
