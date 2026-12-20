/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
/**
 * MA2 큐 목록 임포트.
 * JSON/CSV 파일과 Telnet List 텍스트를 앱 쇼 큐시트 항목으로 바꾼다.
 */
import type { ShowCueItem } from '../../cues/showCueSheet';

export interface ImportedCueRow {
  cueList: number;
  cue: number | string;
  name: string;
  /** 선택: Goto에 쓸 원문 */
  command?: string;
}

export type CueImportResult =
  | { ok: true; cues: ImportedCueRow[]; warnings: string[] }
  | { ok: false; error: string; warnings: string[] };

/**
 * CSV: cueList,cue,name
 * 1,1,Intro
 */
export function importCuesFromCsv(text: string): CueImportResult {
  const warnings: string[] = [];
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
  if (lines.length < 2) {
    return { ok: false, error: 'CSV에 헤더와 데이터 행이 필요함', warnings };
  }
  const header = lines[0]!.toLowerCase().split(/[,;\t]/).map((h) => h.trim());
  const listIdx = header.findIndex((h) => /cuelist|cue_list|list|executor/.test(h));
  const cueIdx = header.findIndex((h) => h === 'cue' || h === '번호' || h === 'number');
  const nameIdx = header.findIndex((h) => /name|label|이름/.test(h));
  if (listIdx < 0 || cueIdx < 0) {
    return {
      ok: false,
      error: 'CSV 헤더에 cueList(또는 list), cue 열이 필요함',
      warnings,
    };
  }
  const cues: ImportedCueRow[] = [];
  for (let r = 1; r < lines.length; r++) {
    const cols = lines[r]!.split(/[,;\t]/).map((c) => c.trim());
    const cueList = Number(cols[listIdx]) || 1;
    const rawCue = cols[cueIdx] ?? String(r);
    const cueNum = Number(rawCue);
    const cue = Number.isFinite(cueNum) ? cueNum : rawCue;
    const name =
      nameIdx >= 0 ? cols[nameIdx] || `Cue ${cue}` : `Cue ${cue}`;
    cues.push({
      cueList,
      cue,
      name,
      command: `Goto Cue ${cueList} ${cue}`,
    });
  }
  if (!cues.length) return { ok: false, error: '큐 행이 없음', warnings };
  return { ok: true, cues, warnings };
}

export function importCuesFromJson(text: string): CueImportResult {
  const warnings: string[] = [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'JSON 파싱 실패', warnings };
  }
  const arr = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { cues?: unknown }).cues)
      ? (parsed as { cues: unknown[] }).cues
      : null;
  if (!arr) return { ok: false, error: '큐 배열이 없음', warnings };
  const cues: ImportedCueRow[] = [];
  for (const row of arr) {
    if (!row || typeof row !== 'object') continue;
    const o = row as Record<string, unknown>;
    const cueList = Number(o.cueList ?? o.list ?? 1) || 1;
    const cue = (o.cue ?? o.number ?? cues.length + 1) as number | string;
    const name = String(o.name ?? o.label ?? `Cue ${cue}`);
    cues.push({
      cueList,
      cue,
      name,
      command: String(o.command ?? `Goto Cue ${cueList} ${cue}`),
    });
  }
  if (!cues.length) return { ok: false, error: '유효한 큐가 없음', warnings };
  return { ok: true, cues, warnings };
}

export function importCuesAuto(text: string, fileName?: string): CueImportResult {
  const lower = (fileName ?? '').toLowerCase();
  if (lower.endsWith('.show') || lower.endsWith('.showx')) {
    return {
      ok: false,
      error: 'MA2 쇼파일에서 큐를 직접 읽을 수 없습니다. CSV/JSON 또는 Telnet List를 쓰세요.',
      warnings: [],
    };
  }
  const trimmed = text.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return importCuesFromJson(trimmed);
  }
  return importCuesFromCsv(trimmed);
}

/** 임포트 큐 → 행사 큐시트용 고정 조명 항목(룩은 house, 라벨에 MA2 번호) */
export function importedCuesToShowItems(cues: ImportedCueRow[]): ShowCueItem[] {
  return cues.map((c, i) => ({
    id: `ma2-cue-${c.cueList}-${c.cue}-${i}`,
    label: `${c.name} (MA2 ${c.cueList}.${c.cue})`,
    kind: 'fixed' as const,
    lookId: 'house',
  }));
}
