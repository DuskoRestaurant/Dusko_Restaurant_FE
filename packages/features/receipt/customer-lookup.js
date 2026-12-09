// Mount API for non-React hosts; the staff app renders <CustomerLookup> directly.
import { createElement } from 'react';
import { mountReact } from '@dusko/ui/react/mount.js';
import { CustomerLookup } from './CustomerLookup.jsx';

export function mountCustomerLookup({ root, request, branchId }) {
  return mountReact(root, createElement(CustomerLookup, { request, branchId }));
}
