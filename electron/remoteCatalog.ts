/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
/**
 * 원격 UI용 카탈로그 — 큐 이름·오버라이드 라벨만. 채널·패치·인벤토리 비포함.
 */
import type { SharedSyncState } from './sharedStore';

export interface RemoteLabel {
  id: string;
  label: string;
}

/** 기본 오버라이드 패드 라벨 (채널 값 비노출) */
export const DEFAULT_REMOTE_OVERRIDES: RemoteLabel[] = [
  { id: 'pad-warm', label: 'WARM' },
  { id: 'pad-cold', label: 'COLD' },
  { id: 'pad-spot', label: 'SPOT' },
  { id: 'pad-strobe', label: 'STROBE' },
  { id: 'pad-bar', label: 'BAR' },
  { id: 'pad-all', label: 'FULL' },
  { id: 'pad-soft', label: 'SOFT' },
  { id: 'pad-hold-pose', label: 'POSE' },
];

interface SheetLike {
  items?: Array<{ id?: unknown; label?: unknown; kind?: unknown }>;
  currentIndex?: unknown;
  standbyIndex?: unknown;
  songEnded?: unknown;
}

function asSheet(raw: unknown): SheetLike {
  if (!raw || typeof raw !== 'object') return {};
  return raw as SheetLike;
}

export function describeRemoteShow(state: SharedSyncState): {
  currentLabel: string;
  nextLabel: string;
  follow: boolean;
  songEnded: boolean;
  currentIndex: number;
  standbyIndex: number;
  itemCount: number;
} {
  const sheet = asSheet(state.showCueSheet);
  const items = Array.isArray(sheet.items) ? sheet.items : [];
  const currentIndex =
    typeof sheet.currentIndex === 'number' ? sheet.currentIndex : -1;
  const standbyIndex =
    typeof sheet.standbyIndex === 'number' ? sheet.standbyIndex : 0;
  const current = currentIndex >= 0 ? items[currentIndex] : null;
  const next = items[standbyIndex] ?? null;
  const currentLabel =
    current && typeof current.label === 'string' && current.label
      ? current.label
      : items.length
        ? '시작 전'
        : '큐시트 없음';
  const nextLabel =
    next && typeof next.label === 'string' && next.label
      ? next.label
      : currentIndex >= 0
        ? '마지막 큐'
        : '—';
  return {
    currentLabel,
    nextLabel,
    follow: currentIndex >= 0,
    songEnded: Boolean(sheet.songEnded),
    currentIndex,
    standbyIndex,
    itemCount: items.length,
  };
}

export function buildRemoteCatalog(state: SharedSyncState): {
  cues: Array<RemoteLabel & { kind: string }>;
  overrides: RemoteLabel[];
  currentLabel: string;
  nextLabel: string;
  follow: boolean;
  songEnded: boolean;
} {
  const sheet = asSheet(state.showCueSheet);
  const items = Array.isArray(sheet.items) ? sheet.items : [];
  const cues = items
    .filter((c) => typeof c.id === 'string' && c.id)
    .map((c) => ({
      id: String(c.id),
      label: typeof c.label === 'string' && c.label ? c.label : String(c.id),
      kind: c.kind === 'song' ? 'song' : 'fixed',
    }));
  const show = describeRemoteShow(state);
  return {
    cues,
    overrides: DEFAULT_REMOTE_OVERRIDES,
    currentLabel: show.currentLabel,
    nextLabel: show.nextLabel,
    follow: show.follow,
    songEnded: show.songEnded,
  };
}
