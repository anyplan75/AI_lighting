import { describe, expect, it } from 'vitest';
import type { ChannelValue } from '../engine/types';
import { DEFAULT_PATCH_SET } from './defaultPatch';
import { buildFixturePreviews, buildUniverseBuffers } from './universe';

function cv(
  fixtureId: string,
  channel: number,
  kind: ChannelValue['kind'],
  value: number,
): ChannelValue {
  return { fixtureId, channel, kind, value, changedAt: 1 };
}

describe('buildUniverseBuffers', () => {
  it('유니버스당 512채널 버퍼를 만들고 주소에 값을 쓴다', () => {
    const values: ChannelValue[] = [
      cv('fx-wash-1', 0, 'dimmer', 200),
      cv('fx-wash-1', 1, 'color', 10),
      cv('fx-wash-1', 2, 'color', 20),
      cv('fx-wash-1', 3, 'color', 30),
    ];
    const buffers = buildUniverseBuffers(DEFAULT_PATCH_SET, values);
    expect(buffers.get(1)?.length).toBe(512);
    const u1 = buffers.get(1)!;
    // address 1 → index 0
    expect(u1[0]).toBe(200);
    expect(u1[1]).toBe(10);
    expect(u1[2]).toBe(20);
    expect(u1[3]).toBe(30);
  });

  it('가상 디머는 DMX에 쓰지 않고 RGBWA에 곱한다', () => {
    const values: ChannelValue[] = [
      cv('fx-rgb-bar', 0, 'virtualDimmer', 128),
      cv('fx-rgb-bar', 1, 'color', 255),
      cv('fx-rgb-bar', 2, 'color', 100),
      cv('fx-rgb-bar', 3, 'color', 50),
      cv('fx-rgb-bar', 4, 'color', 200),
    ];
    const buffers = buildUniverseBuffers(DEFAULT_PATCH_SET, values);
    const u2 = buffers.get(2)!;
    // address 1, offset0=virtual → skip; R at index 1
    expect(u2[0]).toBe(0);
    expect(u2[1]).toBe(128); // 255 * 128/255
    expect(u2[2]).toBe(50);
    expect(u2[3]).toBe(25);
    expect(u2[4]).toBe(100);
  });

  it('유니버스 2 픽스처를 분리한다', () => {
    const values: ChannelValue[] = [
      cv('fx-wash-1', 0, 'dimmer', 50),
      cv('fx-rgb-bar', 1, 'color', 255),
      cv('fx-rgb-bar', 0, 'virtualDimmer', 255),
    ];
    const buffers = buildUniverseBuffers(DEFAULT_PATCH_SET, values);
    expect(buffers.has(1)).toBe(true);
    expect(buffers.has(2)).toBe(true);
    expect(buffers.get(1)![0]).toBe(50);
    expect(buffers.get(2)![1]).toBe(255);
  });
});

describe('buildFixturePreviews', () => {
  it('색·밝기·스트로브를 요약한다', () => {
    const values: ChannelValue[] = [
      cv('fx-wash-1', 0, 'dimmer', 200),
      cv('fx-wash-1', 1, 'color', 255),
      cv('fx-wash-1', 2, 'color', 0),
      cv('fx-wash-1', 3, 'color', 0),
      cv('fx-wash-1', 6, 'strobe', 128),
    ];
    const previews = buildFixturePreviews(DEFAULT_PATCH_SET, values);
    const wash = previews.find((p) => p.fixtureId === 'fx-wash-1')!;
    expect(wash.r).toBe(255);
    expect(wash.brightness).toBeCloseTo(200 / 255, 2);
    expect(wash.strobe).toBeCloseTo(128 / 255, 2);
    expect(wash.name).toBe('Wash Front L');
  });
});
