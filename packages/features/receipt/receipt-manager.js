// Mount API for non-React hosts (admin receipts page); the staff app renders <ReceiptManager> directly.
import { createElement } from 'react';
import { mountReact } from '@dusko/ui/react/mount.js';
import { ReceiptManager } from './ReceiptManager.jsx';

export function mountReceiptManager({ root, request, branchId }) {
  return mountReact(root, createElement(ReceiptManager, { request, branchId }));
}
