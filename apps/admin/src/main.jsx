// The engine module comes first: its imports set the stylesheet order of the console.
import { createAdminEngine } from './admin-engine.js';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AdminApp, createShellStore } from './AdminApp.jsx';

const shell = createShellStore();
const engine = createAdminEngine(shell);

createRoot(document.querySelector('#app')).render(
  <StrictMode>
    <AdminApp engine={engine} shell={shell} />
  </StrictMode>,
);
