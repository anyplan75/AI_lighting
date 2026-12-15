/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
/**
 * 원격 UI용 카탈로그 — 실행에 필요한 id/label만. 채널·패치·인벤토리 비포함.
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

function sectionsFromAnalysis(analysis: unknown): RemoteLabel[] {
  if (!analysis || typeof analysis !== 'object') return [];
  const sections = (analysis as { sections?: unknown }).sections;
  if (!Array.isArray(sections)) return [];
  const out: RemoteLabel[] = [];
  for (const raw of sections) {
    if (!raw || typeof raw !== 'object') continue;
    const s = raw as { id?: unknown; label?: unknown };
    if (typeof s.id !== 'string' || !s.id) continue;
    out.push({
      id: s.id,
      label: typeof s.label === 'string' && s.label ? s.label : s.id,
    });
  }
  return out;
}

export function buildRemoteCatalog(state: SharedSyncState): {
  sections: RemoteLabel[];
  presets: RemoteLabel[];
  overrides: RemoteLabel[];
} {
  return {
    sections: sectionsFromAnalysis(state.analysis),
    presets: (state.reactivePresets ?? []).map((p) => ({
      id: p.id,
      label: p.label,
    })),
    overrides: DEFAULT_REMOTE_OVERRIDES,
  };
}
