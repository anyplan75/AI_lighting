/** DMX 채널 종류. 마스터 디머는 Dimmer·virtualDimmer에만 적용한다. */
export type ChannelKind =
  | 'dimmer'
  | 'virtualDimmer'
  | 'color'
  | 'pan'
  | 'tilt'
  | 'strobe'
  | 'control';

export type MergeMode = 'htp' | 'ltp';

export type LiveMode = 'timeline' | 'section' | 'reactive';

export type LayerId =
  | 'blackout'
  | 'safeLook'
  | 'hold'
  | 'override'
  /** Art-Net/MA2 라이브 따라가기 — Override보다 아래, Mode보다 위 */
  | 'external'
  | 'mode';

/** 레이어 우선순위: 숫자가 작을수록 먼저 적용(최종 승자). */
export const LAYER_PRIORITY: Record<LayerId, number> = {
  blackout: 0,
  safeLook: 1,
  hold: 2,
  override: 3,
  external: 4,
  mode: 5,
};

export const CHANNEL_MERGE: Record<ChannelKind, MergeMode> = {
  dimmer: 'htp',
  virtualDimmer: 'htp',
  color: 'ltp',
  pan: 'ltp',
  tilt: 'ltp',
  strobe: 'ltp',
  control: 'ltp',
};

export interface ChannelValue {
  fixtureId: string;
  channel: number;
  kind: ChannelKind;
  value: number; // 0–255
  /** LTP 타임스탬프(ms). HTP에는 무시. */
  changedAt?: number;
}

export interface FixtureDef {
  id: string;
  name: string;
  universe: number;
  address: number;
  channels: Array<{ offset: number; kind: ChannelKind; label: string }>;
}

export interface OverridePad {
  id: string;
  label: string;
  /** 패드가 보내는 채널 값 스냅샷 */
  values: ChannelValue[];
}

export interface EngineSnapshot {
  blackout: boolean;
  safeLook: boolean;
  hold: boolean;
  activeMode: LiveMode;
  activeOverrideId: string | null;
  masterDimmer: number; // 0–1
  bpm: number;
  syncSource: string;
  outputProfile: string;
}
