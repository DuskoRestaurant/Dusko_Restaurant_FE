// Mount adapter for a plain host element (used by browser tests): renders the React workspace
// into `root`, which gets the .service-workspace class and aria-busy. The apps render <ServiceWorkspace>.
import './service-styles.js';
import { createElement } from 'react';
import { mountReact } from '@dusko/ui/react/mount.js';
import { sharedToast } from '@dusko/ui/components/toast.js';
import { createServiceStore } from './service-store.js';
import { ServiceWorkspaceBody } from './ServiceWorkspace.jsx';

/** Shared table workflow for the cashier desktop and the staff phone app. */
export function createServiceWorkspace({ root, request, branchId, role, userId, imageBase = '', initialData }) {
  root.classList.add('service-workspace');
  // Shares the console toast stack so the workspace and the shell announce through one live region.
  const store = createServiceStore({ request, branchId, role, userId, imageBase, initialData, toast: sharedToast() });
  const busy = () => root.setAttribute('aria-busy', String(store.getState().busy));
  busy();
  const unsubscribe = store.subscribe(busy);
  const mounted = mountReact(root, createElement(ServiceWorkspaceBody, { store }));
  const stop = store.start();
  return { destroy() { stop(); unsubscribe(); mounted.destroy(); } };
}
