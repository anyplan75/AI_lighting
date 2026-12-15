import type { AudioAnalysisResult } from './types';
import type { CueTimeline } from '../cues/types';

const ANALYSIS_VERSION = 1 as const;

export function serializeAnalysis(result: AudioAnalysisResult): string {
  return JSON.stringify(result, null, 2);
}

export function parseAnalysisJson(raw: string): AudioAnalysisResult {
  const data = JSON.parse(raw) as AudioAnalysisResult;
  if (!data || data.version !== ANALYSIS_VERSION) {
    throw new Error('지원하지 않는 음원 분석 JSON 버전입니다.');
  }
  if (!data.waveform || !data.beatGrid || !Array.isArray(data.sections)) {
    throw new Error('음원 분석 JSON 형식이 올바르지 않습니다.');
  }
  return data;
}

/** sourceKey가 같으면 재분석 없이 재사용 가능 */
export function canReuseAnalysis(
  cached: AudioAnalysisResult | null | undefined,
  fileName: string,
  byteLength: number,
): boolean {
  if (!cached) return false;
  return cached.sourceKey === `${fileName}::${byteLength}`;
}

export function serializeCueTimeline(timeline: CueTimeline): string {
  return JSON.stringify(timeline, null, 2);
}

export function parseCueTimelineJson(raw: string): CueTimeline {
  const data = JSON.parse(raw) as CueTimeline;
  if (!data || data.version !== 1 || !Array.isArray(data.cues)) {
    throw new Error('큐 타임라인 JSON 형식이 올바르지 않습니다.');
  }
  return data;
}

/** localStorage 키 (브라우저 단독·백업용) */
export const STORAGE_KEYS = {
  analysis: 'aiLighting.audioAnalysis',
  cues: 'aiLighting.cueTimeline',
  presets: 'aiLighting.reactivePresets',
} as const;

export function saveAnalysisLocal(result: AudioAnalysisResult): void {
  try {
    localStorage.setItem(STORAGE_KEYS.analysis, serializeAnalysis(result));
  } catch {
    /* quota 등은 무시 — IPC 저장이 본경로 */
  }
}

export function loadAnalysisLocal(): AudioAnalysisResult | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.analysis);
    if (!raw) return null;
    return parseAnalysisJson(raw);
  } catch {
    return null;
  }
}

export function saveCuesLocal(timeline: CueTimeline): void {
  try {
    localStorage.setItem(STORAGE_KEYS.cues, serializeCueTimeline(timeline));
  } catch {
    /* ignore */
  }
}

export function loadCuesLocal(): CueTimeline | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.cues);
    if (!raw) return null;
    return parseCueTimelineJson(raw);
  } catch {
    return null;
  }
}
