/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
/**
 * 행사 순서 큐시트.
 * 각 항목은 고정 조명 또는 곡이다. 곡 안의 조명 큐(타임라인)와는 별개다.
 */
import type { AudioAnalysisResult } from '../audio/types';
import type { CueTimeline } from './types';
import { isFixedLookId } from './fixedLooks';

export type ShowCueKind = 'fixed' | 'song';

export interface ShowCueItem {
  id: string;
  kind: ShowCueKind;
  label: string;
  /** 고정 조명일 때 룩 id */
  lookId?: string;
  /** 곡 큐일 때 보관함 곡 id */
  songId?: string;
}

export interface ShowSongRecord {
  id: string;
  fileName: string;
  audioStorageKey: string;
  analysis: AudioAnalysisResult;
  cueTimeline: CueTimeline;
}

export interface ShowCueSheetState {
  version: 1;
  items: ShowCueItem[];
  songs: ShowSongRecord[];
  /** -1이면 아직 실행하지 않음 */
  currentIndex: number;
  /** 다음에 진행할 항목. items.length면 남은 큐 없음 */
  standbyIndex: number;
  /** 현재가 곡 큐이고 곡이 끝났으면 true. 자동으로 다음 큐에 가지 않는다. */
  songEnded: boolean;
}

export interface ShowCueLabels {
  follow: boolean;
  currentLabel: string;
  nextLabel: string;
  currentKind: ShowCueKind | null;
  nextKind: ShowCueKind | null;
  songEnded: boolean;
  currentIndex: number;
  standbyIndex: number;
  itemCount: number;
}

export function createEmptyShowCueSheet(): ShowCueSheetState {
  return {
    version: 1,
    items: [],
    songs: [],
    currentIndex: -1,
    standbyIndex: 0,
    songEnded: false,
  };
}

export function newShowCueId(prefix = 'show'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function songIdFromSourceKey(sourceKey: string): string {
  const safe = sourceKey.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 80);
  return `song-${safe || 'audio'}`;
}

function clampSheet(sheet: ShowCueSheetState): ShowCueSheetState {
  const n = sheet.items.length;
  let currentIndex = sheet.currentIndex;
  if (currentIndex >= n) currentIndex = n - 1;
  if (currentIndex < -1) currentIndex = -1;
  let standbyIndex = sheet.standbyIndex;
  if (n === 0) standbyIndex = 0;
  else standbyIndex = Math.min(Math.max(0, standbyIndex), n);
  return { ...sheet, currentIndex, standbyIndex };
}

export function addFixedCue(
  sheet: ShowCueSheetState,
  label: string,
  lookId: string,
): ShowCueSheetState {
  const item: ShowCueItem = {
    id: newShowCueId('fixed'),
    kind: 'fixed',
    label: label.trim() || '고정 조명',
    lookId: isFixedLookId(lookId) ? lookId : 'house',
  };
  return clampSheet({ ...sheet, items: [...sheet.items, item] });
}

export function addSongCue(
  sheet: ShowCueSheetState,
  songId: string,
  label?: string,
): ShowCueSheetState {
  const song = sheet.songs.find((s) => s.id === songId);
  if (!song) return sheet;
  const item: ShowCueItem = {
    id: newShowCueId('song'),
    kind: 'song',
    label: (label ?? song.fileName).trim() || song.fileName,
    songId,
  };
  return clampSheet({ ...sheet, items: [...sheet.items, item] });
}

export function removeShowCue(
  sheet: ShowCueSheetState,
  cueId: string,
): ShowCueSheetState {
  const items = sheet.items.filter((c) => c.id !== cueId);
  return clampSheet({ ...sheet, items, songEnded: false });
}

export function moveShowCue(
  sheet: ShowCueSheetState,
  cueId: string,
  dir: -1 | 1,
): ShowCueSheetState {
  const idx = sheet.items.findIndex((c) => c.id === cueId);
  if (idx < 0) return sheet;
  const next = idx + dir;
  if (next < 0 || next >= sheet.items.length) return sheet;
  const items = [...sheet.items];
  const [picked] = items.splice(idx, 1);
  items.splice(next, 0, picked!);
  return clampSheet({ ...sheet, items });
}

export function updateShowCue(
  sheet: ShowCueSheetState,
  cueId: string,
  patch: Partial<Pick<ShowCueItem, 'label' | 'lookId' | 'songId'>>,
): ShowCueSheetState {
  const items = sheet.items.map((c) => {
    if (c.id !== cueId) return c;
    const next = { ...c, ...patch };
    if (next.kind === 'fixed' && next.lookId && !isFixedLookId(next.lookId)) {
      next.lookId = 'house';
    }
    return next;
  });
  return { ...sheet, items };
}

export function upsertShowSong(
  sheet: ShowCueSheetState,
  song: ShowSongRecord,
): ShowCueSheetState {
  const songs = [...sheet.songs];
  const idx = songs.findIndex((s) => s.id === song.id);
  if (idx >= 0) songs[idx] = song;
  else songs.push(song);
  return { ...sheet, songs };
}

/** 대기 큐를 실행하고 다음을 대기로 둔다. */
export function cueSheetGo(sheet: ShowCueSheetState): ShowCueSheetState {
  const n = sheet.items.length;
  if (n === 0) return sheet;
  const fire = Math.min(Math.max(0, sheet.standbyIndex), n - 1);
  if (sheet.standbyIndex >= n && sheet.currentIndex === n - 1) {
    return sheet;
  }
  return {
    ...sheet,
    currentIndex: fire,
    standbyIndex: Math.min(fire + 1, n),
    songEnded: false,
  };
}

/** 대기 큐만 한 칸 앞으로. 조명은 바꾸지 않는다. */
export function cueSheetNext(sheet: ShowCueSheetState): ShowCueSheetState {
  const n = sheet.items.length;
  if (n === 0) return sheet;
  return {
    ...sheet,
    standbyIndex: Math.min(sheet.standbyIndex + 1, n),
  };
}

/** 바로 앞 큐를 다시 실행한다. */
export function cueSheetPrev(sheet: ShowCueSheetState): ShowCueSheetState {
  if (sheet.currentIndex < 0) return sheet;
  const fire = Math.max(0, sheet.currentIndex - 1);
  return {
    ...sheet,
    currentIndex: fire,
    standbyIndex: Math.min(fire + 1, sheet.items.length),
    songEnded: false,
  };
}

export function markSongEnded(sheet: ShowCueSheetState): ShowCueSheetState {
  const item = sheet.items[sheet.currentIndex];
  if (!item || item.kind !== 'song') return sheet;
  return { ...sheet, songEnded: true };
}

export function currentShowItem(
  sheet: ShowCueSheetState,
): ShowCueItem | null {
  if (sheet.currentIndex < 0) return null;
  return sheet.items[sheet.currentIndex] ?? null;
}

export function standbyShowItem(
  sheet: ShowCueSheetState,
): ShowCueItem | null {
  return sheet.items[sheet.standbyIndex] ?? null;
}

export function findShowSong(
  sheet: ShowCueSheetState,
  songId: string | undefined,
): ShowSongRecord | null {
  if (!songId) return null;
  return sheet.songs.find((s) => s.id === songId) ?? null;
}

export function describeShowCues(sheet: ShowCueSheetState): ShowCueLabels {
  const current = currentShowItem(sheet);
  const next = standbyShowItem(sheet);
  return {
    follow: sheet.currentIndex >= 0,
    currentLabel: current?.label ?? (sheet.items.length ? '시작 전' : '큐시트 없음'),
    nextLabel: next?.label ?? (sheet.currentIndex >= 0 ? '마지막 큐' : '—'),
    currentKind: current?.kind ?? null,
    nextKind: next?.kind ?? null,
    songEnded: sheet.songEnded,
    currentIndex: sheet.currentIndex,
    standbyIndex: sheet.standbyIndex,
    itemCount: sheet.items.length,
  };
}

export function serializeShowCueSheet(sheet: ShowCueSheetState): string {
  return JSON.stringify(sheet, null, 2);
}

export function parseShowCueSheet(raw: string): ShowCueSheetState {
  const data = JSON.parse(raw) as ShowCueSheetState;
  if (!data || data.version !== 1 || !Array.isArray(data.items)) {
    throw new Error('행사 큐시트 JSON 형식이 올바르지 않습니다.');
  }
  return clampSheet({
    version: 1,
    items: data.items.filter((c) => c && typeof c.id === 'string'),
    songs: Array.isArray(data.songs) ? data.songs : [],
    currentIndex: typeof data.currentIndex === 'number' ? data.currentIndex : -1,
    standbyIndex: typeof data.standbyIndex === 'number' ? data.standbyIndex : 0,
    songEnded: Boolean(data.songEnded),
  });
}

export const SHOW_CUE_STORAGE_KEY = 'aiLighting.showCueSheet';
export const SHOW_CUE_FILE = 'show-cue-sheet.json';

export function saveShowCueSheetLocal(sheet: ShowCueSheetState): void {
  try {
    localStorage.setItem(SHOW_CUE_STORAGE_KEY, serializeShowCueSheet(sheet));
  } catch {
    /* quota 등은 무시 — IPC 저장이 본경로 */
  }
}

export function loadShowCueSheetLocal(): ShowCueSheetState | null {
  try {
    const raw = localStorage.getItem(SHOW_CUE_STORAGE_KEY);
    if (!raw) return null;
    return parseShowCueSheet(raw);
  } catch {
    return null;
  }
}
