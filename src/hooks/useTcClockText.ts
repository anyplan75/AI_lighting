/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import { useEffect, useRef } from 'react';
import { useSessionStore } from '../engine/sessionStore';
import { getTcRole, tcStatusSnapshot } from '../timecode/liveRuntime';
import { formatTimecode } from '../timecode/timecode';
import type { TcLiveStatus } from '../timecode/types';

const RUNNING = new Set(['internal', 'locked', 'lostInternal']);

/** 지금 타임코드 초. Live 창은 시계를 직접, Setup 창은 Live가 알려 준 값에 흐른 시간을 더한다 */
export function currentTcSec(status: TcLiveStatus, nowMs = Date.now()): number {
  const s = useSessionStore.getState();
  if (getTcRole() === 'live') return tcStatusSnapshot(s.tcShow, false, nowMs).tcSec;
  if (!RUNNING.has(status.clockStatus)) return status.tcSec;
  return status.tcSec + Math.max(0, nowMs - status.updatedAt) / 1000;
}

/**
 * rAF로 글자·위치만 바꾼다(React 60Hz 갱신 없음).
 * onSec가 있으면 매 프레임 초를 넘겨 재생 헤드 등을 옮긴다.
 */
export function useTcClockText(onSec?: (sec: number) => void) {
  const ref = useRef<HTMLSpanElement>(null);
  const fps = useSessionStore((s) => s.tcShow.settings.fps);
  const onSecRef = useRef(onSec);
  onSecRef.current = onSec;

  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const sec = currentTcSec(useSessionStore.getState().tcStatus);
      if (ref.current) ref.current.textContent = formatTimecode(sec, fps);
      onSecRef.current?.(sec);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [fps]);

  return ref;
}

export function clockStatusLabel(status: TcLiveStatus['clockStatus'], source: string): string {
  switch (status) {
    case 'internal':
      return 'INTERNAL 재생';
    case 'locked':
      return `${source.toUpperCase()} 수신`;
    case 'lostHold':
      return '신호 끊김 · HOLD';
    case 'lostInternal':
      return '신호 끊김 · INTERNAL 인계';
    default:
      return source === 'internal' ? 'INTERNAL 정지' : `${source.toUpperCase()} 대기`;
  }
}
