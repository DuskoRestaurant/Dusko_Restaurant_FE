// Markup of the backup console (Sao lưu dữ liệu): overview, notices, the three tabs and the archive
// detail page. Pure: it renders data + view; BackupsPage owns polling, dialogs and the click handlers
// (one delegated handler reads data-backup, as the console always has).
import { Fragment } from 'react';
import { dateTime } from '@dusko/core/api.js';
import { Alert, MetricCard, MetricGrid, PageSizeSelect, StatusBadge, Table, TableFrame } from '@dusko/ui/react/components.jsx';
import { backupAgeLabel, backupArchiveView, backupCode, backupSize, backupStates, backupTriggerLabel as triggerLabel } from '../backup-console.js';
import { auditOperations, auditStates, backupAuditView, scheduleDraft, scheduleFrequencies } from '../backup-management.js';

const operations = { BACKUP: 'Sao lưu', RESTORE: 'Khôi phục', DELETE: 'Xóa bản sao', DOWNLOAD: 'Tải về', SCHEDULE: 'Cấu hình lịch' };
export const phases = { PREPARING: 'Chuẩn bị', POSTGRES: 'Sao lưu PostgreSQL', MONGO_APP: 'Sao lưu dữ liệu ứng dụng', MONGO_AI: 'Sao lưu dữ liệu AI', UPLOADS: 'Sao lưu ảnh local', CHECKSUMS: 'Đối chiếu SHA-256', VALIDATING: 'Kiểm tra bản sao', SAFETY_BACKUP: 'Tạo bản sao an toàn trước khôi phục', RESTORE_SQL: 'Khôi phục PostgreSQL', RESTORE_MONGO_APP: 'Khôi phục dữ liệu ứng dụng', RESTORE_MONGO_AI: 'Khôi phục dữ liệu AI', RESTORE_UPLOADS: 'Khôi phục ảnh local', VERIFY_RESTORE: 'Kiểm tra và thu hồi phiên đăng nhập', PACKAGING: 'Đóng gói ZIP', DELETING: 'Xóa bản sao', COMPLETED: 'Hoàn tất' };
const PATHS = { eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6', back: 'M19 12H5 M11 6l-6 6 6 6', check: 'M5 12.5l4.5 4.5L19 7.5', file: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5z M14 3v5h5', shield: 'M12 3l8 3v5c0 5-4 8-8 10-4-2-8-5-8-10V6l8-3 M8 12l3 3 5-6', clock: 'M12 8v5l3 2 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0', disk: 'M4 7l2-4h12l2 4v13H4V7 M4 14h16 M8 17h1 M15 17h1', backup: 'M12 16V4 M8 8l4-4 4 4 M4 14v6h16v-6', restore: 'M4 10a8 8 0 1 1 1 8 M4 4v6h6', download: 'M12 3v12 M8 11l4 4 4-4 M4 16v5h16v-5', trash: 'M3 6h18 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7 M14 10v7', schedule: 'M5 5h14v16H5V5 M8 3v4 M16 3v4 M5 10h14 M9 14h1 M14 14h1' };
export const BkIcon = ({ name }) => <svg className="" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>;
const Badge = ({ label, tone = 'neutral' }) => <StatusBadge tone={tone} className="bk-badge">{label}</StatusBadge>;
const noop = () => {};
const OPERATIONS = ['create', 'restore', 'delete', 'download', 'schedule'];
const ALWAYS = ['refresh', 'relogin', 'return'];

// data-backup props. After a failed refresh the operations stay off until the next good response;
// right after the failure every other control is off too, until the view changes.
function controls({ failed = false, frozen = false }) {
  return (kind, disabled = false, extra = {}) => ({ 'data-backup': kind, ...extra, disabled: disabled || (failed && OPERATIONS.includes(kind)) || (frozen && !ALWAYS.includes(kind)) || undefined });
}

const Action = ({ b, label, kind, id = '', disabled = false, reason = '' }) => (
  <button className={`bk-action bk-action--${kind === 'restore' || kind === 'delete' ? 'danger' : 'neutral'}`} {...b(kind, disabled, { 'data-archive-id': id })} title={reason || label}>
    {kind === 'delete' ? <BkIcon name="trash" /> : PATHS[kind] ? <BkIcon name={kind} /> : null}<span>{label}</span>
  </button>
);

function Pagination({ b, result, prefix, label, filter, onFilter, attr, previous, next, gotoKind, pageLabel, first = false }) {
  const pageNumbers = [...new Set([1, result.page - 1, result.page, result.page + 1, result.pages].filter(n => n >= 1 && n <= result.pages))].sort((x, y) => x - y);
  return (
    <div className="bk-pagination" {...attr}>
      <div className="bk-pagination-meta"><label>Số dòng mỗi trang <PageSizeSelect value={result.pageSize} data-backup-filter={filter} onChange={value => onFilter(filter, String(value))} /></label><span className="bk-total" role={prefix ? 'status' : undefined}>{`Tổng: ${result.total} dòng`}</span></div>
      <nav aria-label={label}>
        <span className="bk-page-label bk-sr-only">{`Trang ${result.page} / ${result.pages}`}</span>
        {first ? <button className="btn secondary" {...b(gotoKind, result.page <= 1, { 'data-page': 1 })} aria-label="Trang đầu">«</button> : null}
        <button className="btn secondary" {...b(previous, result.page <= 1)} aria-label={`${prefix}${prefix ? 'trang' : 'Trang'} trước`}>‹</button>
        {pageNumbers.map((n, i) => <Fragment key={n}>{i && n > pageNumbers[i - 1] + 1 ? <span className="bk-page-gap">…</span> : null}<button className="btn secondary bk-page-number" {...b(gotoKind, false, { 'data-page': n })} aria-current={n === result.page ? 'page' : undefined} aria-label={`${pageLabel}${n}`}>{n}</button></Fragment>)}
        <button className="btn secondary" {...b(next, result.page >= result.pages)} aria-label={`${prefix}${prefix ? 'trang' : 'Trang'} sau`}>›</button>
        {first ? <button className="btn secondary" {...b(gotoKind, result.page >= result.pages, { 'data-page': result.pages })} aria-label="Trang cuối">»</button> : null}
      </nav>
    </div>
  );
}

function Overview({ b, data, backups, latest, relative, percent, diskTone, frequency, schedule, sum }) {
  return (
    <section className="bk-overview" aria-label="Tình trạng bảo vệ dữ liệu">
      <MetricGrid className="bk-metric-grid">
        <MetricCard label="Bản sao lưu" value={`${data.truncated ? '≥ ' : ''}${backups.length}`} description={`Tổng dung lượng ${backupSize(sum)}${data.truncated ? ' · số liệu đã tải' : ''}`} icon={<BkIcon name="backup" />} tint="teal" layout="badge" />
        <MetricCard label="Sao lưu gần nhất" value={latest ? relative || dateTime(latest.createdAt) : 'Chưa có'} description={latest ? dateTime(latest.createdAt) : 'Chưa ghi nhận bản sao hoàn tất'} icon={<BkIcon name="clock" />} tone="warning" tint="blue" layout="badge" />
        <MetricCard label="Lịch tự động" value={frequency} description={schedule.nextRunAt ? dateTime(schedule.nextRunAt) : ''} icon={<BkIcon name="schedule" />} tone="accent" tint="amber" layout="badge"
          detail={schedule.frequency === 'OFF' ? <button className="bk-schedule-shortcut" {...b('schedule', !!(data.activeJob || !data.capability?.canManageArchives))}>Thiết lập lịch</button> : null} />
        <MetricCard label="Dung lượng máy chủ" value={percent === null ? '—' : Math.round(percent) + '%'} description={data.storage ? 'Còn ' + backupSize(data.storage.freeBytes) : 'chưa đọc được dung lượng'} icon={<BkIcon name="disk" />} tone="danger" tint="violet" layout="badge" className={`bk-storage bk-storage--${diskTone}`}
          detail={percent === null ? null : <progress className="bk-meter" max="100" value={percent} aria-label="Dung lượng toàn máy chủ">{`${percent}%`}</progress>} />
      </MetricGrid>
    </section>
  );
}

function Activity({ b, jobs, view, onFilter }) {
  const result = backupAuditView(jobs, view), selected = view.auditDetailId && jobs.find(job => job.id === view.auditDetailId);
  const actor = job => job.requestedByName || (job.requestedBy ? `Tài khoản #${job.requestedBy}` : 'Chưa ghi nhận');
  const operation = job => auditOperations[job.operation || 'BACKUP'] || 'Sự kiện khác';
  const tone = state => state === 'FAILED' ? 'danger' : state === 'INTERRUPTED' ? 'warning' : state === 'COMPLETED' ? 'success' : 'info';
  const filtered = Boolean(view.auditQuery || view.auditOperation || view.auditState);
  const rows = result.items.length ? result.items.map(job => (
    <tr key={job.id}>
      <td data-label="Thời gian" className="bk-audit-time">{dateTime(job.requestedAt)}</td>
      <td data-label="Sự kiện" className="bk-audit-event"><StatusBadge tone="info" className="bk-badge bk-action-pill">{operation(job)}</StatusBadge><small title={job.backupId || ''}>{job.operation === 'SCHEDULE' ? 'Lịch tự động' : job.backupId || 'Chưa ghi nhận đối tượng'}</small></td>
      <td data-label="Người thực hiện" className="bk-audit-actor">{actor(job)}</td>
      <td data-label="Kết quả" className="bk-audit-result"><StatusBadge tone={tone(job.state)} className="bk-badge">{auditStates[job.state] || 'Chưa xác định'}</StatusBadge></td>
      <td data-label="Chi tiết" className="bk-audit-action"><button className="bk-audit-open" {...b('audit-details', false, { 'data-job-id': job.id })} aria-label={`Xem sự kiện ${job.id}`}>Xem</button></td>
    </tr>
  )) : (
    <tr><td colSpan="5"><div className="bk-empty bk-empty--icon"><span className="bk-empty-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 4h6v3H9z M7 5H5v16h14V5h-2 M8.5 12h7 M8.5 16h5" /></svg></span><h3>{jobs.length ? 'Không có sự kiện phù hợp' : 'Chưa ghi nhận hoạt động'}</h3><p>{jobs.length ? 'Thử đổi từ khóa, loại sự kiện hoặc trạng thái.' : 'Nhật ký sẽ xuất hiện sau khi có tác vụ trên máy chủ.'}</p></div></td></tr>
  );
  return (
    <section className="bk-activity" aria-label="Nhật ký hoạt động">
      <div className="bk-section-head"><div><h2>Nhật ký hoạt động</h2></div><div className="bk-inline-actions"><button className="btn secondary" {...b('export-audit', !result.total)}>Xuất CSV</button></div></div>
      <div className="bk-audit-filters" role="search" aria-label="Lọc nhật ký">
        <label className="bk-audit-search ui-search"><span className="bk-sr-only">Tìm sự kiện, người thực hiện</span><span className="ui-search__icon" aria-hidden="true">⌕</span><input type="search" data-backup-filter="auditQuery" value={view.auditQuery || ''} onChange={event => onFilter('auditQuery', event.target.value)} placeholder="Tìm sự kiện, người thực hiện…" /></label>
        <label className="bk-audit-select"><span className="bk-sr-only">Loại sự kiện</span><select data-backup-filter="auditOperation" value={view.auditOperation || ''} onChange={event => onFilter('auditOperation', event.target.value)}><option value="">Tất cả sự kiện</option>{Object.entries(auditOperations).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label className="bk-audit-select"><span className="bk-sr-only">Kết quả sự kiện</span><select data-backup-filter="auditState" value={view.auditState || ''} onChange={event => onFilter('auditState', event.target.value)}><option value="">Tất cả trạng thái</option>{Object.entries(auditStates).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <button className="btn text bk-clear-filters" {...b('clear-audit', !filtered)}>Xóa bộ lọc</button>
        <button className="btn secondary bk-refresh" {...b('refresh')}>Làm mới</button>
      </div>
      <TableFrame className="bk-table-frame" footer={<Pagination b={b} result={result} prefix="Nhật ký " label="Phân trang nhật ký" filter="auditPageSize" onFilter={onFilter} attr={{ 'data-audit-page': result.page }} previous="audit-previous" next="audit-next" gotoKind="audit-goto" pageLabel="Nhật ký trang " />}>
        <div className="bk-audit-scroll ui-table-scroll"><Table headers={['Thời gian', 'Sự kiện', 'Người thực hiện', 'Kết quả', 'Chi tiết']} className="bk-audit-table">{rows}</Table></div>
      </TableFrame>
      {selected ? <section className="bk-archive-detail bk-audit-detail" aria-label="Chi tiết sự kiện">
        <div className="bk-section-head"><h3 tabIndex="-1">Chi tiết sự kiện</h3><button className="btn text" {...b('close-audit-detail')}>Đóng</button></div>
        <dl>{[['Mã sự kiện', selected.id], ['Hành động', operation(selected)], ['Người thực hiện', actor(selected)], ['Mã tài khoản', selected.requestedBy ?? 'Chưa ghi nhận'], ['Yêu cầu lúc', dateTime(selected.requestedAt)], ['Cập nhật lúc', dateTime(selected.updatedAt)], ['Hoàn tất lúc', dateTime(selected.completedAt)], ['Kết quả', auditStates[selected.state] || 'Chưa xác định'], ['Mã bản sao', selected.backupId || 'Không áp dụng'], ['Bản an toàn', selected.safetyBackupId || 'Chưa ghi nhận'], ['Thông báo', selected.message || 'Không có thông báo bổ sung']].map(([label, value]) => <Fragment key={label}><dt>{label}</dt><dd>{String(value)}</dd></Fragment>)}</dl>
      </section> : null}
    </section>
  );
}

const Card = ({ id, icon, tint, title, description, children }) => <section className="bk-settings-card" aria-labelledby={`bk-settings-${id}`}><header className="bk-settings-card__head"><span className={`bk-settings-badge bk-settings-badge--${tint}`} aria-hidden="true"><BkIcon name={icon} /></span><div><h3 id={`bk-settings-${id}`}>{title}</h3>{description ? <p>{description}</p> : null}</div></header>{children}</section>;
const Field = ({ label, help = '', children }) => <div className="bk-field"><label>{label}{children}</label>{help ? <p className="bk-field-help">{help}</p> : null}</div>;
const Readonly = ({ label, value, help = '' }) => <div className="bk-field"><span className="bk-field-label">{label}</span><output className="bk-readonly">{value}</output>{help ? <p className="bk-field-help">{help}</p> : null}</div>;
const weekdays = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
function Settings({ b, data, locked, frequency, schedule, connected, storage, issues, view, onFilter }) {
  const draft = scheduleDraft(schedule, view), enabled = draft.frequency !== 'OFF';
  const off = !enabled || locked;
  const backupBytes = storage ? (storage.partial ? '≥ ' : '') + backupSize(storage.backupBytes) : '—';
  const input = field => event => onFilter(field, event.target.value);
  return (
    <section className="bk-settings" aria-label="Cấu hình sao lưu">
      <div className="bk-section-head"><div><h2>Cấu hình sao lưu</h2></div><span className={`bk-badge ${data.availability === 'AVAILABLE' ? 'ui-status--success' : 'ui-status--neutral'}`}>{data.availability === 'AVAILABLE' ? 'Kho máy chủ khả dụng' : 'Kho chưa khả dụng'}</span></div>
      <Card id="schedule" icon="schedule" tint="teal" title="Lịch sao lưu tự động" description={`Hiện tại: ${frequency}${schedule.nextRunAt ? ' · lần tới ' + dateTime(schedule.nextRunAt) : ''}`}>
        <label className="bk-switch"><input type="checkbox" role="switch" data-backup-filter="scheduleEnabled" checked={enabled} disabled={locked || undefined} onChange={event => onFilter('scheduleEnabled', event.target.checked)} /><span className="bk-switch__track" aria-hidden="true"></span><span className="bk-switch__text"><strong>Bật sao lưu tự động</strong></span></label>
        <div className="bk-form-grid">
          <Field label="Tần suất"><select data-backup-filter="scheduleFrequency" disabled={off || undefined} value={draft.frequency} onChange={input('scheduleFrequency')}>{Object.entries(scheduleFrequencies).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
          <Field label="Ngày trong tuần"><select data-backup-filter="scheduleWeekday" disabled={!enabled || locked || draft.frequency !== 'WEEKLY' || undefined} value={String(Number(draft.weekday))} onChange={input('scheduleWeekday')}>{weekdays.map((label, i) => <option key={i} value={String(i)}>{label}</option>)}</select></Field>
          <Field label="Giờ chạy (UTC+7)"><input type="number" min="0" max="23" step="1" inputMode="numeric" data-backup-filter="scheduleHour" value={String(draft.hour)} disabled={!enabled || locked || draft.frequency === 'HOURLY' || undefined} onChange={input('scheduleHour')} /></Field>
          <Field label="Phút"><input type="number" min="0" max="59" step="1" inputMode="numeric" data-backup-filter="scheduleMinute" value={String(draft.minute)} disabled={off || undefined} onChange={input('scheduleMinute')} /></Field>
        </div>
        {draft.problems.length ? <Alert tone="warning" title="Lịch chưa hợp lệ" className="bk-settings-alert" as="div">{draft.problems.join(' ')}</Alert> : null}
        {schedule.lastError ? <Alert tone="danger" title="Lần chạy tự động gần nhất bị lỗi" className="bk-settings-alert" as="div">{schedule.lastError}</Alert> : null}
        <div className="bk-settings-actions"><span className="bk-settings-state" role="status">{draft.dirty ? 'Có thay đổi chưa lưu' : 'Chưa có thay đổi'}</span><button className="btn secondary bk-settings-cancel" {...b('schedule-reset', !draft.dirty)}>Hủy</button><button className="btn primary bk-settings-save" {...b('schedule', locked || draft.problems.length > 0)}>Lưu cấu hình</button></div>
      </Card>
      <Card id="storage" icon="disk" tint="blue" title="Lưu trữ và giữ bản">
        <div className="bk-form-grid">
          <Readonly label="Nơi lưu trữ" value={connected.length ? connected.map(item => item.name || item.label || item.id).join(', ') : 'Chưa kết nối kho'} />
          <Readonly label="Sao lưu ra ngoài máy chủ" value="Chưa cấu hình" />
          <Readonly label="Chính sách lưu giữ" value="Dọn thủ công" />
          <Readonly label="Dung lượng máy chủ" value={storage ? `${backupSize(storage.usedBytes)} / ${backupSize(storage.totalBytes)}` : 'Chưa đọc được dung lượng'} help={storage ? `Còn trống ${backupSize(storage.freeBytes)} trên toàn máy chủ.` : ''} />
          <Readonly label="Kho sao lưu" value={backupBytes} />
        </div>
      </Card>
      <Card id="security" icon="shield" tint="violet" title="Bảo mật và phạm vi">
        <div className="bk-form-grid">
          <Readonly label="Quyền quản trị" value="ADMIN chính · Xác thực MFA" />
          <Readonly label="Xác nhận thao tác" value="Mã Authenticator mới · CONFIRM" />
          <Readonly label="Phạm vi dữ liệu" value="Toàn hệ thống · tất cả chi nhánh" />
          <Readonly label="Thành phần" value="PostgreSQL, MongoDB, uploads local" />
        </div>
        <div className="bk-settings-details">
          <details className="bk-protection-notes" data-backup-detail="assurance"><summary>Phạm vi bảo vệ</summary><ul>{issues.map(text => <li key={text}>{text}</li>)}</ul></details>
        </div>
      </Card>
    </section>
  );
}

const Row = ({ label, children }) => <div><dt>{label}</dt><dd>{children}</dd></div>;
const DetailCard = ({ title, icon, tint, children }) => <section className="bk-detail-card "><header className="bk-settings-card__head"><span className={`bk-settings-badge bk-settings-badge--${tint}`} aria-hidden="true"><BkIcon name={icon} /></span><div><h3>{title}</h3></div></header>{children}</section>;

// Dedicated detail page for one archive (route ?page=backups&backup=<id>).
function Detail({ b, item, data, cap, locked, backups }) {
  const restoreDisabled = locked || !cap.canRestore || !item.canRestore, deleteDisabled = locked || (data.totalBackups ?? backups.length) <= 1;
  const included = ['PostgreSQL · schema public', 'MongoDB ứng dụng', 'MongoDB dữ liệu AI', ...(item.imageProvider === 'local' ? ['Ảnh uploads local'] : [])];
  const excluded = [...(item.imageProvider === 'local' ? [] : ['ảnh cloud']), 'source code, .env và khóa vận hành'];
  const triggerBadge = <Badge label={triggerLabel(item.trigger)} tone={item.trigger === 'AUTO' ? 'info' : 'neutral'} />;
  return (
    <div className="backup-console bk-detail-page" data-archive={item.id}>
      <div className="bk-detail-head"><button className="bk-back" {...b('close-details')}><BkIcon name="back" />Quay lại</button><div className="page-head bk-heading"><div><h1 tabIndex="-1">{`Bản sao lưu ${backupCode(item.id)}`}</h1><p className="bk-detail-sub">{`${dateTime(item.createdAt)} · ${triggerLabel(item.trigger)} · ${backupSize(item.bytes)}`}</p></div></div></div>
      <div className="bk-detail-grid">
        <DetailCard title="Thông tin chung" icon="file" tint="teal"><dl className="bk-detail-list">
          <Row label="Mã bản sao"><strong>{backupCode(item.id)}</strong><small title={item.id}>{item.id}</small></Row>
          <Row label="Thời gian tạo">{dateTime(item.createdAt)}</Row><Row label="Loại">{triggerBadge}</Row><Row label="Dung lượng">{backupSize(item.bytes)}</Row>
          <Row label="Trạng thái"><Badge label="Hoàn tất" tone="success" /></Row><Row label="Người tạo">{item.requestedByName || (item.requestedBy ? 'Tài khoản #' + item.requestedBy : 'Chưa ghi nhận')}</Row>
        </dl></DetailCard>
        <DetailCard title="Thành phần sao lưu" icon="backup" tint="blue"><p className="bk-detail-note">Phạm vi: Toàn hệ thống · tất cả chi nhánh.</p><ul className="bk-detail-checks">
          {included.map(text => <li key={text} className="is-included"><BkIcon name="check" /><span>{text}</span></li>)}
          {excluded.map(text => <li key={text} className="is-excluded"><span aria-hidden="true">–</span><span>{`Không gồm ${text}`}</span></li>)}
        </ul></DetailCard>
        <DetailCard title="Kiểm tra toàn vẹn" icon="shield" tint="violet"><dl className="bk-detail-list">
          <Row label="Tệp trong manifest">{Number.isFinite(item.artifactCount) ? `${item.artifactCount} tệp · mỗi tệp có SHA-256` : 'Có SHA-256 cho từng tệp'}</Row>
          <Row label="Đồng nhất giữa CSDL">{item.consistentAcrossDatabases ? 'Có snapshot đồng thời' : 'Không · SQL và MongoDB lấy tuần tự'}</Row>
          <Row label="Khả năng khôi phục">{item.canRestore ? 'Tương thích môi trường hiện tại' : item.restoreReason || 'Chưa xác định'}</Row>
          <Row label="Kiểm tra khôi phục">Chưa có kết quả kiểm tra khôi phục</Row>
        </dl></DetailCard>
      </div>
      <section className="bk-detail-actions" aria-label="Thao tác với bản sao"><div><h3>Thao tác</h3><p>Khôi phục ghi đè dữ liệu hiện tại của toàn hệ thống, tự tạo bản SAFETY và tạm dừng nghiệp vụ. Mỗi thao tác cần mã Authenticator mới.</p></div><div className="bk-detail-buttons">
        <button className="btn secondary bk-detail-btn" {...b('download', locked, { 'data-archive-id': item.id })}><BkIcon name="download" />Tải xuống</button>
        <button className="btn secondary bk-detail-btn bk-detail-btn--danger" {...b('delete', deleteDisabled, { 'data-archive-id': item.id })} title={deleteDisabled ? 'Giữ lại ít nhất một bản hoàn chỉnh' : 'Xóa bản sao'}><BkIcon name="trash" />Xóa</button>
        <button className="btn primary bk-detail-btn bk-detail-btn--restore" {...b('restore', restoreDisabled, { 'data-archive-id': item.id })} title={item.restoreReason || cap.restoreReason || 'Ghi đè dữ liệu hiện tại'}><BkIcon name="restore" />Khôi phục</button>
      </div></section>
    </div>
  );
}

const Warning = ({ b, item, locked }) => <><span>{item.text}</span>{item.action ? <button className="btn text" {...b(item.action, item.action === 'schedule' && locked)}>{item.label}</button> : null}</>;

export function BackupView({ data, view = {}, failed = false, frozen = false, onFilter = noop }) {
  const b = controls({ failed, frozen });
  const backups = data.backups || [], latest = backups[0], jobs = data.jobs || [], active = data.activeJob, cap = data.capability || {}, storage = data.storage, schedule = data.schedule || { frequency: 'OFF' };
  const tab = ['archives', 'activity', 'settings'].includes(view.tab) ? view.tab : 'archives', locked = !!active || !cap.canManageArchives;
  const lastJob = jobs.find(job => ['BACKUP', 'RESTORE'].includes(job.operation || 'BACKUP'));
  const error = !!data.maintenance || !!active?.stalled || ['FAILED', 'INTERRUPTED'].includes(lastJob?.state);
  const age = latest ? Math.max(0, Math.floor((Date.parse(data.checkedAt) - Date.parse(latest.createdAt)) / 3600000)) : null;
  const relative = latest ? backupAgeLabel(latest.createdAt, data.checkedAt) : '';
  const percent = Number.isFinite(storage?.usagePercent) ? Math.max(0, Math.min(100, storage.usagePercent)) : null;
  const lowDisk = Number.isFinite(storage?.freeBytes) && storage.freeBytes >= 0 && storage.freeBytes < 512 * 1024 ** 2;
  const diskTone = lowDisk ? 'danger' : 'normal';
  const frequency = { OFF: 'Chưa bật', HOURLY: 'Hằng giờ', DAILY: 'Hằng ngày', WEEKLY: 'Hằng tuần' }[schedule.frequency] || 'Chưa bật';
  const progress = Math.max(0, Math.min(100, Number(active?.progress) || 0)), archiveView = backupArchiveView(backups, view), selected = view.detailId ? backups.find(item => item.id === view.detailId) : null;
  const sum = backups.reduce((total, item) => total + (Number(item.bytes) || 0), 0), connected = (data.destinations || [{ id: 'local', name: 'Máy chủ', connected: data.availability === 'AVAILABLE' }]).filter(item => item.connected);
  if (selected) return <Detail b={b} item={selected} data={data} cap={cap} locked={locked} backups={backups} />;
  const warnings = [];
  if (data.maintenance || active?.stalled) warnings.push({ text: 'Cần vận hành đối soát dữ liệu trước khi mở lại nghiệp vụ.', action: 'tab-activity', label: 'Xem hoạt động' });
  else if (error) warnings.push({ text: 'Tác vụ sao lưu hoặc khôi phục gần nhất thất bại/gián đoạn.', action: 'tab-activity', label: 'Kiểm tra lỗi' });
  if (!latest) warnings.push({ text: 'Chưa ghi nhận bản sao hoàn tất trong kho đang theo dõi.' });
  else if (age > 24) warnings.push({ text: 'Bản sao gần nhất đã hơn 24 giờ. Cân nhắc tạo bản mới theo nhu cầu vận hành.' });
  if (schedule.lastError) warnings.push({ text: schedule.lastError, action: 'tab-settings', label: 'Kiểm tra lịch' });
  if (lowDisk) warnings.push({ text: 'Dung lượng trống dưới ngưỡng tối thiểu 512 MiB. Cần giải phóng dung lượng trước khi sao lưu.', action: 'tab-settings', label: 'Xem dung lượng' });
  const issues = [...(!connected.some(item => item.id !== 'local') ? ['Chưa ghi nhận bản sao ngoài máy chủ; mất volume có thể làm mất cả các bản local.'] : []), ...(!data.restoreVerified ? ['Chưa có kết quả kiểm chứng khôi phục cho các bản trong kho này.'] : []), 'Danh sách dựa trên manifest; chưa đối chiếu lại toàn bộ checksum khi tải trang.'];
  const pageView = { ...archiveView };
  const archives = (
    <section className="bk-archives" aria-label="Danh sách bản sao lưu">
      <div className="bk-list-toolbar">
        <label className="bk-list-search ui-search"><span className="bk-sr-only">Tìm bản sao lưu</span><span className="ui-search__icon" aria-hidden="true">⌕</span><input type="search" data-backup-filter="query" value={view.query || ''} onChange={event => onFilter('query', event.target.value)} placeholder="Tìm mã bản sao, người tạo…" /></label>
        <label className="bk-list-type"><span className="bk-sr-only">Loại sao lưu</span><select data-backup-filter="type" value={view.type || ''} onChange={event => onFilter('type', event.target.value)}>{[['', 'Tất cả loại sao lưu'], ['MANUAL', 'Thủ công'], ['AUTO', 'Tự động'], ['SAFETY', 'Trước khôi phục']].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <div className="bk-date-filters"><div className="bk-filters" role="search" aria-label="Lọc theo thời gian"><label><span className="bk-sr-only">Từ ngày</span><input type="date" data-backup-filter="from" value={view.from || ''} onChange={event => onFilter('from', event.target.value)} title="Từ ngày" /></label><span className="bk-date-sep" aria-hidden="true">–</span><label><span className="bk-sr-only">Đến ngày</span><input type="date" data-backup-filter="to" value={view.to || ''} onChange={event => onFilter('to', event.target.value)} title="Đến ngày" /></label><button className="btn text bk-clear-filters" {...b('clear-filters')}>Xóa bộ lọc</button></div></div>
        <button className="btn secondary bk-refresh" {...b('refresh')}>Làm mới</button>
      </div>
      {data.truncated ? <p className="bk-footnote">Bộ lọc chỉ áp dụng cho các bản đã tải; kho còn bản chưa được liệt kê.</p> : null}
      <TableFrame className="bk-table-frame" footer={<Pagination b={b} result={pageView} prefix="" label="Phân trang bản sao lưu" filter="pageSize" onFilter={onFilter} attr={{ 'data-page': archiveView.page }} previous="previous-page" next="next-page" gotoKind="goto-page" pageLabel="Trang " first />}>
        {archiveView.items.length ? <div className="table-scroll ui-table-scroll"><Table headers={['Mã bản sao', 'Thời gian', 'Loại', 'Dung lượng', 'Trạng thái', 'Thao tác']} className="bk-archive-table">{archiveView.items.map(item => (
          <tr key={item.id}>
            <td data-label="Mã bản sao"><button className="bk-record-link" {...b('details', false, { 'data-archive-id': item.id })} title={item.id}>{backupCode(item.id)}</button></td>
            <td data-label="Thời gian"><strong title={item.requestedByName || ''}>{dateTime(item.createdAt)}</strong></td>
            <td data-label="Loại"><Badge label={triggerLabel(item.trigger)} tone={item.trigger === 'AUTO' ? 'info' : 'neutral'} /></td>
            <td data-label="Dung lượng">{backupSize(item.bytes)}</td>
            <td data-label="Trạng thái"><Badge label="Hoàn tất" tone="success" /></td>
            <td data-label="Thao tác"><details className="bk-row-menu" data-backup-detail={`archive-${item.id}`}><summary aria-label={`Thao tác bản sao ${dateTime(item.createdAt)}`} title="Thao tác"><span aria-hidden="true">⋮</span></summary><div className="bk-menu-items" data-row-menu-panel="" role="menu">
              <button className="bk-action bk-action--neutral" {...b('details', false, { 'data-archive-id': item.id })}><BkIcon name="eye" /><span>Xem chi tiết</span></button>
              <Action b={b} label="Tải về" kind="download" id={item.id} disabled={locked} />
              <div className="bk-menu-danger">
                <Action b={b} label="Khôi phục" kind="restore" id={item.id} disabled={locked || !cap.canRestore || !item.canRestore} reason={item.restoreReason || cap.restoreReason || 'Ghi đè dữ liệu toàn hệ thống'} />
                <Action b={b} label="Xóa" kind="delete" id={item.id} disabled={locked || (data.totalBackups ?? backups.length) <= 1} reason="Giữ lại ít nhất một bản hoàn chỉnh" />
              </div>
            </div></details></td>
          </tr>
        ))}</Table></div> : <div className="bk-empty"><h3>{backups.length ? 'Không có bản sao phù hợp' : 'Chưa có bản sao lưu'}</h3><p>{backups.length ? 'Thử đổi ngày, loại hoặc từ khóa tìm kiếm.' : 'Tạo bản đầu tiên bằng nút Sao lưu ngay.'}</p></div>}
      </TableFrame>
      {data.invalidCount ? <p className="bk-footnote">{`${data.invalidCount} thư mục chưa hoàn tất hoặc thiếu manifest hợp lệ.`}</p> : null}
    </section>
  );
  return (
    <div className="backup-console">
      <div className="page-head bk-heading"><div><h1>Sao lưu dữ liệu</h1></div><div className="bk-heading-actions"><button className="btn secondary bk-secondary" {...b('open-settings')}><BkIcon name="schedule" />Cấu hình</button><button className="btn primary bk-primary" {...b('create', !cap.canCreate)}><BkIcon name="backup" />Sao lưu ngay</button></div></div>
      <Overview b={b} data={data} backups={backups} latest={latest} relative={relative} percent={percent} diskTone={diskTone} frequency={frequency} schedule={schedule} sum={sum} />
      {warnings.length ? <section className="bk-attention ui-alert ui-alert--warning" aria-label="Lưu ý vận hành"><strong className="ui-alert__title">{`Cần chú ý · ${warnings.length} lưu ý vận hành`}</strong><ul className="ui-alert__message">
        {warnings.length <= 2 ? warnings.map((item, index) => <li key={index}><Warning b={b} item={item} locked={locked} /></li>)
          : <><li><Warning b={b} item={warnings[0]} locked={locked} /></li><li><details data-backup-detail="more-warnings"><summary>{`${warnings.length - 1} lưu ý vận hành khác`}</summary><ul>{warnings.slice(1).map((item, index) => <li key={index}><Warning b={b} item={item} locked={locked} /></li>)}</ul></details></li></>}
      </ul></section> : null}
      {!cap.canCreate ? <Alert tone="info" title="Chưa thể tạo bản sao lưu" className="bk-capability" as="div">{cap.reason || 'Chức năng tạo backup chưa được bật trên máy chủ.'}</Alert> : null}
      {active ? <section className="bk-running" aria-live="polite"><div className="bk-running-head"><div><Badge label={backupStates[active.state] || 'Đang xử lý'} tone={active.stalled ? 'danger' : 'info'} /><strong>{`${operations[active.operation || 'BACKUP']} · ${phases[active.phase] || 'Chuẩn bị'}`}</strong></div><b>{`${progress}%`}</b></div><progress className="bk-meter" max="100" value={progress} aria-label="Tiến độ tác vụ">{`${progress}%`}</progress>{active.message ? <p className="bk-error">{active.message}</p> : null}</section> : null}
      <nav className="bk-tabs" aria-label="Mục quản trị sao lưu">{[['archives', 'Bản sao lưu'], ['activity', 'Nhật ký hoạt động'], ['settings', 'Cấu hình']].map(([id, label]) => <button key={id} {...b(`tab-${id}`)} aria-current={tab === id ? 'page' : undefined}>{label}</button>)}</nav>
      {tab === 'archives' ? archives : tab === 'activity' ? <Activity b={b} jobs={jobs} view={view} onFilter={onFilter} /> : <Settings b={b} data={data} locked={locked} frequency={frequency} schedule={schedule} connected={connected} storage={storage} issues={issues} view={view} onFilter={onFilter} />}
    </div>
  );
}
