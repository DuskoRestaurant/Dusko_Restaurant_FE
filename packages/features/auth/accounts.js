// Password dialog shared by admin and staff. The admin account pages live in
// apps/admin/src/pages/AccountsPage.jsx.
// Side-effect imports keep the stylesheet order of the previous module.
import '@dusko/ui/components/module-kit.js';
import './mfa-login.js';
import { createElement } from 'react';
import { openDialog } from '@dusko/ui/react/dialog.jsx';
import { ApprovalPinDialog, PasswordDialog } from './AuthDialogs.jsx';
import '@dusko/ui/components/confirm-dialog.js';

export function approvalPinDialog(api, onSaved) {
  openDialog(dispose => createElement(ApprovalPinDialog, { api, onSaved, onClose: dispose }));
}

export function passwordDialog(api, signedOut) {
  openDialog(dispose => createElement(PasswordDialog, { api, signedOut, onClose: dispose }));
}
