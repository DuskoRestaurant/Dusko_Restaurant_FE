// A forecast may feed the purchase plan only when it comes from a saved run on real, paid orders.
export function forecastCanPlan(rows) {
  return Boolean(rows?.length) && rows.every(row => !row.preview && row.dataScope === 'REAL' && row.sourceScope === 'REAL' && row.runId && row.explanation?.source?.syntheticOrders === 0);
}
