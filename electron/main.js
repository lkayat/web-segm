// Electron main process. Spawns the Python sidecar, waits for it to be
// healthy, then opens the BrowserWindow pointed at the static export.

const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const sidecar = require('./pythonSidecar');

let mainWindow = null;
let sidecarChild = null;
let sidecarEndpoint = '';

const isDev = !app.isPackaged;

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1600,
    height: 1000,
    backgroundColor: '#0a0a0a',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      // We pass the sidecar endpoint into the renderer via an env var the
      // preload script picks up.
    },
  });

  // The renderer needs to know where the sidecar is. Set it via env so the
  // preload script can `contextBridge.exposeInMainWorld` it.
  process.env.WEB_SEGM_AI_ENDPOINT = sidecarEndpoint;

  if (isDev && process.env.WEB_SEGM_DEV_URL) {
    // Optional: developer can run `next dev` and point the window at
    // http://localhost:3000 by setting WEB_SEGM_DEV_URL.
    await mainWindow.loadURL(process.env.WEB_SEGM_DEV_URL);
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  } else {
    const indexPath = path.join(__dirname, '..', 'out', 'index.html');
    await mainWindow.loadFile(indexPath);
  }

  // Open external links in the system browser.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  // Refresh inside a Next.js route (e.g. file:///.../out/viewer) hits a path
  // with no file at it. The static export instead produced `viewer.html`.
  // We catch the failed navigation and retry against the .html sibling.
  mainWindow.webContents.on('did-fail-load', async (_e, errorCode, _desc, validatedURL, isMainFrame) => {
    if (!isMainFrame) return;
    if (errorCode !== -6 && errorCode !== -3) return; // FILE_NOT_FOUND / ABORTED
    try {
      const u = new URL(validatedURL);
      if (u.protocol !== 'file:') return;
      if (u.pathname.endsWith('.html') || u.pathname.endsWith('/')) return;
      const htmlUrl = `${u.protocol}//${u.pathname}.html${u.search || ''}${u.hash || ''}`;
      console.log(`[main] retrying refresh as ${htmlUrl}`);
      await mainWindow.loadURL(htmlUrl);
    } catch (err) {
      console.warn('[main] refresh-fallback failed', err);
    }
  });
}

app.on('ready', async () => {
  try {
    const result = await sidecar.start(app.isPackaged);
    sidecarChild = result.child;
    sidecarEndpoint = result.endpoint;
    console.log(`[main] sidecar ready at ${sidecarEndpoint}`);
  } catch (e) {
    console.error('[main] Python sidecar failed to start:', e);
    // Continue with no sidecar — AI features will be disabled but the rest
    // of the app still works.
    sidecarEndpoint = '';
  }
  await createWindow();
});

app.on('window-all-closed', () => {
  sidecar.stop(sidecarChild);
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (mainWindow === null) createWindow();
});

ipcMain.on('app:reload', () => {
  if (mainWindow) mainWindow.reload();
});
