// Native modal <dialog> for React, plus openDialog() for code that opens a dialog imperatively
// (the dialog is appended to <body> like the previous vanilla dialogs and removed when closed).
import { useLayoutEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

export function ModalDialog({ dialogRef, onClose, focus, children, ...props }) {
  const own = useRef(null);
  const ref = dialogRef || own;
  useLayoutEffect(() => {
    const dialog = ref.current;
    // Not closed in cleanup: removing the element ends the modal state, and closing here
    // would fire onClose during StrictMode's effect replay.
    if (!dialog.open) dialog.showModal?.();
    if (focus) dialog.querySelector(focus)?.focus();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <dialog ref={ref} onClose={onClose} {...props}>{children}</dialog>;
}

/** render(dispose) returns the dialog element; dispose() unmounts it and removes its host. */
export function openDialog(render) {
  const host = document.createElement('div');
  host.dataset.dialogHost = '';
  document.body.append(host);
  const root = createRoot(host);
  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    queueMicrotask(() => { root.unmount(); host.remove(); });
  };
  flushSync(() => root.render(render(dispose)));
  return dispose;
}
