/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 *
 * 타임코드 큐 쇼에서 쓰는 자료 모양.
 * 큐 하나 = "언제(트리거) 어떤 조명(룩·패턴)을 얼마나 천천히(Fade) 켤지".
 */

/** 초당 프레임 수. 29.97은 표기만 30프레임으로 센다(드롭 프레임 계산 안 함). */
export type TcFps = 24 | 25 | 29.97 | 30;

export const TC_FPS_OPTIONS: TcFps[] = [24, 25, 29.97, 30];

/**
 * 큐가 언제 발동하는지.
 * - go: 운영자가 GO를 눌러야 발동
 * - follow: 바로 앞 큐가 끝나면(Delay+Fade+Duration) 자동 발동
 * - time: 타임코드가 이 큐의 시각에 닿으면 발동
 */
export type TcCueTrigger = 'go' | 'follow' | 'time';

/**
 * 큐(구간)마다 고르는 조명 방식.
 * - timecode: 큐 룩만 정확히 재생(음향 효과 층 끔)
 * - audio: 음향 반응 모드 값 + 음향 효과 층
 * - mix: 큐 룩 위에 음향 효과 층을 더함
 */
export type TcCueMode = 'timecode' | 'audio' | 'mix';

/** 패턴 종류. none이면 패턴 없이 룩만. */
export type TcPatternKind = 'none' | 'wave' | 'oddEven' | 'symmetry' | 'chase';

export interface TcPattern {
  kind: TcPatternKind;
  /** 1초에 몇 번 도는지(Hz). 0.05~8 */
  rateHz: number;
  /** 조명 한 칸마다 늦추는 위상(도). 0~360 */
  phaseDeg: number;
  /** 0이면 효과 없음, 1이면 0%까지 내려감 */
  depth: number;
  /** 대칭: 가운데에서 바깥으로(true) / 바깥에서 가운데로(false) */
  centerOut: boolean;
  /** 어느 조명에 걸지. 'all'이면 전체, 아니면 패치 group 이름 */
  group: string;
}

export interface TcCue {
  id: string;
  /** 큐 이름. 예: INTRO, DRUM, FILL, HIT, BREAKDOWN */
  name: string;
  /** 타임코드 위치(초). Time 트리거가 이 시각에 발동한다. */
  timeSec: number;
  trigger: TcCueTrigger;
  /** 발동 뒤 기다리는 시간(초) */
  delaySec: number;
  /** 이전 값에서 이 큐 값으로 바뀌는 시간(초) */
  fadeSec: number;
  /** 페이드가 끝난 뒤 유지 시간(초). 0이면 다음 큐까지. Follow 연쇄 계산에 쓴다. */
  durationSec: number;
  /** 고정 룩 id (src/cues/fixedLooks.ts) */
  lookId: string;
  /** 디머 배율 0~1 */
  level: number;
  pattern: TcPattern;
  mode: TcCueMode;
}

/** 타임코드를 어디서 받는지 */
export type TcSourceKind = 'internal' | 'mtc' | 'osc' | 'score';

/** 외부 신호가 끊겼을 때 할 일 */
export type TcLossAction = 'hold' | 'internal';

/** 타임코드 재생 중 수동 조작을 언제 풀지 */
export type TcManualPolicy = 'lockUntilRelease' | 'releaseOnNextCue';

export interface TcShowSettings {
  /** 켜면 Mode 층을 타임코드 쇼가 맡는다 */
  enabled: boolean;
  fps: TcFps;
  source: TcSourceKind;
  /** OSC 타임코드 주소. 인자는 "HH:MM:SS.FF" 문자열·초(숫자)·시분초프레임 4개 정수 */
  oscAddress: string;
  /** Web MIDI 입력 이름(비우면 아무 입력) */
  mtcInputName: string;
  /** 스코어: 스마트 큐 허브 주소. 포트를 비우면 8080 */
  hubAddress: string;
  /** 스코어: 명령을 내린 뒤 조명이 실제로 바뀌기까지 걸리는 시간. 이만큼 먼저 내보낸다 */
  scoreDelayMs: number;
  /** 이 시간(ms) 동안 외부 프레임이 없으면 끊김으로 본다 */
  lossTimeoutMs: number;
  lossAction: TcLossAction;
  manualPolicy: TcManualPolicy;
  /** 쇼 전체 길이(초). 타임라인 편집기 폭 */
  lengthSec: number;
}

export interface TcShowState {
  version: 1;
  name: string;
  settings: TcShowSettings;
  /** 언제나 timeSec 오름차순 */
  cues: TcCue[];
}

/** 시계 상태 — Live 표시용 */
export type TcClockStatus =
  | 'stopped'
  | 'internal'
  | 'locked'
  | 'lostHold'
  | 'lostInternal';

/** Setup → Live 운전 명령 (seq가 커질 때만 실행) */
export type TcTransportAction = 'play' | 'stop' | 'locate' | 'go' | 'releaseManual';

export interface TcTransportCommand {
  seq: number;
  action: TcTransportAction;
  /** locate일 때 이동할 초 */
  sec?: number;
}

/** 스코어 시계의 연결 상태 — 표시용 */
export interface TcScoreStatus {
  /** 스마트 큐 허브에 연결됨 */
  connected: boolean;
  /** 스코어에서 열린 곡. 소식이 없으면 null */
  title: string | null;
  /** 운영자가 손으로 멈춤 */
  halted: boolean;
}

/** Live 창이 낮은 빈도로 공유하는 쇼 상태 (Setup 타임라인 재생 헤드·Live 줄) */
export interface TcLiveStatus {
  clockStatus: TcClockStatus;
  tcSec: number;
  currentCueId: string | null;
  nextCueId: string | null;
  manualLocked: boolean;
  /** 스코어 시계를 쓸 때만 있음 */
  score: TcScoreStatus | null;
  updatedAt: number;
}

export const DEFAULT_TC_PATTERN: TcPattern = {
  kind: 'none',
  rateHz: 1,
  phaseDeg: 45,
  depth: 0.8,
  centerOut: true,
  group: 'all',
};

export const DEFAULT_TC_SETTINGS: TcShowSettings = {
  enabled: false,
  fps: 30,
  source: 'internal',
  oscAddress: '/timecode',
  mtcInputName: '',
  hubAddress: '127.0.0.1:8080',
  scoreDelayMs: 0,
  lossTimeoutMs: 500,
  lossAction: 'hold',
  manualPolicy: 'releaseOnNextCue',
  lengthSec: 300,
};

export const DEFAULT_TC_LIVE_STATUS: TcLiveStatus = {
  clockStatus: 'stopped',
  tcSec: 0,
  currentCueId: null,
  nextCueId: null,
  manualLocked: false,
  score: null,
  updatedAt: 0,
};
