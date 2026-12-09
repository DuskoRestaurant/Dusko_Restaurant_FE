export function numberField(value, name, min = 0, step = '1') {
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || step === '1' && !Number.isSafeInteger(n)) throw new Error(`${name} không hợp lệ.`);
  return n;
}

export function recipeEntries(rows) {
  if (!rows.length) throw new Error('Công thức cần ít nhất một nguyên liệu.');
  const ids = new Set();
  return rows.map(row => {
    const ingredientId = numberField(row.ingredientId, 'Nguyên liệu', 1);
    const quantity = numberField(row.quantity, 'Định lượng', Number.EPSILON, 'any');
    const wasteRate = numberField(row.wasteRate, 'Hao hụt', 0, 'any');
    if (wasteRate >= 1 || ids.has(ingredientId)) throw new Error('Nguyên liệu bị lặp hoặc tỷ lệ hao hụt không hợp lệ.');
    ids.add(ingredientId);
    return { ingredientId, quantity, wasteRate };
  });
}
