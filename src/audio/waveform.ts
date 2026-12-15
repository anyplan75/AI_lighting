import type { WaveformPeaks } from './types';

/** 모노 PCM에서 피크 파형을 뽑는다. */
export function buildWaveformPeaks(
  mono: Float32Array,
  sampleRate: number,
  sampleCount = 800,
): WaveformPeaks {
  const durationSec = mono.length / sampleRate;
  if (mono.length === 0 || sampleCount <= 0) {
    return { peaks: [], sampleCount: 0, durationSec: 0 };
  }

  const peaks = new Array<number>(sampleCount);
  const block = Math.max(1, Math.floor(mono.length / sampleCount));
  let maxPeak = 1e-9;

  for (let i = 0; i < sampleCount; i++) {
    const start = i * block;
    const end = Math.min(mono.length, start + block);
    let peak = 0;
    for (let j = start; j < end; j++) {
      const a = Math.abs(mono[j]!);
      if (a > peak) peak = a;
    }
    peaks[i] = peak;
    if (peak > maxPeak) maxPeak = peak;
  }

  return {
    peaks: peaks.map((p) => Math.min(1, p / maxPeak)),
    sampleCount,
    durationSec,
  };
}
