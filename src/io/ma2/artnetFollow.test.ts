import { describe, expect, it } from 'vitest';
import {
  mapArtNetFramesToChannels,
  portToLogicalUniverse,
} from './artnetFollow';
import type { PatchSet } from '../../patch/types';

const patch: PatchSet = {
  id: 'p1',
  name: 'Test',
  updatedAt: '2026-01-01',
  fixtures: [
    {
      id: 'fx1',
      name: 'Wash',
      universe: 1,
      address: 1,
      channels: [
        { offset: 0, role: 'dimmer' },
        { offset: 1, role: 'R' },
        { offset: 2, role: 'pan' },
      ],
      position: { x: 0.5, y: 0.5 },
    },
  ],
};

describe('artnetFollow', () => {
  it('포트 universe를 논리 universe로 맞춘다', () => {
    expect(portToLogicalUniverse(0, { universeMap: { '1': 0 }, address: { net: 0, subnet: 0, universe: 0 } })).toBe(1);
    expect(portToLogicalUniverse(2, null)).toBe(3);
  });

  it('패치된 채널만 ChannelValue로 만든다', () => {
    const data = new Uint8Array(8);
    data[0] = 200;
    data[1] = 10;
    data[2] = 90;
    const values = mapArtNetFramesToChannels(patch, [
      { universe: 0, data, at: 1000 },
    ]);
    expect(values).toHaveLength(3);
    expect(values.find((v) => v.kind === 'dimmer')?.value).toBe(200);
    expect(values.find((v) => v.kind === 'color')?.value).toBe(10);
    expect(values.find((v) => v.kind === 'pan')?.value).toBe(90);
  });
});
