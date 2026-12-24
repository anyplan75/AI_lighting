/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 *
 * 수신 메시지를 오디오 효과 층 상태로 바꾸고, 구역별 수동 해제를 관리한다.
 */

import type { ChannelValue, FixtureDef } from '../engine/types';
import type { PlacementItem } from '../inventory/types';
import type { PatchFixture } from '../patch/types';
import { shiftHueOnCoolWarmArc } from './colorWheel';
import type { InboundLightMessage } from './protocol';
import {
  classifyAllZones,
  isZoneAudioAllowed,
  lockKeyLightAllow,
} from './zones';
import {
  DEFAULT_AUDIO_SYNC_SETTINGS,
  MANUAL_OVERRIDE_HOLD_MS,
  TALK_CALM_FADE_MS,
  type AudioSyncSettings,
  type AudioZone,
  type MusicState,
} from './types';

export interface PulseState {
  intensity: number;
  durationMs: number;
  startedAt: number;
}

export interface ColorShiftState {
  normalizedValue: number;
  current: number;
}

export interface PresetFadeState {
  presetName: string;
  fadeMs: number;
  startedAt: number;
}

export interface AudioLayerRuntime {
  settings: AudioSyncSettings;
  musicState: MusicState;
  bpm: number | null;
  pulse: PulseState | null;
  color: ColorShiftState | null;
  preset: PresetFadeState | null;
  /** 오디오 층 전체 게인 0~1. TALK_CALM에서 1.5초에 0 */
  layerGain: number;
  talkCalmStartedAt: number | null;
  talkCalmFromGain: number;
  paused: boolean;
  zoneManualUntil: Record<AudioZone, number>;
}

export function createAudioLayerRuntime(
  settings: AudioSyncSettings = DEFAULT_AUDIO_SYNC_SETTINGS,
): AudioLayerRuntime {
  return {
    settings: normalizeSettings(settings),
    musicState: 'OFF',
    bpm: null,
    pulse: null,
    color: null,
    preset: null,
    layerGain: 0,
    talkCalmStartedAt: null,
    talkCalmFromGain: 0,
    paused: true,
    zoneManualUntil: {
      KEY_LIGHT: 0,
      BACK_WASH: 0,
      MOVING_HEAD: 0,
      FX_STROBE: 0,
    },
  };
}

export function normalizeSettings(settings: AudioSyncSettings): AudioSyncSettings {
  return {
    url: typeof settings.url === 'string' ? settings.url.trim() : '',
    enabled: Boolean(settings.enabled),
    zoneAllow: lockKeyLightAllow(settings.zoneAllow ?? DEFAULT_AUDIO_SYNC_SETTINGS.zoneAllow),
    effectStrength: clamp01(settings.effectStrength),
    pulseMax: clampByte(settings.pulseMax),
  };
}

export function applyInboundMessage(
  runtime: AudioLayerRuntime,
  message: InboundLightMessage,
  now: number,
): AudioLayerRuntime {
  const next = cloneRuntime(runtime);
  if (message.type === 'LIGHT_BPM_SYNC') {
    next.bpm = message.bpm;
    return next;
  }
  if (message.type === 'MUSIC_STATE') {
    if (message.bpm) next.bpm = message.bpm;
    return applyMusicState(next, message.state, now);
  }
  if (message.type === 'LIGHT_SYNC_STATE') {
    if (!message.enabled) return applyMusicState(next, 'OFF', now);
    if (next.musicState === 'OFF') return applyMusicState(next, 'PLAYING', now);
    return next;
  }
  if (!canReact(next, now)) return next;
  if (message.type === 'LIGHT_PULSE') {
    next.pulse = {
      intensity: message.intensity,
      durationMs: message.durationMs,
      startedAt: now,
    };
    return next;
  }
  if (message.type === 'LIGHT_COLOR_SHIFT') {
    const prev = next.color?.current ?? message.normalizedValue;
    next.color = { normalizedValue: message.normalizedValue, current: prev };
    return next;
  }
  if (message.type === 'LIGHT_PRESET_TRIGGER') {
    next.preset = {
      presetName: message.presetName,
      fadeMs: message.fadeMs,
      startedAt: now,
    };
    return next;
  }
  return next;
}

function applyMusicState(
  runtime: AudioLayerRuntime,
  state: MusicState,
  now: number,
): AudioLayerRuntime {
  runtime.musicState = state;
  if (state === 'OFF') {
    runtime.paused = true;
    runtime.layerGain = 0;
    runtime.talkCalmStartedAt = null;
    runtime.pulse = null;
    runtime.color = null;
    runtime.preset = null;
    return runtime;
  }
  if (state === 'TALK_CALM') {
    runtime.paused = false;
    runtime.talkCalmStartedAt = now;
    runtime.talkCalmFromGain = runtime.layerGain;
    return runtime;
  }
  runtime.paused = false;
  runtime.talkCalmStartedAt = null;
  runtime.layerGain = runtime.settings.enabled ? 1 : 0;
  return runtime;
}

export function tickAudioLayer(runtime: AudioLayerRuntime, now: number): AudioLayerRuntime {
  const next = cloneRuntime(runtime);
  if (!next.settings.enabled) {
    next.layerGain = 0;
    return next;
  }
  if (next.paused || next.musicState === 'OFF') {
    next.layerGain = 0;
    return next;
  }
  if (next.musicState === 'TALK_CALM' && next.talkCalmStartedAt != null) {
    const t = Math.min(1, (now - next.talkCalmStartedAt) / TALK_CALM_FADE_MS);
    next.layerGain = next.talkCalmFromGain * (1 - t);
    if (t >= 1) {
      next.layerGain = 0;
      next.pulse = null;
      next.color = null;
      next.preset = null;
    }
    return next;
  }
  next.layerGain = 1;
  if (next.color) {
    const delta = next.color.normalizedValue - next.color.current;
    next.color.current += delta * 0.18;
  }
  if (next.pulse && now - next.pulse.startedAt >= next.pulse.durationMs) {
    next.pulse = null;
  }
  return next;
}

export function noteZoneManual(
  runtime: AudioLayerRuntime,
  zones: AudioZone[],
  now: number,
  holdMs = MANUAL_OVERRIDE_HOLD_MS,
): { runtime: AudioLayerRuntime; released: AudioZone[] } {
  const next = cloneRuntime(runtime);
  const released: AudioZone[] = [];
  for (const zone of zones) {
    if (zone === 'KEY_LIGHT') continue;
    next.zoneManualUntil[zone] = now + holdMs;
    released.push(zone);
  }
  return { runtime: next, released };
}

export function resumeAudioZones(runtime: AudioLayerRuntime): AudioLayerRuntime {
  const next = cloneRuntime(runtime);
  next.zoneManualUntil = {
    KEY_LIGHT: 0,
    BACK_WASH: 0,
    MOVING_HEAD: 0,
    FX_STROBE: 0,
  };
  return next;
}

export function zoneIsManual(runtime: AudioLayerRuntime, zone: AudioZone, now: number): boolean {
  return (runtime.zoneManualUntil[zone] ?? 0) > now;
}

function canReact(runtime: AudioLayerRuntime, now: number): boolean {
  void now;
  return (
    runtime.settings.enabled &&
    !runtime.paused &&
    runtime.musicState === 'PLAYING'
  );
}

export interface ComposeContext {
  fixtures: FixtureDef[];
  patchFixtures?: PatchFixture[];
  placements?: PlacementItem[];
  now: number;
}

/** 기본 장면 위에 오디오 효과만 합산한다. KEY_LIGHT 채널은 그대로 둔다. */
export function composeAudioLayer(
  base: ChannelValue[],
  runtime: AudioLayerRuntime,
  ctx: ComposeContext,
): ChannelValue[] {
  return composeAudioLayerAt(base, tickAudioLayer(runtime, ctx.now), ctx);
}

function pulseEnvelope(pulse: PulseState, now: number): number {
  const t = (now - pulse.startedAt) / pulse.durationMs;
  if (t < 0 || t > 1) return 0;
  // 부드러운 가산: 앞쪽 25% 상승, 나머지 하강
  if (t < 0.25) return t / 0.25;
  return 1 - (t - 0.25) / 0.75;
}

function applyPulseFixed(
  channels: ChannelValue[],
  runtime: AudioLayerRuntime,
  strength: number,
  now: number,
): void {
  if (!runtime.pulse) return;
  const env = pulseEnvelope(runtime.pulse, now);
  if (env <= 0) return;
  const add = runtime.pulse.intensity * env * strength * 255;
  const cap = runtime.settings.pulseMax;
  for (const ch of channels) {
    if (ch.kind !== 'dimmer' && ch.kind !== 'virtualDimmer') continue;
    ch.value = Math.round(Math.min(cap, ch.value + add));
    ch.changedAt = now;
  }
}

function applyColor(channels: ChannelValue[], runtime: AudioLayerRuntime, strength: number): void {
  if (!runtime.color) return;
  const rgb = readRgb(channels);
  if (!rgb) return;
  const shifted = shiftHueOnCoolWarmArc(
    rgb.r,
    rgb.g,
    rgb.b,
    runtime.color.current,
    Math.min(1, 0.35 + 0.65 * strength),
  );
  writeRgb(channels, shifted);
}

function applyBpmMotion(
  channels: ChannelValue[],
  fixture: FixtureDef,
  zone: AudioZone,
  runtime: AudioLayerRuntime,
  strength: number,
  now: number,
): void {
  if (zone !== 'MOVING_HEAD' || !runtime.bpm || runtime.bpm < 40) return;
  const period = 60000 / runtime.bpm;
  const phase = ((now % period) / period) * Math.PI * 2;
  const swing = Math.round(18 * strength);
  for (const ch of channels) {
    if (ch.kind === 'pan') {
      ch.value = clampByte(ch.value + Math.round(Math.sin(phase) * swing));
      ch.changedAt = now;
    }
    if (ch.kind === 'tilt') {
      ch.value = clampByte(ch.value + Math.round(Math.cos(phase) * swing * 0.5));
      ch.changedAt = now;
    }
  }
  void fixture;
}

function applyPreset(
  channels: ChannelValue[],
  zone: AudioZone,
  runtime: AudioLayerRuntime,
  strength: number,
  now: number,
): void {
  if (!runtime.preset) return;
  const fade = Math.max(1, runtime.preset.fadeMs);
  const t = Math.min(1, (now - runtime.preset.startedAt) / fade) * strength;
  if (t <= 0) return;
  const look = presetLook(runtime.preset.presetName, zone);
  for (const ch of channels) {
    if (ch.kind === 'dimmer' || ch.kind === 'virtualDimmer') {
      ch.value = Math.round(ch.value + (look.dimmer - ch.value) * t);
      ch.changedAt = now;
    }
  }
  const rgb = readRgb(channels);
  if (rgb) {
    writeRgb(channels, {
      r: Math.round(rgb.r + (look.r - rgb.r) * t),
      g: Math.round(rgb.g + (look.g - rgb.g) * t),
      b: Math.round(rgb.b + (look.b - rgb.b) * t),
    });
  }
}

function applyStrobePulse(
  channels: ChannelValue[],
  zone: AudioZone,
  runtime: AudioLayerRuntime,
  strength: number,
): void {
  if (zone !== 'FX_STROBE' || !runtime.pulse) return;
  for (const ch of channels) {
    if (ch.kind !== 'strobe') continue;
    ch.value = clampByte(Math.round(runtime.pulse.intensity * strength * 180));
  }
}

/** 매핑 프리셋. Smart-Mix 기본 트리거 이름 CHORUS_BRIGHT를 포함한다. */
export function presetLook(
  presetName: string,
  zone: AudioZone,
): { dimmer: number; r: number; g: number; b: number } {
  const key = presetName.trim().toUpperCase();
  if (key === 'CHORUS_BRIGHT' || key.includes('CHORUS') || key.includes('BRIGHT')) {
    return { dimmer: zone === 'FX_STROBE' ? 255 : 230, r: 255, g: 220, b: 160 };
  }
  if (key.includes('CALM') || key.includes('TALK')) {
    return { dimmer: 140, r: 255, g: 210, b: 170 };
  }
  if (key.includes('BLUE') || key.includes('COOL')) {
    return { dimmer: 180, r: 40, g: 80, b: 255 };
  }
  return { dimmer: 200, r: 255, g: 200, b: 140 };
}

function readRgb(channels: ChannelValue[]): { r: number; g: number; b: number } | null {
  const colors = channels.filter((ch) => ch.kind === 'color');
  if (colors.length < 3) return null;
  return { r: colors[0]!.value, g: colors[1]!.value, b: colors[2]!.value };
}

function writeRgb(
  channels: ChannelValue[],
  rgb: { r: number; g: number; b: number },
): void {
  const colors = channels.filter((ch) => ch.kind === 'color');
  if (colors[0]) colors[0].value = clampByte(rgb.r);
  if (colors[1]) colors[1].value = clampByte(rgb.g);
  if (colors[2]) colors[2].value = clampByte(rgb.b);
}

function groupChannels(values: ChannelValue[]): Map<string, ChannelValue[]> {
  const map = new Map<string, ChannelValue[]>();
  for (const v of values) {
    const list = map.get(v.fixtureId) ?? [];
    list.push({ ...v });
    map.set(v.fixtureId, list);
  }
  return map;
}

function cloneRuntime(runtime: AudioLayerRuntime): AudioLayerRuntime {
  return {
    ...runtime,
    settings: normalizeSettings(runtime.settings),
    pulse: runtime.pulse ? { ...runtime.pulse } : null,
    color: runtime.color ? { ...runtime.color } : null,
    preset: runtime.preset ? { ...runtime.preset } : null,
    zoneManualUntil: { ...runtime.zoneManualUntil },
  };
}

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.min(1, Math.max(0, n));
}

function clampByte(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.min(255, Math.max(0, Math.round(n)));
}

export function composeAudioLayerAt(
  base: ChannelValue[],
  runtime: AudioLayerRuntime,
  ctx: ComposeContext,
): ChannelValue[] {
  const ticked = runtime;
  if (ticked.layerGain <= 0 || !ticked.settings.enabled) {
    return base.map((v) => ({ ...v }));
  }
  const zones = classifyAllZones(
    ctx.fixtures,
    ctx.patchFixtures ?? [],
    ctx.placements ?? [],
  );
  const strength = ticked.settings.effectStrength * ticked.layerGain;
  const byFixture = groupChannels(base);
  const out: ChannelValue[] = [];
  for (const fixture of ctx.fixtures) {
    const zone = zones.get(fixture.id) ?? 'BACK_WASH';
    const channels = byFixture.get(fixture.id) ?? [];
    const blocked =
      zone === 'KEY_LIGHT' ||
      !isZoneAudioAllowed(zone, ticked.settings.zoneAllow) ||
      zoneIsManual(ticked, zone, ctx.now);
    if (blocked) {
      out.push(...channels.map((v) => ({ ...v })));
      continue;
    }
    const next = channels.map((v) => ({ ...v }));
    applyPulseFixed(next, ticked, strength, ctx.now);
    applyColor(next, ticked, strength);
    applyBpmMotion(next, fixture, zone, ticked, strength, ctx.now);
    applyPreset(next, zone, ticked, strength, ctx.now);
    applyStrobePulse(next, zone, ticked, strength);
    out.push(...next);
  }
  const known = new Set(ctx.fixtures.map((f) => f.id));
  for (const v of base) {
    if (!known.has(v.fixtureId)) out.push({ ...v });
  }
  return out;
}
