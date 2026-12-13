// Create or edit a dish option group (Độ cay, Độ chín…): a name and 2–8 choices, one of them the default.
// Saved groups go to the shared library, so other dishes can use them too.
import { createElement, useRef, useState } from 'react';
import { openDialog } from '@dusko/ui/react/dialog.jsx';
import { DialogFrame, Field } from '@dusko/ui/react/DialogFrame.jsx';

let key = 0;
const choiceRow = choice => ({ key: ++key, id: choice?.id, name: choice?.name || '', isDefault: Boolean(choice?.isDefault) });

/** Body for the option group API, or an error message. */
export function optionGroupBody(name, rows) {
  const choices = rows.map(row => ({ ...row, name: row.name.trim() })).filter(row => row.name);
  if (!name.trim()) return { error: 'Nhập tên nhóm tùy chọn' };
  if (choices.length < 2) return { error: 'Nhóm cần ít nhất 2 mức' };
  if (choices.length > 8) return { error: 'Nhóm có tối đa 8 mức' };
  if (new Set(choices.map(c => c.name.toLocaleLowerCase('vi'))).size !== choices.length) return { error: 'Các mức không được trùng tên' };
  const defaultIndex = Math.max(0, choices.findIndex(c => c.isDefault));
  return { body: { name: name.trim(), choices: choices.map((c, index) => ({ ...(c.id ? { id: c.id } : {}), name: c.name, isDefault: index === defaultIndex })) } };
}

function OptionGroupDialog({ dispose, request, group, onSaved }) {
  const ref = useRef(null);
  const [name, setName] = useState(group?.name || '');
  const [rows, setRows] = useState(() => group?.choices?.length ? group.choices.map(choiceRow) : [choiceRow({ isDefault: true }), choiceRow(), choiceRow()]);
  const [error, setError] = useState(''), [saving, setSaving] = useState(false);
  const change = (rowKey, patch) => { setRows(current => current.map(row => row.key === rowKey ? { ...row, ...patch } : patch.isDefault ? { ...row, isDefault: false } : row)); setError(''); };
  async function submit() {
    const { body, error: problem } = optionGroupBody(name, rows);
    if (problem) { setError(problem); return; }
    setSaving(true);
    try {
      const saved = await request(group ? `/api/catalog/option-groups/${group.id}` : '/api/catalog/option-groups', { method: group ? 'PATCH' : 'POST', body });
      ref.current?.close(); onSaved?.(saved);
    } catch (failure) { setError(failure.message); }
    finally { setSaving(false); }
  }
  return (
    <DialogFrame dialogRef={ref} className="option-group-dialog" title={group ? 'Sửa nhóm tùy chọn' : 'Tạo nhóm tùy chọn'} size="sm" onClose={dispose} onSubmit={submit} validate={false}
      submitLabel={group ? 'Lưu thay đổi' : 'Tạo nhóm'} pending={saving} error={error}>
      <Field label="Tên nhóm" required><input name="groupName" maxLength={60} placeholder="Độ cay" value={name} onChange={event => { setName(event.target.value); setError(''); }} /></Field>
      <fieldset className="option-group-dialog__choices">
        <legend>Các mức · chọn mức mặc định</legend>
        {rows.map((row, index) => (
          <div key={row.key} className="option-group-dialog__row" data-choice-row="">
            <input type="radio" name="defaultChoice" aria-label={`Đặt mức ${index + 1} làm mặc định`} checked={row.isDefault} onChange={() => change(row.key, { isDefault: true })} />
            <input aria-label={`Mức ${index + 1}`} maxLength={40} placeholder={['Không cay', 'Ít cay', 'Vừa', 'Cay nhiều'][index] || `Mức ${index + 1}`} value={row.name} onChange={event => change(row.key, { name: event.target.value })} />
            <button type="button" className="option-group-dialog__remove" aria-label={`Bỏ mức ${index + 1}`} disabled={rows.length <= 2} onClick={() => setRows(current => current.filter(item => item.key !== row.key))}>×</button>
          </div>
        ))}
        <button type="button" className="option-group-dialog__add" data-choice-add="" disabled={rows.length >= 8} onClick={() => setRows(current => [...current, choiceRow()])}>+ Thêm mức</button>
      </fieldset>
    </DialogFrame>
  );
}

export const openOptionGroupDialog = props => openDialog(dispose => createElement(OptionGroupDialog, { dispose, ...props }));
