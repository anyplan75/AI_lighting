/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 *
 * Live 엔진이 매 프레임 읽는 오디오 층. React 상태를 60Hz로 바꾸지 않는다.
 */

import type { InboundLightMessage } from './protocol';
import {
  applyInboundMessage,
  composeAudioLayerAt,
  createAudioLayerRuntime,
  noteZoneManual,
  resumeAudioZones,
  tickAudioLayer,
  type AudioLayerRuntime,
} from './runtime';
import {
  DEFAULT_AUDIO_SYNC_SETTINGS,
  MANUAL_OVERRIDE_HOLD_MS,
  type AudioSyncSettings,
  type AudioZone,
} from './types';
import type { ChannelValue, FixtureDef } from '../engine/types';
import type { PlacementItem } from '../inventory/types';
import type { PatchFixture } from '../patch/types';

let runtime: AudioLayerRuntime = createAudioLayerRuntime();

export function getAudioRuntime(): AudioLayerRuntime {
  return runtime;
}

export function resetAudioRuntime(settings?: AudioSyncSettings): void {
  runtime = createAudioLayerRuntime(settings ?? DEFAULT_AUDIO_SYNC_SETTINGS);
}

export function setAudioRuntimeSettings(settings: AudioSyncSettings): void {
  runtime = {
    ...runtime,
    settings: {
      ...settings,
      zoneAllow: { ...settings.zoneAllow, KEY_LIGHT: false },
    },
  };
  if (!settings.enabled) {
    runtime = { ...runtime, layerGain: 0 };
  }
}

export function ingestAudioMessage(message: InboundLightMessage, now = Date.now()): void {
  runtime = applyInboundMessage(runtime, message, now);
}

export function tickLiveAudio(now = Date.now()): AudioLayerRuntime {
  runtime = tickAudioLayer(runtime, now);
  return runtime;
}

export function releaseAudioZones(zones: AudioZone[], now = Date.now()): AudioZone[] {
  const noted = noteZoneManual(runtime, zones, now, MANUAL_OVERRIDE_HOLD_MS);
  runtime = noted.runtime;
  return noted.released;
}

export function resumeLiveAudio(): void {
  runtime = resumeAudioZones(runtime);
}

export function composeLiveAudio(
  base: ChannelValue[],
  fixtures: FixtureDef[],
  patchFixtures: PatchFixture[],
  placements: PlacementItem[],
  now = Date.now(),
): ChannelValue[] {
  runtime = tickAudioLayer(runtime, now);
  return composeAudioLayerAt(base, runtime, {
    fixtures,
    patchFixtures,
    placements,
    now,
  });
}
