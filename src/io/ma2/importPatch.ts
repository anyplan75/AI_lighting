/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
/**
 * MA2·외부에서 가져온 패치 텍스트를 앱 PatchSet으로 바꾼다.
 * 지원: 앱 JSON 패치 · 단순 CSV.
 * 불가: MA2 바이너리 .show / 암호화 쇼파일 (파서 없음).
 */
import type { PatchChannelDef, PatchFixture, PatchSet } from '../../patch/types';

export type PatchImportResult =
  | { ok: true; patchSet: PatchSet; warnings: string[] }
  | { ok: false; error: string; warnings: string[] };

const DEFAULT_RGB: PatchChannelDef[] = [
  { offset: 0, role: 'dimmer', label: 'Dim' },
  { offset: 1, role: 'R', label: 'R' },
  { offset: 2, role: 'G', label: 'G' },
  { offset: 3, role: 'B', label: 'B' },
];

function makeChannels(count: number): PatchChannelDef[] {
  if (count <= 0) return [...DEFAULT_RGB];
  if (count === 1) return [{ offset: 0, role: 'dimmer', label: 'Dim' }];
  const out: PatchChannelDef[] = [];
  for (let i = 0; i < count; i++) {
    if (i === 0) out.push({ offset: 0, role: 'dimmer', label: 'Dim' });
    else if (i === 1) out.push({ offset: 1, role: 'R', label: 'R' });
    else if (i === 2) out.push({ offset: 2, role: 'G', label: 'G' });
    else if (i === 3) out.push({ offset: 3, role: 'B', label: 'B' });
    else if (i === 4) out.push({ offset: 4, role: 'W', label: 'W' });
    else if (i === 5) out.push({ offset: 5, role: 'pan', label: 'Pan' });
    else if (i === 6) out.push({ offset: 6, role: 'tilt', label: 'Tilt' });
    else out.push({ offset: i, role: 'control', label: `Ch${i + 1}` });
  }
  return out;
}

function isPatchSetShape(v: unknown): v is PatchSet {
  if (!v || typeof v !== 'object') return false;
  const o = v as PatchSet;
  return (
    typeof o.id === 'string' &&
    typeof o.name === 'string' &&
    Array.isArray(o.fixtures)
  );
}

/** 앱이 쓰는 패치 JSON(단건 PatchSet 또는 배열) */
export function importPatchFromJson(text: string): PatchImportResult {
  const warnings: string[] = [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'JSON 파싱 실패', warnings };
  }
  if (Array.isArray(parsed)) {
    const first = parsed.find(isPatchSetShape);
    if (!first) {
      return { ok: false, error: 'PatchSet 배열이 비어 있거나 형식이 다름', warnings };
    }
    if (parsed.length > 1) warnings.push(`배열 ${parsed.length}개 중 첫 PatchSet만 사용`);
    return { ok: true, patchSet: normalizePatchSet(first), warnings };
  }
  if (isPatchSetShape(parsed)) {
    return { ok: true, patchSet: normalizePatchSet(parsed), warnings };
  }
  return { ok: false, error: 'PatchSet JSON이 아님', warnings };
}

function normalizePatchSet(set: PatchSet): PatchSet {
  return {
    id: set.id || `import-${Date.now()}`,
    name: set.name || 'Imported Patch',
    updatedAt: set.updatedAt || new Date().toISOString(),
    fixtures: (set.fixtures ?? []).map((fx, i) => ({
      id: fx.id || `fx-${i + 1}`,
      name: fx.name || `Fixture ${i + 1}`,
      universe: Number(fx.universe) || 1,
      address: Math.max(1, Math.min(512, Number(fx.address) || 1)),
      channels: fx.channels?.length ? fx.channels : makeChannels(4),
      position: fx.position ?? { x: 0.1 + (i % 8) * 0.1, y: 0.3 },
      beamAngleDeg: fx.beamAngleDeg,
      group: fx.group,
    })),
  };
}

/**
 * CSV 헤더 예:
 * name,universe,address,channels
 * Front Wash 1,1,1,4
 */
export function importPatchFromCsv(text: string): PatchImportResult {
  const warnings: string[] = [];
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
  if (lines.length < 2) {
    return { ok: false, error: 'CSV에 헤더와 데이터 행이 필요함', warnings };
  }
  const header = lines[0]!.toLowerCase().split(/[,;\t]/).map((h) => h.trim());
  const nameIdx = header.findIndex((h) => /name|fixture|픽스처|이름/.test(h));
  const uniIdx = header.findIndex((h) => /universe|univ|유니버스/.test(h));
  const addrIdx = header.findIndex((h) => /address|addr|채널|dmx/.test(h));
  const chIdx = header.findIndex((h) => /channels|chcount|채널수/.test(h));
  if (nameIdx < 0 || uniIdx < 0 || addrIdx < 0) {
    return {
      ok: false,
      error: 'CSV 헤더에 name, universe, address 열이 필요함',
      warnings,
    };
  }

  const fixtures: PatchFixture[] = [];
  for (let r = 1; r < lines.length; r++) {
    const cols = lines[r]!.split(/[,;\t]/).map((c) => c.trim());
    const name = cols[nameIdx] || `Fixture ${r}`;
    const universe = Number(cols[uniIdx]) || 1;
    const address = Number(cols[addrIdx]) || 1;
    const chCount = chIdx >= 0 ? Number(cols[chIdx]) || 4 : 4;
    if (!Number.isFinite(universe) || !Number.isFinite(address)) {
      warnings.push(`행 ${r + 1}: 숫자 파싱 실패 — 건너뜀`);
      continue;
    }
    fixtures.push({
      id: `csv-${r}`,
      name,
      universe,
      address: Math.max(1, Math.min(512, address)),
      channels: makeChannels(chCount),
      position: { x: 0.1 + ((r - 1) % 8) * 0.1, y: 0.25 + Math.floor((r - 1) / 8) * 0.15 },
    });
  }
  if (!fixtures.length) {
    return { ok: false, error: '유효한 픽스처 행이 없음', warnings };
  }
  return {
    ok: true,
    patchSet: {
      id: `ma2-csv-${Date.now()}`,
      name: 'MA2/CSV Import',
      updatedAt: new Date().toISOString(),
      fixtures,
    },
    warnings,
  };
}

/** 확장자·내용으로 JSON/CSV 자동 선택 */
export function importPatchAuto(text: string, fileName?: string): PatchImportResult {
  const lower = (fileName ?? '').toLowerCase();
  if (lower.endsWith('.show') || lower.endsWith('.showx')) {
    return {
      ok: false,
      error:
        'MA2 바이너리 쇼파일(.show/.showx)은 공개 포맷이 아니라 직접 열 수 없습니다. CSV 또는 JSON으로보내 주세요.',
      warnings: [],
    };
  }
  const trimmed = text.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return importPatchFromJson(trimmed);
  }
  return importPatchFromCsv(trimmed);
}
