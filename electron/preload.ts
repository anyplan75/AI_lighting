import { contextBridge, ipcRenderer } from 'electron';
import type { SharedSyncPatch, SharedSyncState } from './sharedStore';

export type AiLightingApi = {
  openSetupWindow: () => Promise<void>;
  getBackendStatus: () => Promise<{
    artnet: boolean;
    osc: boolean;
    http: boolean;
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
};

contextBridge.exposeInMainWorld('aiLighting', api);
