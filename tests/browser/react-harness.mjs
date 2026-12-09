// For browser tests that serve repo modules from a bare Vite server (configFile:false) and
// import React components into a stub page: the React plugin, pre-bundled React, and the
// Fast Refresh preamble a page served by Vite would normally get from transformIndexHtml.
import react from '@vitejs/plugin-react';

export const reactServer = (plugins = []) => ({
  plugins: [react(), ...plugins],
  optimizeDeps: { include: ['react', 'react-dom', 'react-dom/client', 'react/jsx-dev-runtime'] },
});
export const preamble = '<script type="module">import RefreshRuntime from "/@react-refresh";RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>type=>type;window.__vite_plugin_react_preamble_installed__=true;</script>';
