// Sao lưu dữ liệu (?page=backups, archive detail ?backup=<id>) and the restore monitor.
// The inventory is polled; a running restore is followed with its monitor token, even across a reload.
// Clicks go through one delegated handler that reads data-backup, as before; the markup is BackupView.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { dateTime } from '@dusko/core/api.js';
import { sharedToast } from '@dusko/ui/components/toast.js';
import '@dusko/ui/components/confirm-dialog.js';
import { ConfirmBody } from '@dusko/ui/react/ConfirmDialog.jsx';
import { ModalDialog, openDialog } from '@dusko/ui/react/dialog.jsx';
import { bindRowMenus } from '@dusko/ui/components/row-menu.js';
import { backupArchiveView, backupCode, backupSize, backupStates, backupTriggerLabel } from '../backup-console.js';
import { backupAuditCsv, backupAuditView, scheduleDraft } from '../backup-management.js';
import { clearBackupMonitor, readBackupMonitor, saveBackupMonitor } from '../backup-monitor.js';
import { BackupView } from './backup-view.jsx';

const INITIAL_VIEW = { query: '', type: '', from: '', to: '', page: 1, pageSize: 10, tab: 'archives', detailId: null, auditQuery: '', auditOperation: '', auditState: '', auditPage: 1, auditPageSize: 10, auditDetailId: null, scheduleFrequency: null, scheduleWeekday: null, scheduleHour: null, scheduleMinute: null, scheduleEnabled: null };
const NO_DRAFT = { scheduleFrequency: null, scheduleWeekday: null, scheduleHour: null, scheduleMinute: null };
const RESTORE_PHASES = { VALIDATING: 'Kiểm tra bản sao', SAFETY_BACKUP: 'Tạo bản sao an toàn', RESTORE_SQL: 'Khôi phục PostgreSQL', RESTORE_MONGO_APP: 'Khôi phục MongoDB ứng dụng', RESTORE_MONGO_AI: 'Khôi phục MongoDB AI', RESTORE_UPLOADS: 'Khôi phục ảnh local', VERIFY_RESTORE: 'Kiểm tra và thu hồi phiên đăng nhập', COMPLETED: 'Hoàn tất' };
const ENDED = ['COMPLETED', 'FAILED', 'INTERRUPTED'];

const FREQUENCIES = [['OFF', 'Tắt tự động'], ['HOURLY', 'Hằng giờ'], ['DAILY', 'Hằng ngày'], ['WEEKLY', 'Hằng tuần']];
const WEEKDAYS = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];

/** Confirmation of a backup operation with an Authenticator code (and CONFIRM for destructive ones). */
function BackupOperation({ dispose, live: l, kind, selected, tone, destructive, text, perform, done, failed, closed }) {
  const ref = useRef(null), formRef = useRef(null);
  const [frequency, setFrequency] = useState(selected.frequency);
  const [code, setCode] = useState(''), [confirmation, setConfirmation] = useState('');
  const [working, setWorking] = useState(false), [valid, setValid] = useState(false), [error, setError] = useState(null);
  const codeRef = useRef(null), refocus = useRef(false);
  const check = () => setValid(!!formRef.current?.checkValidity());
  useLayoutEffect(() => { l.dialog = ref.current; check(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { if (!working && refocus.current) { refocus.current = false; check(); codeRef.current?.focus(); } }, [working]); // eslint-disable-line react-hooks/exhaustive-deps
  const ready = !working && /^\d{6}$/.test(code) && (!destructive || confirmation === 'CONFIRM') && valid;
  const close = () => { if (!l.working) ref.current?.close(); };
  async function submit(event) {
    event.preventDefault();
    const form = formRef.current;
    if (l.working || !form.reportValidity() || (destructive && confirmation !== 'CONFIRM')) return;
    const body = { code: code.trim(), ...(destructive ? { confirmation } : {}) };
    if (kind === 'schedule') body.schedule = { frequency: form.elements.frequency.value, hour: Number(form.elements.hour.value), minute: Number(form.elements.minute.value), weekday: Number(form.elements.weekday.value) };
    if (kind === 'restore') body.credentialsConfirmed = form.elements.credentialsConfirmed.checked;
    l.working = true; setWorking(true); setError(null);
    try {
      if (!await perform(body)) return;
      setCode('');
      l.working = false; ref.current?.close();
      done();
    } catch (err) {
      if (l.disposed) return;
      failed(err); setError({ title: 'Không thể hoàn tất thao tác', message: err.message }); setCode('');
    } finally {
      l.working = false;
      if (ref.current?.open) { refocus.current = true; setWorking(false); }
    }
  }
  const settings = kind === 'schedule' ? <>
    <div className="bk-modal-fields">
      <label className="field"><span>Tần suất</span><select name="frequency" defaultValue={selected.frequency} onChange={event => setFrequency(event.target.value)}>{FREQUENCIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label className="field" data-day-field="" hidden={frequency !== 'WEEKLY'}><span>Ngày trong tuần</span><select name="weekday" defaultValue={String(selected.weekday)}>{WEEKDAYS.map((label, i) => <option key={i} value={i}>{label}</option>)}</select></label>
      <label className="field" data-hour-field="" hidden={frequency === 'HOURLY' || frequency === 'OFF'}><span>Giờ (UTC+7)</span><input name="hour" type="number" min="0" max="23" defaultValue={Number(selected.hour ?? 2)} required /></label>
      <label className="field" data-minute-field="" hidden={frequency === 'OFF'}><span>Phút</span><input name="minute" type="number" min="0" max="59" defaultValue={Number(selected.minute ?? 0)} required /></label>
    </div>
    <p className="form-help">Theo giờ Việt Nam (UTC+7). Khi máy chủ ngừng hoạt động, lịch quá hạn được chạy một lần khi dịch vụ trở lại.</p>
  </> : null;
  return (
    <ModalDialog dialogRef={ref} className={`app-confirm app-confirm--${tone} backup-confirm`} aria-labelledby="backup-confirm-title" focus={destructive ? '[name=confirmation]' : '[name=code]'}
      onCancel={event => { if (l.working) event.preventDefault(); }} onClick={event => { if (event.target === ref.current) close(); }}
      onClose={() => { dispose(); if (l.dialog === ref.current) closed(); }}>
      <ConfirmBody tone={tone} title={text.title} message={text.message} info={text.info} details={text.details} confirmLabel={working ? (kind === 'download' ? 'Đang tải ZIP…' : 'Đang gửi…') : text.label}
        errorClass="backup-create-error" id="backup-confirm" error={error} formRef={formRef} onSubmit={submit} onInput={check} onChange={check}
        accept={{ disabled: !ready }} cancel={{ onClick: close }}>
        {settings}
        {kind === 'restore' ? <label className="field bk-ack"><span><input name="credentialsConfirmed" type="checkbox" required />{' Tôi có tài khoản ADMIN và Authenticator còn hiệu lực trong bản sao này.'}</span></label> : null}
        {destructive ? <label className="field"><span>Nhập CONFIRM để xác nhận</span><input name="confirmation" autoComplete="off" pattern="CONFIRM" required placeholder="CONFIRM" value={confirmation} onChange={event => setConfirmation(event.target.value)} /></label> : null}
        <label className="field"><span>Mã Authenticator mới</span><input name="code" ref={codeRef} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required placeholder="6 chữ số" value={code} disabled={working} onChange={event => setCode(event.target.value)} /></label>
        <p className="form-help">Không dùng lại mã vừa đăng nhập hoặc xác nhận thao tác trước.</p>
      </ConfirmBody>
    </ModalDialog>
  );
}

function RestoreMonitor({ job }) {
  const percent = Math.min(100, Math.max(0, Number(job.progress) || 0)), complete = job.state === 'COMPLETED', ended = ENDED.includes(job.state);
  return (
    <div className="backup-console"><div className="page-head"><div><span className="eyebrow">KHÔI PHỤC DỮ LIỆU</span><h1>{complete ? 'Đã khôi phục dữ liệu' : ended ? 'Khôi phục cần kiểm tra' : 'Đang khôi phục dữ liệu'}</h1></div></div>
      <section className="bk-card bk-running" aria-live="polite">
        <div className="bk-running-head"><strong>{backupStates[job.state] || 'Đang xử lý'}</strong><b>{`${percent}%`}</b></div>
        <progress className="bk-meter" value={percent} max="100" aria-label="Tiến độ khôi phục">{`${percent}%`}</progress>
        <p>{RESTORE_PHASES[job.phase] || 'Chuẩn bị'}</p><small>Tiến độ theo công đoạn · tác vụ chạy nền</small>
        {job.message ? <p className={complete ? '' : 'bk-error'}>{job.message}</p> : null}
        {complete ? <button className="btn primary" data-backup="relogin">Đăng nhập lại</button>
          : ended && !job.maintenance ? <button className="btn secondary" data-backup="return">Quay lại kho sao lưu</button>
            : ended ? <p className="bk-error">Hệ thống giữ chế độ bảo trì. Cần vận hành đối soát dữ liệu trước khi mở lại.</p> : null}
      </section>
    </div>
  );
}

const MonitorExpired = () => (
  <div className="backup-console"><section className="bk-card bk-restore-result"><h2>Phiên theo dõi đã hết hạn</h2><p>Đăng nhập lại để kiểm tra kết quả. Nếu hệ thống còn bảo trì, cần vận hành đối soát dữ liệu.</p><button className="btn primary" data-backup="relogin">Đăng nhập lại</button></section></div>
);

const LoadError = () => (
  <div className="error-panel ui-alert ui-alert--danger" role="alert"><strong className="ui-alert__title">Không tải được trạng thái sao lưu</strong><p className="ui-alert__message">Kiểm tra kết nối rồi thử lại.</p><div><button className="btn secondary" data-backup="refresh">Thử lại</button></div></div>
);

const saveFile = (blob, name) => { const url = URL.createObjectURL(blob), link = document.createElement('a'); link.href = url; link.download = name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 30000); };

export function BackupConsole({ request, canCreate = true, pollMs = 4000, onAuthError = () => {}, initialData = null, initialFresh = false, detailId = null, onData = () => {}, onDetail = () => {}, register = () => {} }) {
  const [data, setDataState] = useState(initialData);
  const [view, setViewState] = useState(() => ({ ...INITIAL_VIEW, detailId: detailId || null }));
  const [screen, setScreen] = useState(null); // { job } while following a restore, 'expired', or 'error' before any inventory
  const [failed, setFailed] = useState(false), [frozen, setFrozen] = useState(false);
  const root = useRef(null), focusNext = useRef(null), lastDetail = useRef(undefined);
  const live = useRef({ disposed: false, loading: false, working: false, dialog: null, timer: 0, failed: false, data: initialData, view: null, monitor: readBackupMonitor() });
  const props = useRef(null); props.current = { request, canCreate, pollMs, onAuthError, onData, onDetail };
  live.current.view = view;
  const setData = next => { live.current.data = next; setDataState(next); };
  const setView = patch => { setFrozen(false); setViewState(current => { const next = typeof patch === 'function' ? patch(current) : { ...current, ...patch }; live.current.view = next; return next; }); };
  const toast = useRef(null); toast.current ||= sharedToast();

  const schedule = () => { const l = live.current; clearTimeout(l.timer); if (!l.disposed) l.timer = setTimeout(() => void refresh(), props.current.pollMs); };
  async function refresh() {
    const l = live.current, { request: api, canCreate: allowed } = props.current;
    if (l.disposed || l.loading || l.working || l.dialog?.open) { schedule(); return; }
    l.loading = true; let ended = false;
    try {
      if (l.monitor) {
        const job = await api(`/api/admin/backups/restore-status/${encodeURIComponent(l.monitor.id)}`, { headers: { 'X-Backup-Monitor': l.monitor.token }, cache: 'no-store' });
        if (l.disposed) return;
        setScreen({ job }); ended = ENDED.includes(job.state);
      } else {
        const fresh = await api('/api/admin/backups', { cache: 'no-store' });
        if (l.disposed) return;
        const next = allowed ? fresh : { ...fresh, capability: { ...fresh.capability, canCreate: false, canRestore: false, canManageArchives: false, reason: 'Cần đăng nhập bằng tài khoản ADMIN có Authenticator.' } };
        props.current.onData(fresh); setData(next); setScreen(null);
      }
      l.failed = false; setFailed(false); setFrozen(false);
    } catch (error) {
      if (l.disposed) return;
      if (l.monitor && [401, 403, 404].includes(error.status)) { ended = true; setScreen('expired'); return; }
      if ([401, 403].includes(error.status) && !l.monitor) { props.current.onAuthError(); return; }
      if (!l.data && !l.monitor) setScreen('error');
      setFrozen(true); setFailed(true);
      if (!l.failed) toast.current.error('Chưa cập nhật được trạng thái', error.message);
      l.failed = true;
    } finally { l.loading = false; if (!ended) schedule(); }
  }

  function openOperation(kind, id) {
    const l = live.current, { request: api } = props.current;
    if (l.disposed || l.working || l.dialog?.open || l.monitor) return;
    const current = l.data, archive = current?.backups?.find(item => item.id === id), destructive = ['restore', 'delete'].includes(kind);
    if (['restore', 'delete', 'download'].includes(kind) && !archive) return;
    const selected = kind === 'schedule' ? scheduleDraft(current?.schedule || {}, l.view) : { frequency: 'OFF', hour: 2, minute: 0, weekday: 1 };
    const off = kind === 'schedule' && selected.frequency === 'OFF';
    const titles = { create: 'Tạo bản sao lưu?', restore: 'Khôi phục bản sao lưu?', delete: 'Xóa bản sao lưu?', download: 'Tải bản sao lưu về máy?', schedule: off ? 'Tắt sao lưu tự động?' : 'Lưu cấu hình sao lưu?' };
    const labels = { create: 'Xác nhận sao lưu', restore: 'Xác nhận khôi phục', delete: 'Xóa bản sao lưu', download: 'Tải file ZIP', schedule: 'Lưu lịch trình' };
    const messages = { create: 'Hệ thống tạo một bản sao mới trong kho riêng của máy chủ.', restore: 'Dữ liệu hiện tại của toàn hệ thống sẽ được thay bằng dữ liệu trong bản sao này.', delete: 'Bản sao lưu này sẽ bị xóa vĩnh viễn khỏi máy chủ và không thể hoàn tác.', download: 'File ZIP chứa dữ liệu của nhà hàng. Chỉ lưu ở nơi bạn kiểm soát.', schedule: off ? 'Máy chủ sẽ ngừng tự tạo bản sao cho đến khi bạn bật lại lịch.' : 'Lịch tự động mới được áp dụng ngay sau khi lưu.' };
    const infos = {
      create: { title: 'Bản sao gồm', items: ['PostgreSQL, MongoDB ứng dụng và dữ liệu AI.', 'Ảnh local nếu có; không gồm ảnh cloud hoặc source code.', 'SQL và MongoDB được lấy tuần tự.'] },
      restore: { title: 'Sau khi khôi phục', items: ['Dữ liệu hiện tại của tất cả chi nhánh bị thay thế.', 'Hệ thống tạo bản SAFETY trước và tạm dừng nghiệp vụ.', 'Tài khoản và Authenticator trở về thời điểm của bản sao; cần đăng nhập lại.', 'Ảnh cloud không được khôi phục.'] },
      delete: { title: 'Lưu ý', items: ['Không thể hoàn tác sau khi xóa.', 'Kho vẫn phải giữ ít nhất một bản hoàn chỉnh khác.'] },
      schedule: off ? { title: 'Khi tắt lịch', items: ['Chỉ còn sao lưu thủ công bằng nút Sao lưu ngay.', 'Các bản đã có vẫn được giữ nguyên.'] } : null,
    };
    const tone = destructive ? 'danger' : off ? 'warning' : 'primary';
    const details = archive ? [['Mã bản sao', backupCode(archive.id)], ['Thời gian', dateTime(archive.createdAt)], ['Dung lượng', backupSize(archive.bytes)], ['Loại', backupTriggerLabel(archive.trigger)]] : [];
    clearTimeout(l.timer);
    // The request and what follows it; the dialog handles its own busy and error states.
    async function perform(body) {
      const path = kind === 'create' ? '/api/admin/backups' : kind === 'schedule' ? '/api/admin/backups/schedule' : `/api/admin/backups/${encodeURIComponent(id)}${kind === 'delete' ? '' : '/' + kind}`;
      const result = await api(path, { method: kind === 'delete' ? 'DELETE' : 'POST', body, ...(kind === 'download' ? { responseType: 'blob' } : {}) });
      if (l.disposed) return false;
      if (kind === 'restore') { l.monitor = { id: result.id, token: result.monitorToken }; saveBackupMonitor(l.monitor); }
      // Show the accepted job immediately, even before the next inventory response.
      if (kind === 'create') setData({ ...l.data, activeJob: result, capability: { ...l.data.capability, canCreate: false, canRestore: false, canManageArchives: false, reason: 'Tác vụ sao lưu đang chạy. Các thao tác khác sẽ mở lại khi hoàn tất.' } });
      if (kind === 'download') saveFile(result, `${id}.zip`);
      if (kind === 'schedule') setView(NO_DRAFT);
      return true;
    }
    function done() {
      if (['create', 'restore'].includes(kind)) toast.current.info('Đã tiếp nhận yêu cầu', kind === 'restore' ? 'Tác vụ khôi phục đang chạy nền.' : 'Tác vụ sao lưu đang chạy nền.');
      else toast.current.success(kind === 'delete' ? 'Đã xóa bản sao lưu' : kind === 'schedule' ? 'Đã lưu cấu hình sao lưu' : 'Đã tải bản sao lưu', kind === 'delete' ? 'Bản sao lưu đã được gỡ khỏi máy chủ.' : kind === 'schedule' ? 'Lịch tự động mới đã được áp dụng.' : 'Tệp sao lưu đã được tải về máy.');
      void refresh();
    }
    const failed = error => toast.current.error(kind === 'schedule' ? 'Không lưu được cấu hình' : 'Không thể hoàn tất thao tác', error.message);
    const closed = () => { l.dialog = null; if (!l.disposed) root.current?.querySelector('[data-backup=create]')?.focus(); schedule(); };
    openDialog(dispose => <BackupOperation dispose={dispose} live={l} kind={kind} selected={selected} tone={tone} destructive={destructive}
      text={{ title: titles[kind], message: messages[kind], info: infos[kind] || null, details, label: labels[kind] }} perform={perform} done={done} failed={failed} closed={closed} />);
  }

  const showDetail = id => { focusNext.current = id ? '.bk-detail-page h1' : '.bk-tabs [aria-current]'; setView({ detailId: id || null }); };

  function onClick(event) {
    const el = root.current; if (!el) return;
    el.querySelectorAll('.bk-row-menu[open]').forEach(menu => { if (!menu.contains(event.target)) menu.open = false; });
    const button = event.target.closest('[data-backup]'); if (!button || button.disabled) return;
    const kind = button.dataset.backup, l = live.current, v = l.view;
    button.closest('.bk-row-menu')?.removeAttribute('open');
    const go = (patch, focus = null) => { focusNext.current = focus; setView(patch); };
    if (kind === 'refresh') void refresh();
    else if (['tab-archives', 'tab-activity', 'tab-settings'].includes(kind)) go({ tab: kind.slice(4) });
    else if (kind === 'open-settings') go({ tab: 'settings' }, '[data-backup="tab-settings"]');
    else if (kind === 'audit-details') go({ auditDetailId: button.dataset.jobId }, 'audit-detail');
    else if (kind === 'close-audit-detail') go({ auditDetailId: null });
    else if (kind === 'clear-audit') go({ auditQuery: '', auditOperation: '', auditState: '', auditPage: 1 });
    else if (kind === 'schedule-reset') go(NO_DRAFT);
    else if (kind === 'audit-goto') { const page = Number(button.dataset.page); if (Number.isInteger(page) && page >= 1) go({ auditPage: page }, '.bk-page-number[aria-current]'); }
    else if (kind === 'audit-previous' || kind === 'audit-next') go({ auditPage: backupAuditView(l.data?.jobs || [], v).page + (kind === 'audit-next' ? 1 : -1) }, `[data-backup="${kind}"]`);
    else if (kind === 'export-audit') saveFile(new Blob([backupAuditCsv(l.data.jobs || [], v)], { type: 'text/csv;charset=utf-8' }), `backup-activity-${new Date().toISOString().slice(0, 10)}.csv`);
    else if (kind === 'details') { props.current.onDetail(button.dataset.archiveId); go({ detailId: button.dataset.archiveId }, '.bk-detail-page h1'); }
    else if (kind === 'close-details') { props.current.onDetail(null); go({ detailId: null }, '.bk-tabs [aria-current]'); }
    else if (kind === 'clear-filters') go({ query: '', type: '', from: '', to: '', page: 1 });
    else if (kind === 'previous-page' || kind === 'next-page') go({ page: backupArchiveView(l.data?.backups || [], v).page + (kind === 'next-page' ? 1 : -1) }, `[data-backup="${kind}"]`);
    else if (kind === 'goto-page') { const page = Number(button.dataset.page); if (Number.isInteger(page) && page >= 1) go({ page }, '.bk-page-number[aria-current]'); }
    else if (kind === 'relogin') { clearBackupMonitor(); props.current.onAuthError(); }
    else if (kind === 'return') { clearBackupMonitor(); l.monitor = null; setScreen(null); void refresh(); }
    else if (['create', 'restore', 'delete', 'download', 'schedule'].includes(kind)) openOperation(kind, button.dataset.archiveId);
  }

  // Search reacts as the user types; selects, dates and the schedule draft as they change.
  function onFilter(field, value) {
    const l = live.current; if (!l.data) return;
    if (field === 'scheduleEnabled') {
      const current = scheduleDraft(l.data.schedule || {}, l.view).frequency;
      setView({ scheduleFrequency: value ? (current === 'OFF' ? (l.data.schedule?.frequency && l.data.schedule.frequency !== 'OFF' ? l.data.schedule.frequency : 'DAILY') : current) : 'OFF' });
    } else if (field.startsWith('schedule')) setView({ [field]: value });
    else setView({ [field]: value, ...(field.startsWith('audit') ? { auditPage: 1 } : { page: 1 }) });
  }

  // A detail route for an archive that no longer exists falls back to the list.
  useEffect(() => {
    if (view.detailId && data && !data.backups?.some(item => item.id === view.detailId) && !data.truncated) { setView({ detailId: null }); props.current.onDetail(null); }
  }, [data, view.detailId]);

  useLayoutEffect(() => {
    const el = root.current; if (!el) return;
    const target = focusNext.current; focusNext.current = null;
    if (target === 'audit-detail') { el.querySelector('.bk-audit-detail h3')?.focus({ preventScroll: true }); el.querySelector('.bk-audit-detail')?.scrollIntoView?.({ block: 'nearest' }); }
    else if (target) el.querySelector(target)?.focus({ preventScroll: true });
    const shown = el.querySelector('.bk-detail-page')?.dataset.archive;
    if (shown && shown !== lastDetail.current && !el.contains(document.activeElement)) el.querySelector('.bk-detail-page h1')?.focus({ preventScroll: true });
    lastDetail.current = shown;
  });

  useEffect(() => {
    const el = root.current, l = live.current; l.disposed = false;
    const toggle = event => { if (event.target.matches('.bk-row-menu') && event.target.open) el.querySelectorAll('.bk-row-menu[open]').forEach(menu => { if (menu !== event.target) menu.open = false; }); };
    const keydown = event => { if (event.key === 'Escape') el.querySelectorAll('.bk-row-menu[open]').forEach(menu => { menu.open = false; menu.querySelector('summary')?.focus(); }); };
    const menus = bindRowMenus(el, { menuSelector: '.bk-row-menu' });
    el.addEventListener('toggle', toggle, true); el.addEventListener('keydown', keydown);
    // Data fetched a moment ago (sidebar prefetch) is not fetched again; polling continues.
    if (initialData && initialFresh) schedule(); else void refresh();
    register({ showDetail });
    return () => {
      l.disposed = true; menus.destroy(); clearTimeout(l.timer);
      el.removeEventListener('toggle', toggle, true); el.removeEventListener('keydown', keydown);
      if (l.dialog?.open) l.dialog.close(); l.dialog = null;
      register(null);
    };
  }, []);

  const body = screen === 'expired' ? <MonitorExpired />
    : screen?.job ? <RestoreMonitor job={screen.job} />
      : data ? <BackupView data={data} view={view} failed={failed} frozen={frozen} onFilter={onFilter} />
        : screen === 'error' ? <LoadError /> : null;
  return <div className="backup-root" ref={root} onClick={onClick} style={{ display: 'contents' }}>{body}</div>;
}

export function BackupsPage({ engine }) {
  const setup = engine.backupSetup();
  return <BackupConsole {...setup} request={engine.api} register={engine.setBackupWorkspace} />;
}
