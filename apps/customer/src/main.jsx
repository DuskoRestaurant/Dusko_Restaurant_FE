import './styles.js';
import { StrictMode, useMemo } from 'react';
import { createRoot } from 'react-dom/client';
import { createToast } from '@dusko/ui/components/toast.js';
import { API_BASE, request, tableToken } from './api.js';
import { createTableStore } from './table-store.js';
import { EntryPage, TablePage } from './App.jsx';

const token = tableToken();
const toast = createToast();

function App() {
  const store = useMemo(() => (token ? createTableStore({ token, request, toast }) : null), []);
  return store ? <TablePage store={store} token={token} request={request} api={API_BASE} /> : <EntryPage />;
}

createRoot(document.querySelector('#app')).render(<StrictMode><App /></StrictMode>);
