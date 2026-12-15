import { contextBridge, ipcRenderer } from 'electron';
import type { SharedSyncPatch, SharedSyncState } from './sharedStore';
import type { ArtNetProfileConfig } from './artnet';

export type AiLightingApi = {
  openSetupWindow: () => Promise<void>;
  getBackendStatus: () => Promise<{
    artnet: boolean;
    osc: boolean;
    http: boolean;
    artnetStats?: { frames: number; packets: number; lastError: string | null };
    outputMode?: {
      mode: 'direct' | 'console' | 'parallel';
      consoleTarget: 'none' | 'titan' | 'ma2';
    };
  }>;
  getSharedState: () => Promise<SharedSyncState>;
  patchSharedState: (patch: SharedSyncPatch) => Promise<SharedSyncState>;
  onSharedState: (cb: (state: SharedSyncState) => void) => () => void;
  saveAudioBuffer: (
    fileName: string,
    data: ArrayBuffer,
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
  drainOsc: () => Promise<
    Array<{ address: string; args: unknown[]; at: number }>
  >;
  savePatchJson: (
    json: string,
    fileName?: string,
  ) => Promise<{ path: string }>;
  loadPatchJson: (fileName?: string) => Promise<string | null>;
  saveArtNetProfilesJson: (json: string) => Promise<{ path: string }>;
  loadArtNetProfilesJson: () => Promise<string | null>;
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
  saveAudioBuffer: (fileName, data) =>
    ipcRenderer.invoke('audio:save-buffer', { fileName, data }),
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
  drainOsc: () => ipcRenderer.invoke('osc:drain'),
  savePatchJson: (json, fileName) =>
    ipcRenderer.invoke('patch:save-json', { json, fileName }),
  loadPatchJson: (fileName) => ipcRenderer.invoke('patch:load-json', fileName),
  saveArtNetProfilesJson: (json) =>
    ipcRenderer.invoke('artnet:save-profiles', { json }),
  loadArtNetProfilesJson: () => ipcRenderer.invoke('artnet:load-profiles'),
};

contextBridge.exposeInMainWorld('aiLighting', api);
