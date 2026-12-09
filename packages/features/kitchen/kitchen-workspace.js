// Mount API for non-React hosts; the staff app renders <KitchenWorkspace> directly.
import { createElement } from 'react';
import { mountReact } from '@dusko/ui/react/mount.js';
import { KitchenWorkspace } from './KitchenWorkspace.jsx';

export function mountKitchen({ root, request, branchId, pollMs = 15000 }) {
  return mountReact(root, createElement(KitchenWorkspace, { request, branchId, pollMs }));
}
