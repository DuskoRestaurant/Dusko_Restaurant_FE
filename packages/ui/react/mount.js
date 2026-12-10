// Mount a React element into an existing host element; returns { destroy }.
// Used by the mount adapters kitchen-workspace.js and service-workspace.js (browser tests mount
// the shared workspaces through them).
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

export function mountReact(root, element, { onDestroy } = {}) {
  const reactRoot = createRoot(root);
  // Synchronous first paint, so callers can query the markup right after mounting.
  flushSync(() => reactRoot.render(element));
  let destroyed = false;
  return {
    destroy() {
      if (destroyed) return;
      destroyed = true;
      onDestroy?.();
      reactRoot.unmount();
    },
  };
}
