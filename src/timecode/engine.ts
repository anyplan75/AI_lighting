/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 *
 * 타임코드 쇼 진행 엔진 (화면·스토어 없이 도는 순수 함수).
 *
 * 시간은 두 가지를 쓴다.
 * - 타임코드 초(tcSec): Time 트리거가 "그 시각에 닿았는지" 볼 때만 쓴다.
 * - 벽시계 ms(nowMs): Delay·Fade·Duration·Follow를 센다. 타임코드가 멈춰도 페이드는 끝까지 간다.
 *
 * 큐 하나의 흐름: 발동 → Delay 대기 → Fade(이전 값→큐 값) → Duration 유지 → 끝.
 * 끝났을 때 다음 큐가 Follow면 자동으로 발동한다.
 */
import { lerpChannelValues } from '../engine/crossfade';
import type { ChannelValue } from '../engine/types';
import type { TcCue, TcShowState } from './types';

/** 이 값보다 크게 타임코드가 튀면(되감기·건너뛰기) 그 시각의 큐로 다시 맞춘다 */
export const TC_JUMP_SEC = 1;

export interface TcPlayback {
  /** 지금 큐 번호(show.cues 기준). -1이면 아직 아무 큐도 없음 */
  activeIndex: number;
  /** 지금 큐가 발동한 벽시계 ms */
  firedAtMs: number;
  /** 발동 순간의 화면 값. 여기서 큐 값으로 페이드한다 */
  fromValues: ChannelValue[];
  /** 발동 순간의 음향 효과 비율 0~1. 여기서 큐 모드 비율로 넘어간다 */
  fromAudioWeight: number;
  /** true면 Delay·Fade 없이 바로 큐 값 (되감기·건너뛰기로 맞춘 경우) */
  snap: boolean;
  /** 직전 단계의 타임코드 초. null이면 처음 */
  lastTcSec: number | null;
}

export function createTcPlayback(): TcPlayback {
  return {
    activeIndex: -1,
    firedAtMs: 0,
    fromValues: [],
    fromAudioWeight: 1,
    snap: false,
    lastTcSec: null,
  };
}

/** 큐 모드가 음향 효과 층을 얼마나 쓰는지 (timecode=0, audio·mix=1) */
export function cueAudioWeight(cue: TcCue | null | undefined): number {
  if (!cue) return 1;
  return cue.mode === 'timecode' ? 0 : 1;
}

/** 큐가 끝나는 벽시계 ms (Follow 계산용) */
export function cueEndMs(cue: TcCue, firedAtMs: number, snap = false): number {
  const lead = snap ? 0 : cue.delaySec + cue.fadeSec;
  return firedAtMs + (lead + cue.durationSec) * 1000;
}

/** 페이드 진행률 0~1 */
export function fadeProgress(pb: TcPlayback, cue: TcCue, nowMs: number): number {
  if (pb.snap) return 1;
  const start = pb.firedAtMs + cue.delaySec * 1000;
  if (nowMs < start) return 0;
  if (cue.fadeSec <= 0) return 1;
  return Math.min(1, (nowMs - start) / (cue.fadeSec * 1000));
}

/** 큐를 발동한다. current는 지금 화면에 나가는 쇼 값 */
export function fireCue(
  pb: TcPlayback,
  index: number,
  nowMs: number,
  current: { values: ChannelValue[]; audioWeight: number },
  snap = false,
): TcPlayback {
  return {
    ...pb,
    activeIndex: index,
    firedAtMs: nowMs,
    fromValues: current.values.map((v) => ({ ...v })),
    fromAudioWeight: current.audioWeight,
    snap,
  };
}

/** 타임코드 sec 시점에 걸려 있어야 할 Time 큐 번호 (없으면 -1) */
export function locateTimeCue(show: TcShowState, sec: number): number {
  let found = -1;
  for (let i = 0; i < show.cues.length; i++) {
    const c = show.cues[i]!;
    if (c.timeSec > sec + 1e-6) break;
    if (c.trigger === 'time') found = i;
  }
  return found;
}

export interface TcStepInput {
  tcSec: number;
  nowMs: number;
  /** true면 신호 끊김 Hold — 새 큐를 내지 않는다 */
  freeze: boolean;
  /** 지금 화면 값 (발동 순간 페이드 출발점) */
  current: { values: ChannelValue[]; audioWeight: number };
}

export interface TcStepResult {
  pb: TcPlayback;
  /** 이번 단계에서 발동한 큐 번호들 (순서대로) */
  fired: number[];
}

/**
 * 한 단계 진행. 매 프레임 불러도 같은 시각이면 아무 일도 없다.
 * 1) Time 트리거: 직전 tc와 지금 tc 사이를 지난 Time 큐 중 마지막 것을 발동
 * 2) 크게 튀면 그 시각의 Time 큐로 바로 맞춤(snap)
 * 3) Follow: 지금 큐가 끝났고 다음 큐가 Follow면 이어서 발동
 */
export function stepTcPlayback(
  show: TcShowState,
  pb0: TcPlayback,
  input: TcStepInput,
): TcStepResult {
  const fired: number[] = [];
  if (input.freeze) return { pb: pb0, fired };
  let pb = pb0;
  const { tcSec, nowMs } = input;
  const last = pb.lastTcSec;

  if (last === null || Math.abs(tcSec - last) > TC_JUMP_SEC) {
    const idx = locateTimeCue(show, tcSec);
    if (idx >= 0 && idx !== pb.activeIndex) {
      pb = fireCue(pb, idx, nowMs, input.current, true);
      fired.push(idx);
    } else if (idx < 0 && last !== null && tcSec < last) {
      pb = { ...createTcPlayback(), fromValues: [] };
    }
  } else if (tcSec > last) {
    let hit = -1;
    for (let i = 0; i < show.cues.length; i++) {
      const c = show.cues[i]!;
      if (c.trigger !== 'time') continue;
      if (c.timeSec > last + 1e-6 && c.timeSec <= tcSec + 1e-6) hit = i;
    }
    if (hit >= 0 && hit !== pb.activeIndex) {
      pb = fireCue(pb, hit, nowMs, input.current);
      fired.push(hit);
    }
  }

  pb = runFollows(show, pb, nowMs, input.current, fired);
  return { pb: { ...pb, lastTcSec: tcSec }, fired };
}

/** Follow 연쇄. 한 프레임에 큐 수보다 많이 돌지 않게 막는다. */
function runFollows(
  show: TcShowState,
  pb0: TcPlayback,
  nowMs: number,
  current: TcStepInput['current'],
  fired: number[],
): TcPlayback {
  let pb = pb0;
  for (let guard = 0; guard < show.cues.length; guard++) {
    const cur = show.cues[pb.activeIndex];
    const next = show.cues[pb.activeIndex + 1];
    if (!cur || !next || next.trigger !== 'follow') break;
    const end = cueEndMs(cur, pb.firedAtMs, pb.snap);
    if (nowMs < end) break;
    // 끝난 큐는 페이드가 다 끝난 상태라 지금 화면 값이 곧 그 큐의 값이다
    pb = fireCue(pb, pb.activeIndex + 1, end, {
      values: current.values,
      audioWeight: audioWeightAt(show, pb, end),
    });
    fired.push(pb.activeIndex);
  }
  return pb;
}

/**
 * 곡의 다른 자리로 옮겼을 때, 처음부터 거기까지 재생한 것처럼 맞춘다(스코어 시계).
 * Time 큐가 지난 시간만큼 앞당겨 두므로, 이미 끝났어야 할 큐 뒤의 Follow도 이어진다.
 * snap이면 그 Time 큐의 Delay·Fade를 건너뛰고 바로 큐 값이 된다.
 */
export function relocateTcPlayback(
  show: TcShowState,
  pb0: TcPlayback,
  input: Omit<TcStepInput, 'freeze'>,
  snap: boolean,
): TcStepResult {
  const { tcSec, nowMs, current } = input;
  const index = locateTimeCue(show, tcSec);
  if (index < 0) return { pb: { ...createTcPlayback(), lastTcSec: tcSec }, fired: [] };
  const cue = show.cues[index]!;
  const skipped = snap ? cue.delaySec + cue.fadeSec : 0;
  const firedAtMs = nowMs - (tcSec - cue.timeSec - skipped) * 1000;
  const fired = [index];
  const pb = runFollows(
    show,
    fireCue(pb0, index, firedAtMs, current, snap),
    nowMs,
    current,
    fired,
  );
  return {
    pb: { ...pb, lastTcSec: tcSec },
    fired: pb.activeIndex === pb0.activeIndex ? [] : fired,
  };
}

/** 멈춰 있던 시간만큼 Follow를 미룬다. 멈춘 동안 끝난 페이드는 되돌리지 않는다. */
export function resumeTcPlayback(
  pb: TcPlayback,
  pausedMs: number,
  current: TcStepInput['current'],
): TcPlayback {
  return {
    ...pb,
    firedAtMs: pb.firedAtMs + pausedMs,
    fromValues: current.values,
    fromAudioWeight: current.audioWeight,
  };
}

/** GO: 지금 큐 다음 큐를 트리거 종류와 상관없이 바로 발동 */
export function goTcPlayback(
  show: TcShowState,
  pb: TcPlayback,
  nowMs: number,
  current: { values: ChannelValue[]; audioWeight: number },
): TcStepResult {
  const idx = pb.activeIndex + 1;
  if (idx >= show.cues.length) return { pb, fired: [] };
  return { pb: fireCue(pb, idx, nowMs, current), fired: [idx] };
}

/**
 * 지금 화면에 낼 쇼 값. 큐가 없으면 null(호출측이 원래 Mode 값을 쓴다).
 * lookFor는 큐 → 목표 채널 값 (룩·레벨·패턴·음향 모드가 반영된 값).
 */
export function sampleTcPlayback(
  show: TcShowState,
  pb: TcPlayback,
  nowMs: number,
  lookFor: (cue: TcCue) => ChannelValue[],
): ChannelValue[] | null {
  const cue = show.cues[pb.activeIndex];
  if (!cue) return null;
  const target = lookFor(cue);
  const t = fadeProgress(pb, cue, nowMs);
  if (t >= 1) return target;
  if (pb.fromValues.length === 0) return lerpChannelValues([], target, t);
  return lerpChannelValues(pb.fromValues, target, t);
}

/** 지금 음향 효과 층 비율 0~1 (큐 모드 전환을 페이드에 맞춰 부드럽게) */
export function audioWeightAt(show: TcShowState, pb: TcPlayback, nowMs: number): number {
  const cue = show.cues[pb.activeIndex];
  if (!cue) return 1;
  const t = fadeProgress(pb, cue, nowMs);
  const to = cueAudioWeight(cue);
  return pb.fromAudioWeight + (to - pb.fromAudioWeight) * t;
}

/** 지금 큐·다음 큐 */
export function describeTcPlayback(show: TcShowState, pb: TcPlayback) {
  return {
    current: show.cues[pb.activeIndex] ?? null,
    next: show.cues[pb.activeIndex + 1] ?? null,
  };
}
