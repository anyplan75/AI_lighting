import { describe, expect, it } from 'vitest';
import type { FixtureLook } from './types';
import { fixturesInRect, hitFixture } from './hitTest';

const look = (id: string): FixtureLook =>
  ({
    fixtureId: id,
    name: id,
  }) as FixtureLook;

describe('hitTest', () => {
  it('가까운 장비를 고른다', () => {
    const hit = hitFixture(
      [look('a'), look('b')],
      [
        { id: 'a', x: 10, y: 10, r: 8 },
        { id: 'b', x: 40, y: 10, r: 8 },
      ],
      12,
      11,
    );
    expect(hit?.fixtureId).toBe('a');
  });

  it('사각 안의 장비를 여러 대 고른다', () => {
    const ids = fixturesInRect(
      [
        { id: 'a', x: 10, y: 10 },
        { id: 'b', x: 50, y: 50 },
        { id: 'c', x: 90, y: 90 },
      ],
      0,
      0,
      60,
      60,
    );
    expect(ids).toEqual(['a', 'b']);
  });
});
