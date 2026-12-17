import { describe, expect, it } from 'vitest';
import { DEFAULT_PATCH_SET } from '../patch/defaultPatch';
import type { PatchFixture } from '../patch/types';
import { classifyFixture, countRgbCells, matchesFilter } from './classify';

function fx(partial: Partial<PatchFixture> & Pick<PatchFixture, 'name'>): PatchFixture {
  return {
    id: partial.id ?? partial.name,
    name: partial.name,
    universe: 1,
    address: 1,
    channels: partial.channels ?? [],
    position: { x: 0.5, y: 0.5 },
    group: partial.group,
    beamAngleDeg: partial.beamAngleDeg,
  };
}

describe('classifyFixture', () => {
  it('기본 패치 워시는 워시, 스팟은 무빙, 바는 바로 본다', () => {
    const wash = classifyFixture(DEFAULT_PATCH_SET.fixtures[0]!);
    const spot = classifyFixture(DEFAULT_PATCH_SET.fixtures[2]!);
    const bar = classifyFixture(DEFAULT_PATCH_SET.fixtures[3]!);
    expect(wash.kind).toBe('wash');
    expect(spot.kind).toBe('moving');
    expect(bar.kind).toBe('bar');
    expect(bar.pixelCount).toBe(1);
  });

  it('이름에 레이저·포그가 있으면 특수효과로 분류한다', () => {
    expect(classifyFixture(fx({ name: 'Laser 1', group: 'Effect' })).kind).toBe('laser');
    expect(classifyFixture(fx({ name: '헤이저', group: 'Floor' })).kind).toBe('fog');
    expect(matchesFilter('laser', 'fx')).toBe(true);
    expect(matchesFilter('wash', 'moving')).toBe(false);
  });

  it('RGB 묶음 수로 4/8/16/24 픽셀을 고른다', () => {
    const channels = [];
    for (let i = 0; i < 8; i++) {
      channels.push(
        { offset: i * 3, role: 'R' as const },
        { offset: i * 3 + 1, role: 'G' as const },
        { offset: i * 3 + 2, role: 'B' as const },
      );
    }
    expect(countRgbCells(channels)).toBe(8);
    const bar = classifyFixture(
      fx({ name: 'Pixel Tube', group: 'Bar', channels }),
    );
    expect(bar.kind).toBe('bar');
    expect(bar.pixelCount).toBe(8);
  });

  it('블라인더 구 수를 이름에서 읽는다', () => {
    const b = classifyFixture(
      fx({
        name: 'Blinder 4구',
        group: 'Blinder',
        channels: [{ offset: 0, role: 'dimmer' }],
      }),
    );
    expect(b.kind).toBe('blinder');
    expect(b.lampCount).toBe(4);
  });
});
