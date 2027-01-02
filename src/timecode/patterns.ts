/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 *
 * 패턴·오프셋 엔진. 고른 그룹의 조명을 무대 왼쪽→오른쪽 순서로 세우고,
 * 조명마다 밝기 배율(0~1)을 시간에 따라 바꾼다.
 *
 * - wave(위상 웨이브): 조명마다 phaseDeg만큼 늦게 출렁인다. 순차 딜레이 효과.
 * - oddEven(홀짝): 홀수 조명과 짝수 조명이 번갈아 켜진다.
 * - symmetry(좌우 대칭): 가운데에서 같은 거리의 왼쪽·오른쪽 조명이 같이 움직인다.
 * - chase(체이스): 한 번에 한 조명씩 차례로 밝다.
 *
 * 색·Pan·Tilt는 건드리지 않고 Dimmer·virtualDimmer에만 곱한다(마스터 디머 규칙과 같음).
 */
import type { ChannelValue, FixtureDef } from '../engine/types';
import type { PatchFixture } from '../patch/types';
import type { TcPattern } from './types';

/** 그룹 조명을 무대 x(왼→오), 같으면 y 순서로 세운다 */
export function orderPatternFixtures(
  fixtures: FixtureDef[],
  patchFixtures: PatchFixture[],
  group: string,
): string[] {
  const byId = new Map(patchFixtures.map((p) => [p.id, p]));
  return fixtures
    .filter((fx) =>
      fx.channels.some((ch) => ch.kind === 'dimmer' || ch.kind === 'virtualDimmer'),
    )
    .filter((fx) => group === 'all' || byId.get(fx.id)?.group === group)
    .map((fx, i) => ({ id: fx.id, x: byId.get(fx.id)?.position.x ?? i, y: byId.get(fx.id)?.position.y ?? 0, i }))
    .sort((a, b) => a.x - b.x || a.y - b.y || a.i - b.i)
    .map((f) => f.id);
}

function waveAt(phaseCycles: number): number {
  return 0.5 + 0.5 * Math.cos(2 * Math.PI * phaseCycles);
}

/** index번째 조명(전체 count개)의 밝기 배율 0~1 */
export function patternGain(
  p: TcPattern,
  index: number,
  count: number,
  tSec: number,
): number {
  if (p.kind === 'none' || count <= 0) return 1;
  const low = 1 - p.depth;
  const step = p.phaseDeg / 360;
  let m = 1;
  if (p.kind === 'wave') {
    m = waveAt(tSec * p.rateHz - index * step);
  } else if (p.kind === 'oddEven') {
    const half = Math.floor(tSec * p.rateHz * 2) % 2;
    m = index % 2 === half ? 1 : 0;
  } else if (p.kind === 'symmetry') {
    const center = (count - 1) / 2;
    const dist = Math.abs(index - center);
    const k = p.centerOut ? dist : center - dist;
    m = waveAt(tSec * p.rateHz - k * step);
  } else if (p.kind === 'chase') {
    const on = Math.floor(tSec * p.rateHz * count) % count;
    m = index === on ? 1 : 0;
  }
  return low + (1 - low) * m;
}

/** 채널 값에 패턴 배율을 곱한다 */
export function applyPattern(
  values: ChannelValue[],
  p: TcPattern,
  order: string[],
  tSec: number,
): ChannelValue[] {
  if (p.kind === 'none' || order.length === 0) return values;
  const gains = new Map<string, number>();
  order.forEach((id, i) => gains.set(id, patternGain(p, i, order.length, tSec)));
  return values.map((v) => {
    if (v.kind !== 'dimmer' && v.kind !== 'virtualDimmer') return v;
    const g = gains.get(v.fixtureId);
    if (g === undefined) return v;
    return { ...v, value: Math.round(Math.min(255, Math.max(0, v.value * g))) };
  });
}
