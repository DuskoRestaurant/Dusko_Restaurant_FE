function destination(port, override) {
  if (override) return override;
  const url = new URL('/', window.location.href);
  if (['5173', '5175'].includes(url.port)) url.port = port;
  else url.pathname = port === '5175' ? '/staff/' : '/';
  return url.href;
}
export const staffUrl = destination('5175', import.meta.env.VITE_STAFF_APP_URL);
export const managementUrl = destination('5173', import.meta.env.VITE_MANAGEMENT_APP_URL);
