/**
 * Stage 5 통합 — 우선순위·가상/마스터 디머·3모드 크로스페이드·
 * 다중 Art-Net 프로파일·AI 배치 폴백.
 */
import { describe, expect, it, beforeEach } from 'vitest';
import { computeOutput, useSessionStore } from './sessionStore';
import { sampleCrossfade, startCrossfade } from './crossfade';
import { applyMasterDimmer } from './masterDimmer';
import { buildUniverseBuffers } from '../patch/universe';
import { createDefaultStage3Fields } from '../patch/storeFields';
import { recommendPlacement } from '../../electron/ai/recommend';
import {
  DEFAULT_INVENTORY,
  DEFAULT_LLM_SETTINGS,
  DEFAULT_STAGE_FORM,
} from '../inventory/defaults';
import type { ChannelValue } from './types';
import { MODE_VALUES, SAFE_LOOK_VALUES } from './dummyData';

describe('우선순위 Blackout > Safe > Hold > Override > Mode', () => {
  it('전체 스택에서 Blackout이 최종 승자', () => {
    const out = computeOutput({
      blackout: true,
      safeLook: true,
      hold: true,
      heldValues: SAFE_LOOK_VALUES.map((v) => ({ ...v, value: 100 })),
      activeOverrideId: 'pad-warm',
      activeMode: 'timeline',
      masterDimmer: 1,
    });
    expect(out.every((v) => v.value === 0)).toBe(true);
  });

  it('Safe가 Override·모드를 이긴다', () => {
    const out = computeOutput({
      blackout: false,
      safeLook: true,
      hold: false,
      heldValues: null,
      activeOverrideId: 'pad-warm',
      activeMode: 'reactive',
      masterDimmer: 1,
    });
    const wash = out.find(
      (v) => v.fixtureId === 'fx-wash-1' && v.kind === 'dimmer',
    );
    const safe = SAFE_LOOK_VALUES.find(
      (v) => v.fixtureId === 'fx-wash-1' && v.kind === 'dimmer',
    );
    expect(wash?.value).toBe(safe?.value);
  });
});

describe('가상 디머 vs 마스터 디머 분리', () => {
  it('마스터는 dimmer/virtualDimmer에만, 패치 가상디머는 RGB에만', () => {
    const values: ChannelValue[] = [
      {
        fixtureId: 'fx-a',
        channel: 0,
        kind: 'virtualDimmer',
        value: 128,
      },
      { fixtureId: 'fx-a', channel: 1, kind: 'color', value: 200 },
      { fixtureId: 'fx-a', channel: 2, kind: 'pan', value: 90 },
      { fixtureId: 'fx-b', channel: 0, kind: 'dimmer', value: 200 },
    ];
    const mastered = applyMasterDimmer(values, 0.5);
    expect(mastered.find((v) => v.kind === 'virtualDimmer')?.value).toBe(64);
    expect(mastered.find((v) => v.kind === 'dimmer')?.value).toBe(100);
    expect(mastered.find((v) => v.kind === 'color')?.value).toBe(200);
    expect(mastered.find((v) => v.kind === 'pan')?.value).toBe(90);

    const stage3 = createDefaultStage3Fields();
    const patch = {
      ...stage3.patchSets[0]!,
      fixtures: [
        {
          id: 'fx-a',
          name: 'RGB',
          universe: 1,
          address: 1,
          position: { x: 0.5, y: 0.5 },
          channels: [
            { offset: 0, role: 'virtualDimmer' as const, label: 'VD' },
            { offset: 1, role: 'R' as const, label: 'R' },
            { offset: 2, role: 'G' as const, label: 'G' },
            { offset: 3, role: 'B' as const, label: 'B' },
          ],
        },
      ],
    };
    const buffers = buildUniverseBuffers(patch, mastered);
    const u1 = buffers.get(1)!;
    // 가상디머는 DMX에 안 씀, R은 200 * (64/255)
    expect(u1[0]).toBe(0);
    expect(u1[1]).toBe(Math.round(200 * (64 / 255)));
  });
});

describe('3모드 + 크로스페이드', () => {
  beforeEach(() => {
    useSessionStore.setState({
      activeMode: 'timeline',
      modeTargetValues: MODE_VALUES.timeline ?? [],
      crossfade: null,
      crossfadeSec: 0.5,
    });
  });

  it('모드 전환 시 크로스페이드 상태가 생긴다', () => {
    useSessionStore.getState().setMode('section');
    const s = useSessionStore.getState();
    expect(s.activeMode).toBe('section');
    expect(s.crossfade).not.toBeNull();
  });

  it('크로스페이드 샘플이 from→to를 보간한다', () => {
    const from = [{ fixtureId: 'a', channel: 0, kind: 'dimmer' as const, value: 0 }];
    const to = [{ fixtureId: 'a', channel: 0, kind: 'dimmer' as const, value: 100 }];
    const cf = startCrossfade(from, to, 1);
    const mid = sampleCrossfade(cf, cf.startedAtMs + 500);
    expect(mid).not.toBeNull();
    expect(mid!.values[0]!.value).toBeGreaterThan(40);
    expect(mid!.values[0]!.value).toBeLessThan(60);
  });
});

describe('다중 Art-Net 프로파일', () => {
  it('프로파일 전환이 스토어·출력 라우팅에 반영', () => {
    const stage3 = createDefaultStage3Fields();
    expect(stage3.artNetProfiles.length).toBeGreaterThanOrEqual(1);
    const second = {
      ...stage3.artNetProfiles[0]!,
      id: 'artnet-backup',
      name: 'Backup',
      unicastIps: ['10.0.0.99'],
      fps: 30,
    };
    useSessionStore.setState({
      artNetProfiles: [...stage3.artNetProfiles, second],
      activeArtNetProfileId: stage3.activeArtNetProfileId,
      outputRouting: stage3.outputRouting,
    });
    useSessionStore.getState().setActiveArtNetProfile('artnet-backup');
    const s = useSessionStore.getState();
    expect(s.activeArtNetProfileId).toBe('artnet-backup');
    expect(s.outputRouting.activeArtNetProfileId).toBe('artnet-backup');
    expect(s.outputProfile).toBe('Backup');
  });
});

describe('AI 배치 · 규칙 폴백', () => {
  it('provider=none이면 규칙 폴백 추천', async () => {
    const rec = await recommendPlacement({
      inventory: DEFAULT_INVENTORY,
      stage: DEFAULT_STAGE_FORM,
      settings: { ...DEFAULT_LLM_SETTINGS, provider: 'none' },
      forceRules: true,
    });
    expect(rec.source).toBe('rules');
    expect(rec.placements.length).toBeGreaterThan(0);
  });
});
