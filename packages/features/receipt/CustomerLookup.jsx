import { useEffect, useRef, useState } from 'react';
import { ClearFiltersButton, SearchField } from '@dusko/ui/react/components.jsx';

/** Look up or register a customer for the cashier (same markup as the previous mountCustomerLookup()). */
export function CustomerLookup({ request, branchId }) {
  const [result, setResult] = useState(null);
  const [phone, setPhone] = useState('');
  const [pending, setPending] = useState({ lookup: false, register: false });
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);
  const submit = register => async event => {
    event.preventDefault();
    const kind = register ? 'register' : 'lookup';
    if (pending[kind]) return;
    setPending(p => ({ ...p, [kind]: true })); setResult('Đang xử lý…');
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const data = await request(register ? '/api/customers' : '/api/customers/lookup', { method: 'POST', body: { branchId, ...values } });
      if (!mounted.current) return;
      setResult(register ? 'Đã đăng ký khách. Mở bàn để gắn khách hàng nếu cần.' : data.exists ? <><p><strong>{data.maskedName}</strong>{` · ${data.phone}`}</p><p>{`Hạng: ${data.tierName || 'Chưa có hạng'}`}</p></> : 'Chưa tìm thấy khách ở chi nhánh này.');
    } catch (error) { if (mounted.current) setResult(error.message); }
    finally { if (mounted.current) setPending(p => ({ ...p, [kind]: false })); }
  };
  return (
    <section className="customer-lookup">
      <h2>Khách hàng</h2>
      <form onSubmit={submit(false)}><SearchField label="Số điện thoại" name="phone" type="tel" autoComplete="tel" required maxLength={20} placeholder="Tìm theo số điện thoại" delay={0} value={phone} onChange={setPhone} /><button type="submit" disabled={pending.lookup}>Tra cứu</button><ClearFiltersButton disabled={pending.lookup || (!phone && !result)} onClick={() => { setPhone(''); setResult(null); }} /></form>
      <div data-customer-result="" role="status">{result}</div>
      <details><summary>Đăng ký khách mới</summary><form data-register="" onSubmit={submit(true)}><label>Họ tên<input name="fullName" required maxLength={100} autoComplete="name" /></label><label>Số điện thoại<input name="phone" type="tel" required maxLength={20} autoComplete="tel" /></label><button type="submit" disabled={pending.register}>Đăng ký</button></form></details>
    </section>
  );
}
