import { describe, expect, it } from 'vitest';
import { applyReactiveEnvelope, bandsFromFrequencyData } from './fft';
import { DEFAULT_REACTIVE_PRESETS } from './presets';

describe('fft reactive', () => {
  it('주파수 빈을 저/중/고로 나눈다', () => {
    const data = new Uint8Array(1024);
    data.fill(0);
    // 저역 빈
    for (let i = 2; i < 20; i++) data[i] = 255;
    const bands = bandsFromFrequencyData(data, 44100, 2048);
    expect(bands.low).toBeGreaterThan(bands.mid);
    expect(bands.low).toBeGreaterThan(0);
  });

  it('Threshold 게이트와 Attack/Release를 적용한다', () => {
    const preset = DEFAULT_REACTIVE_PRESETS[0]!;
    const closed = applyReactiveEnvelope(
      { low: 0.01, mid: 0.01, high: 0.01 },
      preset,
      0,
      0.05,
    );
    expect(closed.open).toBe(false);
    expect(closed.level).toBeLessThanOrEqual(0.05);

    const open = applyReactiveEnvelope(
      { low: 0.9, mid: 0.9, high: 0.9 },
      { ...preset, threshold: 0.1, gain: 2, attackSec: 0.01, releaseSec: 0.5 },
      0,
      0.05,
    );
    expect(open.open).toBe(true);
    expect(open.level).toBeGreaterThan(0);
  });
});
