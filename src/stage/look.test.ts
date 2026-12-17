import { describe, expect, it } from 'vitest';
import type { ChannelValue } from '../engine/types';
import { DEFAULT_PATCH_SET } from '../patch/defaultPatch';
import { buildFixtureLooks } from './look';

function cv(
  fixtureId: string,
  channel: number,
  kind: ChannelValue['kind'],
  value: number,
): ChannelValue {
  return { fixtureId, channel, kind, value, changedAt: 1 };
}

describe('buildFixtureLooks', () => {
  it('디머 0이어도 위치와 주소를 남긴다', () => {
    const looks = buildFixtureLooks(DEFAULT_PATCH_SET, [
      cv('fx-wash-1', 0, 'dimmer', 0),
      cv('fx-wash-1', 1, 'color', 255),
    ]);
    const wash = looks.find((l) => l.fixtureId === 'fx-wash-1')!;
    expect(wash.dimmer).toBe(0);
    expect(wash.x).toBeCloseTo(0.22);
    expect(wash.address).toBe(1);
    expect(wash.kind).toBe('wash');
  });

  it('W 채널을 RGB에 섞는다', () => {
    const looks = buildFixtureLooks(DEFAULT_PATCH_SET, [
      cv('fx-wash-1', 0, 'dimmer', 255),
      cv('fx-wash-1', 1, 'color', 0),
      cv('fx-wash-1', 2, 'color', 0),
      cv('fx-wash-1', 3, 'color', 0),
      cv('fx-wash-1', 4, 'color', 80),
    ]);
    const wash = looks.find((l) => l.fixtureId === 'fx-wash-1')!;
    expect(wash.r).toBeGreaterThan(0);
    expect(wash.g).toBeGreaterThan(0);
    expect(wash.b).toBeGreaterThan(0);
  });
});
