/// <reference types="vite/client" />

import type { SharedSyncPatch, SharedSyncState } from './shared/types';
import type { ArtNetProfile } from './patch/types';

declare global {
  interface Window {
    aiLighting?: {
      openSetupWindow: () => Promise<void>;
      getBackendStatus: () => Promise<{
        artnet: boolean;
        osc: boolean;
        http: boolean;
        artnetStats?: {
          frames: number;
          packets: number;
          lastError: string | null;
        };
        outputMode?: {
          mode: 'direct' | 'console' | 'parallel';
          consoleTarget: 'none' | 'titan' | 'ma2';
        };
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
      sendArtNetFrame?: (
        universes: Record<string, number[]>,
      ) => Promise<{ sent: boolean; reason?: string; packets?: number }>;
      setArtNetProfile?: (
        profile: ArtNetProfile,
      ) => Promise<ArtNetProfile | null>;
      setOutputMode?: (
        mode: 'direct' | 'console' | 'parallel',
        consoleTarget: 'none' | 'titan' | 'ma2',
      ) => Promise<{
        mode: 'direct' | 'console' | 'parallel';
        consoleTarget: 'none' | 'titan' | 'ma2';
      }>;
      fireTitanCue?: (
        userNumber: number,
        level?: number,
      ) => Promise<{ ok: boolean; detail: string }>;
      sendMa2Telnet?: (
        line: string,
      ) => Promise<{ ok: boolean; detail: string }>;
      sendMa2Osc?: (
        address: string,
        args: Array<number | string>,
      ) => Promise<{ ok: boolean; detail: string }>;
      drainOsc?: () => Promise<
        Array<{ address: string; args: unknown[]; at: number }>
      >;
      savePatchJson?: (
        json: string,
        fileName?: string,
      ) => Promise<{ path: string }>;
      loadPatchJson?: (fileName?: string) => Promise<string | null>;
      saveArtNetProfilesJson?: (json: string) => Promise<{ path: string }>;
      loadArtNetProfilesJson?: () => Promise<string | null>;
    };
  }
}

export {};
