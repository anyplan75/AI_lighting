/**
 * 페일오버 워치독 — 센서 입력을 모아 정책에 따라 Hold/Safe Look 적용.
 */

import {
  DEFAULT_FAILOVER_POLICY,
  canClearFailover,
  evaluateFailover,
  type FailoverAction,
  type FailoverPolicy,
  type FailoverReason,
} from './policy';

export interface FailoverState {
  active: boolean;
  reason: FailoverReason | null;
  action: FailoverAction | null;
  detail: string;
  activatedAt: number | null;
}

export const IDLE_FAILOVER: FailoverState = {
  active: false,
  reason: null,
  action: null,
  detail: 'ok',
  activatedAt: null,
};

export interface WatchdogTickInput {
  now: number;
  playing: boolean;
  reactiveLevel: number;
  lastAudioEnergyAt: number;
  abletonEnabled: boolean;
  lastAbletonAt: number;
  resolumeEnabled: boolean;
  lastResolumeAt: number;
  artnetLastError: string | null;
  artnetErrorSince: number | null;
  blackout: boolean;
  /** 현재 Hold/Safe가 이미 사용자에 의해 켜져 있는지 */
  hold: boolean;
  safeLook: boolean;
}

export interface WatchdogTickResult {
  state: FailoverState;
  /** 엔진에 적용할 조치 (없으면 null) */
  apply: FailoverAction | null;
  /** 페일오버 해제 시 true */
  clear: boolean;
}

export function tickFailoverWatchdog(
  prev: FailoverState,
  input: WatchdogTickInput,
  policy: FailoverPolicy = DEFAULT_FAILOVER_POLICY,
): WatchdogTickResult {
  if (prev.active) {
    const clear = canClearFailover(
      {
        now: input.now,
        playing: input.playing,
        reactiveLevel: input.reactiveLevel,
        lastAudioEnergyAt: input.lastAudioEnergyAt,
        abletonEnabled: input.abletonEnabled,
        lastAbletonAt: input.lastAbletonAt,
        resolumeEnabled: input.resolumeEnabled,
        lastResolumeAt: input.lastResolumeAt,
        artnetLastError: input.artnetLastError,
        artnetErrorSince: input.artnetErrorSince,
        alreadyActive: true,
        blackout: input.blackout,
      },
      prev.reason,
      policy,
    );
    if (clear) {
      return {
        state: { ...IDLE_FAILOVER },
        apply: null,
        clear: true,
      };
    }
    return { state: prev, apply: null, clear: false };
  }

  const decision = evaluateFailover(
    {
      now: input.now,
      playing: input.playing,
      reactiveLevel: input.reactiveLevel,
      lastAudioEnergyAt: input.lastAudioEnergyAt,
      abletonEnabled: input.abletonEnabled,
      lastAbletonAt: input.lastAbletonAt,
      resolumeEnabled: input.resolumeEnabled,
      lastResolumeAt: input.lastResolumeAt,
      artnetLastError: input.artnetLastError,
      artnetErrorSince: input.artnetErrorSince,
      alreadyActive: false,
      blackout: input.blackout,
    },
    policy,
  );

  if (!decision.trigger || !decision.action) {
    return { state: prev, apply: null, clear: false };
  }

  // 이미 같은 안전 레이어가 켜져 있으면 상태만 기록
  const alreadyCovered =
    (decision.action === 'hold' && input.hold) ||
    (decision.action === 'safeLook' && input.safeLook);

  const next: FailoverState = {
    active: true,
    reason: decision.reason,
    action: decision.action,
    detail: decision.detail,
    activatedAt: input.now,
  };

  return {
    state: next,
    apply: alreadyCovered ? null : decision.action,
    clear: false,
  };
}
