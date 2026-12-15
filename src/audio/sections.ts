import { averageEnergyInRange } from './energy';
import type { SectionLabel, SongSection } from './types';

const LABEL_ORDER: SectionLabel[] = [
  'Intro',
  'Verse',
  'Chorus',
  'Verse',
  'Chorus',
  'Bridge',
  'Chorus',
  'Outro',
];

/**
 * 에너지 변화로 Intro~Outro 구간을 나눈다.
 * 짧은 곡은 최소 3구간, 긴 곡은 최대 8구간.
 */
export function detectSections(
  energies: number[],
  hopSec: number,
  durationSec: number,
): SongSection[] {
  if (durationSec <= 0 || energies.length === 0) {
    return [
      {
        id: 'sec-0',
        label: 'Other',
        startSec: 0,
        endSec: Math.max(0, durationSec),
        energy: 0,
      },
    ];
  }

  const targetCount = Math.min(
    8,
    Math.max(3, Math.round(durationSec / 25)),
  );

  // 에너지 미분 절댓값으로 경계 후보
  const novelty: { idx: number; score: number }[] = [];
  const smoothWin = 4;
  for (let i = smoothWin; i < energies.length - smoothWin; i++) {
    let before = 0;
    let after = 0;
    for (let k = 1; k <= smoothWin; k++) {
      before += energies[i - k]!;
      after += energies[i + k]!;
    }
    before /= smoothWin;
    after /= smoothWin;
    novelty.push({ idx: i, score: Math.abs(after - before) });
  }
  novelty.sort((a, b) => b.score - a.score);

  const minGapSec = Math.max(4, durationSec / (targetCount * 2));
  const minGap = Math.floor(minGapSec / hopSec);
  const boundaries = new Set<number>([0, energies.length]);

  for (const n of novelty) {
    if (boundaries.size >= targetCount + 1) break;
    let ok = true;
    for (const b of boundaries) {
      if (Math.abs(b - n.idx) < minGap) {
        ok = false;
        break;
      }
    }
    if (ok) boundaries.add(n.idx);
  }

  const sorted = [...boundaries].sort((a, b) => a - b);
  const sections: SongSection[] = [];

  for (let i = 0; i < sorted.length - 1; i++) {
    const startIdx = sorted[i]!;
    const endIdx = sorted[i + 1]!;
    const startSec = startIdx * hopSec;
    const endSec = Math.min(durationSec, endIdx * hopSec);
    if (endSec - startSec < 0.5) continue;

    const energy = averageEnergyInRange(
      energies,
      hopSec,
      startSec,
      endSec,
    );
    const label = pickLabel(i, sorted.length - 1, energy, sections.length);
    sections.push({
      id: `sec-${i}`,
      label,
      startSec,
      endSec,
      energy,
    });
  }

  if (sections.length === 0) {
    sections.push({
      id: 'sec-0',
      label: 'Intro',
      startSec: 0,
      endSec: durationSec,
      energy: averageEnergyInRange(energies, hopSec, 0, durationSec),
    });
  } else {
    // 마지막 구간을 Outro로 보정
    const last = sections[sections.length - 1]!;
    if (last.label !== 'Outro' && sections.length >= 3) {
      last.label = 'Outro';
    }
    sections[0]!.label = 'Intro';
  }

  return sections;
}

function pickLabel(
  index: number,
  total: number,
  energy: number,
  _count: number,
): SectionLabel {
  if (index === 0) return 'Intro';
  if (index === total - 1) return 'Outro';
  if (energy > 0.72) return index % 2 === 0 ? 'Drop' : 'Chorus';
  if (energy > 0.55) return 'Chorus';
  if (energy < 0.35) return 'Bridge';
  return LABEL_ORDER[Math.min(index, LABEL_ORDER.length - 1)] ?? 'Verse';
}

/** Setup에서 마커를 수동 수정할 때 쓰는 헬퍼 */
export function updateSectionMarker(
  sections: SongSection[],
  id: string,
  patch: Partial<Pick<SongSection, 'label' | 'startSec' | 'endSec'>>,
): SongSection[] {
  return sections.map((s) => {
    if (s.id !== id) return s;
    const next = { ...s, ...patch };
    if (next.endSec < next.startSec) {
      const t = next.startSec;
      next.startSec = next.endSec;
      next.endSec = t;
    }
    return next;
  });
}
