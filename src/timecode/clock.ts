/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 *
 * 타임코드 시계. INTERNAL(앱 안 시계) 또는 외부(MTC·OSC) 프레임을 읽는다.
 *
 * 외부 신호가 lossTimeoutMs 동안 안 오면 "끊김"으로 본다.
 * - hold: 마지막 시각에 멈추고 새 큐를 내지 않는다. 지금 큐는 그대로 켜져 있다.
 * - internal: 마지막 시각부터 내부 시계가 이어서 센다. 큐도 계속 나간다.
 * 신호가 돌아오면 다시 외부 시각을 따른다.
 */
import { frameBase } from './timecode';
import type { TcClockStatus, TcFps, TcShowSettings } from './types';

export interface TcClockState {
  /** INTERNAL 재생 중인지 */
  running: boolean;
  /** INTERNAL: 마지막으로 멈추거나 옮긴 위치(초) */
  baseSec: number;
  /** INTERNAL: 재생을 시작한 벽시계 ms */
  startedAtMs: number;
  /** 외부: 마지막으로 받은 시각(초) */
  extSec: number | null;
  /** 외부: 마지막 프레임을 받은 벽시계 ms */
  extAtMs: number | null;
}

export interface TcClockReading {
  sec: number;
  status: TcClockStatus;
  /** true면 새 큐를 내지 않는다(끊김 Hold) */
  freeze: boolean;
}

export function createTcClock(): TcClockState {
  return { running: false, baseSec: 0, startedAtMs: 0, extSec: null, extAtMs: null };
}

function internalSec(c: TcClockState, nowMs: number): number {
  return c.running ? c.baseSec + (nowMs - c.startedAtMs) / 1000 : c.baseSec;
}

export function playClock(c: TcClockState, nowMs: number): TcClockState {
  if (c.running) return c;
  return { ...c, running: true, startedAtMs: nowMs };
}

export function stopClock(c: TcClockState, nowMs: number): TcClockState {
  return { ...c, running: false, baseSec: internalSec(c, nowMs) };
}

export function locateClock(c: TcClockState, sec: number, nowMs: number): TcClockState {
  return { ...c, baseSec: Math.max(0, sec), startedAtMs: nowMs };
}

/** 외부 프레임 한 개를 받았다 */
export function feedExternal(c: TcClockState, sec: number, nowMs: number): TcClockState {
  if (!Number.isFinite(sec) || sec < 0) return c;
  return { ...c, extSec: sec, extAtMs: nowMs };
}

/** 외부 기록을 지운다 (소스를 바꿀 때) */
export function clearExternal(c: TcClockState): TcClockState {
  return { ...c, extSec: null, extAtMs: null };
}

/** 프레임 사이를 매끄럽게 잇되 최대 2프레임까지만 앞으로 짐작한다 */
function interpolateCapMs(fps: TcFps): number {
  return (2 / frameBase(fps)) * 1000;
}

export function readClock(
  c: TcClockState,
  settings: Pick<TcShowSettings, 'source' | 'lossTimeoutMs' | 'lossAction' | 'fps'>,
  nowMs: number,
): TcClockReading {
  if (settings.source === 'internal') {
    return {
      sec: internalSec(c, nowMs),
      status: c.running ? 'internal' : 'stopped',
      freeze: false,
    };
  }
  if (c.extSec === null || c.extAtMs === null) {
    return { sec: 0, status: 'stopped', freeze: false };
  }
  const age = nowMs - c.extAtMs;
  if (age <= settings.lossTimeoutMs) {
    return {
      sec: c.extSec + Math.min(Math.max(0, age), interpolateCapMs(settings.fps)) / 1000,
      status: 'locked',
      freeze: false,
    };
  }
  if (settings.lossAction === 'internal') {
    return { sec: c.extSec + age / 1000, status: 'lostInternal', freeze: false };
  }
  return { sec: c.extSec, status: 'lostHold', freeze: true };
}

/**
 * OSC 타임코드 인자 → 초.
 * "HH:MM:SS.FF"·"HH:MM:SS:FF" 문자열, 초 숫자 하나, 또는 [시, 분, 초, 프레임] 숫자 4개.
 */
export function parseOscTimecodeArgs(
  args: Array<number | string>,
  fps: TcFps,
): number | null {
  if (args.length >= 4 && args.slice(0, 4).every((a) => typeof a === 'number')) {
    const [hh, mm, ss, ff] = args as number[];
    return hh! * 3600 + mm! * 60 + ss! + ff! / frameBase(fps);
  }
  const first = args[0];
  if (typeof first === 'number') return Number.isFinite(first) && first >= 0 ? first : null;
  if (typeof first === 'string') {
    const m = /^(\d{1,2}):(\d{1,2}):(\d{1,2})[.:;](\d{1,2})$/.exec(first.trim());
    if (!m) {
      const n = Number(first);
      return Number.isFinite(n) && n >= 0 ? n : null;
    }
    return (
      Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / frameBase(fps)
    );
  }
  return null;
}
