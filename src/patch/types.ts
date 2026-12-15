import type { ChannelKind, FixtureDef } from '../engine/types';

/** 패치 JSON에 쓰는 채널 역할 (RGBWA는 color + 라벨로 구분) */
export type PatchChannelRole =
  | 'dimmer'
  | 'virtualDimmer'
  | 'R'
  | 'G'
  | 'B'
  | 'W'
  | 'A'
  | 'pan'
  | 'tilt'
  | 'strobe'
  | 'control';

export interface PatchChannelDef {
  /** 픽스처 시작 주소 기준 0-based 오프셋 */
  offset: number;
  role: PatchChannelRole;
  label?: string;
}

/** 무대 프리뷰용 정규화 좌표 (0–1) */
export interface StagePosition {
  x: number;
  y: number;
}

export interface PatchFixture {
  id: string;
  name: string;
  /** Art-Net 논리 유니버스(1부터). 버퍼 인덱스는 universe-1 */
  universe: number;
  /** DMX 시작 주소 1–512 */
  address: number;
  channels: PatchChannelDef[];
  position: StagePosition;
  /** 프리뷰 빔 방향(도). 0=위 */
  beamAngleDeg?: number;
  group?: string;
}

export interface PatchSet {
  id: string;
  name: string;
  fixtures: PatchFixture[];
  updatedAt: string;
}

export interface ArtNetAddress {
  /** Art-Net Net 0–127 */
  net: number;
  /** Sub-Net 0–15 */
  subnet: number;
  /** Universe(포트 주소) 0–15 — 패킷 헤더용. 논리 universe와 별개로 매핑 가능 */
  universe: number;
}

export type ArtNetTransport = 'unicast' | 'broadcast';

export interface ArtNetProfile {
  id: string;
  name: string;
  transport: ArtNetTransport;
  /** 유니캐스트 대상 IP 목록 */
  unicastIps: string[];
  /** 브로드캐스트 주소 (기본 255.255.255.255) */
  broadcastAddress: string;
  /** 송출 FPS 30–44 */
  fps: number;
  artSync: boolean;
  address: ArtNetAddress;
  /** 이 프로파일이 쓰는 패치 세트 id */
  patchSetId: string;
  /** 논리 universe(1-based) → Art-Net port-address 오버라이드(선택) */
  universeMap?: Record<string, number>;
  enabled: boolean;
}

export type OutputMode = 'direct' | 'console' | 'parallel';

export type ConsoleTarget = 'none' | 'titan' | 'ma2';

export interface OutputRouting {
  mode: OutputMode;
  consoleTarget: ConsoleTarget;
  activeArtNetProfileId: string;
}

export function roleToChannelKind(role: PatchChannelRole): ChannelKind {
  switch (role) {
    case 'dimmer':
      return 'dimmer';
    case 'virtualDimmer':
      return 'virtualDimmer';
    case 'R':
    case 'G':
    case 'B':
    case 'W':
    case 'A':
      return 'color';
    case 'pan':
      return 'pan';
    case 'tilt':
      return 'tilt';
    case 'strobe':
      return 'strobe';
    case 'control':
      return 'control';
    default:
      return 'control';
  }
}

export function roleLabel(role: PatchChannelRole): string {
  return role;
}

/** 엔진 FixtureDef로 변환 (주소·채널만) */
export function patchFixtureToDef(fx: PatchFixture): FixtureDef {
  return {
    id: fx.id,
    name: fx.name,
    universe: fx.universe,
    address: fx.address,
    channels: fx.channels.map((ch) => ({
      offset: ch.offset,
      kind: roleToChannelKind(ch.role),
      label: ch.label ?? roleLabel(ch.role),
    })),
  };
}
