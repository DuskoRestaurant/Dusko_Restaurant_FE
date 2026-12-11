import {canUseStaffWorkspace} from '@dusko/core/permissions.js';
export const shellLabels={kitchen:'Bếp',cashier:'Thu ngân',service:'Phục vụ'};
export function staffShellsFor(user) {
  return canUseStaffWorkspace(user) ? ['kitchen','cashier','service'] : [];
}
