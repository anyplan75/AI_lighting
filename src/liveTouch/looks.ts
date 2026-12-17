/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
/**
 * 라이브 터치 룩 합성.
 * 디머는 HTP, 색·위치·스트로브는 LTP. Blind 초안은 여기서 출력에 넣지 않는다.
 */
import { lerpChannelValues } from '../engine/crossfade';
import type { ChannelValue, FixtureDef } from '../engine/types';
import type { PatchFixture } from '../patch/types';
import { aimToPanTilt, lerpByte } from './aim';
import type { LiveLookPreset, LiveTouchState } from './types';

function keyOf(v: ChannelValue): string {
  return `${v.fixtureId}:${v.channel}`;
}

function cloneValues(values: ChannelValue[]): ChannelValue[] {
  return values.map((v) => ({ ...v }));
}

/** 디머는 큰 값, 나머지는 나중 값이 이긴다. */
export function mergeHtpLtp(
  base: ChannelValue[],
  overlay: ChannelValue[],
  now = Date.now(),
): ChannelValue[] {
  const map = new Map(base.map((v) => [keyOf(v), { ...v }]));
  for (const v of overlay) {
    const prev = map.get(keyOf(v));
    if (!prev) {
      map.set(keyOf(v), { ...v, changedAt: now });
      continue;
    }
    if (v.kind === 'dimmer' || v.kind === 'virtualDimmer') {
      map.set(keyOf(v), {
        ...prev,
        value: Math.max(prev.value, v.value),
        changedAt: now,
      });
    } else {
      map.set(keyOf(v), { ...v, changedAt: now });
    }
  }
  return [...map.values()];
}

function applyPanTilt(
  values: ChannelValue[],
  fixtureId: string,
  pan: number,
  tilt: number,
  now: number,
): ChannelValue[] {
  return values.map((v) => {
    if (v.fixtureId !== fixtureId) return v;
    if (v.kind === 'pan') return { ...v, value: pan, changedAt: now };
    if (v.kind === 'tilt') return { ...v, value: tilt, changedAt: now };
    return v;
  });
}

function readPanTilt(
  values: ChannelValue[],
  fixtureId: string,
): { pan: number; tilt: number } {
  const pan = values.find((v) => v.fixtureId === fixtureId && v.kind === 'pan')?.value ?? 128;
  const tilt = values.find((v) => v.fixtureId === fixtureId && v.kind === 'tilt')?.value ?? 128;
  return { pan, tilt };
}

function fixturePos(
  patchFixtures: PatchFixture[],
  fixtureId: string,
): { x: number; y: number } {
  const fx = patchFixtures.find((p) => p.id === fixtureId);
  return { x: fx?.position.x ?? 0.5, y: fx?.position.y ?? 0.5 };
}

function whiteOverlay(fixtures: FixtureDef[], now: number): ChannelValue[] {
  const values: ChannelValue[] = [];
  for (const fx of fixtures) {
    for (const ch of fx.channels) {
      let value = 0;
      if (ch.kind === 'dimmer' || ch.kind === 'virtualDimmer') value = 255;
      else if (ch.kind === 'color') value = 255;
      else if (ch.kind === 'pan' || ch.kind === 'tilt') value = 128;
      values.push({
        fixtureId: fx.id,
        channel: ch.offset,
        kind: ch.kind,
        value,
        changedAt: now,
      });
    }
  }
  return values;
}

function beatPulse(bpm: number, tempoMul: number, now: number): number {
  const beatMs = 60000 / Math.max(40, bpm * tempoMul);
  const phase = (now % beatMs) / beatMs;
  return phase < 0.18 ? 1 : 0.55;
}

/** 씬 혼합: 디머 HTP, 색·위치는 혼합이 가장 큰 씬. */
export function mixScenes(
  base: ChannelValue[],
  state: LiveTouchState,
  now = Date.now(),
): ChannelValue[] {
  let out = cloneValues(base);
  let best = 0;
  let bestIdx = -1;
  state.sceneMix.forEach((mix, i) => {
    if (mix > best) {
      best = mix;
      bestIdx = i;
    }
  });
  state.scenes.forEach((scene, i) => {
    const mix = state.sceneMix[i] ?? 0;
    if (mix <= 0) return;
    const scaled = scene.values.map((v) => {
      if (v.kind === 'dimmer' || v.kind === 'virtualDimmer') {
        return { ...v, value: Math.round(v.value * mix), changedAt: now };
      }
      return { ...v, changedAt: now };
    });
    out = mergeHtpLtp(out, scaled.filter((v) => v.kind === 'dimmer' || v.kind === 'virtualDimmer'), now);
    if (i === bestIdx) {
      out = mergeHtpLtp(
        out,
        scaled.filter((v) => v.kind !== 'dimmer' && v.kind !== 'virtualDimmer'),
        now,
      );
    }
  });
  return out;
}

export function composeLiveTouchLook(opts: {
  state: LiveTouchState;
  fixtures: FixtureDef[];
  patchFixtures: PatchFixture[];
  fallback: ChannelValue[];
  bpm: number;
  crossfadeSec: number;
  now?: number;
}): ChannelValue[] {
  const now = opts.now ?? Date.now();
  const s = opts.state;
  const preset = s.presets.find((p) => p.id === s.activePresetId);
  let look =
    s.editMode === 'live' && s.draft
      ? cloneValues(s.draft.values)
      : preset
        ? cloneValues(preset.values)
        : cloneValues(s.lookValues.length ? s.lookValues : opts.fallback);

  look = mixScenes(look, s, now);

  const aimX = s.aimX;
  const aimY = s.aimY;
  const returning =
    !s.trackingMaster && s.returnStartedAt != null
      ? Math.min(
          1,
          (now - s.returnStartedAt) / (Math.max(0.05, opts.crossfadeSec) * 1000),
        )
      : 1;

  for (const tracker of s.trackers) {
    const pos = fixturePos(opts.patchFixtures, tracker.fixtureId);
    const follow =
      s.trackingMaster &&
      tracker.enabled &&
      aimX != null &&
      aimY != null;
    if (follow) {
      const aimed = aimToPanTilt(tracker.startX || pos.x, tracker.startY || pos.y, aimX, aimY);
      look = applyPanTilt(look, tracker.fixtureId, aimed.pan, aimed.tilt, now);
    } else if (!s.trackingMaster && s.returnStartedAt != null) {
      const home = s.presetAims[tracker.fixtureId] ?? readPanTilt(preset?.values ?? look, tracker.fixtureId);
      const cur = readPanTilt(look, tracker.fixtureId);
      look = applyPanTilt(
        look,
        tracker.fixtureId,
        lerpByte(cur.pan, home.pan, returning),
        lerpByte(cur.tilt, home.tilt, returning),
        now,
      );
    }
  }

  if (aimX != null && aimY != null && s.selectedFixtureId) {
    const selected = opts.fixtures.find((fx) => fx.id === s.selectedFixtureId);
    const canAim = selected?.channels.some((ch) => ch.kind === 'pan' || ch.kind === 'tilt');
    if (canAim && (!s.trackingMaster || !s.trackers.some((t) => t.fixtureId === s.selectedFixtureId && t.enabled))) {
      const pos = fixturePos(opts.patchFixtures, s.selectedFixtureId);
      const aimed = aimToPanTilt(pos.x, pos.y, aimX, aimY);
      look = applyPanTilt(look, s.selectedFixtureId, aimed.pan, aimed.tilt, now);
    }
  }

  if (s.fullWhite) {
    look = mergeHtpLtp(look, whiteOverlay(opts.fixtures, now), now);
  }

  for (const flashId of s.heldFlashIds) {
    const pad = s.flashes.find((f) => f.id === flashId);
    if (pad) look = mergeHtpLtp(look, pad.values, now);
  }

  if (s.beatSync) {
    const pulse = beatPulse(opts.bpm, s.tempoMul, now);
    look = look.map((v) => {
      if (v.kind === 'dimmer' || v.kind === 'virtualDimmer') {
        return { ...v, value: Math.round(v.value * pulse), changedAt: now };
      }
      return v;
    });
  }

  if (s.xfFrom && s.xfTo) {
    const dur = Math.max(0.05, opts.crossfadeSec) * 1000;
    const t = Math.min(1, (now - s.xfStartedAt) / dur);
    const sampled = lerpChannelValues(s.xfFrom, look, t);
    if (t >= 1) return look;
    return sampled;
  }

  return look;
}

export function capturePresetAims(
  values: ChannelValue[],
  fixtures: FixtureDef[],
): Record<string, { pan: number; tilt: number }> {
  const out: Record<string, { pan: number; tilt: number }> = {};
  for (const fx of fixtures) {
    if (!fx.channels.some((ch) => ch.kind === 'pan' || ch.kind === 'tilt')) continue;
    out[fx.id] = readPanTilt(values, fx.id);
  }
  return out;
}

export function summarizePreset(preset: LiveLookPreset): {
  id: string;
  bank: LiveLookPreset['bank'];
  slot: number;
  label: string;
  colorSummary: string;
  fixtureSummary: string;
  tracking: boolean;
} {
  return {
    id: preset.id,
    bank: preset.bank,
    slot: preset.slot,
    label: preset.label,
    colorSummary: preset.colorSummary,
    fixtureSummary: preset.fixtureSummary,
    tracking: preset.tracking,
  };
}

export function patchDraftChannel(
  draft: LiveLookPreset,
  fixtureId: string,
  patch: { r?: number; g?: number; b?: number; pan?: number; tilt?: number; beam?: number },
  fixtures: FixtureDef[],
  now = Date.now(),
): LiveLookPreset {
  const values = draft.values.map((v) => {
    if (v.fixtureId !== fixtureId) return v;
    const fx = fixtures.find((f) => f.id === fixtureId);
    const label = (fx?.channels.find((ch) => ch.offset === v.channel)?.label ?? '').toUpperCase();
    let value = v.value;
    if (v.kind === 'color') {
      if (patch.r != null && label === 'R') value = patch.r;
      if (patch.g != null && label === 'G') value = patch.g;
      if (patch.b != null && label === 'B') value = patch.b;
    } else if (v.kind === 'pan' && patch.pan != null) value = patch.pan;
    else if (v.kind === 'tilt' && patch.tilt != null) value = patch.tilt;
    return { ...v, value: Math.min(255, Math.max(0, Math.round(value))), changedAt: now };
  });
  const colorSummary =
    patch.r != null || patch.g != null || patch.b != null
      ? `#${[patch.r ?? 255, patch.g ?? 180, patch.b ?? 80]
          .map((n) => Math.min(255, Math.max(0, Math.round(n))).toString(16).padStart(2, '0'))
          .join('')}`
      : draft.colorSummary;
  return { ...draft, values, colorSummary };
}
