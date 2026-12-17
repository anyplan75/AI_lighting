import { describe, expect, it } from 'vitest';
import { glowScale, litCount, strobeGate, strobeHz } from './glow';

describe('glow', () => {
  it('30~60대 점등 때 발광을 낮춘다', () => {
    expect(glowScale(1)).toBe(1);
    expect(glowScale(30)).toBeLessThan(0.62);
    expect(glowScale(60)).toBeLessThan(glowScale(30));
    expect(glowScale(60)).toBeGreaterThan(0.3);
  });

  it('스트로브 0은 항상 켜고, 값이 있으면 Hz로 점멸한다', () => {
    expect(strobeHz(0)).toBe(0);
    expect(strobeGate(0, 1.23)).toBe(1);
    expect(strobeHz(1)).toBeGreaterThan(10);
    const a = strobeGate(1, 0);
    const b = strobeGate(1, 0.04);
    expect(a === 1 || b === 1).toBe(true);
  });

  it('디머가 거의 0인 장비는 점등 수에서 뺀다', () => {
    expect(litCount([0, 0.01, 0.5, 1])).toBe(2);
  });
});
