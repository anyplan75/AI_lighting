import type { BeatGrid } from './types';

/**
 * 온셋 엔벨로프 자기상관으로 BPM을 추정한다 (60–180).
 * 순수 함수 — 단위 테스트 가능.
 */
export function estimateBpm(
  energies: number[],
  hopSec: number,
  minBpm = 60,
  maxBpm = 180,
): number {
  if (energies.length < 8 || hopSec <= 0) return 120;

  // 온셋: 양의 에너지 차분
  const onset = new Float64Array(energies.length);
  for (let i = 1; i < energies.length; i++) {
    onset[i] = Math.max(0, energies[i]! - energies[i - 1]!);
  }

  const minLag = Math.max(1, Math.round(60 / maxBpm / hopSec));
  const maxLag = Math.min(
    onset.length - 1,
    Math.round(60 / minBpm / hopSec),
  );

  let bestLag = minLag;
  let bestScore = -1;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let score = 0;
    for (let i = 0; i < onset.length - lag; i++) {
      score += onset[i]! * onset[i + lag]!;
    }
    // 중간 BPM 쪽으로 살짝 가중
    const bpm = 60 / (lag * hopSec);
    const centerBias = 1 - Math.abs(bpm - 110) / 120;
    score *= 0.85 + 0.15 * Math.max(0, centerBias);
    if (score > bestScore) {
      bestScore = score;
      bestLag = lag;
    }
  }

  const bpm = 60 / (bestLag * hopSec);
  return Math.round(Math.min(maxBpm, Math.max(minBpm, bpm)));
}

/** BPM과 온셋으로 비트·마디 그리드 생성 */
export function buildBeatGrid(
  energies: number[],
  hopSec: number,
  bpm: number,
  durationSec: number,
): BeatGrid {
  const beatSec = 60 / Math.max(1, bpm);
  const onset = new Float64Array(energies.length);
  for (let i = 1; i < energies.length; i++) {
    onset[i] = Math.max(0, energies[i]! - energies[i - 1]!);
  }

  // 첫 강한 온셋을 위상 오프셋으로
  let phase = 0;
  let maxOnset = 0;
  const searchEnd = Math.min(onset.length, Math.floor(2 / hopSec));
  for (let i = 0; i < searchEnd; i++) {
    if (onset[i]! > maxOnset) {
      maxOnset = onset[i]!;
      phase = i * hopSec;
    }
  }

  const beats: number[] = [];
  for (let t = phase; t < durationSec; t += beatSec) {
    // 근처 온셋으로 살짝 스냅
    const center = Math.round(t / hopSec);
    let best = center;
    let bestVal = -1;
    for (let k = -2; k <= 2; k++) {
      const idx = center + k;
      if (idx < 0 || idx >= onset.length) continue;
      if (onset[idx]! > bestVal) {
        bestVal = onset[idx]!;
        best = idx;
      }
    }
    beats.push(Math.min(durationSec, Math.max(0, best * hopSec)));
  }

  // 중복·역전 제거
  const uniqueBeats: number[] = [];
  for (const b of beats) {
    if (
      uniqueBeats.length === 0 ||
      b - uniqueBeats[uniqueBeats.length - 1]! > beatSec * 0.4
    ) {
      uniqueBeats.push(b);
    }
  }

  const bars: number[] = [];
  for (let i = 0; i < uniqueBeats.length; i += 4) {
    bars.push(uniqueBeats[i]!);
  }

  return {
    bpm,
    beats: uniqueBeats,
    bars,
    timeSignature: [4, 4],
  };
}
