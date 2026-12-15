import { describe, expect, it } from 'vitest';
import { analyzePcm } from '../audio/analyze';
import { DUMMY_FIXTURES } from '../engine/dummyData';
import { generateCueTimeline, patchCue } from './generate';
import { gatherCueValuesAt, resolveActiveCues } from './timeline';

function synth(durationSec: number, sr = 22050): Float32Array {
  const n = Math.floor(durationSec * sr);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = Math.sin((i / sr) * 440 * Math.PI * 2) * 0.2;
  }
  return out;
}

describe('cue timeline', () => {
  it('구간·그룹별 큐를 자동 생성한다', () => {
    const analysis = analyzePcm({
      mono: synth(40),
      sampleRate: 22050,
      fileName: 'song.wav',
      byteLength: 100,
    });
    const timeline = generateCueTimeline(analysis, DUMMY_FIXTURES);
    expect(timeline.version).toBe(1);
    expect(timeline.groups.length).toBe(3);
    expect(timeline.cues.length).toBeGreaterThanOrEqual(
      analysis.sections.length * 3,
    );
    expect(
      timeline.cues.every((c) => c.values.length > 0 && c.intensity >= 0),
    ).toBe(true);

    const mid = analysis.durationSec / 2;
    const { current, next } = resolveActiveCues(timeline, mid);
    expect(current).not.toBeNull();
    const values = gatherCueValuesAt(timeline, mid);
    expect(values.length).toBeGreaterThan(0);

    if (next) {
      const patched = patchCue(timeline, next.id, {
        label: 'patched',
        timeSec: next.timeSec,
      });
      expect(patched.cues.find((c) => c.id === next.id)?.label).toBe('patched');
    }
  });
});
