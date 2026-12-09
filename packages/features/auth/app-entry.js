// Mount API for non-React hosts (admin); the staff app renders <LoginPage> directly.
import { createElement } from 'react';
import { mountReact } from '@dusko/ui/react/mount.js';
import { LoginPage } from './LoginPage.jsx';

export { managementUrl, staffUrl } from './entry-urls.js';

const mounted = new WeakMap();
export function mountLogin(root, { staff = false, submit, message = '' }) {
  // The host is reused across sign-outs; replace any earlier login tree.
  mounted.get(root)?.destroy();
  root.replaceChildren();
  const view = mountReact(root, createElement(LoginPage, { staff, submit, message }));
  mounted.set(root, view);
  return view;
}
