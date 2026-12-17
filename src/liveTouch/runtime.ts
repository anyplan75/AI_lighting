/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
/**
 * 라이브 터치 상태 변경. 스토어는 결과만 받아 Override 룩을 갱신한다.
 */
import type { ChannelValue, FixtureDef } from '../engine/types';
import type { PatchFixture } from '../patch/types';
import { clamp01Coord, clampMix } from './aim';
import { createDefaultLiveTouch, createDefaultPresets } from './defaults';
import { capturePresetAims, composeLiveTouchLook, patchDraftChannel } from './looks';
import type {
  LiveLookPreset,
  LiveTouchBank,
  LiveTouchEditMode,
  LiveTouchState,
  TempoMul,
} from './types';

export function ensureLiveTouch(
  state: LiveTouchState | undefined,
  fixtures: FixtureDef[],
  patchFixtures: PatchFixture[],
): LiveTouchState {
  if (state?.presets?.length === 16) return state;
  return createDefaultLiveTouch(fixtures, patchFixtures);
}

function withLook(
  state: LiveTouchState,
  fixtures: FixtureDef[],
  patchFixtures: PatchFixture[],
  fallback: ChannelValue[],
  bpm: number,
  crossfadeSec: number,
  now = Date.now(),
): LiveTouchState {
  const lookValues = composeLiveTouchLook({
    state,
    fixtures,
    patchFixtures,
    fallback,
    bpm,
    crossfadeSec,
    now,
  });
  return { ...state, lookValues };
}

export function firePreset(
  state: LiveTouchState,
  presetId: string,
  currentOutput: ChannelValue[],
  fixtures: FixtureDef[],
  patchFixtures: PatchFixture[],
  bpm: number,
  crossfadeSec: number,
): LiveTouchState {
  const preset = state.presets.find((p) => p.id === presetId);
  if (!preset) return state;
  const next: LiveTouchState = {
    ...state,
    engaged: true,
    activePresetId: preset.id,
    trackingMaster: preset.tracking ? state.trackingMaster : state.trackingMaster,
    trackers: preset.tracking
      ? state.trackers.map((t) => ({ ...t, enabled: true }))
      : state.trackers,
    xfFrom: currentOutput.map((v) => ({ ...v })),
    xfTo: preset.values.map((v) => ({ ...v })),
    xfStartedAt: Date.now(),
    presetAims: capturePresetAims(preset.values, fixtures),
    returnStartedAt: null,
    autoFollow: false,
  };
  return withLook(next, fixtures, patchFixtures, currentOutput, bpm, crossfadeSec);
}

export function setBank(state: LiveTouchState, bank: LiveTouchBank): LiveTouchState {
  return { ...state, bank };
}

export function setLock(state: LiveTouchState, locked: boolean): LiveTouchState {
  if (locked) {
    return {
      ...state,
      editLocked: true,
      editingPresetId: null,
      draft: null,
      addingTracker: false,
    };
  }
  return { ...state, editLocked: false };
}

export function beginEdit(state: LiveTouchState, presetId: string): LiveTouchState {
  if (state.editLocked) return state;
  const preset = state.presets.find((p) => p.id === presetId);
  if (!preset) return state;
  const firstFixtureId = preset.values[0]?.fixtureId ?? null;
  return {
    ...state,
    editingPresetId: preset.id,
    draft: {
      ...preset,
      values: preset.values.map((v) => ({ ...v })),
    },
    selectedFixtureId: state.selectedFixtureId ?? firstFixtureId,
  };
}

export function setEditMode(
  state: LiveTouchState,
  mode: LiveTouchEditMode,
): LiveTouchState {
  return { ...state, editMode: mode };
}

export function patchDraft(
  state: LiveTouchState,
  fixtureId: string,
  patch: { r?: number; g?: number; b?: number; pan?: number; tilt?: number; beam?: number },
  fixtures: FixtureDef[],
): LiveTouchState {
  if (!state.draft || state.editLocked) return state;
  return {
    ...state,
    selectedFixtureId: fixtureId,
    draft: patchDraftChannel(state.draft, fixtureId, patch, fixtures),
    editBeams:
      patch.beam != null
        ? { ...(state.editBeams || {}), [fixtureId]: Math.min(255, Math.max(0, Math.round(patch.beam))) }
        : state.editBeams || {},
  };
}

export function saveEdit(state: LiveTouchState): LiveTouchState {
  if (!state.draft || !state.editingPresetId) return state;
  const presets = state.presets.map((p) =>
    p.id === state.editingPresetId ? { ...state.draft!, values: state.draft!.values.map((v) => ({ ...v })) } : p,
  );
  return {
    ...state,
    presets,
    editingPresetId: null,
    draft: null,
    addingTracker: false,
  };
}

export function cancelEdit(state: LiveTouchState): LiveTouchState {
  return {
    ...state,
    editingPresetId: null,
    draft: null,
    addingTracker: false,
  };
}

export function resetPreset(
  state: LiveTouchState,
  presetId: string,
  fixtures: FixtureDef[],
): LiveTouchState {
  if (state.editLocked) return state;
  const fresh = createDefaultPresets(fixtures).find((p) => p.id === presetId);
  if (!fresh) return state;
  const presets = state.presets.map((p) => (p.id === presetId ? fresh : p));
  const draft =
    state.editingPresetId === presetId
      ? { ...fresh, values: fresh.values.map((v) => ({ ...v })) }
      : state.draft;
  return { ...state, presets, draft };
}

export function setTrackingMaster(
  state: LiveTouchState,
  on: boolean,
): LiveTouchState {
  return {
    ...state,
    trackingMaster: on,
    engaged: true,
    returnStartedAt: on ? null : Date.now(),
    trackers: on
      ? state.trackers.map((t) => ({ ...t, enabled: t.enabled || state.trackers.length > 0 }))
      : state.trackers,
  };
}

export function togglePresetTracking(
  state: LiveTouchState,
  presetId: string,
): LiveTouchState {
  return {
    ...state,
    presets: state.presets.map((p) =>
      p.id === presetId ? { ...p, tracking: !p.tracking } : p,
    ),
  };
}

export function selectFixture(
  state: LiveTouchState,
  fixtureId: string,
): LiveTouchState {
  return { ...state, selectedFixtureId: fixtureId };
}

export function startAddTracker(state: LiveTouchState): LiveTouchState {
  if (state.editLocked) return state;
  return { ...state, addingTracker: true };
}

export function placeTrackerStart(
  state: LiveTouchState,
  fixtureId: string,
  x: number,
  y: number,
): LiveTouchState {
  const startX = clamp01Coord(x);
  const startY = clamp01Coord(y);
  const exists = state.trackers.some((t) => t.fixtureId === fixtureId);
  const trackers = exists
    ? state.trackers.map((t) =>
        t.fixtureId === fixtureId ? { ...t, startX, startY, enabled: true } : t,
      )
    : [...state.trackers, { fixtureId, startX, startY, enabled: true }];
  return {
    ...state,
    trackers,
    addingTracker: false,
    selectedFixtureId: fixtureId,
    trackingMaster: true,
    engaged: true,
  };
}

export function aimStage(
  state: LiveTouchState,
  x: number,
  y: number,
  fixtures: FixtureDef[],
  patchFixtures: PatchFixture[],
  fallback: ChannelValue[],
  bpm: number,
  crossfadeSec: number,
): LiveTouchState {
  const next: LiveTouchState = {
    ...state,
    engaged: true,
    aimX: clamp01Coord(x),
    aimY: clamp01Coord(y),
    autoFollow: false,
  };
  return withLook(next, fixtures, patchFixtures, fallback, bpm, crossfadeSec);
}

export function setFlash(
  state: LiveTouchState,
  flashId: string,
  held: boolean,
  fixtures: FixtureDef[],
  patchFixtures: PatchFixture[],
  fallback: ChannelValue[],
  bpm: number,
  crossfadeSec: number,
): LiveTouchState {
  const heldFlashIds = held
    ? Array.from(new Set([...state.heldFlashIds, flashId]))
    : state.heldFlashIds.filter((id) => id !== flashId);
  const next = { ...state, engaged: true, heldFlashIds };
  return withLook(next, fixtures, patchFixtures, fallback, bpm, crossfadeSec);
}

export function setSceneMix(
  state: LiveTouchState,
  sceneId: string,
  mix: number,
  fixtures: FixtureDef[],
  patchFixtures: PatchFixture[],
  fallback: ChannelValue[],
  bpm: number,
  crossfadeSec: number,
): LiveTouchState {
  const idx = state.scenes.findIndex((s) => s.id === sceneId);
  if (idx < 0) return state;
  const sceneMix = [...state.sceneMix] as [number, number, number, number];
  sceneMix[idx] = clampMix(mix);
  const next = { ...state, engaged: true, sceneMix };
  return withLook(next, fixtures, patchFixtures, fallback, bpm, crossfadeSec);
}

export function toggleScene(
  state: LiveTouchState,
  sceneId: string,
  fixtures: FixtureDef[],
  patchFixtures: PatchFixture[],
  fallback: ChannelValue[],
  bpm: number,
  crossfadeSec: number,
): LiveTouchState {
  const idx = state.scenes.findIndex((s) => s.id === sceneId);
  if (idx < 0) return state;
  const cur = state.sceneMix[idx] ?? 0;
  return setSceneMix(
    state,
    sceneId,
    cur >= 0.5 ? 0 : 1,
    fixtures,
    patchFixtures,
    fallback,
    bpm,
    crossfadeSec,
  );
}

export function setFullWhite(state: LiveTouchState, on: boolean): LiveTouchState {
  return { ...state, engaged: true, fullWhite: on, autoFollow: on ? false : state.autoFollow };
}

export function setAutoFollow(state: LiveTouchState, on: boolean): LiveTouchState {
  if (!on) return { ...state, autoFollow: false };
  return {
    ...state,
    autoFollow: true,
    engaged: false,
    fullWhite: false,
    heldFlashIds: [],
    sceneMix: [0, 0, 0, 0],
    aimX: null,
    aimY: null,
    xfFrom: null,
    xfTo: null,
  };
}

export function setTempoMul(state: LiveTouchState, mul: TempoMul): LiveTouchState {
  return { ...state, tempoMul: mul };
}

export function setBeatSync(state: LiveTouchState, on: boolean): LiveTouchState {
  return { ...state, beatSync: on, engaged: on ? true : state.engaged };
}

export function clearImprov(state: LiveTouchState): LiveTouchState {
  return {
    ...state,
    heldFlashIds: [],
    sceneMix: [0, 0, 0, 0],
    fullWhite: false,
    aimX: null,
    aimY: null,
    beatSync: false,
    returnStartedAt: state.trackingMaster ? state.returnStartedAt : Date.now(),
  };
}

export function refreshLook(
  state: LiveTouchState,
  fixtures: FixtureDef[],
  patchFixtures: PatchFixture[],
  fallback: ChannelValue[],
  bpm: number,
  crossfadeSec: number,
  now = Date.now(),
): LiveTouchState {
  if (!state.engaged) return state;
  const xfDone =
    state.xfFrom && state.xfTo
      ? now - state.xfStartedAt >= Math.max(0.05, crossfadeSec) * 1000
      : true;
  const next = withLook(state, fixtures, patchFixtures, fallback, bpm, crossfadeSec, now);
  if (xfDone) return { ...next, xfFrom: null, xfTo: null };
  return next;
}

export function clonePreset(preset: LiveLookPreset): LiveLookPreset {
  return { ...preset, values: preset.values.map((v) => ({ ...v })) };
}
