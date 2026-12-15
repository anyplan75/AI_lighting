import { contextBridge, ipcRenderer } from 'electron';

export type AiLightingApi = {
  openSetupWindow: () => Promise<void>;
  getBackendStatus: () => Promise<{
    artnet: boolean;
    osc: boolean;
    http: boolean;
  }>;
};

const api: AiLightingApi = {
  openSetupWindow: () => ipcRenderer.invoke('window:open-setup'),
  getBackendStatus: () => ipcRenderer.invoke('backend:status'),
};

contextBridge.exposeInMainWorld('aiLighting', api);
