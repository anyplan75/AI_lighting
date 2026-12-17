/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import type { PatchChannelDef, PatchFixture } from '../patch/types';
import type { StageFilterId, StageVisualKind } from './types';

const PIXEL_COUNTS = [24, 16, 8, 4, 1] as const;

export interface FixtureClass {
  kind: StageVisualKind;
  filter: StageFilterId;
  typeLabel: string;
  pixelCount: 1 | 4 | 8 | 16 | 24;
  lampCount: 2 | 4 | 8;
  gobo: boolean;
  prism: boolean;
  hasPanTilt: boolean;
}

function haystack(fx: PatchFixture): string {
  return `${fx.group ?? ''} ${fx.name}`.toLowerCase();
}

function hasRole(channels: PatchChannelDef[], role: PatchChannelDef['role']): boolean {
  return channels.some((c) => c.role === role);
}

function labelHas(channels: PatchChannelDef[], re: RegExp): boolean {
  return channels.some((c) => re.test(`${c.label ?? ''} ${c.role}`));
}

/** RGB(W) 묶음 개수. 바가 몇 칸인지 셀 때 쓴다. */
export function countRgbCells(channels: PatchChannelDef[]): number {
  let cells = 0;
  let i = 0;
  while (i < channels.length) {
    const role = channels[i]!.role;
    if (role === 'R' && channels[i + 1]?.role === 'G' && channels[i + 2]?.role === 'B') {
      cells += 1;
      i += 3;
      if (channels[i]?.role === 'W') i += 1;
      if (channels[i]?.role === 'A') i += 1;
      continue;
    }
    i += 1;
  }
  return cells;
}

export function nearestPixelCount(n: number): 1 | 4 | 8 | 16 | 24 {
  if (n <= 1) return 1;
  for (const c of PIXEL_COUNTS) {
    if (n >= c) return c;
  }
  return 1;
}

function parseCount(text: string, re: RegExp, fallback: number): number {
  const m = text.match(re);
  if (!m) return fallback;
  const n = Number(m[1]);
  return Number.isFinite(n) ? n : fallback;
}

function lampCountOf(fx: PatchFixture): 2 | 4 | 8 {
  const text = haystack(fx);
  const named = parseCount(text, /(\d+)\s*(구|cell|lamp|eye)/i, 0);
  if (named >= 8) return 8;
  if (named >= 4) return 4;
  if (named >= 2) return 2;
  const dimmers = fx.channels.filter((c) => c.role === 'dimmer').length;
  if (dimmers >= 8) return 8;
  if (dimmers >= 4) return 4;
  return 2;
}

function categoryOf(fx: PatchFixture): string {
  const g = (fx.group ?? '').split('/')[0]?.trim() ?? '';
  return g;
}

function filterOf(kind: StageVisualKind): StageFilterId {
  if (kind === 'moving') return 'moving';
  if (kind === 'wash' || kind === 'generic') return 'wash';
  if (kind === 'bar') return 'bar';
  return 'fx';
}

/**
 * 패치 픽스처를 그림 종류로 나눈다.
 * 특정 보유 장비 이름에 묶지 않고, 카테고리·채널·이름 단서로 분류한다.
 */
export function classifyFixture(fx: PatchFixture): FixtureClass {
  const text = haystack(fx);
  const cat = categoryOf(fx);
  const hasPanTilt = hasRole(fx.channels, 'pan') && hasRole(fx.channels, 'tilt');
  const rgbCells = countRgbCells(fx.channels);
  const gobo = labelHas(fx.channels, /gobo|고보/i) || /gobo|고보/.test(text);
  const prism = labelHas(fx.channels, /prism|프리즘/i) || /prism|프리즘/.test(text);

  let kind: StageVisualKind = 'generic';
  let typeLabel = cat || '기타';

  if (/laser|레이저/.test(text)) {
    kind = 'laser';
    typeLabel = '레이저';
  } else if (/fog|haze|hazer|포그|헤이저|smoke|스모크/.test(text)) {
    kind = 'fog';
    typeLabel = '포그/헤이저';
  } else if (cat === 'Strobe' || /strobe|스트로브/.test(text)) {
    kind = 'strobe';
    typeLabel = '스트로브';
  } else if (cat === 'Blinder' || /blinder|블라인더/.test(text)) {
    kind = 'blinder';
    typeLabel = '블라인더';
  } else if (
    cat === 'Bar' ||
    /pixel|픽셀|tube|튜브|\bbar\b|바/.test(text) ||
    rgbCells >= 4
  ) {
    kind = 'bar';
    typeLabel = rgbCells >= 4 ? '픽셀 바' : 'LED 바';
  } else if (cat === 'Beam' || cat === 'Spot' || hasPanTilt) {
    kind = 'moving';
    typeLabel = cat === 'Beam' ? '무빙 빔' : cat === 'Spot' ? '무빙 스팟' : '무빙';
  } else if (cat === 'Wash' || cat === 'PAR' || hasRole(fx.channels, 'R')) {
    kind = 'wash';
    typeLabel = cat === 'PAR' ? 'PAR' : cat === 'Wash' ? '워시' : '워시/파';
  }

  const namedPixels = parseCount(text, /(\d+)\s*(px|pixel|픽셀|cell|셀)/i, 0);
  const pixelCount =
    kind === 'bar'
      ? nearestPixelCount(Math.max(rgbCells, namedPixels, 1))
      : 1;

  return {
    kind,
    filter: filterOf(kind),
    typeLabel,
    pixelCount,
    lampCount: kind === 'blinder' ? lampCountOf(fx) : 2,
    gobo: kind === 'moving' ? gobo || cat === 'Spot' : gobo,
    prism: kind === 'moving' ? prism : prism,
    hasPanTilt,
  };
}

export function matchesFilter(kind: StageVisualKind, filter: StageFilterId): boolean {
  if (filter === 'all') return true;
  return filterOf(kind) === filter;
}

export const STAGE_FILTERS: { id: StageFilterId; label: string }[] = [
  { id: 'all', label: '전체' },
  { id: 'moving', label: '무빙' },
  { id: 'wash', label: '파/워시' },
  { id: 'bar', label: '바/픽셀' },
  { id: 'fx', label: '특수효과' },
];
