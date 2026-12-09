const ACTIONS = [
  ['ASSISTANCE', 'Gọi nhân viên', 'M12 3a6 6 0 0 0-6 6v4l-2 3h16l-2-3V9a6 6 0 0 0-6-6M10 20h4'],
  ['BILL', 'Thanh toán', 'M5 3h14v18l-3-2-4 2-4-2-3 2V3M8 7h8M8 11h8M8 15h4'],
];

/** "Call staff" and "Bill" buttons. A sent request disables only its own button. */
export function ServiceActions({ sessionOpen, requests = [], busyKind = null, onSend = () => {} }) {
  if (!sessionOpen) return null;
  return (
    <div className="service-actions" aria-label="Hỗ trợ tại bàn">
      {ACTIONS.map(([kind, label, path]) => {
        const pending = requests.some(request => request.kind === kind), sending = busyKind === kind;
        return [
          <button key={kind} type="button" data-service={kind} aria-describedby={`service-state-${kind}`} disabled={pending || Boolean(busyKind)} aria-busy={sending ? 'true' : undefined} onClick={() => onSend(kind)}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d={path} strokeLinecap="round" strokeLinejoin="round" /></svg>
            <span>{label}</span>
            <span className="guest-service-state" aria-hidden="true">{sending ? <span className="guest-action-spinner" aria-hidden="true" /> : pending ? <span className="guest-service-check" aria-hidden="true">✓</span> : null}</span>
          </button>,
          <span key={kind + '-state'} id={`service-state-${kind}`} className="guest-sr-only">{sending ? 'Đang gửi yêu cầu' : pending ? 'Đã gửi yêu cầu, đang chờ nhân viên' : 'Gửi yêu cầu hỗ trợ tại bàn'}</span>,
        ];
      })}
    </div>
  );
}
