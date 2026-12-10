// Mount adapter for a plain host element (used by browser tests); the apps render <KitchenWorkspace>.
import { createElement } from 'react';
import { mountReact } from '@dusko/ui/react/mount.js';
import { KitchenWorkspace } from './KitchenWorkspace.jsx';

export function mountKitchen({ root, request, branchId, pollMs = 15000 }) {
  return mountReact(root, createElement(KitchenWorkspace, { request, branchId, pollMs }));
}
