/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 *
 * 창 하나에서 매 프레임 쓰는 타임코드 쇼 런타임(시계·진행 상태).
 * React 상태를 60Hz로 바꾸지 않으려고 모듈 변수에 둔다.
 *
 * 역할
 * - live: Live 창. 시계를 읽고 큐를 직접 발동한다. Art-Net은 이 창이 낸다.
 * - mirror: Setup 창. 큐를 스스로 내지 않고 Live가 알려 준 지금 큐를 따라 미리보기만 그린다.
 */
import type { ChannelValue } from '../engine/types';
import {
  clearExternal,
  createTcClock,
  feedExternal,
  locateClock,
  playClock,
  readClock,
  stopClock,
  type TcClockReading,
  type TcClockState,
} from './clock';
import {
  audioWeightAt,
  createTcPlayback,
  describeTcPlayback,
  fireCue,
  goTcPlayback,
  relocateTcPlayback,
  resumeTcPlayback,
  sampleTcPlayback,
  stepTcPlayback,
  type TcPlayback,
} from './engine';
import { beatPatternSec, type ScoreClock } from './scoreClock';
import type { TcCue, TcLiveStatus, TcShowState, TcSourceKind } from './types';

export type TcRole = 'live' | 'mirror';

/** Setup 창(#/setup)은 처음부터 mirror로 둔다. 훅이 붙기 전에 큐를 내지 않게. */
let role: TcRole =
  typeof window !== 'undefined' && window.location?.hash?.startsWith('#/setup')
    ? 'mirror'
    : 'live';
let clock: TcClockState = createTcClock();
let pb: TcPlayback = createTcPlayback();
let lastValues: ChannelValue[] = [];
let lastWeight = 1;
let lastSource: TcSourceKind | null = null;
let lastReading: TcClockReading = { sec: 0, status: 'stopped', freeze: false };
let mirrorStatus: TcLiveStatus | null = null;
let score: ScoreClock | null = null;
/** 스코어가 멈춘 벽시계 ms. 재생 중이면 null */
let scorePausedAtMs: number | null = null;

export function setTcRole(next: TcRole): void {
  role = next;
}

export function getTcRole(): TcRole {
  return role;
}

export function resetTcRuntime(): void {
  clock = createTcClock();
  pb = createTcPlayback();
  lastValues = [];
  lastWeight = 1;
  lastSource = null;
  lastReading = { sec: 0, status: 'stopped', freeze: false };
  mirrorStatus = null;
  score = null;
  scorePausedAtMs = null;
}

/** 스코어 시계를 붙인다. 연결을 닫을 때는 null */
export function tcAttachScore(next: ScoreClock | null): void {
  score = next;
  scorePausedAtMs = null;
}

/** 운영자가 스코어 따라가기를 멈추거나 다시 시작한다 */
export function tcFollowScore(on: boolean): void {
  if (on) score?.follow();
  else score?.halt();
}

export function tcFeedExternal(sec: number, nowMs = Date.now()): void {
  clock = feedExternal(clock, sec, nowMs);
}

export function tcPlay(nowMs = Date.now()): void {
  clock = playClock(clock, nowMs);
}

export function tcStop(nowMs = Date.now()): void {
  clock = stopClock(clock, nowMs);
}

/** 위치 이동. 다음 단계에서 그 시각의 큐로 바로 맞춘다. */
export function tcLocate(sec: number, nowMs = Date.now()): void {
  clock = locateClock(clock, sec, nowMs);
  pb = { ...pb, lastTcSec: null };
}

/** GO. 발동한 큐 번호를 돌려준다(없으면 빈 배열) */
export function tcGo(show: TcShowState, nowMs = Date.now()): number[] {
  const r = goTcPlayback(show, pb, nowMs, { values: lastValues, audioWeight: lastWeight });
  pb = r.pb;
  if (scorePausedAtMs !== null) scorePausedAtMs = nowMs;
  return r.fired;
}

/** 큐를 고치거나 정렬이 바뀌어도 지금 큐를 id로 다시 찾는다 */
export function tcRemap(prev: TcShowState, next: TcShowState): void {
  const id = prev.cues[pb.activeIndex]?.id;
  if (!id) return;
  const idx = next.cues.findIndex((c) => c.id === id);
  pb = idx >= 0 ? { ...pb, activeIndex: idx } : { ...pb, activeIndex: -1, lastTcSec: null };
}

/** Setup 창: Live가 알려 준 상태를 따른다 */
export function tcMirror(status: TcLiveStatus): void {
  mirrorStatus = status;
}

type Current = { values: ChannelValue[]; audioWeight: number };

function stepClock(show: TcShowState, nowMs: number, current: Current): number[] {
  lastReading = readClock(clock, show.settings, nowMs);
  const r = stepTcPlayback(show, pb, {
    tcSec: lastReading.sec,
    nowMs,
    freeze: lastReading.freeze,
    current,
  });
  pb = r.pb;
  return r.fired;
}

/** 멈추면 지금 모습을 지키고, 옮기면 새 자리의 모습으로 바꾼다 */
function stepScore(show: TcShowState, nowMs: number, current: Current): number[] {
  if (!score) return [];
  const step = score.advance(show.settings.scoreDelayMs);
  lastReading = step;
  if (step.hold) return [];
  if (step.cut) {
    const r = relocateTcPlayback(
      show,
      pb,
      { tcSec: step.sec, nowMs, current },
      step.cut === 'move',
    );
    pb = r.pb;
    scorePausedAtMs = step.freeze ? nowMs : null;
    return r.fired;
  }
  if (step.freeze) {
    scorePausedAtMs ??= nowMs;
    return [];
  }
  if (scorePausedAtMs !== null) {
    if (pb.activeIndex >= 0) pb = resumeTcPlayback(pb, nowMs - scorePausedAtMs, current);
    scorePausedAtMs = null;
  }
  // 새 기준점은 몇 ms씩 뒤로 가기도 한다. 이미 지난 큐를 다시 내지 않게 앞선 자리를 쓴다
  const r = stepTcPlayback(show, pb, {
    tcSec: Math.max(step.sec, pb.lastTcSec ?? 0),
    nowMs,
    freeze: false,
    current,
  });
  pb = r.pb;
  return r.fired;
}

/** 패턴에 넣을 시간(초). 스코어를 따라가는 동안에는 곡의 박에 맞춘다 */
export function tcPatternSec(show: TcShowState, rateHz: number, nowMs: number): number {
  const beat = role === 'live' && show.settings.source === 'score' ? score?.beat() : null;
  return score && beat != null ? beatPatternSec(rateHz, beat, score.bpm) : nowMs / 1000;
}

export interface TcFrame {
  /** null이면 아직 큐가 없다 — 원래 Mode 값을 쓴다 */
  values: ChannelValue[] | null;
  /** 음향 효과 층 비율 0~1 */
  audioWeight: number;
  /** 이번 프레임에 발동한 큐 (live 역할에서만) */
  fired: TcCue[];
}

/**
 * 한 프레임: 시계 읽기 → 큐 진행 → 값 샘플.
 * base는 쇼가 아직 아무 큐도 안 냈을 때 화면에 나가던 Mode 값(첫 큐 페이드의 출발점).
 */
export function tcFrame(
  show: TcShowState,
  nowMs: number,
  base: ChannelValue[],
  lookFor: (cue: TcCue) => ChannelValue[],
): TcFrame {
  const current = {
    values: pb.activeIndex >= 0 ? lastValues : base,
    audioWeight: pb.activeIndex >= 0 ? lastWeight : 1,
  };
  let fired: TcCue[] = [];

  if (role === 'live') {
    if (lastSource !== show.settings.source) {
      clock = clearExternal(clock);
      lastSource = show.settings.source;
      score?.reset();
    }
    fired = (
      show.settings.source === 'score'
        ? stepScore(show, nowMs, current)
        : stepClock(show, nowMs, current)
    )
      .map((i) => show.cues[i]!)
      .filter(Boolean);
  } else if (mirrorStatus) {
    const idx = show.cues.findIndex((c) => c.id === mirrorStatus!.currentCueId);
    if (idx !== pb.activeIndex) {
      pb = idx >= 0 ? fireCue(pb, idx, nowMs, current) : createTcPlayback();
    }
    lastReading = {
      sec: mirrorStatus.tcSec,
      status: mirrorStatus.clockStatus,
      freeze: mirrorStatus.clockStatus === 'lostHold',
    };
  }

  const values = sampleTcPlayback(show, pb, nowMs, lookFor);
  const audioWeight = audioWeightAt(show, pb, nowMs);
  if (values) {
    lastValues = values;
    lastWeight = audioWeight;
  }
  return { values, audioWeight, fired };
}

/** 지금 음향 효과 층 비율 (쇼가 꺼졌거나 큐가 없으면 1) */
export function tcAudioWeight(show: TcShowState, nowMs = Date.now()): number {
  if (!show.settings.enabled || pb.activeIndex < 0) return 1;
  return audioWeightAt(show, pb, nowMs);
}

/** 지금 큐가 정한 모드 (큐가 없으면 null) */
export function tcActiveCue(show: TcShowState): TcCue | null {
  return describeTcPlayback(show, pb).current;
}

/** Live 표시·공유용 상태 */
export function tcStatusSnapshot(
  show: TcShowState,
  manualLocked: boolean,
  nowMs = Date.now(),
): TcLiveStatus {
  const { current, next } = describeTcPlayback(show, pb);
  const scoreOn = role === 'live' && show.settings.source === 'score';
  let reading = lastReading;
  if (scoreOn) reading = score?.read(show.settings.scoreDelayMs) ?? lastReading;
  else if (role === 'live') reading = readClock(clock, show.settings, nowMs);
  return {
    clockStatus: reading.status,
    tcSec: reading.sec,
    currentCueId: current?.id ?? null,
    nextCueId: next?.id ?? null,
    manualLocked,
    score: scoreOn ? (score?.status() ?? null) : null,
    updatedAt: nowMs,
  };
}
