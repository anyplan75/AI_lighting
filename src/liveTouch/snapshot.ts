/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
/**
 * 원격 무대용 스냅샷. 위치·색·각도만 넣고 채널 주소는 빼다.
 */
import type { ChannelValue, FixtureDef } from '../engine/types';
import type { PatchFixture } from '../patch/types';
import { classifyFixture } from '../stage/classify';
import { buildFixtureLooks } from '../stage/look';
import type { PatchSet } from '../patch/types';
import { summarizePreset } from './looks';
import type { LiveTouchLook, LiveTouchRemoteSnapshot, LiveTouchState } from './types';

function channelValue(
  values: ChannelValue[],
  fixtureId: string,
  kind: ChannelValue['kind'],
  label?: string,
  fixtures?: FixtureDef[],
): number | null {
  const hits = values.filter((v) => v.fixtureId === fixtureId && v.kind === kind);
  if (!hits.length) return null;
  if (!label || !fixtures) return hits[0]!.value;
  const fx = fixtures.find((f) => f.id === fixtureId);
  const hit = hits.find((v) => fx?.channels.find((ch) => ch.offset === v.channel)?.label === label);
  return hit?.value ?? hits[0]!.value;
}

export function buildFixtureViews(opts: {
  patchFixtures: PatchFixture[];
  fixtures: FixtureDef[];
  values: ChannelValue[];
  state: LiveTouchState;
}): LiveTouchRemoteSnapshot['fixtures'] {
  return opts.patchFixtures.map((fx) => {
    const cls = classifyFixture(fx);
    const dimRaw =
      channelValue(opts.values, fx.id, 'dimmer') ??
      channelValue(opts.values, fx.id, 'virtualDimmer') ??
      0;
    const r = channelValue(opts.values, fx.id, 'color', 'R', opts.fixtures) ?? 0;
    const g = channelValue(opts.values, fx.id, 'color', 'G', opts.fixtures) ?? 0;
    const b = channelValue(opts.values, fx.id, 'color', 'B', opts.fixtures) ?? 0;
    const pan = channelValue(opts.values, fx.id, 'pan') ?? 128;
    const tilt = channelValue(opts.values, fx.id, 'tilt') ?? 128;
    const tracker = opts.state.trackers.find((t) => t.fixtureId === fx.id);
    return {
      id: fx.id,
      name: fx.name,
      kind: cls.kind,
      x: fx.position.x,
      y: fx.position.y,
      dimmer: dimRaw / 255,
      r,
      g,
      b,
      pan,
      tilt,
      beam: fx.beamAngleDeg ?? 40,
      tracking: Boolean(tracker?.enabled && opts.state.trackingMaster),
      hasPanTilt: cls.hasPanTilt,
    };
  });
}

function sceneColor(values: ChannelValue[]): string {
  const colors = values.filter((v) => v.kind === 'color');
  const r = colors[0]?.value ?? 232;
  const g = colors[1]?.value ?? 163;
  const b = colors[2]?.value ?? 23;
  const hex = (n: number) => Math.min(255, Math.max(0, Math.round(n))).toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

function looksWithoutAddress(
  patch: PatchSet,
  values: ChannelValue[],
): LiveTouchLook[] {
  return buildFixtureLooks(patch, values).map((look) => ({
    fixtureId: look.fixtureId,
    name: look.name,
    kind: look.kind,
    filter: look.filter,
    typeLabel: look.typeLabel,
    x: look.x,
    y: look.y,
    dimmer: look.dimmer,
    r: look.r,
    g: look.g,
    b: look.b,
    w: look.w,
    a: look.a,
    pan: look.pan,
    tilt: look.tilt,
    zoom: look.zoom,
    strobe: look.strobe,
    beamAngleDeg: look.beamAngleDeg,
    hasPanTilt: look.hasPanTilt,
    gobo: look.gobo,
    prism: look.prism,
    pixelCount: look.pixelCount,
    pixels: look.pixels,
    lampCount: look.lampCount,
    rotationDeg: look.rotationDeg,
  }));
}

export function buildLiveTouchSnapshot(opts: {
  state: LiveTouchState;
  patchFixtures: PatchFixture[];
  fixtures: FixtureDef[];
  output: ChannelValue[];
  preview?: ChannelValue[] | null;
  blackout: boolean;
  hold: boolean;
  masterDimmer: number;
  crossfadeSec: number;
  bpm: number;
  fps: number;
  artnetRunning: boolean;
  widthM?: number;
  depthM?: number;
  patch?: PatchSet;
}): LiveTouchRemoteSnapshot {
  const editingBlind =
    Boolean(opts.state.editingPresetId) && opts.state.editMode === 'blind' && opts.state.draft;
  const values = editingBlind && opts.preview ? opts.preview : opts.output;
  return {
    engaged: opts.state.engaged,
    editLocked: opts.state.editLocked,
    bank: opts.state.bank,
    presets: opts.state.presets.map(summarizePreset),
    scenes: opts.state.scenes.map((scene, i) => ({
      id: scene.id,
      label: scene.label,
      icon: scene.icon,
      mix: opts.state.sceneMix[i] ?? 0,
      color: sceneColor(scene.values),
    })),
    flashes: opts.state.flashes.map((flash) => ({
      id: flash.id,
      label: flash.label,
      held: opts.state.heldFlashIds.includes(flash.id),
    })),
    sceneMix: [...opts.state.sceneMix] as [number, number, number, number],
    trackingMaster: opts.state.trackingMaster,
    trackers: opts.state.trackers.map((t) => ({ ...t })),
    aimX: opts.state.aimX,
    aimY: opts.state.aimY,
    selectedFixtureId: opts.state.selectedFixtureId,
    activePresetId: opts.state.activePresetId,
    fullWhite: opts.state.fullWhite,
    autoFollow: opts.state.autoFollow,
    tempoMul: opts.state.tempoMul,
    beatSync: opts.state.beatSync,
    editMode: opts.state.editMode,
    editingPresetId: opts.state.editingPresetId,
    addingTracker: opts.state.addingTracker,
    fixtures: buildFixtureViews({
      patchFixtures: opts.patchFixtures,
      fixtures: opts.fixtures,
      values,
      state: opts.state,
    }),
    looks: looksWithoutAddress(
      opts.patch ?? {
        id: 'remote',
        name: 'remote',
        updatedAt: '',
        fixtures: opts.patchFixtures,
      },
      values,
    ).map((look) => {
      const beam = opts.state.editingPresetId ? opts.state.editBeams?.[look.fixtureId] : undefined;
      return beam == null ? look : { ...look, zoom: beam / 255 };
    }),
    widthM: opts.widthM && opts.widthM > 0 ? opts.widthM : 12,
    depthM: opts.depthM && opts.depthM > 0 ? opts.depthM : 8,
    blackout: opts.blackout,
    hold: opts.hold,
    masterDimmer: opts.masterDimmer,
    crossfadeSec: opts.crossfadeSec,
    bpm: opts.bpm,
    fps: opts.fps,
    artnetRunning: opts.artnetRunning,
  };
}
