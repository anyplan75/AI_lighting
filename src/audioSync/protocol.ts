/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 *
 * console-ai-hub 조명 JSON.
 * 맥미니 Smart-Mix `shared/src/types/light-proto.ts` 스키마를 따른다.
 * 그 파일에 없는 타입은 이번 요청에 나온 이름만 받고, 추측 필드는 주석으로 표시한다.
 */

import type { AudioZone, MusicState } from './types';

/** 문서 스키마: 킥 등 타격 펄스 */
export interface LightPulseMessage {
  type: 'LIGHT_PULSE';
  ruleId: string;
  /** 0.0 ~ 1.0 */
  intensity: number;
  durationMs: number;
}

/** 문서 스키마: 음높낮이 색 이동. RGB를 직접 받지 않는다. */
export interface LightColorShiftMessage {
  type: 'LIGHT_COLOR_SHIFT';
  ruleId: string;
  pitchHz: number;
  /** 0.0 ~ 1.0 — 0은 차가운 파랑, 1은 따뜻한 주황 */
  normalizedValue: number;
}

/** 문서 스키마: 프리셋 전환 */
export interface LightPresetTriggerMessage {
  type: 'LIGHT_PRESET_TRIGGER';
  presetName: string;
  fadeMs: number;
}

/** 문서 스키마: 연동 ON/OFF. enabled false면 음악 상태 OFF로 본다. */
export interface LightSyncStateMessage {
  type: 'LIGHT_SYNC_STATE';
  enabled: boolean;
  activeRuleIds: string[];
}

/**
 * 문서에 없음. 추측 필드: bpm(분당 박자, 숫자).
 * 요청에 나온 타입 이름만 따른다.
 */
export interface LightBpmSyncMessage {
  type: 'LIGHT_BPM_SYNC';
  bpm: number;
}

/**
 * 문서에 없음. 추측 필드:
 * - state: PLAYING | TALK_CALM | OFF
 * - bpm: 있으면 상단 BPM 표시에 사용
 */
export interface MusicStateMessage {
  type: 'MUSIC_STATE';
  state: MusicState;
  bpm?: number;
}

/**
 * 조명 → 음향 엔진 송신. 문서에 없음.
 * 추측 필드: zone(해제한 구역), holdMs(자동 복귀까지 ms, 기본 10000).
 */
export interface ManualOverrideMessage {
  type: 'MANUAL_OVERRIDE';
  zone: AudioZone;
  holdMs: number;
}

export type InboundLightMessage =
  | LightPulseMessage
  | LightColorShiftMessage
  | LightPresetTriggerMessage
  | LightSyncStateMessage
  | LightBpmSyncMessage
  | MusicStateMessage;

const MUSIC_STATES: MusicState[] = ['PLAYING', 'TALK_CALM', 'OFF'];

function asFinite(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function clamp01(value: number): number {
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

/** JSON 한 줄을 조명 수신 메시지로 읽는다. 모르는 타입은 null. */
export function parseInboundLightMessage(raw: unknown): InboundLightMessage | null {
  let obj: unknown = raw;
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw) as unknown;
    } catch {
      return null;
    }
  }
  if (!obj || typeof obj !== 'object') return null;
  const rec = obj as Record<string, unknown>;
  const type = rec.type;
  if (type === 'LIGHT_PULSE') {
    const intensity = asFinite(rec.intensity);
    const durationMs = asFinite(rec.durationMs);
    if (intensity == null || durationMs == null) return null;
    return {
      type,
      ruleId: typeof rec.ruleId === 'string' ? rec.ruleId : '',
      intensity: clamp01(intensity),
      durationMs: Math.max(1, durationMs),
    };
  }
  if (type === 'LIGHT_COLOR_SHIFT') {
    const pitchHz = asFinite(rec.pitchHz);
    const normalizedValue = asFinite(rec.normalizedValue);
    if (pitchHz == null || normalizedValue == null) return null;
    return {
      type,
      ruleId: typeof rec.ruleId === 'string' ? rec.ruleId : '',
      pitchHz,
      normalizedValue: clamp01(normalizedValue),
    };
  }
  if (type === 'LIGHT_PRESET_TRIGGER') {
    const fadeMs = asFinite(rec.fadeMs);
    if (typeof rec.presetName !== 'string' || fadeMs == null) return null;
    return {
      type,
      presetName: rec.presetName,
      fadeMs: Math.max(0, fadeMs),
    };
  }
  if (type === 'LIGHT_SYNC_STATE') {
    if (typeof rec.enabled !== 'boolean') return null;
    const ids = Array.isArray(rec.activeRuleIds)
      ? rec.activeRuleIds.filter((id): id is string => typeof id === 'string')
      : [];
    return { type, enabled: rec.enabled, activeRuleIds: ids };
  }
  if (type === 'LIGHT_BPM_SYNC') {
    const bpm = asFinite(rec.bpm);
    if (bpm == null || bpm <= 0) return null;
    return { type, bpm };
  }
  if (type === 'MUSIC_STATE') {
    if (typeof rec.state !== 'string') return null;
    if (!MUSIC_STATES.includes(rec.state as MusicState)) return null;
    const bpm = asFinite(rec.bpm);
    return {
      type,
      state: rec.state as MusicState,
      ...(bpm != null && bpm > 0 ? { bpm } : {}),
    };
  }
  return null;
}

export function encodeManualOverride(
  zone: AudioZone,
  holdMs: number,
): string {
  const message: ManualOverrideMessage = {
    type: 'MANUAL_OVERRIDE',
    zone,
    holdMs,
  };
  return JSON.stringify(message);
}

export function isAllowedAudioSyncUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'ws:' || parsed.protocol === 'wss:';
  } catch {
    return false;
  }
}
