/** 프레임 RMS 에너지 곡선 (0–1 정규화) */

export function frameRmsEnergy(
  mono: Float32Array,
  sampleRate: number,
  frameSec = 0.046,
  hopSec = 0.023,
): { energies: number[]; hopSec: number } {
  const frameSize = Math.max(1, Math.floor(sampleRate * frameSec));
  const hopSize = Math.max(1, Math.floor(sampleRate * hopSec));
  const energies: number[] = [];
  let maxE = 1e-9;

  for (let i = 0; i + frameSize <= mono.length; i += hopSize) {
    let sum = 0;
    for (let j = 0; j < frameSize; j++) {
      const s = mono[i + j]!;
      sum += s * s;
    }
    const rms = Math.sqrt(sum / frameSize);
    energies.push(rms);
    if (rms > maxE) maxE = rms;
  }

  return {
    energies: energies.map((e) => Math.min(1, e / maxE)),
    hopSec: hopSize / sampleRate,
  };
}

/** 구간 [startSec, endSec) 평균 에너지 */
export function averageEnergyInRange(
  energies: number[],
  hopSec: number,
  startSec: number,
  endSec: number,
): number {
  if (energies.length === 0 || hopSec <= 0 || endSec <= startSec) return 0;
  const startIdx = Math.max(0, Math.floor(startSec / hopSec));
  const endIdx = Math.min(energies.length, Math.ceil(endSec / hopSec));
  if (endIdx <= startIdx) return 0;
  let sum = 0;
  for (let i = startIdx; i < endIdx; i++) sum += energies[i]!;
  return sum / (endIdx - startIdx);
}

/** 표시용으로 에너지 곡선을 더 짧게 다운샘플 */
export function downsampleEnergy(energies: number[], target = 256): number[] {
  if (energies.length <= target) return [...energies];
  const out = new Array<number>(target);
  const block = energies.length / target;
  for (let i = 0; i < target; i++) {
    const start = Math.floor(i * block);
    const end = Math.floor((i + 1) * block);
    let sum = 0;
    const n = Math.max(1, end - start);
    for (let j = start; j < end; j++) sum += energies[j]!;
    out[i] = sum / n;
  }
  return out;
}
