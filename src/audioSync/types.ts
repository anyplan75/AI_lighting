/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 *
 * 음향 엔진(console-ai-hub) 조명 연동에 쓰는 타입.
 */

export const AUDIO_ZONES = [
  'KEY_LIGHT',
  'BACK_WASH',
  'MOVING_HEAD',
  'FX_STROBE',
] as const;

export type AudioZone = (typeof AUDIO_ZONES)[number];

export type MusicState = 'PLAYING' | 'TALK_CALM' | 'OFF';

export type AudioSyncConnection = 'disconnected' | 'connecting' | 'connected';

/** KEY_LIGHT는 항상 잠금. 기본 허용은 나머지 세 구역. */
export interface AudioZoneAllow {
  KEY_LIGHT: false;
  BACK_WASH: boolean;
  MOVING_HEAD: boolean;
  FX_STROBE: boolean;
}

export interface AudioSyncSettings {
  /** 음향 엔진 WebSocket 주소. 예: ws://192.168.0.15:9102 */
  url: string;
  /** Live [음향 연동] 토글 */
  enabled: boolean;
  zoneAllow: AudioZoneAllow;
  /** 효과 강도 0~1 (UI는 0~100%) */
  effectStrength: number;
  /** 펄스 가산 후 디머 상한 0~255 */
  pulseMax: number;
}

export interface AudioSyncLiveStatus {
  connection: AudioSyncConnection;
  bpm: number | null;
  musicState: MusicState;
  lastError: string | null;
}

export const DEFAULT_AUDIO_SYNC_SETTINGS: AudioSyncSettings = {
  url: '',
  enabled: false,
  zoneAllow: {
    KEY_LIGHT: false,
    BACK_WASH: true,
    MOVING_HEAD: true,
    FX_STROBE: true,
  },
  effectStrength: 0.7,
  pulseMax: 230,
};

export const DEFAULT_AUDIO_SYNC_STATUS: AudioSyncLiveStatus = {
  connection: 'disconnected',
  bpm: null,
  musicState: 'OFF',
  lastError: null,
};

export const MANUAL_OVERRIDE_HOLD_MS = 10_000;
export const TALK_CALM_FADE_MS = 1_500;
export const AUDIO_SYNC_RECONNECT_MS = 2_000;
