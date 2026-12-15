import type { CueEvent, CueTimeline, ActiveCuePair } from './types';
import type { ChannelValue } from '../engine/types';

/** 재생 헤드 기준 현재/다음 큐 (그룹 무관, 시각 순) */
export function resolveActiveCues(
  timeline: CueTimeline | null,
  playheadSec: number,
): ActiveCuePair {
  if (!timeline || timeline.cues.length === 0) {
    return { current: null, next: null };
  }
  const cues = timeline.cues;
  let current: CueEvent | null = null;
  let next: CueEvent | null = null;

  for (let i = 0; i < cues.length; i++) {
    const c = cues[i]!;
    if (c.timeSec <= playheadSec) {
      current = c;
    } else {
      next = c;
      break;
    }
  }
  return { current, next };
}

/** 같은 시각대에 있는 모든 그룹 큐를 합쳐 모드 레이어 값 생성 */
export function gatherCueValuesAt(
  timeline: CueTimeline | null,
  playheadSec: number,
): ChannelValue[] {
  if (!timeline) return [];
  const { current } = resolveActiveCues(timeline, playheadSec);
  if (!current) return [];

  // 현재 큐와 같은 시각(±ε) 또는 같은 구간의 최신 그룹 큐들을 병합
  const sectionId = current.sectionId;
  const byGroup = new Map<string, CueEvent>();
  for (const c of timeline.cues) {
    if (c.timeSec > playheadSec) break;
    if (c.sectionId !== sectionId && c.timeSec < current.timeSec - 0.05) {
      continue;
    }
    if (c.timeSec <= playheadSec) {
      byGroup.set(c.groupId, c);
    }
  }

  // 섹션이 바뀌었으면 현재 시각까지 각 그룹의 최신 큐
  if (byGroup.size === 0) {
    for (const c of timeline.cues) {
      if (c.timeSec > playheadSec) break;
      byGroup.set(c.groupId, c);
    }
  }

  const merged = new Map<string, ChannelValue>();
  for (const cue of byGroup.values()) {
    for (const v of cue.values) {
      merged.set(`${v.fixtureId}:${v.channel}`, { ...v });
    }
  }
  return [...merged.values()];
}

export function nextCueAfter(
  timeline: CueTimeline | null,
  playheadSec: number,
): CueEvent | null {
  return resolveActiveCues(timeline, playheadSec).next;
}

export function jumpToCue(cue: CueEvent): number {
  return cue.timeSec;
}
