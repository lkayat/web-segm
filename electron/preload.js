// Injects the sidecar endpoint into the renderer before any of the page's
// scripts run. The renderer reads `window.WEB_SEGM_AI_ENDPOINT` in
// src/lib/ai.ts; falling back to http://127.0.0.1:8765 when unset.
const { contextBridge, ipcRenderer } = require('electron');

const endpoint = process.env.WEB_SEGM_AI_ENDPOINT || '';
if (endpoint) {
  contextBridge.exposeInMainWorld('WEB_SEGM_AI_ENDPOINT', endpoint);
}

contextBridge.exposeInMainWorld('webSegm', {
  isElectron: true,
  platform: process.platform,
  reload: () => ipcRenderer.send('app:reload'),
});
