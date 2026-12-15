/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import type { ChannelValue } from './types';

export const DEFAULT_CROSSFADE_SEC = 0.5;

export interface CrossfadeState {
  from: ChannelValue[];
  to: ChannelValue[];
  startedAtMs: number;
  durationSec: number;
}

function keyOf(v: ChannelValue): string {
  return `${v.fixtureId}:${v.channel}`;
}

/** 선형 보간. t=0 → from, t=1 → to */
export function lerpChannelValues(
  from: ChannelValue[],
  to: ChannelValue[],
  t: number,
): ChannelValue[] {
  const tt = Math.min(1, Math.max(0, t));
  const fromMap = new Map(from.map((v) => [keyOf(v), v]));
  const toMap = new Map(to.map((v) => [keyOf(v), v]));
  const keys = new Set([...fromMap.keys(), ...toMap.keys()]);
  const out: ChannelValue[] = [];

  for (const key of keys) {
    const a = fromMap.get(key);
    const b = toMap.get(key);
    if (a && b) {
      out.push({
        ...b,
        value: Math.round(a.value + (b.value - a.value) * tt),
        changedAt: Math.max(a.changedAt ?? 0, b.changedAt ?? 0),
      });
    } else if (b) {
      out.push({
        ...b,
        value: Math.round(b.value * tt),
      });
    } else if (a) {
      out.push({
        ...a,
        value: Math.round(a.value * (1 - tt)),
      });
    }
  }
  return out;
}

export function startCrossfade(
  from: ChannelValue[],
  to: ChannelValue[],
  durationSec = DEFAULT_CROSSFADE_SEC,
  nowMs = Date.now(),
): CrossfadeState {
  return {
    from: from.map((v) => ({ ...v })),
    to: to.map((v) => ({ ...v })),
    startedAtMs: nowMs,
    durationSec: Math.max(0, durationSec),
  };
}

/** 진행 중이면 보간값, 끝났으면 null (호출측에서 to로 고정) */
export function sampleCrossfade(
  state: CrossfadeState | null,
  nowMs = Date.now(),
): { values: ChannelValue[]; done: boolean; t: number } | null {
  if (!state) return null;
  if (state.durationSec <= 0) {
    return { values: state.to, done: true, t: 1 };
  }
  const t = (nowMs - state.startedAtMs) / (state.durationSec * 1000);
  if (t >= 1) {
    return { values: state.to, done: true, t: 1 };
  }
  return {
    values: lerpChannelValues(state.from, state.to, Math.max(0, t)),
    done: false,
    t: Math.max(0, t),
  };
}
