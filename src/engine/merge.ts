/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import {
  CHANNEL_MERGE,
  LAYER_PRIORITY,
  type ChannelKind,
  type ChannelValue,
  type LayerId,
} from './types';

export interface LayerContribution {
  layer: LayerId;
  values: ChannelValue[];
  /** false면 이 레이어는 병합에서 제외 */
  active: boolean;
}

function channelKey(v: ChannelValue): string {
  return `${v.fixtureId}:${v.channel}`;
}

/**
 * 레이어 우선순위와 HTP/LTP 규칙으로 최종 채널 값을 만든다.
 * Blackout이 활성이면 모든 Dimmer·virtualDimmer는 0, 나머지 채널도 0으로 고정한다.
 */
export function mergeLayers(layers: LayerContribution[]): ChannelValue[] {
  const ordered = [...layers]
    .filter((l) => l.active)
    .sort((a, b) => LAYER_PRIORITY[a.layer] - LAYER_PRIORITY[b.layer]);

  if (ordered.some((l) => l.layer === 'blackout')) {
    const seen = new Map<string, ChannelValue>();
    for (const layer of ordered) {
      for (const v of layer.values) {
        const key = channelKey(v);
        if (!seen.has(key)) {
          seen.set(key, { ...v, value: 0, changedAt: Date.now() });
        }
      }
    }
    return [...seen.values()];
  }

  // 상위(우선) 레이어가 해당 채널을 제공하면 하위는 덮어쓰지 않음.
  // 같은 레이어 안에서는 HTP/LTP로 병합.
  const winners = new Map<string, ChannelValue>();
  const claimedBy = new Map<string, LayerId>();

  for (const layer of ordered) {
    const byKey = new Map<string, ChannelValue>();
    for (const v of layer.values) {
      const key = channelKey(v);
      const prev = byKey.get(key);
      byKey.set(key, prev ? mergeSameLayer(prev, v) : { ...v });
    }

    for (const [key, value] of byKey) {
      if (claimedBy.has(key)) continue;
      winners.set(key, value);
      claimedBy.set(key, layer.layer);
    }
  }

  return [...winners.values()];
}

/** 같은 레이어 안에서 Dimmer=HTP, Color/Pan/Tilt/Strobe=LTP */
export function mergeSameLayer(a: ChannelValue, b: ChannelValue): ChannelValue {
  if (a.fixtureId !== b.fixtureId || a.channel !== b.channel) {
    throw new Error('같은 채널끼리만 병합할 수 있습니다.');
  }
  const mode = CHANNEL_MERGE[a.kind];
  if (mode === 'htp') {
    return a.value >= b.value ? a : b;
  }
  const aTime = a.changedAt ?? 0;
  const bTime = b.changedAt ?? 0;
  return bTime >= aTime ? b : a;
}

export function isMasterDimmerTarget(kind: ChannelKind): boolean {
  return kind === 'dimmer' || kind === 'virtualDimmer';
}
