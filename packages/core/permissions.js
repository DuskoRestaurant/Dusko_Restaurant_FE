export const effectiveRoles = user => [...new Set([user?.role,...(user?.roles || [])].filter(Boolean))];
export const hasRole = (user, roles) => effectiveRoles(user).some(role => roles.includes(role));
export const canUseStaffWorkspace = user => hasRole(user,['ADMIN','MANAGER','CASHIER','WAITER','CHEF']);
// Only cashiers and managers take money; only the kitchen and managers move cooking batches.
export const canTakePayment = user => hasRole(user,['ADMIN','MANAGER','CASHIER']);
export const canCook = user => hasRole(user,['ADMIN','MANAGER','CHEF']);
export const canServeTables = user => hasRole(user,['ADMIN','MANAGER','CASHIER','WAITER']);
export const canManage = user => hasRole(user,['ADMIN','MANAGER']);
export const canAdminister = user => hasRole(user,['ADMIN']);
