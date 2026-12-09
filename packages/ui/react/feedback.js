// Toasts and confirmation popups stay imperative (they live outside any page tree),
// so React code calls the same shared instances as the vanilla modules.
import { sharedToast } from '../components/toast.js';
export { confirmDialog } from '../components/confirm-dialog.js';

/** The page-wide toast region shared with every vanilla module. */
export const useToast = () => sharedToast();
