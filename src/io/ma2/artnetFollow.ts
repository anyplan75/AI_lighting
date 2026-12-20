/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
/**
 * Art-Net으로 받은 유니버스 데이터를 패치된 픽스처 채널 값으로 바꾼다.
 * 엔진 external 레이어에 넣어 Mode보다 위·Override보다 아래로 합친다.
 */
import type { ChannelValue } from '../../engine/types';
import type { ArtNetProfile, PatchFixture, PatchSet } from '../../patch/types';
import { roleToChannelKind } from '../../patch/types';

export interface ArtNetUniverseFrame {
  /** Art-Net 포트 universe nibble 0–15 (또는 논리 키) */
  universe: number;
  net?: number;
  subnet?: number;
  data: number[] | Uint8Array;
  at?: number;
}

/**
 * 프로파일 universeMap(논리→포트)의 역방향.
 * 수신 패킷의 포트 universe를 패치 논리 universe(1-based)로 맞춘다.
 */
export function portToLogicalUniverse(
  portUniverse: number,
  profile: Pick<ArtNetProfile, 'universeMap' | 'address'> | null | undefined,
): number {
  const map = profile?.universeMap;
  if (map) {
    for (const [logical, port] of Object.entries(map)) {
      if ((port & 0x0f) === (portUniverse & 0x0f)) {
        const n = Number(logical);
        if (Number.isFinite(n) && n >= 1) return n;
      }
    }
  }
  // 관례: 포트 0 → 논리 1
  return (portUniverse & 0x0f) + 1;
}

function channelAbsolute(
  fx: PatchFixture,
  offset: number,
): number {
  // DMX 주소는 1-based, 버퍼는 0-based
  return fx.address - 1 + offset;
}

/**
 * 수신 프레임들을 패치 기준으로 ChannelValue 목록으로 만든다.
 * 같은 채널이 여러 프레임에 있으면 나중(at) 값이 LTP로 남도록 changedAt을 넣는다.
 */
export function mapArtNetFramesToChannels(
  patch: PatchSet,
  frames: ArtNetUniverseFrame[],
  profile?: Pick<ArtNetProfile, 'universeMap' | 'address'> | null,
): ChannelValue[] {
  if (!frames.length || !patch.fixtures.length) return [];
  const byKey = new Map<string, ChannelValue>();

  for (const frame of frames) {
    const logical = portToLogicalUniverse(frame.universe, profile);
    const data =
      frame.data instanceof Uint8Array
        ? frame.data
        : Uint8Array.from(frame.data);
    const changedAt = frame.at ?? Date.now();

    for (const fx of patch.fixtures) {
      if (fx.universe !== logical) continue;
      for (const ch of fx.channels) {
        const abs = channelAbsolute(fx, ch.offset);
        if (abs < 0 || abs >= data.length) continue;
        const value = data[abs] ?? 0;
        const key = `${fx.id}:${ch.offset}`;
        byKey.set(key, {
          fixtureId: fx.id,
          channel: ch.offset,
          kind: roleToChannelKind(ch.role),
          value,
          changedAt,
        });
      }
    }
  }

  return [...byKey.values()];
}
