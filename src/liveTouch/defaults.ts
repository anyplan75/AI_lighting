/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
/**
 * 현재 패치 픽스처로 라이브 룩 프리셋·씬·플래시를 만든다.
 * 채널 주소 편집 화면은 없다.
 */
import type { ChannelValue, FixtureDef } from '../engine/types';
import type { PatchFixture } from '../patch/types';
import type {
  FlashPad,
  LiveLookPreset,
  LiveSceneSlot,
  LiveTouchBank,
  LiveTouchState,
} from './types';

interface Palette {
  dim: number;
  r: number;
  g: number;
  b: number;
  w: number;
  pan: number;
  tilt: number;
  strobe: number;
}

const BANK_A: Array<{ label: string; pal: Palette; tracking?: boolean }> = [
  { label: '하우스', pal: { dim: 160, r: 255, g: 210, b: 160, w: 90, pan: 128, tilt: 120, strobe: 0 } },
  { label: '웜', pal: { dim: 220, r: 255, g: 150, b: 50, w: 80, pan: 128, tilt: 110, strobe: 0 } },
  { label: '콜드', pal: { dim: 210, r: 70, g: 140, b: 255, w: 40, pan: 128, tilt: 110, strobe: 0 } },
  { label: '스피치', pal: { dim: 90, r: 255, g: 220, b: 180, w: 60, pan: 128, tilt: 90, strobe: 0 } },
  { label: '소프트', pal: { dim: 90, r: 180, g: 160, b: 140, w: 30, pan: 128, tilt: 120, strobe: 0 } },
  { label: '스팟', pal: { dim: 200, r: 255, g: 240, b: 210, w: 40, pan: 128, tilt: 80, strobe: 0 }, tracking: true },
  { label: '추적 워십', pal: { dim: 180, r: 255, g: 200, b: 140, w: 50, pan: 120, tilt: 100, strobe: 0 }, tracking: true },
  { label: '세이프', pal: { dim: 180, r: 255, g: 220, b: 180, w: 40, pan: 128, tilt: 100, strobe: 0 } },
];

const BANK_B: Array<{ label: string; pal: Palette; tracking?: boolean }> = [
  { label: '밴드', pal: { dim: 230, r: 255, g: 80, b: 40, w: 20, pan: 110, tilt: 90, strobe: 0 } },
  { label: '댄스', pal: { dim: 240, r: 80, g: 40, b: 255, w: 10, pan: 160, tilt: 70, strobe: 0 } },
  { label: '블루', pal: { dim: 180, r: 40, g: 80, b: 255, w: 20, pan: 128, tilt: 100, strobe: 0 } },
  { label: '마젠타', pal: { dim: 200, r: 255, g: 40, b: 180, w: 10, pan: 100, tilt: 95, strobe: 0 } },
  { label: '골드', pal: { dim: 210, r: 255, g: 190, b: 40, w: 70, pan: 128, tilt: 105, strobe: 0 } },
  { label: '추적 밴드', pal: { dim: 220, r: 255, g: 120, b: 60, w: 20, pan: 140, tilt: 85, strobe: 0 }, tracking: true },
  { label: '스트로브', pal: { dim: 255, r: 255, g: 255, b: 255, w: 80, pan: 128, tilt: 90, strobe: 180 } },
  { label: '암전 직전', pal: { dim: 40, r: 80, g: 60, b: 50, w: 10, pan: 128, tilt: 120, strobe: 0 } },
];

const SCENE_DEFS: Array<{ id: string; label: string; icon: string; pal: Palette }> = [
  { id: 'scene-1', label: '입장', icon: '▶', pal: { dim: 140, r: 255, g: 200, b: 140, w: 50, pan: 128, tilt: 115, strobe: 0 } },
  { id: 'scene-2', label: '본행사', icon: '◆', pal: { dim: 210, r: 255, g: 160, b: 70, w: 40, pan: 128, tilt: 100, strobe: 0 } },
  { id: 'scene-3', label: '클라이맥스', icon: '★', pal: { dim: 255, r: 255, g: 60, b: 80, w: 20, pan: 150, tilt: 70, strobe: 0 } },
  { id: 'scene-4', label: '퇴장', icon: '◀', pal: { dim: 80, r: 120, g: 140, b: 200, w: 20, pan: 128, tilt: 130, strobe: 0 } },
];

const FLASH_DEFS: Array<{ id: string; label: string; pal: Palette }> = [
  { id: 'flash-1', label: '블라인더', pal: { dim: 255, r: 255, g: 240, b: 200, w: 120, pan: 128, tilt: 90, strobe: 0 } },
  { id: 'flash-2', label: '스트로브', pal: { dim: 255, r: 255, g: 255, b: 255, w: 80, pan: 128, tilt: 90, strobe: 220 } },
  { id: 'flash-3', label: '펀치', pal: { dim: 255, r: 255, g: 40, b: 40, w: 10, pan: 128, tilt: 80, strobe: 0 } },
  { id: 'flash-4', label: '화이트', pal: { dim: 255, r: 255, g: 255, b: 255, w: 255, pan: 128, tilt: 100, strobe: 0 } },
];

function colorValue(label: string, pal: Palette): number {
  if (label === 'R') return pal.r;
  if (label === 'G') return pal.g;
  if (label === 'B') return pal.b;
  if (label === 'W') return pal.w;
  if (label === 'A') return Math.round(pal.r * 0.4);
  return pal.r;
}

function hexSummary(pal: Palette): string {
  const h = (n: number) => n.toString(16).padStart(2, '0');
  return `#${h(pal.r)}${h(pal.g)}${h(pal.b)}`;
}

function fixtureSummary(fixtures: FixtureDef[]): string {
  const moving = fixtures.filter((fx) =>
    fx.channels.some((ch) => ch.kind === 'pan' || ch.kind === 'tilt'),
  ).length;
  const wash = fixtures.length - moving;
  return `무빙 ${moving} · 워시 ${wash}`;
}

/** 팔레트와 픽스처로 채널 스냅샷을 만든다. */
export function buildLookValues(
  fixtures: FixtureDef[],
  pal: Palette,
  now = Date.now(),
): ChannelValue[] {
  const values: ChannelValue[] = [];
  for (const fx of fixtures) {
    const isSpot = fx.channels.some((ch) => ch.kind === 'pan' || ch.kind === 'tilt');
    const dim = isSpot ? Math.min(255, pal.dim + 10) : pal.dim;
    for (const ch of fx.channels) {
      let value = 0;
      if (ch.kind === 'dimmer' || ch.kind === 'virtualDimmer') value = dim;
      else if (ch.kind === 'color') value = colorValue(ch.label, pal);
      else if (ch.kind === 'pan') value = pal.pan;
      else if (ch.kind === 'tilt') value = pal.tilt;
      else if (ch.kind === 'strobe') value = pal.strobe;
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

function makePreset(
  bank: LiveTouchBank,
  slot: number,
  def: { label: string; pal: Palette; tracking?: boolean },
  fixtures: FixtureDef[],
): LiveLookPreset {
  return {
    id: `${bank}${slot + 1}`,
    bank,
    slot,
    label: def.label,
    colorSummary: hexSummary(def.pal),
    fixtureSummary: fixtureSummary(fixtures),
    tracking: Boolean(def.tracking),
    values: buildLookValues(fixtures, def.pal),
  };
}

export function createDefaultPresets(fixtures: FixtureDef[]): LiveLookPreset[] {
  const a = BANK_A.map((def, i) => makePreset('A', i, def, fixtures));
  const b = BANK_B.map((def, i) => makePreset('B', i, def, fixtures));
  return [...a, ...b];
}

export function createDefaultScenes(fixtures: FixtureDef[]): LiveSceneSlot[] {
  return SCENE_DEFS.map((def) => ({
    id: def.id,
    label: def.label,
    icon: def.icon,
    values: buildLookValues(fixtures, def.pal),
  }));
}

export function createDefaultFlashes(fixtures: FixtureDef[]): FlashPad[] {
  return FLASH_DEFS.map((def) => ({
    id: def.id,
    label: def.label,
    values: buildLookValues(fixtures, def.pal),
  }));
}

export function createDefaultLiveTouch(
  fixtures: FixtureDef[],
  patchFixtures: PatchFixture[] = [],
): LiveTouchState {
  const presets = createDefaultPresets(fixtures);
  const trackers = patchFixtures
    .filter((fx) => fx.channels.some((ch) => ch.role === 'pan' || ch.role === 'tilt'))
    .map((fx) => ({
      fixtureId: fx.id,
      startX: fx.position.x,
      startY: fx.position.y,
      enabled: false,
    }));
  return {
    engaged: false,
    editLocked: true,
    bank: 'A',
    presets,
    scenes: createDefaultScenes(fixtures),
    flashes: createDefaultFlashes(fixtures),
    sceneMix: [0, 0, 0, 0],
    heldFlashIds: [],
    trackingMaster: false,
    trackers,
    aimX: null,
    aimY: null,
    selectedFixtureId: fixtures[0]?.id ?? null,
    activePresetId: null,
    fullWhite: false,
    autoFollow: true,
    tempoMul: 1,
    beatSync: false,
    editMode: 'live',
    editingPresetId: null,
    draft: null,
    addingTracker: false,
    lookValues: [],
    xfFrom: null,
    xfTo: null,
    xfStartedAt: 0,
    returnStartedAt: null,
    presetAims: {},
    editBeams: {},
  };
}

export function rebuildLiveTouchLooks(
  prev: LiveTouchState,
  fixtures: FixtureDef[],
  patchFixtures: PatchFixture[] = [],
): LiveTouchState {
  const next = createDefaultLiveTouch(fixtures, patchFixtures);
  return {
    ...next,
    editLocked: prev.editLocked,
    bank: prev.bank,
    tempoMul: prev.tempoMul,
    beatSync: prev.beatSync,
  };
}
