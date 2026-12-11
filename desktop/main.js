const { app, BrowserWindow, ipcMain, dialog, Menu } = require('electron');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { pathToFileURL } = require('url');
const { autoUpdater } = require('electron-updater');

let mainWindow = null;
let embeddedServer = null;
let localServerUrl = null;

function resolveBackendDir() {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'backend');
  }
  const localDist = path.join(__dirname, 'dist-backend');
  if (fs.existsSync(path.join(localDist, 'app.js'))) {
    return localDist;
  }
  return path.resolve(__dirname, '..', 'backend');
}

function listenOnPort(server, port) {
  return new Promise((resolve, reject) => {
    const onError = (err) => {
      server.removeListener('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      server.removeListener('error', onError);
      resolve(server.address());
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, '127.0.0.1');
  });
}

async function startEmbeddedServer() {
  if (localServerUrl) return localServerUrl;

  const backendDir = resolveBackendDir();
  if (!fs.existsSync(path.join(backendDir, 'app.js'))) {
    console.warn('[desktop] Embedded backend folder not found at:', backendDir);
    return null;
  }

  try {
    if (app.isPackaged) {
      process.env.SQLITE_DB_PATH = path.join(app.getPath('userData'), 'salaryall.db');
      process.env.NODE_ENV = 'production';
    } else if (!process.env.SQLITE_DB_PATH) {
      process.env.SQLITE_DB_PATH = path.join(backendDir, 'data', 'salaryall.db');
    }

    const dbModuleUrl = pathToFileURL(path.join(backendDir, 'config', 'db.js')).href;
    const authModuleUrl = pathToFileURL(path.join(backendDir, 'controllers', 'authController.js')).href;
    const appModuleUrl = pathToFileURL(path.join(backendDir, 'app.js')).href;

    const { initDatabase } = await import(dbModuleUrl);
    const { ensureEnvConfiguredAdmin } = await import(authModuleUrl);
    const { createApiApp } = await import(appModuleUrl);

    await initDatabase();
    await ensureEnvConfiguredAdmin();

    const expressApp = createApiApp({ mountStandaloneRoot: true });
    embeddedServer = http.createServer(expressApp);

    let address;
    try {
      address = await listenOnPort(embeddedServer, 5000);
    } catch (err) {
      if (err && err.code === 'EADDRINUSE') {
        address = await listenOnPort(embeddedServer, 0);
      } else {
        throw err;
      }
    }

    const port = typeof address === 'object' && address ? address.port : 5000;
    localServerUrl = `http://127.0.0.1:${port}`;
    console.log(`[desktop] Embedded SalaryAll API + SQLite running at ${localServerUrl}`);
    return localServerUrl;
  } catch (err) {
    console.error('[desktop] Failed to start embedded backend:', err);
    return null;
  }
}

function sendUpdateStatus(payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('updater:status', payload);
  }
}

function configureAutoUpdater() {
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('checking-for-update', () => {
    sendUpdateStatus({ state: 'checking', message: 'Checking for updates...' });
  });

  autoUpdater.on('update-available', (info) => {
    sendUpdateStatus({
      state: 'available',
      version: info.version,
      releaseDate: info.releaseDate,
      releaseNotes:
        typeof info.releaseNotes === 'string'
          ? info.releaseNotes
          : Array.isArray(info.releaseNotes)
            ? info.releaseNotes.map((n) => n.note || '').join('\n')
            : '',
      message: `Update v${info.version} is available.`,
    });
  });

  autoUpdater.on('update-not-available', (info) => {
    sendUpdateStatus({
      state: 'not-available',
      version: info?.version || app.getVersion(),
      message: 'You are running the latest version.',
    });
  });

  autoUpdater.on('download-progress', (progress) => {
    sendUpdateStatus({
      state: 'downloading',
      percent: Math.round(progress.percent || 0),
      bytesPerSecond: progress.bytesPerSecond || 0,
      transferred: progress.transferred || 0,
      total: progress.total || 0,
      message: `Downloading update (${Math.round(progress.percent || 0)}%)...`,
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    sendUpdateStatus({
      state: 'downloaded',
      version: info.version,
      message: `Update v${info.version} downloaded and ready to install.`,
    });
  });

  autoUpdater.on('error', (err) => {
    sendUpdateStatus({
      state: 'error',
      message: err?.message || 'Unable to check for updates.',
    });
  });
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1080,
    minHeight: 720,
    title: 'SalaryAll Payroll',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  mainWindow.setMenuBarVisibility(false);
  mainWindow.removeMenu();

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    if (errorCode === -3) return;
    const fallbackHtml = `
      <!doctype html>
      <html>
        <body style="font-family: system-ui, sans-serif; padding: 32px; color: #0f172a; background: #f8fafc;">
          <h2 style="margin: 0 0 8px;">Unable to load SalaryAll interface</h2>
          <p style="margin: 0 0 12px; color: #475569; font-size: 14px;">${errorDescription} (${errorCode})</p>
          <code style="display: block; padding: 10px; background: #e2e8f0; border-radius: 6px; font-size: 12px;">${validatedURL}</code>
        </body>
      </html>`;
    mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(fallbackHtml)}`);
  });

  if (app.isPackaged) {
    const indexPath = path.join(__dirname, 'dist-frontend', 'index.html');
    if (fs.existsSync(indexPath)) {
      mainWindow.loadFile(indexPath);
    } else {
      const missingHtml = `
        <!doctype html>
        <html>
          <body style="font-family: system-ui, sans-serif; padding: 32px; color: #0f172a; background: #f8fafc;">
            <h2 style="margin: 0 0 8px;">Frontend bundle missing</h2>
            <p style="margin: 0; color: #475569; font-size: 14px;">Expected file at: ${indexPath}</p>
          </body>
        </html>`;
      mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(missingHtml)}`);
    }
  } else {
    const devUrl = process.env.ELECTRON_START_URL || 'http://localhost:3000';
    mainWindow.loadURL(devUrl);
  }
}

app.whenReady().then(async () => {
  if (process.platform !== 'darwin') {
    Menu.setApplicationMenu(null);
  }
  await startEmbeddedServer();
  configureAutoUpdater();

  ipcMain.handle('app:get-version', () => app.getVersion());
  ipcMain.handle('app:get-server-url', () => localServerUrl);

  ipcMain.handle('updater:check', async () => {
    if (!app.isPackaged) {
      const devStatus = {
        state: 'dev-disabled',
        version: app.getVersion(),
        message: 'Dev mode: updater disabled until packaged.',
      };
      sendUpdateStatus(devStatus);
      return devStatus;
    }
    try {
      const result = await autoUpdater.checkForUpdates();
      return { ok: true, version: result?.updateInfo?.version || app.getVersion() };
    } catch (err) {
      const errStatus = { state: 'error', message: err?.message || 'Update check failed' };
      sendUpdateStatus(errStatus);
      return errStatus;
    }
  });

  ipcMain.handle('updater:download', async () => {
    if (!app.isPackaged) {
      return { ok: false, message: 'Dev mode: updater disabled until packaged.' };
    }
    await autoUpdater.downloadUpdate();
    return { ok: true };
  });

  ipcMain.handle('updater:quit-and-install', () => {
    if (app.isPackaged) {
      autoUpdater.quitAndInstall(false, true);
    }
  });

  ipcMain.handle('file:save-pdf', async (_event, { filename, arrayBuffer }) => {
    const safeName = path.basename(String(filename || 'payslip.pdf')).replace(/[^a-zA-Z0-9._-]/g, '_');
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Save Official Payslip PDF',
      defaultPath: safeName,
      filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
    });
    if (result.canceled || !result.filePath) {
      return { saved: false, canceled: true };
    }
    await fs.promises.writeFile(result.filePath, Buffer.from(arrayBuffer));
    return { saved: true, filePath: result.filePath };
  });

  createMainWindow();

  if (app.isPackaged) {
    setTimeout(() => {
      autoUpdater.checkForUpdates().catch(() => {});
    }, 4000);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('before-quit', () => {
  if (embeddedServer) {
    try {
      embeddedServer.close();
    } catch {
      // Ignore shutdown error
    }
    embeddedServer = null;
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
