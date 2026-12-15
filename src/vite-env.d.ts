/// <reference types="vite/client" />

import type { SharedSyncPatch, SharedSyncState } from './shared/types';

declare global {
  interface Window {
    aiLighting?: {
      openSetupWindow: () => Promise<void>;
      getBackendStatus: () => Promise<{
        artnet: boolean;
        osc: boolean;
        http: boolean;
      }>;
      getSharedState?: () => Promise<SharedSyncState>;
      patchSharedState?: (patch: SharedSyncPatch) => Promise<SharedSyncState>;
      onSharedState?: (cb: (state: SharedSyncState) => void) => () => void;
      saveAudioBuffer?: (
        fileName: string,
        data: ArrayBuffer,
      ) => Promise<{ storageKey: string; fileName: string }>;
      loadAudioBuffer?: (
        storageKey: string,
      ) => Promise<{ fileName: string; data: ArrayBuffer } | null>;
      saveAnalysisJson?: (
        json: string,
        fileName?: string,
      ) => Promise<{ path: string }>;
      loadAnalysisJson?: (fileName?: string) => Promise<string | null>;
      saveCuesJson?: (
        json: string,
        fileName?: string,
      ) => Promise<{ path: string }>;
      loadCuesJson?: (fileName?: string) => Promise<string | null>;
    };
  }
}

export {};
