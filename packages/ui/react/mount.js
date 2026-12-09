// Mount a React element into an existing host for pages that are not React yet.
// Returns { destroy } like the previous vanilla mount functions.
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

export function mountReact(root, element, { onDestroy } = {}) {
  const reactRoot = createRoot(root);
  // Synchronous first paint, so legacy callers can query the markup right after mounting.
  // (Inside a React effect flushSync cannot flush; the render then lands at the end of that commit.)
  flushSync(() => reactRoot.render(element));
  const rendered = [...root.childNodes];
  let destroyed = false;
  return {
    destroy() {
      if (destroyed) return;
      destroyed = true;
      onDestroy?.();
      // Legacy pages may already have replaced the host's content (innerHTML). React removes
      // the nodes it rendered, so put them back for the unmount and restore the page after.
      const current = [...root.childNodes];
      const replaced = rendered.length && !rendered.every(node => node.parentNode === root);
      if (replaced) root.replaceChildren(...rendered.filter(node => !node.parentNode || node.parentNode === root));
      reactRoot.unmount();
      if (replaced) root.replaceChildren(...current);
    },
  };
}
