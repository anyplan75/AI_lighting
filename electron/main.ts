import { app, BrowserWindow, ipcMain } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createArtNetSender } from './artnet';
import { createOscBridge } from './osc';
import { createHttpStatusServer } from './http';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

process.env.DIST = path.join(__dirname, '../dist');
process.env.VITE_PUBLIC = app.isPackaged
  ? process.env.DIST
  : path.join(__dirname, '../public');

const VITE_DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL;

let liveWindow: BrowserWindow | null = null;
let setupWindow: BrowserWindow | null = null;

const artnet = createArtNetSender();
const osc = createOscBridge();
const httpServer = createHttpStatusServer();

function preloadPath(): string {
  // vite-plugin-electron 산출물: dist-electron/preload.mjs (또는 .js)
  const mjs = path.join(__dirname, 'preload.mjs');
  const js = path.join(__dirname, 'preload.js');
  return fs.existsSync(mjs) ? mjs : js;
}

function createLiveWindow() {
  liveWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 720,
    title: 'AI Lighting — Live',
    backgroundColor: '#0b0f14',
    webPreferences: {
      preload: preloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (VITE_DEV_SERVER_URL) {
    liveWindow.loadURL(VITE_DEV_SERVER_URL);
  } else {
    liveWindow.loadFile(path.join(process.env.DIST!, 'index.html'));
  }

  liveWindow.on('closed', () => {
    liveWindow = null;
  });
}

function createSetupWindow() {
  if (setupWindow && !setupWindow.isDestroyed()) {
    setupWindow.focus();
    return;
  }

  setupWindow = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 960,
    minHeight: 640,
    title: 'AI Lighting — Setup & Stage',
    backgroundColor: '#0b0f14',
    webPreferences: {
      preload: preloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const setupHash = '#/setup';
  if (VITE_DEV_SERVER_URL) {
    setupWindow.loadURL(`${VITE_DEV_SERVER_URL}${setupHash}`);
  } else {
    setupWindow.loadFile(path.join(process.env.DIST!, 'index.html'), {
      hash: '/setup',
    });
  }

  setupWindow.on('closed', () => {
    setupWindow = null;
  });
}

app.whenReady().then(async () => {
  await artnet.start();
  await osc.start();
  await httpServer.start(3920);

  ipcMain.handle('window:open-setup', async () => {
    createSetupWindow();
  });

  ipcMain.handle('backend:status', async () => ({
    artnet: artnet.running,
    osc: osc.running,
    http: httpServer.running,
  }));

  createLiveWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createLiveWindow();
  });
});

app.on('window-all-closed', async () => {
  await artnet.stop();
  await osc.stop();
  await httpServer.stop();
  if (process.platform !== 'darwin') app.quit();
});
