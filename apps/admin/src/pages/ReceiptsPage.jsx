// Hóa đơn: the shared receipt manager (also used by the staff app).
import { ReceiptManager } from '@dusko/features/receipt/ReceiptManager.jsx';
import { canManage, hasRole } from '@dusko/core/permissions.js';

export function ReceiptsPage({ engine }) {
  return <ReceiptManager key={engine.state.branch} request={engine.api} branchId={engine.state.branch} branchName={engine.state.branches?.find(b => b.id === engine.state.branch)?.name}
    canAdjust={hasRole(engine.state.user, ['ADMIN', 'MANAGER', 'CASHIER'])} manager={canManage(engine.state.user)} />;
}
