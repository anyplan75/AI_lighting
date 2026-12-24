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
        companionPort?: number;
        artnetStats?: {
          frames: number;
          packets: number;
          lastError: string | null;
        };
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
      getSharedState?: () => Promise<SharedSyncState>;
      patchSharedState?: (patch: SharedSyncPatch) => Promise<SharedSyncState>;
      onSharedState?: (cb: (state: SharedSyncState) => void) => () => void;
      onCompanionCommand?: (
        cb: (payload: {
          seq: number;
          command: Record<string, unknown>;
        }) => void,
      ) => () => void;
      publishTallyHints?: (
        patch: SharedSyncPatch,
      ) => Promise<SharedSyncState>;
      getArtNetLastFrame?: () => Promise<{
        at: number;
        universes: Record<string, number[]>;
        packetBytes: number;
        destinations: string[];
        profileId: string;
        profileName: string;
      } | null>;
      saveAudioBuffer?: (
        fileName: string,
        data: ArrayBuffer,
        storageKey?: string,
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
      setConsoleEndpoints?: (payload: {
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
      queryMa2Telnet?: (
        lines: string[],
        waitMs?: number,
      ) => Promise<{ ok: boolean; detail: string; response: string }>;
      ma2LoginAndRun?: (
        commandLine?: string,
      ) => Promise<{ ok: boolean; detail: string; response: string }>;
      drainOsc?: () => Promise<
        Array<{ address: string; args: unknown[]; at: number }>
      >;
      drainMa2Osc?: () => Promise<
        Array<{ address: string; args: unknown[]; at: number }>
      >;
      startArtNetRx?: (payload?: {
        port?: number;
        bindHost?: string;
        sourceIp?: string | null;
      }) => Promise<{
        running: boolean;
        stats: { packets: number; lastError: string | null };
      }>;
      stopArtNetRx?: () => Promise<{ running: boolean }>;
      drainArtNetRx?: () => Promise<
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
      getArtNetRxStats?: () => Promise<{
        running: boolean;
        packets: number;
        lastError: string | null;
      }>;
      savePatchJson?: (
        json: string,
        fileName?: string,
      ) => Promise<{ path: string }>;
      loadPatchJson?: (fileName?: string) => Promise<string | null>;
      saveArtNetProfilesJson?: (json: string) => Promise<{ path: string }>;
      loadArtNetProfilesJson?: () => Promise<string | null>;
      saveInventoryJson?: (json: string) => Promise<{ path: string }>;
      loadInventoryJson?: () => Promise<string | null>;
      saveStageFormJson?: (json: string) => Promise<{ path: string }>;
      loadStageFormJson?: () => Promise<string | null>;
      saveLlmSettingsJson?: (json: string) => Promise<{ path: string }>;
      loadLlmSettingsJson?: () => Promise<string | null>;
      savePlacementJson?: (json: string) => Promise<{ path: string }>;
      loadPlacementJson?: () => Promise<string | null>;
      saveLlmApiKey?: (key: string) => Promise<{ hasApiKey: boolean }>;
      clearLlmApiKey?: () => Promise<{ hasApiKey: boolean }>;
      hasLlmApiKey?: () => Promise<{ hasApiKey: boolean }>;
      recommendPlacement?: (payload: {
        inventory: unknown;
        stage: unknown;
        settings: { provider: string; endpoint: string; model: string };
        forceRules?: boolean;
        timeoutMs?: number;
      }) => Promise<import('./inventory/types').PlacementRecommendation>;
      appLogin?: (payload: {
        name: string;
        phone: string;
        password: string;
      }) => Promise<{ ok: boolean; token?: string; message?: string }>;
      getCompanionToken?: () => Promise<{
        token: string;
        port: number;
        bindHost?: string;
        remotePath?: string;
        lanUrls?: string[];
        localUrl?: string;
      }>;
      connectAudioSync?: (url: string) => Promise<{
        connection: 'disconnected' | 'connecting' | 'connected';
        url: string;
        lastError: string | null;
        reconnectMs: number;
      }>;
      disconnectAudioSync?: () => Promise<{
        connection: 'disconnected' | 'connecting' | 'connected';
        url: string;
        lastError: string | null;
        reconnectMs: number;
      }>;
      getAudioSyncStatus?: () => Promise<{
        connection: 'disconnected' | 'connecting' | 'connected';
        url: string;
        lastError: string | null;
        reconnectMs: number;
      }>;
      sendAudioManualOverride?: (
        zone: string,
        holdMs: number,
      ) => Promise<{ ok: boolean }>;
      onAudioSyncMessage?: (cb: (message: unknown) => void) => () => void;
      onAudioSyncStatus?: (
        cb: (status: {
          connection: 'disconnected' | 'connecting' | 'connected';
          url: string;
          lastError: string | null;
          reconnectMs: number;
        }) => void,
      ) => () => void;
    };
  }
}

export {};
