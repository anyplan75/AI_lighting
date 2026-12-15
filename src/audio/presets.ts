/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import type { ReactivePreset } from './types';

/** 기본 반응 프리셋 — Threshold(게이트) 필수 */
/** Attack은 즉시~수십 ms, Release는 자연스럽게 유지 */
export const DEFAULT_REACTIVE_PRESETS: ReactivePreset[] = [
  {
    id: 'worship-ballad',
    label: '예배/발라드',
    threshold: 0.12,
    gain: 1.4,
    attackSec: 0.04,
    releaseSec: 0.55,
    bandWeights: { low: 0.45, mid: 1, high: 0.35 },
  },
  {
    id: 'band-rock',
    label: '밴드/록',
    threshold: 0.18,
    gain: 1.8,
    attackSec: 0.015,
    releaseSec: 0.28,
    bandWeights: { low: 1, mid: 0.9, high: 0.7 },
  },
  {
    id: 'edm-festival',
    label: 'EDM/페스티벌',
    threshold: 0.22,
    gain: 2.2,
    attackSec: 0.008,
    releaseSec: 0.15,
    bandWeights: { low: 1.2, mid: 0.6, high: 1 },
  },
  {
    id: 'calm-breath',
    label: '잔잔한 호흡',
    threshold: 0.08,
    gain: 1.1,
    attackSec: 0.08,
    releaseSec: 0.9,
    bandWeights: { low: 0.6, mid: 0.8, high: 0.25 },
  },
];

export function findPreset(
  presets: ReactivePreset[],
  id: string,
): ReactivePreset {
  return (
    presets.find((p) => p.id === id) ??
    presets[0] ??
    DEFAULT_REACTIVE_PRESETS[0]!
  );
}

export function updatePreset(
  presets: ReactivePreset[],
  id: string,
  patch: Partial<Omit<ReactivePreset, 'id'>>,
): ReactivePreset[] {
  return presets.map((p) => {
    if (p.id !== id) return p;
    const next = { ...p, ...patch };
    // 게이트는 항상 유지
    next.threshold = Math.min(1, Math.max(0, next.threshold));
    next.gain = Math.max(0, next.gain);
    next.attackSec = Math.max(0, next.attackSec);
    next.releaseSec = Math.max(0, next.releaseSec);
    return next;
  });
}
