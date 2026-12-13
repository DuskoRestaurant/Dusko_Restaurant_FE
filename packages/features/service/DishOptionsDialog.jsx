// Staff ordering: pick the options of a dish (Độ cay, Độ chín…) before it goes into the table's basket.
// Every group starts on its default, so a waiter who changes nothing adds the dish with one more tap.
import { createElement, useRef, useState } from 'react';
import { openDialog } from '@dusko/ui/react/dialog.jsx';
import { DialogFrame } from '@dusko/ui/react/DialogFrame.jsx';
import { money } from './service-store.js';

function DishOptionsDialog({ dispose, product, onAdd }) {
  const ref = useRef(null), groups = product.options || [];
  const [picks, setPicks] = useState(() => Object.fromEntries(groups.map(group => [group.id, (group.choices.find(c => c.isDefault) || group.choices[0])?.id])));
  const [count, setCount] = useState(1);
  const max = Math.min(1000, product.maxOrderQuantity ?? 1000);
  return (
    <DialogFrame dialogRef={ref} className="sw-options-dialog" title={product.name} size="sm" onClose={dispose} validate={false}
      onSubmit={() => { onAdd(groups.map(group => ({ groupId: group.id, choiceId: picks[group.id] })), count); ref.current?.close(); }}
      submitLabel={`Thêm ${count} · ${money(product.sellingPrice * count)}`} cancelLabel="Đóng">
      {groups.map(group => (
        <fieldset key={group.id} className="sw-option-group" data-option-group={group.id}>
          <legend>{group.name}</legend>
          <div className="sw-option-chips">{group.choices.map(choice => (
            <label key={choice.id} className={`sw-option-chip${picks[group.id] === choice.id ? ' is-on' : ''}`}>
              <input type="radio" name={`sw-option-${group.id}`} checked={picks[group.id] === choice.id} onChange={() => setPicks(current => ({ ...current, [group.id]: choice.id }))} />{choice.name}
            </label>
          ))}</div>
        </fieldset>
      ))}
      <div className="sw-option-count"><span>Số suất</span><div className="sw-stepper">
        <button type="button" className="sw-button" aria-label="Bớt một suất" disabled={count <= 1} onClick={() => setCount(n => Math.max(1, n - 1))}>−</button>
        <b aria-live="polite">{count}</b>
        <button type="button" className="sw-button" aria-label="Thêm một suất" disabled={count >= max} onClick={() => setCount(n => Math.min(max, n + 1))}>+</button>
      </div></div>
    </DialogFrame>
  );
}

export const openDishOptions = props => openDialog(dispose => createElement(DishOptionsDialog, { dispose, ...props }));
