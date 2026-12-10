// QR code of a table, shown in a modal (React; same markup and qr-preview.css as before).
import './qr-preview.css';
import { useEffect, useRef, useState } from 'react';
import { ModalDialog, openDialog } from '@dusko/ui/react/dialog.jsx';

function QrPreview({ dispose, svg, tableName, branchName, menu }) {
  const ref = useRef(null);
  const [imageUrl] = useState(() => URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })));
  useEffect(() => () => URL.revokeObjectURL(imageUrl), [imageUrl]);
  const close = () => ref.current?.close();
  // Only a click on the dimmed area outside the card closes it.
  const onClick = event => {
    if (event.target !== ref.current) return;
    const box = ref.current.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) close();
  };
  return (
    <ModalDialog dialogRef={ref} className="qr-preview" aria-labelledby="qr-preview-title" onClose={dispose} onClick={onClick}>
      <button type="button" className="qr-preview-close" aria-label="Đóng" onClick={close}>×</button>
      <h2 id="qr-preview-title">{`QR · ${tableName}`}</h2>
      <p className="qr-preview-branch">{branchName}</p>
      <img className="qr-preview-image" alt="Mã QR gọi món của bàn" src={imageUrl} />
      <p>Dùng camera điện thoại quét mã để mở thực đơn của bàn.</p>
      <div className="qr-preview-actions">
        <a className="qr-preview-open" target="_blank" rel="noopener" href={menu.href}>Mở thực đơn</a>
        <a className="qr-preview-download" href={imageUrl} download={`QR-${String(tableName).replace(/[^\p{L}\p{N}-]+/gu, '-')}.svg`}>Tải mã QR</a>
      </div>
    </ModalDialog>
  );
}

export function showQrPreview({ svg, tableName, branchName, url }) {
  const menu = new URL(url);
  if (!['http:', 'https:'].includes(menu.protocol)) throw Error('Đường dẫn thực đơn không hợp lệ');
  openDialog(dispose => <QrPreview dispose={dispose} svg={svg} tableName={tableName} branchName={branchName} menu={menu} />);
}
