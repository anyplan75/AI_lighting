/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
/**
 * MA2 Telnet 텍스트 응답에서 큐·픽스처 힌트를 최대한 뽑는다.
 * MA2 버전·언어·프롬프트에 따라 형식이 달라서, 실패해도 앱이 멈추지 않게 경고만 남긴다.
 */
import type { ImportedCueRow } from './importCues';

export interface TelnetFixtureHint {
  name: string;
  fixtureId?: number;
  universe?: number;
  address?: number;
}

export function parseMa2CueListText(text: string): {
  cues: ImportedCueRow[];
  warnings: string[];
} {
  const warnings: string[] = [];
  const cues: ImportedCueRow[] = [];
  const lines = text.split(/\r?\n/);
  // 예: "Cue 1.5 Intro" / "1.5 Intro" / "Goto Cue 1 2"
  const re =
    /(?:Cue\s+)?(\d+)(?:\.|\/|\s+)(\d+(?:\.\d+)?)\s+(.+)?/i;
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || /^login|password|ok|error|>/i.test(trimmed)) continue;
    const m = trimmed.match(re);
    if (!m) continue;
    const cueList = Number(m[1]);
    const cueRaw = m[2]!;
    const cueNum = Number(cueRaw);
    const name = (m[3] ?? `Cue ${cueRaw}`).trim().replace(/\s+/g, ' ');
    if (!Number.isFinite(cueList)) continue;
    cues.push({
      cueList,
      cue: Number.isFinite(cueNum) ? cueNum : cueRaw,
      name: name || `Cue ${cueRaw}`,
      command: `Goto Cue ${cueList} ${cueRaw}`,
    });
  }
  if (!cues.length) {
    warnings.push('Telnet 응답에서 큐 행을 찾지 못함 — CSV/JSON 임포트를 권장');
  }
  return { cues, warnings };
}

export function parseMa2FixtureListText(text: string): {
  fixtures: TelnetFixtureHint[];
  warnings: string[];
} {
  const warnings: string[] = [];
  const fixtures: TelnetFixtureHint[] = [];
  const lines = text.split(/\r?\n/);
  // 느슨한 패턴: "Fixture 12 Front" / "12 1.001 Front Wash"
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.length < 3) continue;
    const m = trimmed.match(
      /(?:Fixture\s+)?(\d+)\s+(?:(\d+)\.(\d+)\s+)?(.+)/i,
    );
    if (!m) continue;
    const fixtureId = Number(m[1]);
    const universe = m[2] ? Number(m[2]) : undefined;
    const address = m[3] ? Number(m[3]) : undefined;
    const name = (m[4] ?? `Fixture ${fixtureId}`).trim();
    if (!Number.isFinite(fixtureId)) continue;
    fixtures.push({ name, fixtureId, universe, address });
  }
  if (!fixtures.length) {
    warnings.push(
      'Telnet 응답에서 픽스처 행을 찾지 못함 — MA2에서 CSV보내기 또는 패치 JSON을 쓰세요',
    );
  }
  return { fixtures, warnings };
}

/** OSC 주소에서 MA2 상태 힌트 추출 */
export function mapMa2OscStatus(
  address: string,
  args: unknown[],
): { kind: string; summary: string } | null {
  const a = address.toLowerCase();
  if (a.includes('grandmaster') || a.endsWith('/gm') || a.includes('master')) {
    const v = typeof args[0] === 'number' ? args[0] : Number(args[0]);
    return {
      kind: 'grandMaster',
      summary: `GM ${Number.isFinite(v) ? Math.round(v * (v <= 1 ? 100 : 1)) : '?'}%`,
    };
  }
  if (a.includes('cue') || a.includes('/cmd')) {
    const label = args.map(String).join(' ');
    return { kind: 'cue', summary: label || address };
  }
  if (a.startsWith('/gma2') || a.startsWith('/ma/')) {
    return { kind: 'ma2', summary: `${address} ${args.map(String).join(' ')}`.trim() };
  }
  return null;
}
