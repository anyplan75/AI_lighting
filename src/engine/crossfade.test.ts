import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CROSSFADE_SEC,
  lerpChannelValues,
  sampleCrossfade,
  startCrossfade,
} from './crossfade';
import type { ChannelValue } from './types';

const a: ChannelValue[] = [
  { fixtureId: 'fx', channel: 0, kind: 'dimmer', value: 0, changedAt: 1 },
  { fixtureId: 'fx', channel: 1, kind: 'color', value: 0, changedAt: 1 },
];
const b: ChannelValue[] = [
  { fixtureId: 'fx', channel: 0, kind: 'dimmer', value: 200, changedAt: 2 },
  { fixtureId: 'fx', channel: 1, kind: 'color', value: 100, changedAt: 2 },
];

describe('crossfade', () => {
  it('기본 길이는 0.5초', () => {
    expect(DEFAULT_CROSSFADE_SEC).toBe(0.5);
  });

  it('채널 값을 선형 보간한다', () => {
    const mid = lerpChannelValues(a, b, 0.5);
    const dim = mid.find((v) => v.channel === 0)!;
    const col = mid.find((v) => v.channel === 1)!;
    expect(dim.value).toBe(100);
    expect(col.value).toBe(50);
  });

  it('시간 진행에 따라 샘플링하고 종료한다', () => {
    const state = startCrossfade(a, b, 0.5, 1000);
    const half = sampleCrossfade(state, 1250)!;
    expect(half.done).toBe(false);
    expect(half.t).toBeCloseTo(0.5, 2);
    const done = sampleCrossfade(state, 1600)!;
    expect(done.done).toBe(true);
    expect(done.values.find((v) => v.channel === 0)!.value).toBe(200);
  });
});
