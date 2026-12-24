/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import { contextBridge, ipcRenderer } from 'electron';
import type { SharedSyncPatch, SharedSyncState } from './sharedStore';
import type { ArtNetProfileConfig } from './artnet';

export type AiLightingApi = {
  openSetupWindow: () => Promise<void>;
  getBackendStatus: () => Promise<{
    artnet: boolean;
    osc: boolean;
    http: boolean;
    companionPort?: number;
    artnetStats?: { frames: number; packets: number; lastError: string | null };
    artnetLastFrame?: {
      at: number;
      universes: Record<string, number[]>;
      packetBytes: number;
      destinations: string[];
      profileId: string;
      profileName: string;
    } | null;
    outputMode?: {
      mode: 'direct' | 'console' | 'parallel';
      consoleTarget: 'none' | 'titan' | 'ma2';
    };
  }>;
  getSharedState: () => Promise<SharedSyncState>;
  patchSharedState: (patch: SharedSyncPatch) => Promise<SharedSyncState>;
  onSharedState: (cb: (state: SharedSyncState) => void) => () => void;
  onCompanionCommand: (
    cb: (payload: { seq: number; command: Record<string, unknown> }) => void,
  ) => () => void;
  publishTallyHints: (patch: SharedSyncPatch) => Promise<SharedSyncState>;
  getArtNetLastFrame: () => Promise<{
    at: number;
    universes: Record<string, number[]>;
    packetBytes: number;
    destinations: string[];
    profileId: string;
    profileName: string;
  } | null>;
  saveAudioBuffer: (
    fileName: string,
    data: ArrayBuffer,
    storageKey?: string,
  ) => Promise<{ storageKey: string; fileName: string }>;
  loadAudioBuffer: (
    storageKey: string,
  ) => Promise<{ fileName: string; data: ArrayBuffer } | null>;
  saveAnalysisJson: (
    json: string,
    fileName?: string,
  ) => Promise<{ path: string }>;
  loadAnalysisJson: (fileName?: string) => Promise<string | null>;
  saveCuesJson: (
    json: string,
    fileName?: string,
  ) => Promise<{ path: string }>;
  loadCuesJson: (fileName?: string) => Promise<string | null>;
  sendArtNetFrame: (
    universes: Record<string, number[]>,
  ) => Promise<{ sent: boolean; reason?: string; packets?: number }>;
  setArtNetProfile: (
    profile: ArtNetProfileConfig,
  ) => Promise<ArtNetProfileConfig | null>;
  setOutputMode: (
    mode: 'direct' | 'console' | 'parallel',
    consoleTarget: 'none' | 'titan' | 'ma2',
  ) => Promise<{
    mode: 'direct' | 'console' | 'parallel';
    consoleTarget: 'none' | 'titan' | 'ma2';
  }>;
  fireTitanCue: (
    userNumber: number,
    level?: number,
  ) => Promise<{ ok: boolean; detail: string }>;
  sendMa2Telnet: (line: string) => Promise<{ ok: boolean; detail: string }>;
  sendMa2Osc: (
    address: string,
    args: Array<number | string>,
  ) => Promise<{ ok: boolean; detail: string }>;
  setConsoleEndpoints: (payload: {
    titanBaseUrl?: string;
    ma2Host?: string;
    ma2TelnetPort?: number;
    ma2OscPort?: number;
  }) => Promise<{
    titanBaseUrl: string;
    ma2Host: string;
    ma2TelnetPort: number;
    ma2OscPort: number;
  }>;
  queryMa2Telnet: (
    lines: string[],
    waitMs?: number,
  ) => Promise<{ ok: boolean; detail: string; response: string }>;
  ma2LoginAndRun: (
    commandLine?: string,
  ) => Promise<{ ok: boolean; detail: string; response: string }>;
  drainOsc: () => Promise<
    Array<{ address: string; args: unknown[]; at: number }>
  >;
  drainMa2Osc: () => Promise<
    Array<{ address: string; args: unknown[]; at: number }>
  >;
  startArtNetRx: (payload?: {
    port?: number;
    bindHost?: string;
    sourceIp?: string | null;
  }) => Promise<{ running: boolean; stats: { packets: number; lastError: string | null } }>;
  stopArtNetRx: () => Promise<{ running: boolean }>;
  drainArtNetRx: () => Promise<
    Array<{
      at: number;
      from: string;
      net: number;
      subnet: number;
      universe: number;
      sequence: number;
      data: number[];
    }>
  >;
  getArtNetRxStats: () => Promise<{
    running: boolean;
    packets: number;
    lastError: string | null;
  }>;
  savePatchJson: (
    json: string,
    fileName?: string,
  ) => Promise<{ path: string }>;
  loadPatchJson: (fileName?: string) => Promise<string | null>;
  saveArtNetProfilesJson: (json: string) => Promise<{ path: string }>;
  loadArtNetProfilesJson: () => Promise<string | null>;
  saveInventoryJson: (json: string) => Promise<{ path: string }>;
  loadInventoryJson: () => Promise<string | null>;
  saveStageFormJson: (json: string) => Promise<{ path: string }>;
  loadStageFormJson: () => Promise<string | null>;
  saveLlmSettingsJson: (json: string) => Promise<{ path: string }>;
  loadLlmSettingsJson: () => Promise<string | null>;
  savePlacementJson: (json: string) => Promise<{ path: string }>;
  loadPlacementJson: () => Promise<string | null>;
  saveLlmApiKey: (key: string) => Promise<{ hasApiKey: boolean }>;
  clearLlmApiKey: () => Promise<{ hasApiKey: boolean }>;
  hasLlmApiKey: () => Promise<{ hasApiKey: boolean }>;
  /** 배치 추천 — main에서만 LLM/규칙 실행. 키·프롬프트 미노출 */
  recommendPlacement: (payload: {
    inventory: unknown;
    stage: unknown;
    settings: { provider: string; endpoint: string; model: string };
    forceRules?: boolean;
    timeoutMs?: number;
  }) => Promise<unknown>;
  appLogin: (payload: { name: string; phone: string; password: string }) => Promise<{
    ok: boolean;
    token?: string;
    message?: string;
  }>;
  getCompanionToken: () => Promise<{
    token: string;
    port: number;
    bindHost?: string;
    remotePath?: string;
    lanUrls?: string[];
    localUrl?: string;
  }>;
  connectAudioSync: (url: string) => Promise<{
    connection: 'disconnected' | 'connecting' | 'connected';
    url: string;
    lastError: string | null;
    reconnectMs: number;
  }>;
  disconnectAudioSync: () => Promise<{
    connection: 'disconnected' | 'connecting' | 'connected';
    url: string;
    lastError: string | null;
    reconnectMs: number;
  }>;
  getAudioSyncStatus: () => Promise<{
    connection: 'disconnected' | 'connecting' | 'connected';
    url: string;
    lastError: string | null;
    reconnectMs: number;
  }>;
  sendAudioManualOverride: (
    zone: string,
    holdMs: number,
  ) => Promise<{ ok: boolean }>;
  onAudioSyncMessage: (cb: (message: unknown) => void) => () => void;
  onAudioSyncStatus: (
    cb: (status: {
      connection: 'disconnected' | 'connecting' | 'connected';
      url: string;
      lastError: string | null;
      reconnectMs: number;
    }) => void,
  ) => () => void;
};

const api: AiLightingApi = {
  openSetupWindow: () => ipcRenderer.invoke('window:open-setup'),
  getBackendStatus: () => ipcRenderer.invoke('backend:status'),
  getSharedState: () => ipcRenderer.invoke('store:get'),
  patchSharedState: (patch) => ipcRenderer.invoke('store:patch', patch),
  onSharedState: (cb) => {
    const handler = (_: Electron.IpcRendererEvent, state: SharedSyncState) => {
      cb(state);
    };
    ipcRenderer.on('store:changed', handler);
    return () => ipcRenderer.removeListener('store:changed', handler);
  },
  onCompanionCommand: (cb) => {
    const handler = (
      _: Electron.IpcRendererEvent,
      payload: { seq: number; command: Record<string, unknown> },
    ) => {
      cb(payload);
    };
    ipcRenderer.on('companion:command', handler);
    return () => ipcRenderer.removeListener('companion:command', handler);
  },
  publishTallyHints: (patch) =>
    ipcRenderer.invoke('companion:publish-tally-hints', patch),
  getArtNetLastFrame: () => ipcRenderer.invoke('artnet:last-frame'),
  saveAudioBuffer: (fileName, data, storageKey) =>
    ipcRenderer.invoke('audio:save-buffer', { fileName, data, storageKey }),
  loadAudioBuffer: (storageKey) =>
    ipcRenderer.invoke('audio:load-buffer', storageKey),
  saveAnalysisJson: (json, fileName) =>
    ipcRenderer.invoke('analysis:save-json', { json, fileName }),
  loadAnalysisJson: (fileName) =>
    ipcRenderer.invoke('analysis:load-json', fileName),
  saveCuesJson: (json, fileName) =>
    ipcRenderer.invoke('cues:save-json', { json, fileName }),
  loadCuesJson: (fileName) => ipcRenderer.invoke('cues:load-json', fileName),
  sendArtNetFrame: (universes) =>
    ipcRenderer.invoke('artnet:send-frame', universes),
  setArtNetProfile: (profile) =>
    ipcRenderer.invoke('artnet:set-profile', profile),
  setOutputMode: (mode, consoleTarget) =>
    ipcRenderer.invoke('output:set-mode', { mode, consoleTarget }),
  fireTitanCue: (userNumber, level) =>
    ipcRenderer.invoke('console:titan-fire', { userNumber, level }),
  sendMa2Telnet: (line) => ipcRenderer.invoke('console:ma2-telnet', line),
  sendMa2Osc: (address, args) =>
    ipcRenderer.invoke('console:ma2-osc', { address, args }),
  setConsoleEndpoints: (payload) =>
    ipcRenderer.invoke('console:set-endpoints', payload),
  queryMa2Telnet: (lines, waitMs) =>
    ipcRenderer.invoke('console:ma2-query', { lines, waitMs }),
  ma2LoginAndRun: (commandLine) =>
    ipcRenderer.invoke('console:ma2-login-run', { commandLine }),
  drainOsc: () => ipcRenderer.invoke('osc:drain'),
  drainMa2Osc: () => ipcRenderer.invoke('osc:drain-ma2'),
  startArtNetRx: (payload) => ipcRenderer.invoke('artnet:rx-start', payload),
  stopArtNetRx: () => ipcRenderer.invoke('artnet:rx-stop'),
  drainArtNetRx: () => ipcRenderer.invoke('artnet:rx-drain'),
  getArtNetRxStats: () => ipcRenderer.invoke('artnet:rx-stats'),
  savePatchJson: (json, fileName) =>
    ipcRenderer.invoke('patch:save-json', { json, fileName }),
  loadPatchJson: (fileName) => ipcRenderer.invoke('patch:load-json', fileName),
  saveArtNetProfilesJson: (json) =>
    ipcRenderer.invoke('artnet:save-profiles', { json }),
  loadArtNetProfilesJson: () => ipcRenderer.invoke('artnet:load-profiles'),
  saveInventoryJson: (json) =>
    ipcRenderer.invoke('inventory:save-json', { json }),
  loadInventoryJson: () => ipcRenderer.invoke('inventory:load-json'),
  saveStageFormJson: (json) => ipcRenderer.invoke('stage:save-form', { json }),
  loadStageFormJson: () => ipcRenderer.invoke('stage:load-form'),
  saveLlmSettingsJson: (json) =>
    ipcRenderer.invoke('ai:save-settings', { json }),
  loadLlmSettingsJson: () => ipcRenderer.invoke('ai:load-settings'),
  savePlacementJson: (json) =>
    ipcRenderer.invoke('ai:save-placement', { json }),
  loadPlacementJson: () => ipcRenderer.invoke('ai:load-placement'),
  saveLlmApiKey: (key) => ipcRenderer.invoke('ai:save-api-key', key),
  clearLlmApiKey: () => ipcRenderer.invoke('ai:clear-api-key'),
  hasLlmApiKey: () => ipcRenderer.invoke('ai:has-api-key'),
  recommendPlacement: (payload) =>
    ipcRenderer.invoke('ai:recommend-placement', payload),
  getCompanionToken: () => ipcRenderer.invoke('companion:get-token'),
  appLogin: (payload: { name: string; phone: string; password: string }) =>
    ipcRenderer.invoke('app:login', payload),
  connectAudioSync: (url: string) => ipcRenderer.invoke('audio-sync:connect', url),
  disconnectAudioSync: () => ipcRenderer.invoke('audio-sync:disconnect'),
  getAudioSyncStatus: () => ipcRenderer.invoke('audio-sync:status'),
  sendAudioManualOverride: (zone: string, holdMs: number) =>
    ipcRenderer.invoke('audio-sync:manual-override', { zone, holdMs }),
  onAudioSyncMessage: (cb: (message: unknown) => void) => {
    const handler = (_: Electron.IpcRendererEvent, message: unknown) => cb(message);
    ipcRenderer.on('audio-sync:message', handler);
    return () => ipcRenderer.removeListener('audio-sync:message', handler);
  },
  onAudioSyncStatus: (
    cb: (status: {
      connection: 'disconnected' | 'connecting' | 'connected';
      url: string;
      lastError: string | null;
      reconnectMs: number;
    }) => void,
  ) => {
    const handler = (
      _: Electron.IpcRendererEvent,
      status: {
        connection: 'disconnected' | 'connecting' | 'connected';
        url: string;
        lastError: string | null;
        reconnectMs: number;
      },
    ) => cb(status);
    ipcRenderer.on('audio-sync:status', handler);
    return () => ipcRenderer.removeListener('audio-sync:status', handler);
  },
};

contextBridge.exposeInMainWorld('aiLighting', api);
