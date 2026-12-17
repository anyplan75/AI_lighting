/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
/**
 * 행사 큐시트의 고정 조명 룩.
 * 지금 패치된 픽스처 채널에 맞춰 값을 만든다. 채널 주소 편집 UI는 없다.
 */
import type { ChannelValue, FixtureDef } from '../engine/types';

export interface FixedLookOption {
  id: string;
  label: string;
}

/** Setup에서 고르는 고정 룩 목록 */
export const FIXED_LOOK_OPTIONS: FixedLookOption[] = [
  { id: 'house', label: '하우스' },
  { id: 'warm', label: '웜' },
  { id: 'cold', label: '콜드' },
  { id: 'speech', label: '스피치' },
  { id: 'soft', label: '소프트' },
  { id: 'safe', label: '세이프 룩' },
];

interface Palette {
  dim: number;
  r: number;
  g: number;
  b: number;
  w: number;
  a: number;
  spotDim: number;
  pan: number;
  tilt: number;
}

function paletteFor(lookId: string): Palette {
  switch (lookId) {
    case 'warm':
      return {
        dim: 220,
        r: 255,
        g: 150,
        b: 50,
        w: 80,
        a: 120,
        spotDim: 180,
        pan: 128,
        tilt: 110,
      };
    case 'cold':
      return {
        dim: 210,
        r: 70,
        g: 140,
        b: 255,
        w: 40,
        a: 20,
        spotDim: 170,
        pan: 128,
        tilt: 110,
      };
    case 'speech':
      return {
        dim: 90,
        r: 255,
        g: 220,
        b: 180,
        w: 60,
        a: 40,
        spotDim: 230,
        pan: 128,
        tilt: 90,
      };
    case 'soft':
      return {
        dim: 90,
        r: 180,
        g: 160,
        b: 140,
        w: 30,
        a: 20,
        spotDim: 50,
        pan: 128,
        tilt: 120,
      };
    case 'safe':
      return {
        dim: 180,
        r: 255,
        g: 220,
        b: 180,
        w: 40,
        a: 20,
        spotDim: 120,
        pan: 128,
        tilt: 100,
      };
    case 'house':
    default:
      return {
        dim: 160,
        r: 255,
        g: 210,
        b: 160,
        w: 90,
        a: 40,
        spotDim: 80,
        pan: 128,
        tilt: 120,
      };
  }
}

function colorValue(label: string, pal: Palette): number {
  if (label === 'R') return pal.r;
  if (label === 'G') return pal.g;
  if (label === 'B') return pal.b;
  if (label === 'W') return pal.w;
  if (label === 'A') return pal.a;
  return pal.r;
}

/** 고정 룩 id와 현재 픽스처로 채널 스냅샷을 만든다. */
export function buildFixedLookValues(
  lookId: string,
  fixtures: FixtureDef[],
  now = Date.now(),
): ChannelValue[] {
  const pal = paletteFor(lookId);
  const values: ChannelValue[] = [];
  for (const fx of fixtures) {
    const isSpot = fx.channels.some((ch) => ch.kind === 'pan' || ch.kind === 'tilt');
    const dim = isSpot ? pal.spotDim : pal.dim;
    for (const ch of fx.channels) {
      let value = 0;
      if (ch.kind === 'dimmer' || ch.kind === 'virtualDimmer') value = dim;
      else if (ch.kind === 'color') value = colorValue(ch.label, pal);
      else if (ch.kind === 'pan') value = pal.pan;
      else if (ch.kind === 'tilt') value = pal.tilt;
      else value = 0;
      values.push({
        fixtureId: fx.id,
        channel: ch.offset,
        kind: ch.kind,
        value: Math.min(255, Math.max(0, value)),
        changedAt: now,
      });
    }
  }
  return values;
}

export function isFixedLookId(lookId: string | undefined): boolean {
  return FIXED_LOOK_OPTIONS.some((opt) => opt.id === lookId);
}
