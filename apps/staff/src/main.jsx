import './styles.js';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { StaffApp } from './StaffApp.jsx';

createRoot(document.querySelector('#app')).render(
  <StrictMode>
    <StaffApp api={(import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')} />
  </StrictMode>,
);
