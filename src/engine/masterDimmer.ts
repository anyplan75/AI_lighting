/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import { isMasterDimmerTarget } from './merge';
import type { ChannelValue } from './types';

/**
 * 마스터 디머(0–1)를 Dimmer·가상 디머에만 곱한다.
 * Pan / Tilt / Control / Color / Strobe에는 적용하지 않는다.
 */
export function applyMasterDimmer(
  values: ChannelValue[],
  master: number,
): ChannelValue[] {
  const m = clamp01(master);
  return values.map((v) => {
    if (!isMasterDimmerTarget(v.kind)) return v;
    return { ...v, value: Math.round(v.value * m) };
  });
}

function clamp01(n: number): number {
  if (Number.isNaN(n)) return 0;
  return Math.min(1, Math.max(0, n));
}
