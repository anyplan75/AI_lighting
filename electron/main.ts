/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import { app, BrowserWindow, ipcMain } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createArtNetSender, type ArtNetProfileConfig } from './artnet';
import { createOscBridge, DEFAULT_OSC_LISTEN_PORT } from './osc';
import { createCompanionServer } from './companionServer';
import { oscAddressToCommand } from '../src/companion/oscMap';
import { createIoHub } from './ioHub';
import {
  getSharedState,
  patchSharedState,
  type SharedSyncPatch,
} from './sharedStore';
import { recommendPlacement } from './ai/recommend';
import {
  ensureSecretsDir,
  hasLlmApiKey,
  loadLlmApiKey,
  loadOrCreateCompanionToken,
  saveLlmApiKey,
} from './secrets';
import { log } from './logger';
import { initAppLogin, loginOrRegister } from './appLogin';
import { AudioSyncClient } from './audioSyncClient';
import type { AudioZone } from '../src/audioSync/types';
import type {
  InventoryDb,
  LlmSettings,
  StageForm,
} from '../src/inventory/types';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const audioSyncClient = new AudioSyncClient();

process.env.DIST = path.join(__dirname, '../dist');
process.env.VITE_PUBLIC = app.isPackaged
  ? process.env.DIST
  : path.join(__dirname, '../public');

const VITE_DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL;

let liveWindow: BrowserWindow | null = null;
let setupWindow: BrowserWindow | null = null;

const artnet = createArtNetSender();
const osc = createOscBridge();
const ioHub = createIoHub({ artnet, osc });

function broadcastAudioSync(channel: string, payload: unknown) {
  for (const win of BrowserWindow.getAllWindows()) {
    win.webContents.send(channel, payload);
  }
}

function broadcastCompanionCommand(cmd: Record<string, unknown>) {
  const seq = (getSharedState().companionSeq ?? 0) + 1;
  patchSharedState({
    companionSeq: seq,
    companionCommand: cmd,
  });
  const payload = { seq, command: cmd };
  for (const win of BrowserWindow.getAllWindows()) {
    if (win.isDestroyed()) continue;
    win.webContents.send('companion:command', payload);
  }
  broadcastStore();
}

function sendOscTally(tally: Record<string, unknown>) {
  // 로컬 루프백 Tally (외부 모니터/비트포커스 등)
  const host = process.env.COMPANION_TALLY_HOST || '127.0.0.1';
  const port = Number(process.env.COMPANION_TALLY_PORT || 9001);
  try {
    osc.send(host, port, '/ailighting/tally/blackout', [
      tally.blackout ? 1 : 0,
    ]);
    osc.send(host, port, '/ailighting/tally/safe', [tally.safeLook ? 1 : 0]);
    osc.send(host, port, '/ailighting/tally/hold', [tally.hold ? 1 : 0]);
    osc.send(host, port, '/ailighting/tally/mode', [
      tally.activeMode === 'timeline'
        ? 1
        : tally.activeMode === 'section'
          ? 2
          : 3,
    ]);
    osc.send(host, port, '/ailighting/tally/master', [
      Number(tally.masterDimmer) || 0,
    ]);
    osc.send(host, port, '/ailighting/tally/failover', [
      tally.failoverActive ? 1 : 0,
    ]);
  } catch {
    /* tally best-effort */
  }
}

let companionToken = '';

const companion = createCompanionServer({
  getTallyExtras: () => ({
    artnetRunning: artnet.running,
    artnetFrames: artnet.stats.frames,
    artnetPackets: artnet.stats.packets,
    artnetLastError: artnet.stats.lastError,
    outputMode: ioHub.getOutputMode().mode,
  }),
  dispatchCommand: (cmd) => broadcastCompanionCommand(cmd),
  onTally: sendOscTally,
  getToken: () => companionToken,
});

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
  fs.mkdirSync(path.join(dir, 'patch'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'artnet'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'inventory'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'stage'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'ai'), { recursive: true });
  ensureSecretsDir(dir);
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
  const root = dataDir();
  initAppLogin(root);
  companionToken = loadOrCreateCompanionToken(root);
  await artnet.start();
  // OSC 기본 127.0.0.1:43710. LAN이 필요하면 OSC_BIND=0.0.0.0
  const oscBind = process.env.OSC_BIND?.trim() || '127.0.0.1';
  await osc.start(
    Number(process.env.OSC_LISTEN_PORT || DEFAULT_OSC_LISTEN_PORT),
    oscBind,
  );
  // Companion 기본 LAN(0.0.0.0). 로컬만이면 COMPANION_BIND=127.0.0.1
  const companionBind = process.env.COMPANION_BIND?.trim() || '0.0.0.0';
  await companion.start(
    Number(process.env.COMPANION_PORT || 3920),
    companionBind,
  );
  log.info(
    `[보안] Companion 토큰 준비됨 (userData/.../secrets/companion-token). bind=${companionBind}:${companion.port} remote=/remote/ OSC bind=${oscBind}`,
  );

  // Companion OSC 주소 (/ailighting/*) — ioHub·Ableton/Resolume와 공존
  osc.addMessageHandler((address, args) => {
    const cmd = oscAddressToCommand(address, args);
    if (cmd) {
      broadcastCompanionCommand(cmd);
      companion.publishTally();
    }
  });

  audioSyncClient.onMessage = (message) => {
    broadcastAudioSync('audio-sync:message', message);
  };
  audioSyncClient.onStatus = (status) => {
    broadcastAudioSync('audio-sync:status', status);
    const shared = getSharedState();
    patchSharedState({
      audioSyncStatus: {
        ...shared.audioSyncStatus,
        connection: status.connection,
        lastError: status.lastError,
      },
    });
  };

  ipcMain.handle('audio-sync:connect', async (_evt, url: string) => {
    audioSyncClient.connect(typeof url === 'string' ? url : '');
    return audioSyncClient.getStatus();
  });
  ipcMain.handle('audio-sync:disconnect', async () => {
    audioSyncClient.disconnect();
    return audioSyncClient.getStatus();
  });
  ipcMain.handle('audio-sync:status', async () => audioSyncClient.getStatus());
  ipcMain.handle(
    'audio-sync:manual-override',
    async (_evt, payload: { zone?: AudioZone; holdMs?: number }) => {
      const zone = payload?.zone;
      if (
        zone !== 'BACK_WASH' &&
        zone !== 'MOVING_HEAD' &&
        zone !== 'FX_STROBE' &&
        zone !== 'KEY_LIGHT'
      ) {
        return { ok: false };
      }
      const holdMs =
        typeof payload.holdMs === 'number' && payload.holdMs > 0
          ? payload.holdMs
          : 10_000;
      return { ok: audioSyncClient.sendManualOverride(zone, holdMs) };
    },
  );

  ipcMain.handle('window:open-setup', async () => {
    createSetupWindow();
  });

  ipcMain.handle('backend:status', async () => ({
    artnet: artnet.running,
    osc: osc.running,
    http: companion.running,
    companionPort: companion.port,
    artnetStats: artnet.stats,
    artnetLastFrame: artnet.getLastFrame(),
    outputMode: ioHub.getOutputMode(),
  }));

  /** Companion 토큰·LAN 원격 URL — Setup UI용. 토큰을 로그/원격 채널에 넣지 말 것 */
  ipcMain.handle('app:login', async (_evt, payload: { name?: string; phone?: string; password?: string }) => {
    initAppLogin(dataDir());
    return loginOrRegister(payload || {});
  });

  ipcMain.handle('companion:get-token', async () => {
    const port = companion.port;
    const lanUrls: string[] = [];
    for (const list of Object.values(os.networkInterfaces())) {
      if (!list) continue;
      for (const info of list) {
        const family = String(info.family);
        if (info.internal || (family !== 'IPv4' && family !== '4')) continue;
        lanUrls.push(`http://${info.address}:${port}/remote/`);
      }
    }
    return {
      token: companionToken,
      port,
      bindHost: companion.bindHost,
      remotePath: '/remote/',
      lanUrls,
      localUrl: `http://127.0.0.1:${port}/remote/`,
    };
  });

  ipcMain.handle('artnet:last-frame', async () => artnet.getLastFrame());

  ipcMain.handle(
    'companion:publish-tally-hints',
    async (_event, patch: SharedSyncPatch) => {
      patchSharedState(patch ?? {});
      companion.publishTally();
      // tally는 원격만 갱신한다. 전체 공유 상태를 Live/Setup에 다시 방송하면
      // 0.08초마다 화면이 다시 그려져 클릭이 밀린다.
      return getSharedState();
    },
  );

  ipcMain.handle('store:get', async () => getSharedState());

  ipcMain.handle(
    'store:patch',
    async (event, patch: SharedSyncPatch) => {
      const next = patchSharedState(patch ?? {});
      broadcastStore(event.sender);

      // Art-Net 프로파일·출력 모드 즉시 반영
      if (patch?.artNetProfiles || patch?.activeArtNetProfileId || patch?.outputRouting) {
        const state = getSharedState();
        const profiles = (state.artNetProfiles ?? []) as ArtNetProfileConfig[];
        const id =
          state.outputRouting?.activeArtNetProfileId ||
          state.activeArtNetProfileId;
        const profile = profiles.find((p) => p.id === id);
        if (profile) ioHub.applyArtNetProfile(profile);
        if (state.outputRouting) {
          ioHub.setOutputMode(
            state.outputRouting.mode,
            state.outputRouting.consoleTarget,
          );
        }
      }
      return next;
    },
  );

  ipcMain.handle(
    'artnet:send-frame',
    async (_event, universes: Record<string, number[]>) => {
      return ioHub.sendDmxFrame(universes ?? {});
    },
  );

  ipcMain.handle(
    'artnet:set-profile',
    async (_event, profile: ArtNetProfileConfig) => {
      ioHub.applyArtNetProfile(profile);
      return artnet.getProfile();
    },
  );

  ipcMain.handle(
    'output:set-mode',
    async (
      _event,
      payload: {
        mode: 'direct' | 'console' | 'parallel';
        consoleTarget: 'none' | 'titan' | 'ma2';
      },
    ) => {
      ioHub.setOutputMode(payload.mode, payload.consoleTarget);
      return ioHub.getOutputMode();
    },
  );

  ipcMain.handle(
    'console:titan-fire',
    async (_event, payload: { userNumber: number; level?: number }) => {
      return ioHub.fireTitanCue(payload.userNumber, payload.level ?? 1);
    },
  );

  ipcMain.handle(
    'console:ma2-telnet',
    async (_event, line: string) => {
      return ioHub.sendMa2Telnet(line);
    },
  );

  ipcMain.handle(
    'console:ma2-osc',
    async (
      _event,
      payload: { address: string; args: Array<number | string> },
    ) => {
      return ioHub.sendMa2Osc(payload.address, payload.args);
    },
  );

  ipcMain.handle(
    'console:set-endpoints',
    async (
      _event,
      payload: Partial<{
        titanBaseUrl: string;
        ma2Host: string;
        ma2TelnetPort: number;
        ma2OscPort: number;
      }>,
    ) => {
      ioHub.setEndpoints(payload ?? {});
      return ioHub.getEndpoints();
    },
  );

  ipcMain.handle(
    'console:ma2-query',
    async (
      _event,
      payload: { lines: string[]; waitMs?: number },
    ) => {
      return ioHub.queryMa2Telnet(payload.lines ?? [], payload.waitMs);
    },
  );

  ipcMain.handle(
    'console:ma2-login-run',
    async (_event, payload: { commandLine?: string }) => {
      // 비밀번호는 main 환경변수만 사용 — 렌더러로 내려주지 않음
      return ioHub.ma2LoginAndRun(payload?.commandLine);
    },
  );

  ipcMain.handle('osc:drain', async () => ioHub.drainRecentOsc());
  ipcMain.handle('osc:drain-ma2', async () => ioHub.drainMa2Osc());

  ipcMain.handle(
    'artnet:rx-start',
    async (
      _event,
      payload?: { port?: number; bindHost?: string; sourceIp?: string | null },
    ) => {
      return ioHub.startArtNetRx(payload);
    },
  );

  ipcMain.handle('artnet:rx-stop', async () => ioHub.stopArtNetRx());
  ipcMain.handle('artnet:rx-drain', async () => ioHub.drainArtNetRx());
  ipcMain.handle('artnet:rx-stats', async () => ioHub.getArtNetRxStats());

  ipcMain.handle(
    'patch:save-json',
    async (_event, payload: { json: string; fileName?: string }) => {
      const name = payload.fileName ?? 'patch-sets.json';
      const target = path.join(dataDir(), 'patch', path.basename(name));
      fs.writeFileSync(target, payload.json, 'utf8');
      return { path: target };
    },
  );

  ipcMain.handle('patch:load-json', async (_event, fileName?: string) => {
    const name = fileName ?? 'patch-sets.json';
    const target = path.join(dataDir(), 'patch', path.basename(name));
    if (!fs.existsSync(target)) return null;
    return fs.readFileSync(target, 'utf8');
  });

  ipcMain.handle(
    'artnet:save-profiles',
    async (_event, payload: { json: string }) => {
      const target = path.join(dataDir(), 'artnet', 'profiles.json');
      fs.writeFileSync(target, payload.json, 'utf8');
      return { path: target };
    },
  );

  ipcMain.handle('artnet:load-profiles', async () => {
    const target = path.join(dataDir(), 'artnet', 'profiles.json');
    if (!fs.existsSync(target)) return null;
    return fs.readFileSync(target, 'utf8');
  });

  ipcMain.handle(
    'inventory:save-json',
    async (_event, payload: { json: string }) => {
      const target = path.join(dataDir(), 'inventory', 'inventory.json');
      fs.writeFileSync(target, payload.json, 'utf8');
      return { path: target };
    },
  );

  ipcMain.handle('inventory:load-json', async () => {
    const target = path.join(dataDir(), 'inventory', 'inventory.json');
    if (!fs.existsSync(target)) return null;
    return fs.readFileSync(target, 'utf8');
  });

  ipcMain.handle(
    'stage:save-form',
    async (_event, payload: { json: string }) => {
      const target = path.join(dataDir(), 'stage', 'form.json');
      fs.writeFileSync(target, payload.json, 'utf8');
      return { path: target };
    },
  );

  ipcMain.handle('stage:load-form', async () => {
    const target = path.join(dataDir(), 'stage', 'form.json');
    if (!fs.existsSync(target)) return null;
    return fs.readFileSync(target, 'utf8');
  });

  ipcMain.handle(
    'ai:save-settings',
    async (_event, payload: { json: string }) => {
      const target = path.join(dataDir(), 'ai', 'llm-settings.json');
      fs.writeFileSync(target, payload.json, 'utf8');
      return { path: target };
    },
  );

  ipcMain.handle('ai:load-settings', async () => {
    const target = path.join(dataDir(), 'ai', 'llm-settings.json');
    if (!fs.existsSync(target)) return null;
    return fs.readFileSync(target, 'utf8');
  });

  ipcMain.handle(
    'ai:save-placement',
    async (_event, payload: { json: string }) => {
      const target = path.join(dataDir(), 'ai', 'placement.json');
      fs.writeFileSync(target, payload.json, 'utf8');
      return { path: target };
    },
  );

  ipcMain.handle('ai:load-placement', async () => {
    const target = path.join(dataDir(), 'ai', 'placement.json');
    if (!fs.existsSync(target)) return null;
    return fs.readFileSync(target, 'utf8');
  });

  /** API 키는 userData/ai-lighting/secrets 에만 (0o600). 평문 IPC 로드 금지 */
  ipcMain.handle('ai:save-api-key', async (_event, key: string) => {
    const ok = saveLlmApiKey(dataDir(), key ?? '');
    return { hasApiKey: ok };
  });

  ipcMain.handle('ai:clear-api-key', async () => {
    saveLlmApiKey(dataDir(), '');
    return { hasApiKey: false };
  });

  ipcMain.handle('ai:has-api-key', async () => ({
    hasApiKey: hasLlmApiKey(dataDir()),
  }));

  /**
   * AI 배치 추천 — 프롬프트·규칙 폴백·외부 LLM 호출은 main만.
   * 렌더러에는 결과 DTO만 반환 (키·프롬프트 미포함).
   */
  ipcMain.handle(
    'ai:recommend-placement',
    async (
      _event,
      payload: {
        inventory: InventoryDb;
        stage: StageForm;
        settings: Pick<LlmSettings, 'provider' | 'endpoint' | 'model'>;
        forceRules?: boolean;
        timeoutMs?: number;
      },
    ) => {
      const settings: LlmSettings = {
        provider: payload.settings?.provider ?? 'none',
        endpoint: payload.settings?.endpoint ?? '',
        model: payload.settings?.model ?? '',
        hasApiKey: hasLlmApiKey(dataDir()),
      };
      const apiKey =
        settings.provider === 'openai-compatible'
          ? loadLlmApiKey(dataDir())
          : null;
      return recommendPlacement({
        inventory: payload.inventory,
        stage: payload.stage,
        settings,
        apiKey,
        forceRules: payload.forceRules,
        timeoutMs: payload.timeoutMs,
      });
    },
  );

  ipcMain.handle(
    'audio:save-buffer',
    async (
      _event,
      payload: { fileName: string; data: ArrayBuffer; storageKey?: string },
    ) => {
      const safeName = path.basename(payload.fileName);
      const rawKey = payload.storageKey
        ? path.basename(payload.storageKey)
        : 'current';
      const key = rawKey.replace(/[^a-zA-Z0-9._-]+/g, '_') || 'current';
      const writeOne = (storageKey: string) => {
        const target = path.join(dataDir(), 'audio', storageKey);
        const metaPath = path.join(dataDir(), 'audio', `${storageKey}.meta.json`);
        fs.writeFileSync(target, Buffer.from(payload.data));
        fs.writeFileSync(
          metaPath,
          JSON.stringify({
            fileName: safeName,
            savedAt: new Date().toISOString(),
          }),
        );
      };
      writeOne(key);
      if (key !== 'current') writeOne('current');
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
  await companion.stop();
  if (process.platform !== 'darwin') app.quit();
});
