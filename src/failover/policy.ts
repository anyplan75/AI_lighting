/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
/**
 * 페일오버 정책 — 오디오/싱크/네트워크 끊김 시
 * 크래시·돌발 암전 없이 Hold 또는 Safe Look으로 전환.
 * Blackout은 절대 자동으로 걸지 않는다.
 */

export type FailoverReason =
  | 'audio_silence'
  | 'ableton_sync_lost'
  | 'resolume_sync_lost'
  | 'network_error'
  | 'artnet_error';

export type FailoverAction = 'hold' | 'safeLook';

export interface FailoverPolicy {
  /** 오디오 침묵 허용(ms) — playing 중 FFT/레벨이 이 시간 동안 거의 0 */
  audioSilenceMs: number;
  /** 외부 싱크(Ableton/Resolume) 무신호 허용(ms) */
  syncLostMs: number;
  /** Art-Net/네트워크 오류 지속 허용(ms) */
  networkErrorMs: number;
  /** 오디오·싱크 끊김 기본 조치 */
  defaultAction: FailoverAction;
  /** 네트워크 오류 시 조치 (출력 불확실 → Safe Look 권장) */
  networkAction: FailoverAction;
  /** 반응 레벨이 이 값 미만이면 침묵으로 본다 */
  silenceLevel: number;
}

export const DEFAULT_FAILOVER_POLICY: FailoverPolicy = {
  audioSilenceMs: 2500,
  syncLostMs: 4000,
  networkErrorMs: 1500,
  defaultAction: 'hold',
  networkAction: 'safeLook',
  silenceLevel: 0.02,
};

export interface FailoverSensors {
  now: number;
  playing: boolean;
  reactiveLevel: number;
  lastAudioEnergyAt: number;
  /** Ableton 프로파일이 켜져 있으면 감시 */
  abletonEnabled: boolean;
  lastAbletonAt: number;
  resolumeEnabled: boolean;
  lastResolumeAt: number;
  artnetLastError: string | null;
  artnetErrorSince: number | null;
  /** 이미 페일오버가 걸려 있으면 재진입 방지 */
  alreadyActive: boolean;
  blackout: boolean;
}

export interface FailoverDecision {
  trigger: boolean;
  reason: FailoverReason | null;
  action: FailoverAction | null;
  /** 사용자에게 보여줄 짧은 설명 */
  detail: string;
}

/**
 * 센서 값으로 페일오버를 결정한다.
 * Blackout 중이면 추가 조치를 하지 않는다(우선순위 유지).
 */
export function evaluateFailover(
  sensors: FailoverSensors,
  policy: FailoverPolicy = DEFAULT_FAILOVER_POLICY,
): FailoverDecision {
  if (sensors.alreadyActive) {
    return {
      trigger: false,
      reason: null,
      action: null,
      detail: 'already-active',
    };
  }
  if (sensors.blackout) {
    return {
      trigger: false,
      reason: null,
      action: null,
      detail: 'blackout-owns-output',
    };
  }

  // 1) Art-Net / 네트워크 오류 — Safe Look 우선
  if (
    sensors.artnetLastError &&
    sensors.artnetErrorSince != null &&
    sensors.now - sensors.artnetErrorSince >= policy.networkErrorMs
  ) {
    return {
      trigger: true,
      reason: 'artnet_error',
      action: policy.networkAction,
      detail: sensors.artnetLastError,
    };
  }

  // 2) Ableton 싱크 중단
  if (
    sensors.abletonEnabled &&
    sensors.lastAbletonAt > 0 &&
    sensors.now - sensors.lastAbletonAt >= policy.syncLostMs
  ) {
    return {
      trigger: true,
      reason: 'ableton_sync_lost',
      action: policy.defaultAction,
      detail: 'Ableton sync timeout',
    };
  }

  // 3) Resolume 싱크 중단
  if (
    sensors.resolumeEnabled &&
    sensors.lastResolumeAt > 0 &&
    sensors.now - sensors.lastResolumeAt >= policy.syncLostMs
  ) {
    return {
      trigger: true,
      reason: 'resolume_sync_lost',
      action: policy.defaultAction,
      detail: 'Resolume sync timeout',
    };
  }

  // 4) 오디오 재생 중 침묵 (돌발 암전 대신 Hold)
  if (
    sensors.playing &&
    sensors.reactiveLevel <= policy.silenceLevel &&
    sensors.lastAudioEnergyAt > 0 &&
    sensors.now - sensors.lastAudioEnergyAt >= policy.audioSilenceMs
  ) {
    return {
      trigger: true,
      reason: 'audio_silence',
      action: policy.defaultAction,
      detail: 'audio silence while playing',
    };
  }

  return {
    trigger: false,
    reason: null,
    action: null,
    detail: 'ok',
  };
}

/**
 * 페일오버 해제 조건 — 신호가 다시 오면 clear 가능.
 */
export function canClearFailover(
  sensors: FailoverSensors,
  reason: FailoverReason | null,
  policy: FailoverPolicy = DEFAULT_FAILOVER_POLICY,
): boolean {
  if (!reason) return true;
  if (reason === 'audio_silence') {
    return (
      !sensors.playing || sensors.reactiveLevel > policy.silenceLevel * 2
    );
  }
  if (reason === 'ableton_sync_lost') {
    return (
      !sensors.abletonEnabled ||
      (sensors.lastAbletonAt > 0 &&
        sensors.now - sensors.lastAbletonAt < policy.syncLostMs / 2)
    );
  }
  if (reason === 'resolume_sync_lost') {
    return (
      !sensors.resolumeEnabled ||
      (sensors.lastResolumeAt > 0 &&
        sensors.now - sensors.lastResolumeAt < policy.syncLostMs / 2)
    );
  }
  if (reason === 'artnet_error' || reason === 'network_error') {
    return !sensors.artnetLastError;
  }
  return false;
}
