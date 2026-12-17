/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */

/** 2D 무대에 그리는 조명 그림 종류 */
export type StageVisualKind =
  | 'moving'
  | 'wash'
  | 'bar'
  | 'blinder'
  | 'strobe'
  | 'laser'
  | 'fog'
  | 'generic';

/** 좌상단 필터 칩 */
export type StageFilterId = 'all' | 'moving' | 'wash' | 'bar' | 'fx';

export interface StageCamera {
  /** 1 = 자동 맞춤 배율 */
  zoom: number;
  panX: number;
  panY: number;
}

export interface StageWorldRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PixelCell {
  r: number;
  g: number;
  b: number;
  brightness: number;
}

export interface FixtureLook {
  fixtureId: string;
  name: string;
  kind: StageVisualKind;
  filter: StageFilterId;
  typeLabel: string;
  x: number;
  y: number;
  universe: number;
  address: number;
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
  pixelCount: 1 | 4 | 8 | 16 | 24;
  pixels: PixelCell[];
  lampCount: 2 | 4 | 8;
  rotationDeg: number;
}
