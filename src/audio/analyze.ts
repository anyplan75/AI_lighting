import { estimateBpm, buildBeatGrid } from './bpm';
import {
  downsampleEnergy,
  frameRmsEnergy,
} from './energy';
import { detectSections } from './sections';
import type { AudioAnalysisResult } from './types';
import { buildWaveformPeaks } from './waveform';
import { prepareAudioForDecode } from './aiff';

/** 스테레오/멀티채널 → 모노 */
export function toMono(channelData: Float32Array[]): Float32Array {
  if (channelData.length === 0) return new Float32Array(0);
  if (channelData.length === 1) return channelData[0]!;
  const len = channelData[0]!.length;
  const out = new Float32Array(len);
  const n = channelData.length;
  for (let i = 0; i < len; i++) {
    let sum = 0;
    for (let c = 0; c < n; c++) sum += channelData[c]![i]!;
    out[i] = sum / n;
  }
  return out;
}

export function makeSourceKey(fileName: string, byteLength: number): string {
  return `${fileName}::${byteLength}`;
}

/**
 * PCM 버퍼로 전체 분석(파형·BPM·비트/마디·구간·에너지)을 수행한다.
 * 브라우저에서는 decodeAudioData 결과를 넘기고, 테스트는 합성 PCM을 넘긴다.
 */
export function analyzePcm(params: {
  mono: Float32Array;
  sampleRate: number;
  fileName: string;
  byteLength: number;
  now?: Date;
}): AudioAnalysisResult {
  const {
    mono,
    sampleRate,
    fileName,
    byteLength,
    now = new Date(),
  } = params;

  const durationSec = mono.length / Math.max(1, sampleRate);
  const { energies, hopSec } = frameRmsEnergy(mono, sampleRate);
  const bpm = estimateBpm(energies, hopSec);
  const beatGrid = buildBeatGrid(energies, hopSec, bpm, durationSec);
  const sections = detectSections(energies, hopSec, durationSec);
  // 구간 에너지 재계산은 detectSections 내부에서 이미 함
  const waveform = buildWaveformPeaks(mono, sampleRate);

  return {
    version: 1,
    fileName,
    sourceKey: makeSourceKey(fileName, byteLength),
    durationSec,
    sampleRate,
    waveform,
    beatGrid,
    sections,
    energyCurve: downsampleEnergy(energies, 256),
    analyzedAt: now.toISOString(),
  };
}

/**
 * AudioBuffer(Web Audio) → 분석 결과.
 * Electron 렌더러 / 브라우저에서 사용.
 */
export function analyzeAudioBuffer(
  buffer: AudioBuffer,
  fileName: string,
  byteLength: number,
): AudioAnalysisResult {
  const channels: Float32Array[] = [];
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }
  return analyzePcm({
    mono: toMono(channels),
    sampleRate: buffer.sampleRate,
    fileName,
    byteLength,
  });
}

/** ArrayBuffer를 AudioContext로 디코딩 후 분석 */
export async function analyzeArrayBuffer(
  arrayBuffer: ArrayBuffer,
  fileName: string,
  audioContext?: AudioContext,
): Promise<AudioAnalysisResult> {
  const ctx =
    audioContext ??
    new (window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext)();
  const prepared = prepareAudioForDecode(arrayBuffer, fileName);
  const copy = prepared.data.slice(0);
  const buffer = await ctx.decodeAudioData(copy);
  return analyzeAudioBuffer(buffer, fileName, arrayBuffer.byteLength);
}
