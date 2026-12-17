/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import { describe, expect, it, beforeEach } from 'vitest';
import { DEFAULT_PATCH_SET } from '../patch/defaultPatch';
import { patchFixtureToDef } from '../patch/types';
import { useSessionStore } from '../engine/sessionStore';
import { parseCompanionCommand } from '../companion/commands';
import { dispatchCompanionCommand } from '../companion/dispatch';
import { aimToPanTilt } from './aim';
import { createDefaultLiveTouch } from './defaults';
import { composeLiveTouchLook, mixScenes } from './looks';
import { buildLiveTouchSnapshot } from './snapshot';

const fixtures = DEFAULT_PATCH_SET.fixtures.map(patchFixtureToDef);

describe('라이브 터치 조준', () => {
  it('조명에서 목표점 방향으로 Pan/Tilt를 만든다', () => {
    const a = aimToPanTilt(0.5, 0.2, 0.5, 0.8);
    const b = aimToPanTilt(0.5, 0.2, 0.9, 0.2);
    expect(a.tilt).toBeGreaterThan(b.tilt);
    expect(b.pan).toBeGreaterThan(a.pan);
  });
});

describe('라이브 터치 혼합·합성', () => {
  it('씬 혼합은 디머를 HTP로 올린다', () => {
    const state = createDefaultLiveTouch(fixtures, DEFAULT_PATCH_SET.fixtures);
    const base = state.presets[0]!.values.map((v) =>
      v.kind === 'dimmer' || v.kind === 'virtualDimmer' ? { ...v, value: 10 } : v,
    );
    state.sceneMix = [1, 0, 0, 0];
    const mixed = mixScenes(base, state);
    const dim = mixed.find((v) => v.kind === 'dimmer');
    expect((dim?.value ?? 0) > 10).toBe(true);
  });

  it('플래시는 누르는 동안만 덮는다', () => {
    const state = createDefaultLiveTouch(fixtures, DEFAULT_PATCH_SET.fixtures);
    state.engaged = true;
    state.activePresetId = state.presets[0]!.id;
    const idle = composeLiveTouchLook({
      state,
      fixtures,
      patchFixtures: DEFAULT_PATCH_SET.fixtures,
      fallback: state.presets[0]!.values,
      bpm: 120,
      crossfadeSec: 0.5,
      now: 1000,
    });
    state.heldFlashIds = ['flash-4'];
    const held = composeLiveTouchLook({
      state,
      fixtures,
      patchFixtures: DEFAULT_PATCH_SET.fixtures,
      fallback: state.presets[0]!.values,
      bpm: 120,
      crossfadeSec: 0.5,
      now: 1000,
    });
    const idleDim = idle.find((v) => v.kind === 'dimmer')?.value ?? 0;
    const heldDim = held.find((v) => v.kind === 'dimmer')?.value ?? 0;
    expect(heldDim).toBeGreaterThanOrEqual(idleDim);
    expect(heldDim).toBe(255);
  });

  it('추적 ON이면 조준점이 Pan을 바꾼다', () => {
    const state = createDefaultLiveTouch(fixtures, DEFAULT_PATCH_SET.fixtures);
    const mover = DEFAULT_PATCH_SET.fixtures.find((fx) =>
      fx.channels.some((ch) => ch.role === 'pan'),
    )!;
    state.trackingMaster = true;
    state.trackers = state.trackers.map((t) =>
      t.fixtureId === mover.id ? { ...t, enabled: true } : t,
    );
    state.aimX = 0.95;
    state.aimY = 0.5;
    state.activePresetId = state.presets[0]!.id;
    const look = composeLiveTouchLook({
      state,
      fixtures,
      patchFixtures: DEFAULT_PATCH_SET.fixtures,
      fallback: state.presets[0]!.values,
      bpm: 120,
      crossfadeSec: 0.5,
      now: 1000,
    });
    const pan = look.find((v) => v.fixtureId === mover.id && v.kind === 'pan')?.value ?? 128;
    expect(pan).not.toBe(128);
  });
});

describe('라이브 터치 엔진 경로', () => {
  beforeEach(() => {
    useSessionStore.setState({
      blackout: false,
      safeLook: false,
      hold: false,
      heldValues: null,
      manualLive: false,
      manualOverrideValues: null,
      activeOverrideId: null,
      liveTouch: createDefaultLiveTouch(
        useSessionStore.getState().fixtures,
        DEFAULT_PATCH_SET.fixtures,
      ),
    });
  });

  it('프리셋 실행은 Override로 올라가고 Blackout이 이긴다', () => {
    dispatchCompanionCommand({ op: 'liveTouchFirePreset', presetId: 'A2' });
    const lit = useSessionStore.getState().getOutput();
    expect(useSessionStore.getState().liveTouch.engaged).toBe(true);
    expect(lit.some((v) => v.kind === 'dimmer' && v.value > 0)).toBe(true);
    useSessionStore.getState().toggleBlackout();
    const dark = useSessionStore.getState().getOutput();
    expect(dark.every((v) => v.value === 0 || v.kind === 'control')).toBe(true);
  });

  it('Blind 편집은 출력을 바꾸지 않는다', () => {
    dispatchCompanionCommand({ op: 'liveTouchFirePreset', presetId: 'A1' });
    useSessionStore.getState().liveTouchTick(Date.now() + 8000);
    const before = useSessionStore.getState().getOutput();
    dispatchCompanionCommand({ op: 'liveTouchSetLock', value: false });
    dispatchCompanionCommand({
      op: 'liveTouchBeginEdit',
      presetId: 'A1',
    });
    dispatchCompanionCommand({ op: 'liveTouchSetEditMode', value: 0 });
    dispatchCompanionCommand({
      op: 'liveTouchPatchDraft',
      fixtureId: 'fx-wash-1',
      r: 0,
      g: 0,
      b: 255,
    });
    const after = useSessionStore.getState().getOutput();
    const wash = (values: typeof before, kind: 'color', channel: number) =>
      values.find((v) => v.fixtureId === 'fx-wash-1' && v.kind === kind && v.channel === channel)?.value;
    expect(wash(after, 'color', 1)).toBe(wash(before, 'color', 1));
    expect(wash(after, 'color', 2)).toBe(wash(before, 'color', 2));
    expect(wash(after, 'color', 3)).toBe(wash(before, 'color', 3));
    expect(wash(after, 'color', 1)).not.toBe(0);
    const draftR = useSessionStore
      .getState()
      .liveTouch.draft?.values.find(
        (v) => v.fixtureId === 'fx-wash-1' && v.kind === 'color' && v.channel === 1,
      )?.value;
    expect(draftR).toBe(0);
  });

  it('라이브 편집에서 고른 색은 선택한 조명 출력에 바로 들어간다', () => {
    dispatchCompanionCommand({ op: 'liveTouchFirePreset', presetId: 'A1' });
    useSessionStore.getState().liveTouchTick(Date.now() + 8000);
    dispatchCompanionCommand({ op: 'liveTouchSetLock', value: false });
    dispatchCompanionCommand({ op: 'liveTouchBeginEdit', presetId: 'A1' });
    dispatchCompanionCommand({ op: 'liveTouchSetEditMode', value: 1 });
    dispatchCompanionCommand({ op: 'liveTouchSelectFixture', fixtureId: 'fx-wash-1' });
    dispatchCompanionCommand({
      op: 'liveTouchPatchDraft',
      fixtureId: 'fx-wash-1',
      r: 0,
      g: 0,
      b: 255,
    });
    useSessionStore.getState().liveTouchTick(Date.now() + 8000);
    const out = useSessionStore.getState().getOutput();
    const b = out.find(
      (v) => v.fixtureId === 'fx-wash-1' && v.kind === 'color' && v.channel === 3,
    )?.value;
    const r = out.find(
      (v) => v.fixtureId === 'fx-wash-1' && v.kind === 'color' && v.channel === 1,
    )?.value;
    expect(r).toBe(0);
    expect(b).toBe(255);
    expect(useSessionStore.getState().liveTouch.selectedFixtureId).toBeTruthy();
  });

  it('원격 스냅샷에 채널 주소가 없다', () => {
    const s = useSessionStore.getState();
    const snap = buildLiveTouchSnapshot({
      state: s.liveTouch,
      patchFixtures: DEFAULT_PATCH_SET.fixtures,
      fixtures: s.fixtures,
      output: s.getOutput(),
      blackout: s.blackout,
      hold: s.hold,
      masterDimmer: s.masterDimmer,
      crossfadeSec: s.crossfadeSec,
      bpm: s.bpm,
      fps: 40,
      artnetRunning: true,
    });
    expect(JSON.stringify(snap)).not.toMatch(/universe|"address"|channel/i);
    expect(snap.presets).toHaveLength(16);
    expect(snap.scenes).toHaveLength(4);
    expect(snap.looks).toHaveLength(4);
    expect(snap.looks.map((lk) => lk.kind).sort()).toEqual(['bar', 'moving', 'wash', 'wash']);
  });
});

describe('라이브 터치 명령 파싱', () => {
  it('새 op를 허용한다', () => {
    expect(parseCompanionCommand({ op: 'liveTouchFirePreset', presetId: 'A1' })?.op).toBe(
      'liveTouchFirePreset',
    );
    expect(parseCompanionCommand({ op: 'liveTouchAim', x: 0.2, y: 0.4 })?.x).toBe(0.2);
    expect(parseCompanionCommand({ op: 'explode' })).toBeNull();
  });
});
