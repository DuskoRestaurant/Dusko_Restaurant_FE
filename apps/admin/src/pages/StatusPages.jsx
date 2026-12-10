// Shown while a page loads its data, and when that load fails (Thử lại reloads the page).
import { Btn, PageTitle } from './kit.jsx';

export const LoadingPage = () => <div className="loading">Đang tải dữ liệu…</div>;

export const ErrorPage = ({ engine }) => <>
  <PageTitle heading="Không tải được dữ liệu" text="Kiểm tra kết nối backend và thử lại." tools={<Btn label="Thử lại" action="reload" />} />
  <div className="error-panel">{engine.state.pageError}</div>
</>;
