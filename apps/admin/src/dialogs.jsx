// Management dialogs in React, in the shared popup frame (DialogFrame): the generic form dialog,
// the recipe editor, the Excel inventory import and the AI result dialog.
// Each is opened with openDialog() on <body>; closing the native <dialog> disposes it.
import { createElement, useEffect, useRef, useState } from 'react';
import { openDialog } from '@dusko/ui/react/dialog.jsx';
import { CheckField, DialogFrame, Field as FrameField, FileField } from '@dusko/ui/react/DialogFrame.jsx';
import { confirmDialog } from '@dusko/ui/components/confirm-dialog.js';
import { recipeEntries } from './management.js';

const number = value => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 3 }).format(Number(value) || 0);
// One management dialog at a time, as before.
const open = render => { document.querySelectorAll('dialog.admin-dialog').forEach(dialog => dialog.open ? dialog.close() : dialog.remove()); return openDialog(render); };
const IMAGE_TYPES = 'image/jpeg,image/png,image/webp';

function Field({ field: f }) {
  if (f.type === 'checkbox') return <CheckField className="check-field" name={f.key} label={f.label} defaultChecked={!!f.value} />;
  if (f.type === 'file') return <FileField label={f.label} name={f.key} accept={f.accept || IMAGE_TYPES} required={f.required} buttonLabel={f.buttonLabel || 'Chọn ảnh'} emptyLabel={f.emptyLabel || 'Chưa chọn ảnh'} />;
  if (f.options) return <FrameField label={f.label} required={f.required} wide={f.wide}><select name={f.key} defaultValue={f.options.some(o => String(o.value) === String(f.value)) ? String(f.value) : undefined}>{f.options.map(o => <option key={String(o.value)} value={o.value}>{o.label}</option>)}</select></FrameField>;
  return <FrameField label={f.label} required={f.required} wide={f.wide}><input name={f.key} type={f.type || 'text'} defaultValue={f.value ?? ''} required={f.required || undefined} min={f.min} step={f.step || undefined} placeholder={f.placeholder} inputMode={f.type === 'number' ? 'decimal' : undefined} /></FrameField>;
}

function FormDialog({ dispose, heading, fields, submit, description, submitLabel, tone, onSaved }) {
  const ref = useRef(null), errorRef = useRef(null);
  const [saving, setSaving] = useState(false), [error, setError] = useState({ text: '', n: 0 });
  useEffect(() => { if (error.n) errorRef.current?.scrollIntoView?.({ block: 'nearest' }); }, [error]);
  const onSubmit = async event => {
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setSaving(true);
    try { const result = await submit(values); if (result !== null) { ref.current?.close(); await onSaved(result); } }
    catch (err) { setError(current => ({ text: err.message, n: current.n + 1 })); }
    finally { setSaving(false); }
  };
  // Short forms stay one column; longer ones use two columns on wide screens.
  const wide = fields.filter(f => f.type !== 'checkbox' && f.type !== 'file').length > 3;
  return (
    <DialogFrame dialogRef={ref} className="admin-dialog" formClassName="manage-form" title={heading} label={heading} size={wide ? 'lg' : 'sm'} tone={tone}
      onClose={dispose} onSubmit={onSubmit} submitLabel={submitLabel} pending={saving} error={error.text} errorRef={errorRef}>
      {description ? <p className="ui-dialog__message form-help">{description}</p> : null}
      <div className={wide ? 'ui-form-grid' : 'ui-form-stack'}>{fields.map(f => <Field key={f.key} field={f} />)}</div>
    </DialogFrame>
  );
}
/** fields: [{key, label, value, type, options, required, min, step, wide, placeholder}]; submit(values) returns null to keep the dialog open. */
export function openFormDialog(heading, fields, submit, { description = '', submitLabel = 'Lưu', tone = 'primary', onSaved = () => {} } = {}) {
  return open(dispose => createElement(FormDialog, { dispose, heading, fields, submit, description, submitLabel, tone, onSaved }));
}

let rowKey = 0;
const recipeRow = r => ({ key: ++rowKey, ingredientId: String(r?.ingredientId || ''), quantity: String(r?.quantity ?? ''), waste: String(r ? Number((r.wasteRate * 100).toFixed(6)) : 0) });
function RecipeDialog({ dispose, product, recipe, ingredients, editable, request, onSaved }) {
  const ref = useRef(null);
  const [rows, setRows] = useState(() => recipe.length ? recipe.map(recipeRow) : ingredients.length ? [recipeRow(null)] : []);
  const [error, setError] = useState(''), [saving, setSaving] = useState(false);
  const change = (key, patch) => setRows(current => current.map(row => row.key === key ? { ...row, ...patch } : row));
  const preview = row => {
    const i = ingredients.find(item => item.id === Number(row.ingredientId)), q = Number(row.quantity), w = Number(row.waste);
    return i && q > 0 && w >= 0 && w < 100 ? `Kho cần ${(q / (1 - w / 100)).toLocaleString('vi-VN', { maximumFractionDigits: 3 })} ${i.unit} cho mỗi suất, đã tính hao hụt.` : 'Chọn nguyên liệu và nhập định lượng thực tế.';
  };
  const save = async () => {
    if (saving) return; setSaving(true); setError('');
    try {
      const items = recipeEntries(rows.map(row => ({ ingredientId: row.ingredientId, quantity: row.quantity, wasteRate: Number(row.waste) / 100 })));
      await request(`/api/catalog/products/${product.id}/recipe`, { method: 'PUT', body: { items } });
      ref.current?.close(); await onSaved();
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };
  const off = !editable || undefined, canSave = editable && ingredients.length > 0;
  const close = () => ref.current?.close();
  return (
    <DialogFrame dialogRef={ref} className="admin-dialog recipe-dialog" title={`Định lượng · ${product.name}`} label={`Định lượng ${product.name}`} size="lg"
      onClose={dispose} onSubmit={canSave ? save : undefined} pending={saving} error={error}
      footer={<>
        {canSave ? <button type="button" className="ui-dialog__button ui-dialog__button--secondary ui-dialog__footer-start" data-action="recipe-add" onClick={() => setRows(current => [...current, recipeRow(null)])}>+ Thêm nguyên liệu</button> : null}
        <button type="button" className="ui-dialog__button ui-dialog__button--cancel" data-confirm="cancel" disabled={saving} onClick={close}>{canSave ? 'Hủy' : 'Đóng'}</button>
        {canSave ? <button type="submit" className="ui-dialog__button ui-dialog__button--primary" data-confirm="accept" data-action="recipe-save" disabled={saving}>{saving ? 'Đang lưu…' : 'Lưu định lượng'}</button> : null}
      </>}>
      {!ingredients.length ? <p className="ui-dialog__message">Chưa có nguyên liệu. Thêm nguyên liệu trong Kho trước khi cấu hình món.</p> : null}
      <div id="recipe-rows">{rows.map(row => (
        <div className="recipe-row" key={row.key}>
          <FrameField label="Nguyên liệu"><select className="recipe-ingredient" disabled={off} value={row.ingredientId} onChange={event => change(row.key, { ingredientId: event.target.value })}><option value="">Chọn nguyên liệu</option>{ingredients.map(i => <option key={i.id} value={String(i.id)}>{`${i.name} (${i.unit})`}</option>)}</select></FrameField>
          <FrameField label="Lượng cho 1 suất"><input className="recipe-quantity" type="number" inputMode="decimal" min="0.001" step="any" placeholder="0" value={row.quantity} disabled={off} onChange={event => change(row.key, { quantity: event.target.value })} /></FrameField>
          <FrameField label="Hao hụt (%)"><input className="recipe-waste" type="number" inputMode="decimal" min="0" max="99.9" step="any" value={row.waste} disabled={off} onChange={event => change(row.key, { waste: event.target.value })} /></FrameField>
          {editable ? <button type="button" className="recipe-remove" aria-label="Xóa nguyên liệu này" title="Xóa" onClick={() => setRows(current => current.filter(item => item.key !== row.key))}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></svg></button> : null}
          <small className="recipe-preview">{preview(row)}</small>
        </div>
      ))}</div>
    </DialogFrame>
  );
}
export function openRecipeDialog(props) { return open(dispose => createElement(RecipeDialog, { dispose, ...props })); }

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
let excelTools;
const loadExcelTools = () => excelTools || (excelTools = import('./inventory-excel.js'));
function ImportPreview({ preview }) {
  if (!preview) return null;
  if (preview.loading) return <p className="excel-loading">Đang đọc và kiểm tra file…</p>;
  if (preview.error) return <p className="excel-errors">{preview.error}</p>;
  const { result, file, mode, saving, saveError } = preview;
  const action = mode === 'RECEIVE' ? 'cộng thêm vào kho' : 'ghi đè số hiện tại bằng tổng đã đếm';
  return <>
    <div className={`excel-preview-summary ${result.errors.length ? 'has-errors' : ''}`}>
      <strong>{result.errors.length ? 'Chưa thể nhập file' : `${result.rows.length} dòng sẵn sàng`}</strong>
      <p>{`${file.name} · ${result.blankRows} dòng trống được bỏ qua. Thao tác sẽ ${action}.`}</p>
      {result.rows.length ? <ul>{result.rows.slice(0, 8).map((row, index) => <li key={index}><span>{row.name}</span><strong>{`${number(row.quantity)} ${row.unit}`}</strong></li>)}{result.rows.length > 8 ? <li className="muted">{`và ${result.rows.length - 8} dòng khác`}</li> : null}</ul> : null}
      {result.errors.length ? <div className="excel-errors"><strong>Sửa các dòng này trong Excel rồi chọn lại file:</strong><ul>{result.errors.slice(0, 8).map((error, index) => <li key={index}>{error}</li>)}</ul>{result.errors.length > 8 ? <p>{`Còn ${result.errors.length - 8} lỗi khác.`}</p> : null}</div> : null}
    </div>
    {saveError.map((message, index) => <p key={index} className="excel-errors">{message}</p>)}
  </>;
}
function InventoryImportDialog({ dispose, ingredients, request, toast, onSaved, branchId }) {
  const ref = useRef(null), fileRef = useRef(null), modeRef = useRef(null), seq = useRef(0);
  const [preview, setPreview] = useState(null), [templateBusy, setTemplateBusy] = useState(false);
  const downloadTemplate = async () => {
    try {
      setTemplateBusy(true);
      const { buildInventoryTemplate } = await loadExcelTools();
      const url = URL.createObjectURL(new Blob([await buildInventoryTemplate(ingredients)], { type: XLSX })), link = document.createElement('a');
      link.href = url; link.download = 'Dusko_Mau_Nhap_Kho.xlsx'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) { toast(error.message, true, 'Không tạo được mẫu Excel'); }
    finally { setTemplateBusy(false); }
  };
  const showPreview = async () => {
    const file = fileRef.current.files?.[0]; if (!file) return;
    const mode = modeRef.current.value, run = ++seq.current;
    setPreview({ loading: true });
    try {
      const { parseInventoryWorkbook } = await loadExcelTools();
      const result = await parseInventoryWorkbook(file, mode, ingredients);
      if (run === seq.current) setPreview({ result, file, mode, importId: crypto.randomUUID(), saving: false, saveError: [] });
    } catch (error) { if (run === seq.current) setPreview({ error: error.message }); }
  };
  const submit = async () => {
    const current = preview; if (!current?.result || current.saving || current.result.errors.length) return;
    const { mode, file, importId } = current, rows = current.result.rows.map(({ code, quantity, note }) => ({ code, quantity, note }));
    const accepted = await confirmDialog({ title: mode === 'RECEIVE' ? 'Nhập hàng từ Excel?' : 'Cập nhật tồn theo file đếm?', message: mode === 'RECEIVE' ? `${rows.length} dòng sẽ được cộng vào tồn hiện tại. Kiểm tra số lượng và phiếu giao trước khi tiếp tục.` : `${rows.length} dòng sẽ thay số tồn hiện tại bằng số đếm trong file. Các dòng trống sẽ được giữ nguyên.`, details: [['Tệp', file?.name || '—'], ['Số dòng', String(rows.length)], ['Thao tác', mode === 'RECEIVE' ? 'Cộng vào tồn hiện tại' : 'Thay bằng số đã đếm']], confirmLabel: mode === 'RECEIVE' ? 'Cộng hàng vào kho' : 'Cập nhật số đếm', danger: mode === 'COUNT' });
    if (!accepted) return;
    setPreview(p => p === current ? { ...p, saving: true } : p);
    try {
      const result = await request('/api/inventory/import', { method: 'POST', body: { branchId, mode, rows, importId } });
      toast(result.alreadyImported ? 'File này đã được nhập trước đó; không ghi trùng.' : `Đã ${mode === 'RECEIVE' ? 'cộng' : 'cập nhật'} ${result.importedCount} nguyên liệu.`, result.alreadyImported ? 'info' : false, result.alreadyImported ? 'File đã được nhập' : 'Nhập kho thành công');
      ref.current?.close(); await onSaved();
    } catch (error) { setPreview(p => p?.importId === importId ? { ...p, saving: false, saveError: [...p.saveError, error.message] } : p); }
  };
  const ready = preview?.result && !preview.saving && !preview.result.errors.length && preview.result.rows.length > 0;
  const rows = preview?.result?.rows.length || 0, receiving = (preview?.mode || 'RECEIVE') === 'RECEIVE';
  return (
    <DialogFrame dialogRef={ref} className="admin-dialog inventory-excel-dialog" title="Nhập dữ liệu kho từ Excel" label="Nhập kho từ Excel" size="md"
      onClose={dispose} onSubmit={submit} submitDisabled={!ready} pending={!!preview?.saving}
      footer={<>
        <button type="button" className="ui-dialog__button ui-dialog__button--secondary ui-dialog__footer-start" data-action="inventory-template" disabled={templateBusy || undefined} onClick={downloadTemplate}>{templateBusy ? 'Đang tạo mẫu…' : 'Tải mẫu Excel'}</button>
        <button type="button" className="ui-dialog__button ui-dialog__button--cancel" data-confirm="cancel" disabled={!!preview?.saving} onClick={() => ref.current?.close()}>Hủy</button>
        <button type="submit" id="inventory-excel-submit" className={`ui-dialog__button ui-dialog__button--${receiving ? 'primary' : 'warning'}`} data-confirm="accept" disabled={!ready || undefined}>{preview?.saving ? 'Đang lưu…' : !rows ? 'Nhập kho' : receiving ? `Cộng ${rows} dòng vào kho` : `Cập nhật ${rows} số đếm`}</button>
      </>}>
      <div className="ui-form-stack excel-form">
        <FrameField label="Thao tác"><select id="inventory-import-mode" ref={modeRef} defaultValue="RECEIVE" onChange={() => { if (fileRef.current.files?.[0]) showPreview(); }}><option value="RECEIVE">Nhập hàng vừa giao · cộng vào số đang có</option><option value="COUNT">Đếm kho · thay bằng tổng số đang có</option></select></FrameField>
        <FileField label="File Excel (.xlsx, tối đa 500 dòng)" id="inventory-excel-file" accept={`.xlsx,${XLSX}`} inputRef={fileRef} onChange={showPreview} buttonLabel="Chọn file" emptyLabel="Chưa chọn file" />
      </div>
      <div id="inventory-excel-preview" aria-live="polite"><ImportPreview preview={preview} /></div>
    </DialogFrame>
  );
}
export function openInventoryImportDialog(props) { return open(dispose => createElement(InventoryImportDialog, { dispose, ...props })); }

/** Purchase plan from a forecast: quantities to buy and how each was computed. */
export function IngredientPlan({ rows }) {
  if (!rows.length) return <p>Chưa có nguyên liệu trong dự trù. Kiểm tra công thức món và kết quả dự báo.</p>;
  return <>
    <p><strong>{`${rows.filter(row => row.suggestedOrderQty > 0).length} nguyên liệu cần bổ sung`}</strong> · Chưa phát sinh nhập kho hoặc đặt mua.</p>
    <div className="ai-table-scroll"><table><thead><tr><th>Nguyên liệu</th><th>Cần cho món</th><th>Tồn khả dụng</th><th>Tồn an toàn</th><th>Cần mua thêm</th><th>Trạng thái</th></tr></thead><tbody>
      {rows.map((row, index) => { const unit = row.ingredient.unit; return <tr key={index}><td>{row.ingredient.name}</td><td>{`${number(row.grossDemand)} ${unit}`}</td><td>{`${number(row.currentStock)} ${unit}`}</td><td>{`${number(row.safetyStock)} ${unit}`}</td><td><strong>{`${number(row.suggestedOrderQty)} ${unit}`}</strong></td><td>{row.approvedByUser ? 'Đã duyệt' : 'Chờ xem xét'}</td></tr>; })}
    </tbody></table></div>
    {rows.map((row, index) => { const unit = row.ingredient.unit; return (
      <details className="ai-evidence" key={index}><summary>{`Vì sao cần mua ${number(row.suggestedOrderQty)} ${unit} ${row.ingredient.name}?`}</summary>
        <p>{`max(0, ${number(row.grossDemand)} nhu cầu + ${number(row.safetyStock)} tồn an toàn − ${number(row.currentStock)} tồn khả dụng) = ${number(row.suggestedOrderQty)} ${unit}. Tồn khả dụng đã trừ phần giữ cho đơn chưa thanh toán.`}</p>
        {row.explanation?.sources ? <><ul>{row.explanation.sources.map((item, i) => <li key={i}>{`${item.productName}: ${number(item.portions)} suất × ${number(item.recipeQuantity)} ${unit}/suất ÷ (1 − ${number(item.wasteRate)}) = ${number(item.demand)} ${unit}.`}</li>)}</ul></>
          : <p>Kế hoạch lưu trước đó chưa có phân rã theo món trong phản hồi này; các số trên là số đã lưu, không tính lại từ công thức mới.</p>}
      </details>
    ); })}
  </>;
}

function AiActionDialog({ dispose, title, intro, children, onNext, nextLabel }) {
  const ref = useRef(null);
  const close = () => ref.current?.close();
  return (
    <DialogFrame dialogRef={ref} className="ai-action-dialog" title={title} size="lg" onClose={dispose} message={intro}
      footer={<><button type="button" className="ui-dialog__button ui-dialog__button--cancel" data-close="" onClick={close}>Đóng</button>{onNext ? <button type="button" className="ui-dialog__button ui-dialog__button--primary" data-next="" onClick={() => { close(); onNext(); }}>{nextLabel}</button> : null}</>}>
      {children}
    </DialogFrame>
  );
}
export function openAiActionDialog({ title, intro, content, onNext, nextLabel }) {
  return openDialog(dispose => createElement(AiActionDialog, { dispose, title, intro, onNext, nextLabel }, content));
}
