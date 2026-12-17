/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
/**
 * 패드 수동 조작 — 현재 출력 스냅샷에 색·위치를 입혀 Override 값을 만든다.
 * 채널 주소·패치는 다루지 않는다.
 */
import type { ChannelValue, FixtureDef } from '../engine/types';

export interface ManualAdjust {
  /** 0–255. 없으면 유지 */
  r?: number;
  g?: number;
  b?: number;
  pan?: number;
  tilt?: number;
}

function clampByte(n: number): number {
  return Math.min(255, Math.max(0, Math.round(n)));
}

function channelLabel(
  fixtures: FixtureDef[],
  fixtureId: string,
  offset: number,
): string {
  const fx = fixtures.find((f) => f.id === fixtureId);
  return fx?.channels.find((ch) => ch.offset === offset)?.label ?? '';
}

/** 스냅샷의 Color/Pan/Tilt만 바꾼다. Dimmer는 마스터 디머가 따로 맡는다. */
export function applyManualAdjust(
  base: ChannelValue[],
  adjust: ManualAdjust,
  fixtures: FixtureDef[],
  now = Date.now(),
): ChannelValue[] {
  return base.map((v) => {
    let value = v.value;
    if (v.kind === 'color') {
      const label = channelLabel(fixtures, v.fixtureId, v.channel);
      if (adjust.r != null && label === 'R') value = adjust.r;
      else if (adjust.g != null && label === 'G') value = adjust.g;
      else if (adjust.b != null && label === 'B') value = adjust.b;
    } else if (v.kind === 'pan' && adjust.pan != null) {
      value = adjust.pan;
    } else if (v.kind === 'tilt' && adjust.tilt != null) {
      value = adjust.tilt;
    }
    return { ...v, value: clampByte(value), changedAt: now };
  });
}

/** 스냅샷에서 대표 색·위치를 읽어 슬라이더 초기값으로 쓴다. */
export function readManualAdjust(
  values: ChannelValue[],
  fixtures: FixtureDef[],
): Required<ManualAdjust> {
  const pickColor = (want: string, fallback: number) => {
    const hit = values.find(
      (v) =>
        v.kind === 'color' &&
        channelLabel(fixtures, v.fixtureId, v.channel) === want,
    );
    return hit?.value ?? fallback;
  };
  return {
    r: pickColor('R', 255),
    g: pickColor('G', 180),
    b: pickColor('B', 80),
    pan: values.find((v) => v.kind === 'pan')?.value ?? 128,
    tilt: values.find((v) => v.kind === 'tilt')?.value ?? 128,
  };
}
