import { app, BrowserWindow, ipcMain } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createArtNetSender } from './artnet';
import { createOscBridge } from './osc';
import { createHttpStatusServer } from './http';
import {
  getSharedState,
  patchSharedState,
  type SharedSyncPatch,
} from './sharedStore';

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
  const mjs = path.join(__dirname, 'preload.mjs');
  const js = path.join(__dirname, 'preload.js');
  return fs.existsSync(mjs) ? mjs : js;
}

function dataDir(): string {
  const dir = path.join(app.getPath('userData'), 'ai-lighting');
  fs.mkdirSync(dir, { recursive: true });
  fs.mkdirSync(path.join(dir, 'audio'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'analysis'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'cues'), { recursive: true });
  return dir;
}

function broadcastStore(except?: Electron.WebContents) {
  const payload = getSharedState();
  for (const win of BrowserWindow.getAllWindows()) {
    if (win.isDestroyed()) continue;
    if (except && win.webContents.id === except.id) continue;
    win.webContents.send('store:changed', payload);
  }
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
  dataDir();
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

  ipcMain.handle('store:get', async () => getSharedState());

  ipcMain.handle(
    'store:patch',
    async (event, patch: SharedSyncPatch) => {
      const next = patchSharedState(patch ?? {});
      broadcastStore(event.sender);
      return next;
    },
  );

  ipcMain.handle(
    'audio:save-buffer',
    async (_event, payload: { fileName: string; data: ArrayBuffer }) => {
      const key = 'current';
      const safeName = path.basename(payload.fileName);
      const target = path.join(dataDir(), 'audio', key);
      const metaPath = path.join(dataDir(), 'audio', `${key}.meta.json`);
      fs.writeFileSync(target, Buffer.from(payload.data));
      fs.writeFileSync(
        metaPath,
        JSON.stringify({ fileName: safeName, savedAt: new Date().toISOString() }),
      );
      return { storageKey: key, fileName: safeName };
    },
  );

  ipcMain.handle('audio:load-buffer', async (_event, storageKey: string) => {
    const key = storageKey || 'current';
    const target = path.join(dataDir(), 'audio', key);
    const metaPath = path.join(dataDir(), 'audio', `${key}.meta.json`);
    if (!fs.existsSync(target)) return null;
    const data = fs.readFileSync(target);
    let fileName = key;
    if (fs.existsSync(metaPath)) {
      try {
        fileName = JSON.parse(fs.readFileSync(metaPath, 'utf8')).fileName ?? key;
      } catch {
        /* ignore */
      }
    }
    return {
      fileName,
      data: data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    };
  });

  ipcMain.handle(
    'analysis:save-json',
    async (_event, payload: { json: string; fileName?: string }) => {
      const name = payload.fileName ?? 'latest.json';
      const target = path.join(dataDir(), 'analysis', path.basename(name));
      fs.writeFileSync(target, payload.json, 'utf8');
      return { path: target };
    },
  );

  ipcMain.handle('analysis:load-json', async (_event, fileName?: string) => {
    const name = fileName ?? 'latest.json';
    const target = path.join(dataDir(), 'analysis', path.basename(name));
    if (!fs.existsSync(target)) return null;
    return fs.readFileSync(target, 'utf8');
  });

  ipcMain.handle(
    'cues:save-json',
    async (_event, payload: { json: string; fileName?: string }) => {
      const name = payload.fileName ?? 'latest.json';
      const target = path.join(dataDir(), 'cues', path.basename(name));
      fs.writeFileSync(target, payload.json, 'utf8');
      return { path: target };
    },
  );

  ipcMain.handle('cues:load-json', async (_event, fileName?: string) => {
    const name = fileName ?? 'latest.json';
    const target = path.join(dataDir(), 'cues', path.basename(name));
    if (!fs.existsSync(target)) return null;
    return fs.readFileSync(target, 'utf8');
  });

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
