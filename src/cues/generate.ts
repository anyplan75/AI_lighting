import type { AudioAnalysisResult, SongSection } from '../audio/types';
import type { ChannelValue, FixtureDef } from '../engine/types';
import type {
  CueEvent,
  CueTimeline,
  LightGroup,
  LightGroupId,
} from './types';

export const DEFAULT_GROUPS: LightGroup[] = [
  {
    id: 'wash',
    label: 'Wash',
    fixtureIds: ['fx-wash-1', 'fx-wash-2'],
  },
  {
    id: 'spot',
    label: 'Spot',
    fixtureIds: ['fx-spot-1'],
  },
  {
    id: 'bar',
    label: 'Bar',
    fixtureIds: ['fx-rgb-bar'],
  },
];

/** 구간 라벨·에너지 → 색/디머 룩 */
function lookForSection(
  section: SongSection,
  groupId: LightGroupId,
  fixtures: FixtureDef[],
  group: LightGroup,
  changedAt: number,
): ChannelValue[] {
  const energy = section.energy;
  const dim = Math.round(40 + energy * 215);
  const palette = paletteForLabel(section.label);
  const values: ChannelValue[] = [];

  for (const fxId of group.fixtureIds) {
    const fx = fixtures.find((f) => f.id === fxId);
    if (!fx) continue;
    for (const ch of fx.channels) {
      let value = 0;
      if (ch.kind === 'dimmer' || ch.kind === 'virtualDimmer') {
        // wash는 에너지에 민감, spot은 코러스에서 강조
        const mul =
          groupId === 'spot'
            ? section.label === 'Chorus' || section.label === 'Drop'
              ? 1
              : 0.55
            : groupId === 'bar'
              ? 0.85 + energy * 0.15
              : 1;
        value = Math.round(dim * mul);
      } else if (ch.kind === 'color') {
        if (ch.label === 'R') value = palette.r;
        else if (ch.label === 'G') value = palette.g;
        else if (ch.label === 'B') value = palette.b;
        else value = Math.round(80 + energy * 120);
      } else if (ch.kind === 'pan') {
        value = groupId === 'spot' ? 90 + Math.round(energy * 80) : 128;
      } else if (ch.kind === 'tilt') {
        value = groupId === 'spot' ? 70 + Math.round(energy * 90) : 128;
      } else if (ch.kind === 'strobe') {
        value =
          section.label === 'Drop' || section.label === 'Chorus'
            ? Math.round(energy * 60)
            : 0;
      } else {
        value = 0;
      }
      values.push({
        fixtureId: fxId,
        channel: ch.offset,
        kind: ch.kind,
        value: Math.min(255, Math.max(0, value)),
        changedAt,
      });
    }
  }
  return values;
}

function paletteForLabel(label: string): { r: number; g: number; b: number } {
  switch (label) {
    case 'Intro':
      return { r: 180, g: 200, b: 255 };
    case 'Verse':
      return { r: 255, g: 180, b: 120 };
    case 'Chorus':
      return { r: 80, g: 140, b: 255 };
    case 'Bridge':
      return { r: 200, g: 120, b: 255 };
    case 'Build':
      return { r: 255, g: 220, b: 80 };
    case 'Drop':
      return { r: 0, g: 255, b: 180 };
    case 'Outro':
      return { r: 255, g: 200, b: 180 };
    default:
      return { r: 200, g: 200, b: 220 };
  }
}

/**
 * 구간·에너지 기반 조명 그룹별 큐 타임라인 자동 생성.
 * 각 구간 시작에 그룹별 큐를 넣고, 고에너지 구간은 중간에 강조 큐를 추가한다.
 */
export function generateCueTimeline(
  analysis: AudioAnalysisResult,
  fixtures: FixtureDef[],
  groups: LightGroup[] = DEFAULT_GROUPS,
  now = new Date(),
): CueTimeline {
  const cues: CueEvent[] = [];
  let seq = 0;
  let changedAt = 1000;

  for (const section of analysis.sections) {
    for (const group of groups) {
      seq += 1;
      changedAt += 1;
      cues.push({
        id: `cue-${seq}`,
        timeSec: section.startSec,
        sectionId: section.id,
        sectionLabel: section.label,
        groupId: group.id,
        intensity: section.energy,
        label: `${section.label} · ${group.label}`,
        values: lookForSection(
          section,
          group.id,
          fixtures,
          group,
          changedAt,
        ),
      });
    }

    // 에너지 높은 구간에 중간 강조 큐 (wash+bar)
    if (section.energy >= 0.65 && section.endSec - section.startSec > 8) {
      const mid = (section.startSec + section.endSec) / 2;
      const boost: SongSection = {
        ...section,
        energy: Math.min(1, section.energy + 0.12),
        label:
          section.label === 'Chorus' || section.label === 'Drop'
            ? section.label
            : 'Build',
      };
      for (const group of groups.filter(
        (g) => g.id === 'wash' || g.id === 'bar',
      )) {
        seq += 1;
        changedAt += 1;
        cues.push({
          id: `cue-${seq}`,
          timeSec: mid,
          sectionId: section.id,
          sectionLabel: boost.label,
          groupId: group.id,
          intensity: boost.energy,
          label: `${boost.label} accent · ${group.label}`,
          values: lookForSection(
            boost,
            group.id,
            fixtures,
            group,
            changedAt,
          ),
        });
      }
    }
  }

  cues.sort((a, b) => a.timeSec - b.timeSec || a.id.localeCompare(b.id));

  return {
    version: 1,
    sourceKey: analysis.sourceKey,
    fileName: analysis.fileName,
    groups,
    cues,
    generatedAt: now.toISOString(),
  };
}

/** 큐 하나 수정 (Setup용) */
export function patchCue(
  timeline: CueTimeline,
  cueId: string,
  patch: Partial<Pick<CueEvent, 'timeSec' | 'label' | 'intensity' | 'values'>>,
): CueTimeline {
  return {
    ...timeline,
    cues: timeline.cues
      .map((c) => (c.id === cueId ? { ...c, ...patch } : c))
      .sort((a, b) => a.timeSec - b.timeSec),
  };
}
