/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 *
 * 픽스처를 오디오 연동 구역으로 나눈다.
 * KEY_LIGHT는 어떤 오디오 신호에도 반응하지 않는다.
 */

import type { FixtureDef } from '../engine/types';
import type { PlacementItem, PlacementRole } from '../inventory/types';
import type { PatchFixture } from '../patch/types';
import type { AudioZone, AudioZoneAllow } from './types';

export interface ZoneClassifyInput {
  fixture: FixtureDef;
  patch?: PatchFixture | null;
  placement?: PlacementItem | null;
}

function hasPanTilt(fixture: FixtureDef): boolean {
  const kinds = new Set(fixture.channels.map((ch) => ch.kind));
  return kinds.has('pan') && kinds.has('tilt');
}

function textOf(input: ZoneClassifyInput): string {
  return [
    input.fixture.name,
    input.patch?.name,
    input.patch?.group,
    input.placement?.name,
    input.placement?.category,
    input.placement?.role,
    input.placement?.mountZone,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

function roleOf(input: ZoneClassifyInput): PlacementRole | null {
  return input.placement?.role ?? null;
}

/**
 * 분류 순서:
 * 1) 배치 역할 key → KEY_LIGHT
 * 2) 이름/그룹에 key·키·face·front light → KEY_LIGHT
 * 3) Pan+Tilt 또는 Beam/Spot 무빙 → MOVING_HEAD
 * 4) Strobe/Blinder/effect → FX_STROBE
 * 5) 나머지 워시·PAR·바 → BACK_WASH
 */
export function classifyFixtureZone(input: ZoneClassifyInput): AudioZone {
  const role = roleOf(input);
  const text = textOf(input);
  if (role === 'key') return 'KEY_LIGHT';
  if (
    /\bkey\b|키라이트|키 라이트|face|front.?light|프론트.?키/.test(text)
  ) {
    return 'KEY_LIGHT';
  }
  if (hasPanTilt(input.fixture) || input.placement?.category === 'Beam') {
    return 'MOVING_HEAD';
  }
  if (
    role === 'strobe' ||
    role === 'blinder' ||
    role === 'effect' ||
    input.placement?.category === 'Strobe' ||
    input.placement?.category === 'Blinder' ||
    /strobe|스트로브|blinder|블라인더/.test(text)
  ) {
    return 'FX_STROBE';
  }
  return 'BACK_WASH';
}

export function classifyAllZones(
  fixtures: FixtureDef[],
  patchFixtures: PatchFixture[] = [],
  placements: PlacementItem[] = [],
): Map<string, AudioZone> {
  const patchById = new Map(patchFixtures.map((fx) => [fx.id, fx]));
  const placeById = new Map(placements.map((item) => [item.id, item]));
  const out = new Map<string, AudioZone>();
  for (const fixture of fixtures) {
    out.set(
      fixture.id,
      classifyFixtureZone({
        fixture,
        patch: patchById.get(fixture.id) ?? null,
        placement: placeById.get(fixture.id) ?? null,
      }),
    );
  }
  return out;
}

/** KEY_LIGHT는 설정과 무관하게 항상 거부 */
export function isZoneAudioAllowed(
  zone: AudioZone,
  allow: AudioZoneAllow,
): boolean {
  if (zone === 'KEY_LIGHT') return false;
  return Boolean(allow[zone]);
}

export function lockKeyLightAllow(allow: AudioZoneAllow): AudioZoneAllow {
  return {
    KEY_LIGHT: false,
    BACK_WASH: Boolean(allow.BACK_WASH),
    MOVING_HEAD: Boolean(allow.MOVING_HEAD),
    FX_STROBE: Boolean(allow.FX_STROBE),
  };
}
