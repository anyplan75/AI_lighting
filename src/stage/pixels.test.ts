import { describe, expect, it } from 'vitest';
import type { PatchFixture } from '../patch/types';
import { extractPixels } from './pixels';

describe('extractPixels', () => {
  it('RGB 묶음마다 다른 색을 읽는다', () => {
    const fx: PatchFixture = {
      id: 'bar',
      name: '8px',
      universe: 1,
      address: 1,
      position: { x: 0.5, y: 0.5 },
      channels: [
        { offset: 0, role: 'R' },
        { offset: 1, role: 'G' },
        { offset: 2, role: 'B' },
        { offset: 3, role: 'R' },
        { offset: 4, role: 'G' },
        { offset: 5, role: 'B' },
      ],
    };
    const values = new Map<number, number>([
      [0, 255],
      [1, 0],
      [2, 0],
      [3, 0],
      [4, 0],
      [5, 255],
    ]);
    const cells = extractPixels(fx, values, 2, 1);
    expect(cells).toHaveLength(2);
    expect(cells[0]!.r).toBe(255);
    expect(cells[1]!.b).toBe(255);
  });
});
