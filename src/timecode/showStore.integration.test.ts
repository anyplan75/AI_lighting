/**
 * 타임코드 쇼 ↔ 세션 스토어 통합.
 * 쇼는 Mode 자리에서만 돌고, Blackout·Override가 여전히 이기는지,
 * 수동 정책 두 가지가 약속대로 움직이는지 본다.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSessionStore } from '../engine/sessionStore';
import { buildFixedLookValues } from '../cues/fixedLooks';
import { resetTcRuntime, setTcRole, tcAudioWeight } from './liveRuntime';
import { createEmptyTcShow, makeCue } from './show';
import type { TcShowState } from './types';

const T0 = new Date('2026-12-26T12:00:00+09:00').getTime();

function show(policy: TcShowState['settings']['manualPolicy']): TcShowState {
  const base = createEmptyTcShow();
  return {
    ...base,
    settings: { ...base.settings, enabled: true, source: 'internal', manualPolicy: policy },
    cues: [
      { ...makeCue('INTRO', 0), id: 'a', lookId: 'warm', level: 1, fadeSec: 0, pattern: { ...makeCue('X', 0).pattern, kind: 'none' } },
      { ...makeCue('HIT', 1), id: 'b', lookId: 'cold', level: 1, fadeSec: 0, mode: 'timecode' },
    ],
  };
}

function dimOf(values: { fixtureId: string; kind: string; value: number }[], id: string) {
  return values.find((v) => v.fixtureId === id && v.kind === 'dimmer')?.value;
}

async function flush() {
  await Promise.resolve();
  await Promise.resolve();
}

describe('타임코드 쇼 — 엔진 우선순위와 수동 정책', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(T0);
    resetTcRuntime();
    setTcRole('live');
    const s = useSessionStore.getState();
    if (s.blackout) s.toggleBlackout();
    s.setOverride(null);
    s.setMasterDimmer(1);
  });

  afterEach(() => {
    useSessionStore.getState().setTcSettings({ enabled: false });
    vi.useRealTimers();
  });

  it('쇼가 켜지면 Mode 층이 큐 룩이 되고 Blackout은 여전히 이긴다', () => {
    const s = useSessionStore.getState();
    s.setTcShow(show('releaseOnNextCue'));
    const fx = s.fixtures[0]!.id;
    const warm = dimOf(buildFixedLookValues('warm', s.fixtures), fx);
    expect(dimOf(useSessionStore.getState().getOutput(), fx)).toBe(warm);
    useSessionStore.getState().toggleBlackout();
    expect(useSessionStore.getState().getOutput().every((v) => v.value === 0)).toBe(true);
    useSessionStore.getState().toggleBlackout();
  });

  it('마스터 디머는 쇼 값에도 Dimmer에만 곱해진다', () => {
    const s = useSessionStore.getState();
    s.setTcShow(show('releaseOnNextCue'));
    const full = useSessionStore.getState().getOutput();
    useSessionStore.getState().setMasterDimmer(0.5);
    const half = useSessionStore.getState().getOutput();
    for (const v of half) {
      const f = full.find((x) => x.fixtureId === v.fixtureId && x.channel === v.channel)!;
      if (v.kind === 'dimmer' || v.kind === 'virtualDimmer') {
        expect(v.value).toBe(Math.round(f.value * 0.5));
      } else expect(v.value).toBe(f.value);
    }
  });

  it('[다음 큐 진입 시 자동 복귀] — 수동은 쇼 위에 있다가 다음 큐에서 풀린다', async () => {
    const s = useSessionStore.getState();
    s.setTcShow(show('releaseOnNextCue'));
    s.getOutput();
    const pad = s.overridePads[0]!;
    s.setOverride(pad.id);
    expect(useSessionStore.getState().activeOverrideId).toBe(pad.id);
    s.tcCommand('play');
    vi.setSystemTime(T0 + 500);
    useSessionStore.getState().getOutput();
    await flush();
    expect(useSessionStore.getState().activeOverrideId).toBe(pad.id);
    vi.setSystemTime(T0 + 1100);
    useSessionStore.getState().getOutput();
    await flush();
    expect(useSessionStore.getState().activeOverrideId).toBeNull();
    expect(useSessionStore.getState().tcStatus.currentCueId).toBe('b');
  });

  it('[수동 해제 전까지 잠금] — 다음 큐가 와도 수동을 두고, 수동 해제로만 돌아온다', async () => {
    const s = useSessionStore.getState();
    s.setTcShow(show('lockUntilRelease'));
    s.getOutput();
    const pad = s.overridePads[0]!;
    s.setOverride(pad.id);
    s.tcCommand('play');
    vi.setSystemTime(T0 + 1100);
    useSessionStore.getState().getOutput();
    await flush();
    expect(useSessionStore.getState().activeOverrideId).toBe(pad.id);
    expect(useSessionStore.getState().tcStatus.manualLocked).toBe(true);
    useSessionStore.getState().tcCommand('releaseManual');
    expect(useSessionStore.getState().activeOverrideId).toBeNull();
  });

  it('timecode 모드 큐에서는 음향 효과 층 비율이 0이다', () => {
    const s = useSessionStore.getState();
    s.setTcShow(show('releaseOnNextCue'));
    s.getOutput();
    s.tcCommand('locate', 1.2);
    useSessionStore.getState().getOutput();
    expect(tcAudioWeight(useSessionStore.getState().tcShow)).toBe(0);
  });
});
