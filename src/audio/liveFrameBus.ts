/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import type { FftBands } from './types';

export type LiveFrameSnapshot = {
  playheadSec: number;
  bands: FftBands;
  level: number;
};

type Listener = (snap: LiveFrameSnapshot) => void;

const emptyBands: FftBands = { low: 0, mid: 0, high: 0 };

let snap: LiveFrameSnapshot = {
  playheadSec: 0,
  bands: emptyBands,
  level: 0,
};

const listeners = new Set<Listener>();

/**
 * 재생 헤드·FFT를 React 커밋 밖으로 보내는 버스.
 * useAudioEngine 클록이 쓰고, 타임라인/미터는 subscribe로 DOM만 갱신한다.
 */
export const liveFrameBus = {
  get(): LiveFrameSnapshot {
    return snap;
  },

  publish(next: Partial<LiveFrameSnapshot>) {
    snap = {
      playheadSec: next.playheadSec ?? snap.playheadSec,
      bands: next.bands ?? snap.bands,
      level: next.level ?? snap.level,
    };
    for (const fn of listeners) fn(snap);
  },

  subscribe(fn: Listener): () => void {
    listeners.add(fn);
    fn(snap);
    return () => {
      listeners.delete(fn);
    };
  },
};
