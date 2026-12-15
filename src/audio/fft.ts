import type { FftBands, ReactivePreset } from './types';

/** AnalyserNode 주파수 빈을 저/중/고로 나눈다. */
export function bandsFromFrequencyData(
  data: Uint8Array | Float32Array,
  sampleRate: number,
  fftSize: number,
): FftBands {
  const binHz = sampleRate / fftSize;
  let low = 0;
  let mid = 0;
  let high = 0;
  let lowN = 0;
  let midN = 0;
  let highN = 0;

  const isByte = data instanceof Uint8Array;
  const norm = (v: number) => (isByte ? v / 255 : Math.min(1, Math.max(0, v)));

  for (let i = 0; i < data.length; i++) {
    const hz = i * binHz;
    const v = norm(data[i]!);
    if (hz < 20) continue;
    if (hz < 250) {
      low += v;
      lowN++;
    } else if (hz < 2000) {
      mid += v;
      midN++;
    } else if (hz < 8000) {
      high += v;
      highN++;
    }
  }

  return {
    low: lowN ? low / lowN : 0,
    mid: midN ? mid / midN : 0,
    high: highN ? high / highN : 0,
  };
}

/**
 * Threshold 게이트 + Gain + Attack/Release 엔벨로프.
 * prevLevel은 직전 출력(0–1), dtSec는 프레임 간격.
 */
export function applyReactiveEnvelope(
  bands: FftBands,
  preset: ReactivePreset,
  prevLevel: number,
  dtSec: number,
): { level: number; gated: FftBands; open: boolean } {
  const weighted =
    bands.low * preset.bandWeights.low +
    bands.mid * preset.bandWeights.mid +
    bands.high * preset.bandWeights.high;
  const weightSum =
    preset.bandWeights.low +
    preset.bandWeights.mid +
    preset.bandWeights.high;
  const raw = weightSum > 0 ? weighted / weightSum : 0;
  const open = raw >= preset.threshold;
  const target = open
    ? Math.min(1, Math.max(0, (raw - preset.threshold) * preset.gain))
    : 0;

  const tau = target > prevLevel ? preset.attackSec : preset.releaseSec;
  const alpha =
    tau <= 0 ? 1 : 1 - Math.exp(-Math.max(1e-4, dtSec) / Math.max(1e-4, tau));
  const level = prevLevel + (target - prevLevel) * alpha;

  const gateMul = open ? 1 : 0;
  return {
    level,
    open,
    gated: {
      low: bands.low * gateMul,
      mid: bands.mid * gateMul,
      high: bands.high * gateMul,
    },
  };
}
