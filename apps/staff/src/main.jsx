import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { LegacyBoot } from '@dusko/ui/react/LegacyBoot.jsx';
import { bootLegacy } from './legacy-main.js';

// The vanilla app still renders into #app, so React mounts on a detached node
// and only starts it. Screens move into this tree as they are rewritten.
createRoot(document.createElement('div')).render(
  <StrictMode>
    <LegacyBoot start={bootLegacy} />
  </StrictMode>,
);
