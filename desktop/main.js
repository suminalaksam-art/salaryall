const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const fs = require('fs');
const path = require('path');
const { autoUpdater } = require('electron-updater');

let mainWindow = null;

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
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    if (errorCode === -3) return; // Ignore aborted navigations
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

app.whenReady().then(() => {
  configureAutoUpdater();
  createMainWindow();

  ipcMain.handle('app:get-version', () => app.getVersion());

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

  if (app.isPackaged) {
    setTimeout(() => {
      autoUpdater.checkForUpdates().catch(() => {});
    }, 4000);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
