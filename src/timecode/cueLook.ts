/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 *
 * 큐 하나 → 목표 채널 값.
 * 룩(고정 조명) 또는 음향 반응 값을 고르고, 레벨을 Dimmer에 곱한 뒤 패턴을 입힌다.
 */
import { buildFixedLookValues } from '../cues/fixedLooks';
import type { ChannelValue, FixtureDef } from '../engine/types';
import type { PatchFixture } from '../patch/types';
import { applyPattern, orderPatternFixtures } from './patterns';
import type { TcCue } from './types';

export function scaleDimmers(values: ChannelValue[], level: number): ChannelValue[] {
  if (level >= 1) return values;
  return values.map((v) =>
    v.kind === 'dimmer' || v.kind === 'virtualDimmer'
      ? { ...v, value: Math.round(v.value * Math.max(0, level)) }
      : v,
  );
}

export function buildTcCueLook(
  cue: TcCue,
  ctx: {
    fixtures: FixtureDef[];
    patchFixtures: PatchFixture[];
    nowMs: number;
    /** 패턴에 넣을 시간(초). 1초에 도는 횟수를 받는다 */
    patternSec: (rateHz: number) => number;
    /** audio 모드 큐가 쓸 음향 반응 값 */
    reactiveValues: () => ChannelValue[];
  },
): ChannelValue[] {
  const base =
    cue.mode === 'audio'
      ? ctx.reactiveValues()
      : buildFixedLookValues(cue.lookId, ctx.fixtures, ctx.nowMs);
  const leveled = scaleDimmers(base, cue.level);
  if (cue.pattern.kind === 'none') return leveled;
  const order = orderPatternFixtures(ctx.fixtures, ctx.patchFixtures, cue.pattern.group);
  return applyPattern(leveled, cue.pattern, order, ctx.patternSec(cue.pattern.rateHz));
}
