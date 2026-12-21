import {canCook, canServeTables, canTakePayment} from '@dusko/core/permissions.js';
export const shellLabels={kitchen:'Bếp',cashier:'Thu ngân',service:'Phục vụ'};
/** Areas a staff member may enter: the kitchen for cooks, the cashier desk for those who take money, tables for service staff. */
export function staffShellsFor(user) {
  return [canCook(user)&&'kitchen',canTakePayment(user)&&'cashier',canServeTables(user)&&'service'].filter(Boolean);
}
