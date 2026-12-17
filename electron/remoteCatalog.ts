/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
/**
 * 원격 UI용 카탈로그 — 큐 이름·오버라이드 라벨만. 채널·패치·인벤토리 비포함.
 */
import type { SharedSyncState } from './sharedStore';

export interface RemoteLabel {
  id: string;
  label: string;
}

/** 기본 오버라이드 패드 라벨 (채널 값 비노출) */
export const DEFAULT_REMOTE_OVERRIDES: RemoteLabel[] = [
  { id: 'pad-warm', label: 'WARM' },
  { id: 'pad-cold', label: 'COLD' },
  { id: 'pad-spot', label: 'SPOT' },
  { id: 'pad-strobe', label: 'STROBE' },
  { id: 'pad-bar', label: 'BAR' },
  { id: 'pad-all', label: 'FULL' },
  { id: 'pad-soft', label: 'SOFT' },
  { id: 'pad-hold-pose', label: 'POSE' },
];

interface SheetLike {
  items?: Array<{ id?: unknown; label?: unknown; kind?: unknown }>;
  currentIndex?: unknown;
  standbyIndex?: unknown;
  songEnded?: unknown;
}

function asSheet(raw: unknown): SheetLike {
  if (!raw || typeof raw !== 'object') return {};
  return raw as SheetLike;
}

export function describeRemoteShow(state: SharedSyncState): {
  currentLabel: string;
  nextLabel: string;
  follow: boolean;
  songEnded: boolean;
  currentIndex: number;
  standbyIndex: number;
  itemCount: number;
} {
  const sheet = asSheet(state.showCueSheet);
  const items = Array.isArray(sheet.items) ? sheet.items : [];
  const currentIndex =
    typeof sheet.currentIndex === 'number' ? sheet.currentIndex : -1;
  const standbyIndex =
    typeof sheet.standbyIndex === 'number' ? sheet.standbyIndex : 0;
  const current = currentIndex >= 0 ? items[currentIndex] : null;
  const next = items[standbyIndex] ?? null;
  const currentLabel =
    current && typeof current.label === 'string' && current.label
      ? current.label
      : items.length
        ? '시작 전'
        : '큐시트 없음';
  const nextLabel =
    next && typeof next.label === 'string' && next.label
      ? next.label
      : currentIndex >= 0
        ? '마지막 큐'
        : '—';
  return {
    currentLabel,
    nextLabel,
    follow: currentIndex >= 0,
    songEnded: Boolean(sheet.songEnded),
    currentIndex,
    standbyIndex,
    itemCount: items.length,
  };
}

function asPatchFixtures(state: SharedSyncState): Array<{
  id: string;
  name: string;
  position?: { x?: number; y?: number };
  beamAngleDeg?: number;
  group?: string;
  channels?: Array<{ role?: string }>;
}> {
  const sets = Array.isArray(state.patchSets) ? state.patchSets : [];
  const active =
    sets.find(
      (s) =>
        s &&
        typeof s === 'object' &&
        (s as { id?: string }).id === state.activePatchSetId,
    ) ?? sets[0];
  const fixtures =
    active && typeof active === 'object'
      ? (active as { fixtures?: unknown }).fixtures
      : [];
  return Array.isArray(fixtures)
    ? (fixtures as Array<{
        id: string;
        name: string;
        position?: { x?: number; y?: number };
        beamAngleDeg?: number;
        group?: string;
        channels?: Array<{ role?: string }>;
      }>)
    : [];
}

/** 아이패드 라이브 터치 화면용. 채널 주소는 넣지 않는다. */
export function buildRemoteLiveView(state: SharedSyncState): Record<string, unknown> {
  if (state.liveTouchSnapshot && typeof state.liveTouchSnapshot === 'object') {
    return state.liveTouchSnapshot as Record<string, unknown>;
  }
  const fixtures = asPatchFixtures(state).map((fx) => {
    const hasPanTilt = Boolean(
      fx.channels?.some((ch) => ch.role === 'pan' || ch.role === 'tilt'),
    );
    const group = String(fx.group || '');
    const kind = hasPanTilt
      ? 'moving'
      : /bar/i.test(group)
        ? 'bar'
        : /blinder/i.test(group)
          ? 'blinder'
          : 'wash';
    return {
      id: fx.id,
      name: fx.name,
      kind,
      x: fx.position?.x ?? 0.5,
      y: fx.position?.y ?? 0.5,
      dimmer: 0.4,
      r: 255,
      g: 200,
      b: 140,
      pan: 128,
      tilt: 128,
      beam: fx.beamAngleDeg ?? 40,
      tracking: false,
      hasPanTilt,
      group,
    };
  });
  const looks = fixtures.map((fx) => ({
    fixtureId: fx.id,
    name: fx.name,
    kind: fx.kind,
    filter: fx.kind === 'bar' ? 'bar' : fx.kind === 'moving' ? 'moving' : 'wash',
    typeLabel: fx.name,
    x: fx.x,
    y: fx.y,
    dimmer: fx.dimmer,
    r: fx.r,
    g: fx.g,
    b: fx.b,
    w: 0,
    a: 0,
    pan: fx.pan,
    tilt: fx.tilt,
    zoom: 0.4,
    strobe: 0,
    beamAngleDeg: fx.beam,
    hasPanTilt: fx.hasPanTilt,
    gobo: false,
    prism: false,
    pixelCount: fx.kind === 'bar' ? 8 : 1,
    pixels:
      fx.kind === 'bar'
        ? Array.from({ length: 8 }, () => ({ r: fx.r, g: fx.g, b: fx.b, brightness: fx.dimmer }))
        : [],
    lampCount: 1,
    rotationDeg: fx.beam,
  }));
  return {
    engaged: false,
    editLocked: true,
    bank: 'A',
    presets: ['A', 'B'].flatMap((bank) =>
      Array.from({ length: 8 }, (_, slot) => ({
        id: `${bank}${slot + 1}`,
        bank,
        slot,
        label: `${bank}${slot + 1}`,
        colorSummary: '#e8a317',
        fixtureSummary: '조명',
        tracking: false,
      })),
    ),
    scenes: [
      { id: 'scene-1', label: '입장', icon: '▶', mix: 0, color: '#ffc88c' },
      { id: 'scene-2', label: '본행사', icon: '◆', mix: 0, color: '#ffa046' },
      { id: 'scene-3', label: '클라이맥스', icon: '★', mix: 0, color: '#ff3c50' },
      { id: 'scene-4', label: '퇴장', icon: '◀', mix: 0, color: '#788cc8' },
    ],
    flashes: [
      { id: 'flash-1', label: '블라인더', held: false },
      { id: 'flash-2', label: '스트로브', held: false },
      { id: 'flash-3', label: '펀치', held: false },
      { id: 'flash-4', label: '화이트', held: false },
    ],
    sceneMix: [0, 0, 0, 0],
    trackingMaster: false,
    trackers: [],
    fixtures: fixtures.map(({ group: _group, ...fx }) => fx),
    looks,
    widthM: 12,
    depthM: 8,
    blackout: Boolean(state.blackout),
    hold: Boolean(state.hold),
    masterDimmer: state.masterDimmer,
    crossfadeSec: state.crossfadeSec,
    bpm: state.bpm,
    fps: 40,
    artnetRunning: false,
  };
}

export function buildRemoteCatalog(state: SharedSyncState): {
  cues: Array<RemoteLabel & { kind: string }>;
  overrides: RemoteLabel[];
  currentLabel: string;
  nextLabel: string;
  follow: boolean;
  songEnded: boolean;
} {
  const sheet = asSheet(state.showCueSheet);
  const items = Array.isArray(sheet.items) ? sheet.items : [];
  const cues = items
    .filter((c) => typeof c.id === 'string' && c.id)
    .map((c) => ({
      id: String(c.id),
      label: typeof c.label === 'string' && c.label ? c.label : String(c.id),
      kind: c.kind === 'song' ? 'song' : 'fixed',
    }));
  const show = describeRemoteShow(state);
  return {
    cues,
    overrides: DEFAULT_REMOTE_OVERRIDES,
    currentLabel: show.currentLabel,
    nextLabel: show.nextLabel,
    follow: show.follow,
    songEnded: show.songEnded,
  };
}
