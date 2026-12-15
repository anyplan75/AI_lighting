import { describe, expect, it } from 'vitest';
import { analyzePcm, makeSourceKey, toMono } from './analyze';
import { estimateBpm, buildBeatGrid } from './bpm';
import { frameRmsEnergy } from './energy';
import { canReuseAnalysis, parseAnalysisJson, serializeAnalysis } from './jsonIo';
import { detectSections } from './sections';
import { buildWaveformPeaks } from './waveform';

/** 지정 BPM의 클릭 트랙 합성 */
function synthClickTrack(
  bpm: number,
  durationSec: number,
  sampleRate = 22050,
): Float32Array {
  const n = Math.floor(durationSec * sampleRate);
  const out = new Float32Array(n);
  const period = Math.floor((60 / bpm) * sampleRate);
  for (let i = 0; i < n; i += period) {
    for (let k = 0; k < Math.min(40, n - i); k++) {
      out[i + k] = Math.sin((k / 40) * Math.PI) * (1 - k / 40);
    }
  }
  return out;
}

describe('audio analysis', () => {
  it('모노 변환과 파형 피크를 만든다', () => {
    const L = new Float32Array([0, 0.5, -0.5, 1]);
    const R = new Float32Array([0, 0.5, -0.5, 0]);
    const mono = toMono([L, R]);
    expect(mono[1]).toBeCloseTo(0.5);
    const peaks = buildWaveformPeaks(mono, 4, 2);
    expect(peaks.peaks.length).toBe(2);
    expect(peaks.peaks.every((p) => p >= 0 && p <= 1)).toBe(true);
  });

  it('클릭 트랙에서 BPM을 대략 맞춘다', () => {
    const sr = 22050;
    const mono = synthClickTrack(120, 8, sr);
    const { energies, hopSec } = frameRmsEnergy(mono, sr);
    const bpm = estimateBpm(energies, hopSec);
    expect(bpm).toBeGreaterThanOrEqual(100);
    expect(bpm).toBeLessThanOrEqual(140);
    const grid = buildBeatGrid(energies, hopSec, bpm, 8);
    expect(grid.beats.length).toBeGreaterThan(4);
    expect(grid.bars.length).toBeGreaterThan(0);
  });

  it('구간 Intro~Outro를 생성한다', () => {
    const sr = 22050;
    const mono = synthClickTrack(100, 60, sr);
    // 후반 에너지 올리기
    for (let i = Math.floor(mono.length * 0.4); i < mono.length * 0.7; i++) {
      mono[i]! *= 2.5;
    }
    const { energies, hopSec } = frameRmsEnergy(mono, sr);
    const sections = detectSections(energies, hopSec, 60);
    expect(sections.length).toBeGreaterThanOrEqual(3);
    expect(sections[0]!.label).toBe('Intro');
    expect(sections[sections.length - 1]!.label).toBe('Outro');
    expect(sections.every((s) => s.energy >= 0 && s.energy <= 1)).toBe(true);
  });

  it('전체 분석 JSON 직렬화·재사용 키', () => {
    const mono = synthClickTrack(110, 12, 22050);
    const result = analyzePcm({
      mono,
      sampleRate: 22050,
      fileName: 'demo.wav',
      byteLength: 9999,
      now: new Date('2026-12-15T00:00:00.000Z'),
    });
    expect(result.version).toBe(1);
    expect(result.waveform.peaks.length).toBeGreaterThan(0);
    expect(result.sections.length).toBeGreaterThan(0);
    expect(result.sourceKey).toBe(makeSourceKey('demo.wav', 9999));

    const raw = serializeAnalysis(result);
    const parsed = parseAnalysisJson(raw);
    expect(parsed.beatGrid.bpm).toBe(result.beatGrid.bpm);
    expect(canReuseAnalysis(parsed, 'demo.wav', 9999)).toBe(true);
    expect(canReuseAnalysis(parsed, 'demo.wav', 1)).toBe(false);
  });
});
