/** 음원 분석·실시간 FFT 공용 타입 */

export type SectionLabel =
  | 'Intro'
  | 'Verse'
  | 'Chorus'
  | 'Bridge'
  | 'Outro'
  | 'Build'
  | 'Drop'
  | 'Other';

export interface WaveformPeaks {
  /** 정규화된 피크 (0–1), 길이 ≈ sampleCount */
  peaks: number[];
  sampleCount: number;
  durationSec: number;
}

export interface BeatGrid {
  bpm: number;
  /** 비트 시각(초) */
  beats: number[];
  /** 마디 시작 시각(초). 4/4 가정 */
  bars: number[];
  timeSignature: [number, number];
}

export interface SongSection {
  id: string;
  label: SectionLabel;
  startSec: number;
  endSec: number;
  /** 구간 평균 에너지 0–1 */
  energy: number;
}

export interface AudioAnalysisResult {
  version: 1;
  fileName: string;
  /** 원본 파일 해시(간단 길이+이름 기반 키). 실해시가 있으면 교체 */
  sourceKey: string;
  durationSec: number;
  sampleRate: number;
  waveform: WaveformPeaks;
  beatGrid: BeatGrid;
  sections: SongSection[];
  /** 전체 RMS 에너지 곡선 (다운샘플) */
  energyCurve: number[];
  analyzedAt: string;
}

export interface FftBands {
  low: number;
  mid: number;
  high: number;
}

export interface ReactivePreset {
  id: string;
  label: string;
  /** 노이즈 게이트 0–1 (필수) */
  threshold: number;
  gain: number;
  /** 초 */
  attackSec: number;
  /** 초 */
  releaseSec: number;
  /** 밴드 가중치 */
  bandWeights: FftBands;
}
