import type { SectionLabel } from '../audio/types';
import type { ChannelValue } from '../engine/types';

/** 조명 그룹 — 픽스처를 역할별로 묶음 */
export type LightGroupId = 'wash' | 'spot' | 'bar' | 'all';

export interface LightGroup {
  id: LightGroupId;
  label: string;
  fixtureIds: string[];
}

export interface CueEvent {
  id: string;
  timeSec: number;
  sectionId: string;
  sectionLabel: SectionLabel | string;
  groupId: LightGroupId;
  /** 0–1 상대 강도 (구간 에너지 기반) */
  intensity: number;
  label: string;
  /** 이 큐가 만드는 채널 스냅샷 */
  values: ChannelValue[];
}

export interface CueTimeline {
  version: 1;
  sourceKey: string;
  fileName: string;
  groups: LightGroup[];
  cues: CueEvent[];
  generatedAt: string;
}

export interface ActiveCuePair {
  current: CueEvent | null;
  next: CueEvent | null;
}
