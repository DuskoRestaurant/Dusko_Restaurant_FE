// Select through the visible shared calendar, never by mutating hidden form fields.
export async function selectDateRange(page, label, from, to) {
  await page.getByRole('textbox', { name: label, exact: true }).click();
  const calendar = page.getByRole('dialog', { name: label, exact: true });
  async function day(value) {
    const [year, month] = value.split('-').map(Number);
    const heading = await calendar.locator('.ui-range-month strong').innerText();
    const parts = heading.match(/Tháng (\d+), (\d+)/);
    const delta = (year - Number(parts[2])) * 12 + month - Number(parts[1]);
    if (Math.abs(delta) > 120) throw Error('Unexpected calendar range');
    for (let i = 0; i < Math.abs(delta); i++) await calendar.getByRole('button', { name: delta < 0 ? 'Tháng trước' : 'Tháng sau', exact: true }).click();
    await calendar.locator(`[data-day="${value}"]`).click();
  }
  await day(from); await day(to);
  await calendar.getByRole('button', { name: 'Áp dụng', exact: true }).click();
}
