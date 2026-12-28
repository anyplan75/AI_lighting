/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 *
 * 타임코드 쇼 만들기·큐 추가/수정/삭제·JSON 저장 형식.
 * 화면 없이 쓰는 순수 함수만 둔다.
 */
import { isFixedLookId } from '../cues/fixedLooks';
import { hubUrl } from '../smartCue/hubLink';
import {
  DEFAULT_TC_PATTERN,
  DEFAULT_TC_SETTINGS,
  TC_FPS_OPTIONS,
  type TcCue,
  type TcCueMode,
  type TcCueTrigger,
  type TcPattern,
  type TcPatternKind,
  type TcShowSettings,
  type TcShowState,
  type TcSourceKind,
} from './types';

const TRIGGERS: TcCueTrigger[] = ['go', 'follow', 'time'];
const SOURCES: TcSourceKind[] = ['internal', 'mtc', 'osc', 'score'];
const MODES: TcCueMode[] = ['timecode', 'audio', 'mix'];
const PATTERNS: TcPatternKind[] = ['none', 'wave', 'oddEven', 'symmetry', 'chase'];

/** 이름 앞머리로 기본 룩·패턴을 정한다. 마커 가져오기·새 큐에 쓴다. */
export const CUE_NAME_PRESETS: Record<
  string,
  { lookId: string; level: number; fadeSec: number; pattern: Partial<TcPattern> }
> = {
  INTRO: { lookId: 'cold', level: 0.6, fadeSec: 2, pattern: { kind: 'wave', rateHz: 0.25 } },
  VERSE: { lookId: 'warm', level: 0.7, fadeSec: 1, pattern: { kind: 'none' } },
  DRUM: { lookId: 'warm', level: 0.9, fadeSec: 0.2, pattern: { kind: 'oddEven', rateHz: 2 } },
  FILL: { lookId: 'house', level: 0.9, fadeSec: 0, pattern: { kind: 'chase', rateHz: 4 } },
  HIT: { lookId: 'house', level: 1, fadeSec: 0, pattern: { kind: 'none' } },
  CHORUS: { lookId: 'house', level: 1, fadeSec: 0.5, pattern: { kind: 'symmetry', rateHz: 1 } },
  BREAKDOWN: { lookId: 'soft', level: 0.4, fadeSec: 3, pattern: { kind: 'wave', rateHz: 0.2 } },
  OUTRO: { lookId: 'soft', level: 0.5, fadeSec: 4, pattern: { kind: 'none' } },
};

export const CUE_NAME_SUGGESTIONS = Object.keys(CUE_NAME_PRESETS);

export function newTcCueId(): string {
  return `tc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function clamp(n: number, lo: number, hi: number): number {
  if (!Number.isFinite(n)) return lo;
  return Math.min(hi, Math.max(lo, n));
}

export function presetForName(name: string) {
  const key = name.trim().toUpperCase().split(/[\s_\-0-9]+/)[0] ?? '';
  return CUE_NAME_PRESETS[key] ?? null;
}

export function normalizePattern(p: Partial<TcPattern> | undefined): TcPattern {
  const src = { ...DEFAULT_TC_PATTERN, ...(p ?? {}) };
  return {
    kind: PATTERNS.includes(src.kind) ? src.kind : 'none',
    rateHz: clamp(src.rateHz, 0.05, 8),
    phaseDeg: clamp(src.phaseDeg, 0, 360),
    depth: clamp(src.depth, 0, 1),
    centerOut: Boolean(src.centerOut),
    group: typeof src.group === 'string' && src.group ? src.group : 'all',
  };
}

/** 빠진 값을 채우고 범위를 맞춘다 */
export function normalizeCue(c: Partial<TcCue>): TcCue {
  return {
    id: typeof c.id === 'string' && c.id ? c.id : newTcCueId(),
    name: (c.name ?? '').trim() || 'CUE',
    timeSec: clamp(Number(c.timeSec ?? 0), 0, 24 * 3600),
    trigger: TRIGGERS.includes(c.trigger as TcCueTrigger) ? (c.trigger as TcCueTrigger) : 'time',
    delaySec: clamp(Number(c.delaySec ?? 0), 0, 600),
    fadeSec: clamp(Number(c.fadeSec ?? 0), 0, 600),
    durationSec: clamp(Number(c.durationSec ?? 0), 0, 3600),
    lookId: isFixedLookId(c.lookId) ? c.lookId! : 'house',
    level: clamp(Number(c.level ?? 1), 0, 1),
    pattern: normalizePattern(c.pattern),
    mode: MODES.includes(c.mode as TcCueMode) ? (c.mode as TcCueMode) : 'timecode',
  };
}

export function sortCues(cues: TcCue[]): TcCue[] {
  return [...cues].sort((a, b) => a.timeSec - b.timeSec || a.id.localeCompare(b.id));
}

export function normalizeSettings(s: Partial<TcShowSettings> | undefined): TcShowSettings {
  const src = { ...DEFAULT_TC_SETTINGS, ...(s ?? {}) };
  return {
    enabled: Boolean(src.enabled),
    fps: TC_FPS_OPTIONS.includes(src.fps) ? src.fps : 30,
    source: SOURCES.includes(src.source) ? src.source : 'internal',
    oscAddress:
      typeof src.oscAddress === 'string' && src.oscAddress.startsWith('/')
        ? src.oscAddress
        : DEFAULT_TC_SETTINGS.oscAddress,
    mtcInputName: typeof src.mtcInputName === 'string' ? src.mtcInputName : '',
    hubAddress:
      typeof src.hubAddress === 'string' && hubUrl(src.hubAddress)
        ? src.hubAddress.trim()
        : DEFAULT_TC_SETTINGS.hubAddress,
    scoreDelayMs: clamp(Number(src.scoreDelayMs), 0, 1000),
    lossTimeoutMs: clamp(Number(src.lossTimeoutMs), 100, 10_000),
    lossAction: src.lossAction === 'internal' ? 'internal' : 'hold',
    manualPolicy:
      src.manualPolicy === 'lockUntilRelease' ? 'lockUntilRelease' : 'releaseOnNextCue',
    lengthSec: clamp(Number(src.lengthSec), 10, 24 * 3600),
  };
}

export function createEmptyTcShow(): TcShowState {
  return {
    version: 1,
    name: '타임코드 쇼',
    settings: { ...DEFAULT_TC_SETTINGS },
    cues: [],
  };
}

/** 이름에 맞는 기본값으로 새 큐를 만든다 */
export function makeCue(name: string, timeSec: number, patch: Partial<TcCue> = {}): TcCue {
  const preset = presetForName(name);
  return normalizeCue({
    name,
    timeSec,
    trigger: 'time',
    lookId: preset?.lookId ?? 'house',
    level: preset?.level ?? 1,
    fadeSec: preset?.fadeSec ?? 0.5,
    pattern: normalizePattern(preset?.pattern),
    ...patch,
  });
}

export function addTcCue(show: TcShowState, cue: TcCue): TcShowState {
  return { ...show, cues: sortCues([...show.cues, normalizeCue(cue)]) };
}

export function updateTcCue(
  show: TcShowState,
  cueId: string,
  patch: Partial<TcCue>,
): TcShowState {
  return {
    ...show,
    cues: sortCues(
      show.cues.map((c) =>
        c.id === cueId
          ? normalizeCue({
              ...c,
              ...patch,
              pattern: patch.pattern ? { ...c.pattern, ...patch.pattern } : c.pattern,
              id: c.id,
            })
          : c,
      ),
    ),
  };
}

export function removeTcCue(show: TcShowState, cueId: string): TcShowState {
  return { ...show, cues: show.cues.filter((c) => c.id !== cueId) };
}

export function setTcSettings(
  show: TcShowState,
  patch: Partial<TcShowSettings>,
): TcShowState {
  return { ...show, settings: normalizeSettings({ ...show.settings, ...patch }) };
}

/** 큐 목록을 통째로 바꾼다 (마커 가져오기) */
export function replaceTcCues(show: TcShowState, cues: TcCue[]): TcShowState {
  const last = cues.reduce((m, c) => Math.max(m, c.timeSec), 0);
  const lengthSec = Math.max(show.settings.lengthSec, Math.ceil(last + 30));
  return {
    ...show,
    settings: normalizeSettings({ ...show.settings, lengthSec }),
    cues: sortCues(cues.map(normalizeCue)),
  };
}

export function serializeTcShow(show: TcShowState): string {
  return JSON.stringify(show, null, 2);
}

export function parseTcShow(raw: string): TcShowState {
  const data = JSON.parse(raw) as Partial<TcShowState>;
  if (!data || data.version !== 1 || !Array.isArray(data.cues)) {
    throw new Error('타임코드 쇼 JSON 형식이 올바르지 않습니다.');
  }
  return normalizeTcShow(data);
}

/** 공유 상태·파일에서 읽은 값을 안전하게 맞춘다 */
export function normalizeTcShow(data: Partial<TcShowState> | null | undefined): TcShowState {
  if (!data || !Array.isArray(data.cues)) return createEmptyTcShow();
  return {
    version: 1,
    name: typeof data.name === 'string' && data.name ? data.name : '타임코드 쇼',
    settings: normalizeSettings(data.settings),
    cues: sortCues(data.cues.map((c) => normalizeCue(c))),
  };
}
