/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import type { ChannelValue } from '../engine/types';
import type { PatchChannelDef, PatchFixture, PatchSet } from '../patch/types';
import { classifyFixture } from './classify';
import { extractPixels, mixRgbwa } from './pixels';
import type { FixtureLook } from './types';

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

function valuesByFixture(values: ChannelValue[]): Map<string, Map<number, number>> {
  const map = new Map<string, Map<number, number>>();
  for (const v of values) {
    let m = map.get(v.fixtureId);
    if (!m) {
      m = new Map();
      map.set(v.fixtureId, m);
    }
    m.set(v.channel, v.value);
  }
  return map;
}

function channelByLabel(
  channels: PatchChannelDef[],
  values: Map<number, number>,
  re: RegExp,
): number | null {
  const found = channels.find((c) => re.test(c.label ?? ''));
  if (!found) return null;
  return values.get(found.offset) ?? 0;
}

/** 패치 + 현재 출력 → 무대에 그릴 룩. 엔진 병합 결과를 읽기만 한다. */
export function buildFixtureLooks(
  patch: PatchSet,
  values: ChannelValue[],
): FixtureLook[] {
  const byFx = valuesByFixture(values);

  return patch.fixtures.map((fx) => {
    const m = byFx.get(fx.id) ?? new Map<number, number>();
    const cls = classifyFixture(fx);
    const role = (name: PatchChannelDef['role'], fallback = 0) => {
      const ch = fx.channels.find((c) => c.role === name);
      if (!ch) return fallback;
      return m.get(ch.offset) ?? fallback;
    };

    const dimRaw = role('dimmer', -1);
    const vdimRaw = role('virtualDimmer', -1);
    let dimmer =
      dimRaw >= 0 ? dimRaw / 255 : vdimRaw >= 0 ? vdimRaw / 255 : 1;

    let r = role('R');
    let g = role('G');
    let b = role('B');
    const w = role('W');
    const a = role('A');
    if (vdimRaw >= 0 && dimRaw < 0) {
      const scale = vdimRaw / 255;
      r *= scale;
      g *= scale;
      b *= scale;
    }

    const mixed = mixRgbwa(r, g, b, w, a);
    const pan = role('pan', 128);
    const tilt = role('tilt', 128);
    const zoomCh = channelByLabel(fx.channels, m, /zoom|줌/i);
    const zoom =
      zoomCh != null
        ? zoomCh / 255
        : cls.kind === 'moving'
          ? categoryDefaultZoom(fx)
          : 0.45;
    const goboVal = channelByLabel(fx.channels, m, /gobo|고보/i);
    const prismVal = channelByLabel(fx.channels, m, /prism|프리즘/i);
    const baseAngle = fx.beamAngleDeg ?? 180;
    const beamAngleDeg = cls.hasPanTilt
      ? baseAngle + ((pan - 128) / 128) * 90
      : baseAngle;
    const rotationDeg = cls.kind === 'bar' ? baseAngle : beamAngleDeg;

    return {
      fixtureId: fx.id,
      name: fx.name,
      kind: cls.kind,
      filter: cls.filter,
      typeLabel: cls.typeLabel,
      x: fx.position.x,
      y: fx.position.y,
      universe: fx.universe,
      address: fx.address,
      dimmer: clamp01(dimmer),
      r: mixed.r,
      g: mixed.g,
      b: mixed.b,
      w,
      a,
      pan,
      tilt,
      zoom: clamp01(zoom),
      strobe: role('strobe') / 255,
      beamAngleDeg,
      hasPanTilt: cls.hasPanTilt,
      gobo: cls.gobo || (goboVal != null && goboVal > 8),
      prism: cls.prism || (prismVal != null && prismVal > 8),
      pixelCount: cls.pixelCount,
      pixels: extractPixels(fx, m, cls.pixelCount, clamp01(dimmer)),
      lampCount: cls.lampCount,
      rotationDeg,
    };
  });
}

function categoryDefaultZoom(fx: PatchFixture): number {
  const cat = (fx.group ?? '').split('/')[0];
  if (cat === 'Beam') return 0.18;
  if (cat === 'Spot') return 0.42;
  return 0.32;
}
