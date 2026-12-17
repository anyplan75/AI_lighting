/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
/**
 * 아이패드 라이브 터치용 룩·씬·추적 상태.
 * 채널 주소는 엔진 값에만 있고, 원격 화면에는 요약만 보낸다.
 */
import type { ChannelValue } from '../engine/types';

export type LiveTouchBank = 'A' | 'B';
export type LiveTouchEditMode = 'live' | 'blind';
export type TempoMul = 0.5 | 1 | 2;

/** 무대에 그리는 조명 한 대. 주소는 넣지 않는다. */
export interface LiveTouchFixtureView {
  id: string;
  name: string;
  kind: string;
  x: number;
  y: number;
  dimmer: number;
  r: number;
  g: number;
  b: number;
  pan: number;
  tilt: number;
  beam: number;
  tracking: boolean;
  hasPanTilt: boolean;
}

/** 원격 무대 렌더러가 읽는 룩. FixtureLook에서 주소를 뺀 값. */
export interface LiveTouchLook {
  fixtureId: string;
  name: string;
  kind: string;
  filter: string;
  typeLabel: string;
  x: number;
  y: number;
  dimmer: number;
  r: number;
  g: number;
  b: number;
  w: number;
  a: number;
  pan: number;
  tilt: number;
  zoom: number;
  strobe: number;
  beamAngleDeg: number;
  hasPanTilt: boolean;
  gobo: boolean;
  prism: boolean;
  pixelCount: number;
  pixels: Array<{ r: number; g: number; b: number; brightness: number }>;
  lampCount: number;
  rotationDeg: number;
}

export interface LiveTouchTracker {
  fixtureId: string;
  startX: number;
  startY: number;
  enabled: boolean;
}

export interface LiveLookPreset {
  id: string;
  bank: LiveTouchBank;
  slot: number;
  label: string;
  colorSummary: string;
  fixtureSummary: string;
  tracking: boolean;
  values: ChannelValue[];
}

export interface LiveSceneSlot {
  id: string;
  label: string;
  icon: string;
  values: ChannelValue[];
}

export interface FlashPad {
  id: string;
  label: string;
  values: ChannelValue[];
}

export interface LiveTouchState {
  engaged: boolean;
  editLocked: boolean;
  bank: LiveTouchBank;
  presets: LiveLookPreset[];
  scenes: LiveSceneSlot[];
  flashes: FlashPad[];
  sceneMix: [number, number, number, number];
  heldFlashIds: string[];
  trackingMaster: boolean;
  trackers: LiveTouchTracker[];
  aimX: number | null;
  aimY: number | null;
  selectedFixtureId: string | null;
  activePresetId: string | null;
  fullWhite: boolean;
  autoFollow: boolean;
  tempoMul: TempoMul;
  beatSync: boolean;
  editMode: LiveTouchEditMode;
  editingPresetId: string | null;
  draft: LiveLookPreset | null;
  addingTracker: boolean;
  lookValues: ChannelValue[];
  xfFrom: ChannelValue[] | null;
  xfTo: ChannelValue[] | null;
  xfStartedAt: number;
  returnStartedAt: number | null;
  /** 추적 OFF 때 돌아갈 프리셋 Pan/Tilt */
  presetAims: Record<string, { pan: number; tilt: number }>;
  /** 편집 중 줌. 패치에 줌 채널이 없어도 무대 빔 폭에 쓴다. */
  editBeams: Record<string, number>;
}

/** 원격에 보내는 화면 요약. 채널·패치 없음. */
export interface LiveTouchRemoteSnapshot {
  engaged: boolean;
  editLocked: boolean;
  bank: LiveTouchBank;
  presets: Array<{
    id: string;
    bank: LiveTouchBank;
    slot: number;
    label: string;
    colorSummary: string;
    fixtureSummary: string;
    tracking: boolean;
  }>;
  scenes: Array<{ id: string; label: string; icon: string; mix: number; color: string }>;
  flashes: Array<{ id: string; label: string; held: boolean }>;
  sceneMix: [number, number, number, number];
  trackingMaster: boolean;
  trackers: LiveTouchTracker[];
  aimX: number | null;
  aimY: number | null;
  selectedFixtureId: string | null;
  activePresetId: string | null;
  fullWhite: boolean;
  autoFollow: boolean;
  tempoMul: TempoMul;
  beatSync: boolean;
  editMode: LiveTouchEditMode;
  editingPresetId: string | null;
  addingTracker: boolean;
  fixtures: LiveTouchFixtureView[];
  /** 기존 2D 무대 렌더러용 룩. 유니버스·주소는 넣지 않는다. */
  looks: LiveTouchLook[];
  widthM: number;
  depthM: number;
  blackout: boolean;
  hold: boolean;
  masterDimmer: number;
  crossfadeSec: number;
  bpm: number;
  fps: number;
  artnetRunning: boolean;
}
