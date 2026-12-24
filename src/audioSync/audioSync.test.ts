/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import { describe, expect, it } from 'vitest';
import type { ChannelValue, FixtureDef } from '../engine/types';
import { parseInboundLightMessage } from './protocol';
import {
  applyInboundMessage,
  composeAudioLayer,
  createAudioLayerRuntime,
  noteZoneManual,
  resumeAudioZones,
  tickAudioLayer,
} from './runtime';
import { classifyFixtureZone, isZoneAudioAllowed } from './zones';
import { DEFAULT_AUDIO_SYNC_SETTINGS, TALK_CALM_FADE_MS } from './types';
import type { PlacementItem } from '../inventory/types';

const keyFx: FixtureDef = {
  id: 'fx-key',
  name: 'Key Light Center',
  universe: 1,
  address: 1,
  channels: [
    { offset: 0, kind: 'dimmer', label: 'Dim' },
    { offset: 1, kind: 'color', label: 'R' },
    { offset: 2, kind: 'color', label: 'G' },
    { offset: 3, kind: 'color', label: 'B' },
  ],
};

const washFx: FixtureDef = {
  id: 'fx-wash',
  name: 'Wash Back',
  universe: 1,
  address: 10,
  channels: [
    { offset: 0, kind: 'dimmer', label: 'Dim' },
    { offset: 1, kind: 'color', label: 'R' },
    { offset: 2, kind: 'color', label: 'G' },
    { offset: 3, kind: 'color', label: 'B' },
  ],
};

const keyPlace: PlacementItem = {
  id: 'fx-key',
  inventoryItemId: null,
  name: 'Key Light Center',
  category: 'Spot',
  fromInventory: true,
  x: 0.5,
  y: 0.2,
  mountZone: 'Front',
  role: 'key',
  reason: 'test',
  universe: 1,
  startChannel: 1,
  channelMap: [],
};

function ch(
  fixtureId: string,
  channel: number,
  kind: ChannelValue['kind'],
  value: number,
): ChannelValue {
  return { fixtureId, channel, kind, value, changedAt: 1 };
}

function baseLook(): ChannelValue[] {
  return [
    ch('fx-key', 0, 'dimmer', 180),
    ch('fx-key', 1, 'color', 255),
    ch('fx-key', 2, 'color', 220),
    ch('fx-key', 3, 'color', 180),
    ch('fx-wash', 0, 'dimmer', 120),
    ch('fx-wash', 1, 'color', 40),
    ch('fx-wash', 2, 'color', 80),
    ch('fx-wash', 3, 'color', 200),
  ];
}

function enabledRuntime() {
  const runtime = createAudioLayerRuntime({
    ...DEFAULT_AUDIO_SYNC_SETTINGS,
    enabled: true,
    effectStrength: 1,
    pulseMax: 200,
  });
  return applyInboundMessage(runtime, { type: 'MUSIC_STATE', state: 'PLAYING' }, 0);
}

describe('오디오 연동 구역·층', () => {
  it('배치 역할 key는 KEY_LIGHT이고 오디오가 허용되지 않는다', () => {
    expect(classifyFixtureZone({ fixture: keyFx, placement: keyPlace })).toBe('KEY_LIGHT');
    expect(
      isZoneAudioAllowed('KEY_LIGHT', {
        KEY_LIGHT: false,
        BACK_WASH: true,
        MOVING_HEAD: true,
        FX_STROBE: true,
      }),
    ).toBe(false);
  });

  it('KEY_LIGHT는 펄스·색 이동 뒤에도 밝기와 색이 그대로다', () => {
    let runtime = enabledRuntime();
    runtime = applyInboundMessage(
      runtime,
      { type: 'LIGHT_PULSE', ruleId: 'kick', intensity: 1, durationMs: 200 },
      1000,
    );
    runtime = applyInboundMessage(
      runtime,
      {
        type: 'LIGHT_COLOR_SHIFT',
        ruleId: 'keys',
        pitchHz: 440,
        normalizedValue: 1,
      },
      1000,
    );
    const out = composeAudioLayer(baseLook(), runtime, {
      fixtures: [keyFx, washFx],
      placements: [keyPlace],
      now: 1050,
    });
    const key = out.filter((v) => v.fixtureId === 'fx-key');
    expect(key.map((v) => v.value)).toEqual([180, 255, 220, 180]);
    const washDim = out.find((v) => v.fixtureId === 'fx-wash' && v.kind === 'dimmer');
    expect(washDim!.value).toBeGreaterThan(120);
  });

  it('펄스는 설정한 최대 밝기를 넘지 않는다', () => {
    let runtime = enabledRuntime();
    runtime = applyInboundMessage(
      runtime,
      { type: 'LIGHT_PULSE', ruleId: 'kick', intensity: 1, durationMs: 200 },
      0,
    );
    const loud = baseLook().map((v) =>
      v.fixtureId === 'fx-wash' && v.kind === 'dimmer' ? { ...v, value: 190 } : v,
    );
    const out = composeAudioLayer(loud, runtime, {
      fixtures: [keyFx, washFx],
      placements: [keyPlace],
      now: 50,
    });
    const washDim = out.find((v) => v.fixtureId === 'fx-wash' && v.kind === 'dimmer');
    expect(washDim!.value).toBeLessThanOrEqual(200);
    expect(washDim!.value).toBeGreaterThan(190);
  });

  it('TALK_CALM이면 오디오 층이 1.5초에 걸쳐 0이 되고 기본 장면은 남는다', () => {
    let runtime = enabledRuntime();
    runtime = applyInboundMessage(
      runtime,
      { type: 'LIGHT_PULSE', ruleId: 'kick', intensity: 1, durationMs: 4000 },
      0,
    );
    runtime = applyInboundMessage(runtime, { type: 'MUSIC_STATE', state: 'TALK_CALM' }, 100);
    const mid = tickAudioLayer(runtime, 100 + TALK_CALM_FADE_MS / 2);
    expect(mid.layerGain).toBeGreaterThan(0.4);
    expect(mid.layerGain).toBeLessThan(0.6);
    const done = tickAudioLayer(runtime, 100 + TALK_CALM_FADE_MS);
    expect(done.layerGain).toBe(0);
    const out = composeAudioLayer(baseLook(), done, {
      fixtures: [keyFx, washFx],
      placements: [keyPlace],
      now: 100 + TALK_CALM_FADE_MS,
    });
    expect(out.find((v) => v.fixtureId === 'fx-wash' && v.kind === 'dimmer')!.value).toBe(120);
  });

  it('OFF이면 오디오 연동이 바로 멈춘다', () => {
    let runtime = enabledRuntime();
    runtime = applyInboundMessage(
      runtime,
      { type: 'LIGHT_PULSE', ruleId: 'kick', intensity: 1, durationMs: 400 },
      0,
    );
    runtime = applyInboundMessage(runtime, { type: 'MUSIC_STATE', state: 'OFF' }, 10);
    expect(runtime.paused).toBe(true);
    const out = composeAudioLayer(baseLook(), runtime, {
      fixtures: [keyFx, washFx],
      placements: [keyPlace],
      now: 20,
    });
    expect(out.find((v) => v.fixtureId === 'fx-wash' && v.kind === 'dimmer')!.value).toBe(120);
  });

  it('수동 조작한 구역은 즉시 오디오가 빠지고 10초 뒤 다시 받는다', () => {
    let runtime = enabledRuntime();
    runtime = applyInboundMessage(
      runtime,
      { type: 'LIGHT_PULSE', ruleId: 'kick', intensity: 1, durationMs: 20_000 },
      0,
    );
    const noted = noteZoneManual(runtime, ['BACK_WASH'], 1000);
    runtime = noted.runtime;
    expect(noted.released).toEqual(['BACK_WASH']);
    const during = composeAudioLayer(baseLook(), runtime, {
      fixtures: [keyFx, washFx],
      placements: [keyPlace],
      now: 1500,
    });
    expect(during.find((v) => v.fixtureId === 'fx-wash' && v.kind === 'dimmer')!.value).toBe(120);
    const later = composeAudioLayer(baseLook(), runtime, {
      fixtures: [keyFx, washFx],
      placements: [keyPlace],
      now: 1000 + 10_000,
    });
    expect(later.find((v) => v.fixtureId === 'fx-wash' && v.kind === 'dimmer')!.value).toBeGreaterThan(
      120,
    );
    const resumed = resumeAudioZones(runtime);
    const nowOut = composeAudioLayer(baseLook(), resumed, {
      fixtures: [keyFx, washFx],
      placements: [keyPlace],
      now: 1500,
    });
    expect(nowOut.find((v) => v.fixtureId === 'fx-wash' && v.kind === 'dimmer')!.value).toBeGreaterThan(
      120,
    );
  });

  it('문서 스키마와 요청 타입을 읽는다', () => {
    expect(parseInboundLightMessage({ type: 'LIGHT_PULSE', ruleId: 'k', intensity: 0.5, durationMs: 80 })?.type).toBe(
      'LIGHT_PULSE',
    );
    expect(parseInboundLightMessage({ type: 'MUSIC_STATE', state: 'TALK_CALM' })?.type).toBe('MUSIC_STATE');
    expect(parseInboundLightMessage({ type: 'NOPE' })).toBeNull();
  });
});
