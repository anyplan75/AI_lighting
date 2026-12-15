import type { ChannelValue, FixtureDef, OverridePad } from './types';

/** 1단계 검증용 더미 픽스처 (채널 주소는 Setup에서만 쓰고 Live에는 노출하지 않음) */
export const DUMMY_FIXTURES: FixtureDef[] = [
  {
    id: 'fx-wash-1',
    name: 'Wash Front L',
    universe: 1,
    address: 1,
    channels: [
      { offset: 0, kind: 'dimmer', label: 'Dim' },
      { offset: 1, kind: 'color', label: 'R' },
      { offset: 2, kind: 'color', label: 'G' },
      { offset: 3, kind: 'color', label: 'B' },
      { offset: 4, kind: 'strobe', label: 'Strobe' },
    ],
  },
  {
    id: 'fx-wash-2',
    name: 'Wash Front R',
    universe: 1,
    address: 10,
    channels: [
      { offset: 0, kind: 'dimmer', label: 'Dim' },
      { offset: 1, kind: 'color', label: 'R' },
      { offset: 2, kind: 'color', label: 'G' },
      { offset: 3, kind: 'color', label: 'B' },
      { offset: 4, kind: 'strobe', label: 'Strobe' },
    ],
  },
  {
    id: 'fx-spot-1',
    name: 'Spot Center',
    universe: 1,
    address: 20,
    channels: [
      { offset: 0, kind: 'dimmer', label: 'Dim' },
      { offset: 1, kind: 'pan', label: 'Pan' },
      { offset: 2, kind: 'tilt', label: 'Tilt' },
      { offset: 3, kind: 'color', label: 'ColorWheel' },
      { offset: 4, kind: 'control', label: 'Reset' },
    ],
  },
  {
    id: 'fx-rgb-bar',
    name: 'RGB Bar (가상 디머)',
    universe: 2,
    address: 1,
    channels: [
      { offset: 0, kind: 'virtualDimmer', label: 'VDim' },
      { offset: 1, kind: 'color', label: 'R' },
      { offset: 2, kind: 'color', label: 'G' },
      { offset: 3, kind: 'color', label: 'B' },
    ],
  },
];

function cv(
  fixtureId: string,
  channel: number,
  kind: ChannelValue['kind'],
  value: number,
  changedAt = 1,
): ChannelValue {
  return { fixtureId, channel, kind, value, changedAt };
}

/** Safe Look — 무대 기본 밝기 */
export const SAFE_LOOK_VALUES: ChannelValue[] = [
  cv('fx-wash-1', 0, 'dimmer', 180),
  cv('fx-wash-1', 1, 'color', 255),
  cv('fx-wash-1', 2, 'color', 220),
  cv('fx-wash-1', 3, 'color', 180),
  cv('fx-wash-2', 0, 'dimmer', 180),
  cv('fx-wash-2', 1, 'color', 255),
  cv('fx-wash-2', 2, 'color', 220),
  cv('fx-wash-2', 3, 'color', 180),
  cv('fx-spot-1', 0, 'dimmer', 120),
  cv('fx-spot-1', 1, 'pan', 128),
  cv('fx-spot-1', 2, 'tilt', 100),
  cv('fx-rgb-bar', 0, 'virtualDimmer', 160),
  cv('fx-rgb-bar', 1, 'color', 200),
  cv('fx-rgb-bar', 2, 'color', 180),
  cv('fx-rgb-bar', 3, 'color', 120),
];

/** 활성 모드 기본 출력 (타임라인 MR 더미) */
export const MODE_VALUES: Record<string, ChannelValue[]> = {
  timeline: [
    cv('fx-wash-1', 0, 'dimmer', 200, 10),
    cv('fx-wash-1', 1, 'color', 40, 10),
    cv('fx-wash-1', 2, 'color', 80, 10),
    cv('fx-wash-1', 3, 'color', 255, 10),
    cv('fx-wash-2', 0, 'dimmer', 200, 10),
    cv('fx-wash-2', 1, 'color', 40, 10),
    cv('fx-wash-2', 2, 'color', 80, 10),
    cv('fx-wash-2', 3, 'color', 255, 10),
    cv('fx-spot-1', 0, 'dimmer', 255, 10),
    cv('fx-spot-1', 1, 'pan', 90, 10),
    cv('fx-spot-1', 2, 'tilt', 140, 10),
    cv('fx-rgb-bar', 0, 'virtualDimmer', 200, 10),
    cv('fx-rgb-bar', 1, 'color', 30, 10),
    cv('fx-rgb-bar', 2, 'color', 60, 10),
    cv('fx-rgb-bar', 3, 'color', 255, 10),
  ],
  section: [
    cv('fx-wash-1', 0, 'dimmer', 140, 20),
    cv('fx-wash-1', 1, 'color', 255, 20),
    cv('fx-wash-1', 2, 'color', 100, 20),
    cv('fx-wash-1', 3, 'color', 40, 20),
    cv('fx-wash-2', 0, 'dimmer', 140, 20),
    cv('fx-wash-2', 1, 'color', 255, 20),
    cv('fx-wash-2', 2, 'color', 100, 20),
    cv('fx-wash-2', 3, 'color', 40, 20),
    cv('fx-spot-1', 0, 'dimmer', 180, 20),
    cv('fx-spot-1', 1, 'pan', 160, 20),
    cv('fx-spot-1', 2, 'tilt', 80, 20),
    cv('fx-rgb-bar', 0, 'virtualDimmer', 120, 20),
    cv('fx-rgb-bar', 1, 'color', 255, 20),
    cv('fx-rgb-bar', 2, 'color', 80, 20),
    cv('fx-rgb-bar', 3, 'color', 20, 20),
  ],
  reactive: [
    cv('fx-wash-1', 0, 'dimmer', 255, 30),
    cv('fx-wash-1', 1, 'color', 0, 30),
    cv('fx-wash-1', 2, 'color', 255, 30),
    cv('fx-wash-1', 3, 'color', 80, 30),
    cv('fx-wash-1', 4, 'strobe', 40, 30),
    cv('fx-wash-2', 0, 'dimmer', 255, 30),
    cv('fx-wash-2', 1, 'color', 0, 30),
    cv('fx-wash-2', 2, 'color', 255, 30),
    cv('fx-wash-2', 3, 'color', 80, 30),
    cv('fx-wash-2', 4, 'strobe', 40, 30),
    cv('fx-spot-1', 0, 'dimmer', 220, 30),
    cv('fx-spot-1', 1, 'pan', 200, 30),
    cv('fx-spot-1', 2, 'tilt', 60, 30),
    cv('fx-rgb-bar', 0, 'virtualDimmer', 255, 30),
    cv('fx-rgb-bar', 1, 'color', 0, 30),
    cv('fx-rgb-bar', 2, 'color', 255, 30),
    cv('fx-rgb-bar', 3, 'color', 100, 30),
  ],
};

export const OVERRIDE_PADS: OverridePad[] = [
  {
    id: 'pad-warm',
    label: 'WARM',
    values: [
      cv('fx-wash-1', 0, 'dimmer', 255, 100),
      cv('fx-wash-1', 1, 'color', 255, 100),
      cv('fx-wash-1', 2, 'color', 140, 100),
      cv('fx-wash-1', 3, 'color', 40, 100),
      cv('fx-wash-2', 0, 'dimmer', 255, 100),
      cv('fx-wash-2', 1, 'color', 255, 100),
      cv('fx-wash-2', 2, 'color', 140, 100),
      cv('fx-wash-2', 3, 'color', 40, 100),
    ],
  },
  {
    id: 'pad-cold',
    label: 'COLD',
    values: [
      cv('fx-wash-1', 0, 'dimmer', 255, 110),
      cv('fx-wash-1', 1, 'color', 80, 110),
      cv('fx-wash-1', 2, 'color', 140, 110),
      cv('fx-wash-1', 3, 'color', 255, 110),
      cv('fx-wash-2', 0, 'dimmer', 255, 110),
      cv('fx-wash-2', 1, 'color', 80, 110),
      cv('fx-wash-2', 2, 'color', 140, 110),
      cv('fx-wash-2', 3, 'color', 255, 110),
    ],
  },
  {
    id: 'pad-spot',
    label: 'SPOT',
    values: [
      cv('fx-spot-1', 0, 'dimmer', 255, 120),
      cv('fx-spot-1', 1, 'pan', 128, 120),
      cv('fx-spot-1', 2, 'tilt', 90, 120),
      cv('fx-wash-1', 0, 'dimmer', 40, 120),
      cv('fx-wash-2', 0, 'dimmer', 40, 120),
    ],
  },
  {
    id: 'pad-strobe',
    label: 'STROBE',
    values: [
      cv('fx-wash-1', 0, 'dimmer', 255, 130),
      cv('fx-wash-1', 4, 'strobe', 200, 130),
      cv('fx-wash-2', 0, 'dimmer', 255, 130),
      cv('fx-wash-2', 4, 'strobe', 200, 130),
    ],
  },
  {
    id: 'pad-bar',
    label: 'BAR',
    values: [
      cv('fx-rgb-bar', 0, 'virtualDimmer', 255, 140),
      cv('fx-rgb-bar', 1, 'color', 255, 140),
      cv('fx-rgb-bar', 2, 'color', 0, 140),
      cv('fx-rgb-bar', 3, 'color', 180, 140),
    ],
  },
  {
    id: 'pad-all',
    label: 'FULL',
    values: [
      cv('fx-wash-1', 0, 'dimmer', 255, 150),
      cv('fx-wash-2', 0, 'dimmer', 255, 150),
      cv('fx-spot-1', 0, 'dimmer', 255, 150),
      cv('fx-rgb-bar', 0, 'virtualDimmer', 255, 150),
    ],
  },
  {
    id: 'pad-soft',
    label: 'SOFT',
    values: [
      cv('fx-wash-1', 0, 'dimmer', 100, 160),
      cv('fx-wash-2', 0, 'dimmer', 100, 160),
      cv('fx-spot-1', 0, 'dimmer', 60, 160),
      cv('fx-rgb-bar', 0, 'virtualDimmer', 80, 160),
    ],
  },
  {
    id: 'pad-hold-pose',
    label: 'POSE',
    values: [
      cv('fx-spot-1', 0, 'dimmer', 200, 170),
      cv('fx-spot-1', 1, 'pan', 60, 170),
      cv('fx-spot-1', 2, 'tilt', 160, 170),
      cv('fx-spot-1', 4, 'control', 0, 170),
    ],
  },
];

/** Blackout용 — 엔진이 값을 0으로 덮기 위한 채널 목록 */
export function allFixtureChannels(): ChannelValue[] {
  const out: ChannelValue[] = [];
  for (const fx of DUMMY_FIXTURES) {
    for (const ch of fx.channels) {
      out.push({
        fixtureId: fx.id,
        channel: ch.offset,
        kind: ch.kind,
        value: 0,
        changedAt: 0,
      });
    }
  }
  return out;
}
