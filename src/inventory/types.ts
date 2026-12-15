import type { PatchChannelDef } from '../patch/types';

/** 장비 카테고리 */
export type FixtureCategory =
  | 'Beam'
  | 'Spot'
  | 'Wash'
  | 'PAR'
  | 'Bar'
  | 'Strobe'
  | 'Blinder';

/** 설치·용도 구역 */
export type MountZone = 'Front' | 'Back' | 'Floor' | 'Effect';

export type VenueType = 'indoor' | 'outdoor';

/** 찬양·예배 / 밴드 / 댄스 / 일반 */
export type EventStyle = 'worship' | 'band' | 'dance' | 'general';

/** 배치 역할 — SAFE LOOK·오버라이드·모드3 매핑에 사용 */
export type PlacementRole =
  | 'wash'
  | 'key'
  | 'accent'
  | 'strobe'
  | 'blinder'
  | 'effect'
  | 'floor';

export interface InventoryItem {
  id: string;
  name: string;
  category: FixtureCategory;
  quantity: number;
  /** DMX 채널 수 (channelMap 길이와 일치시키는 것이 이상적) */
  channelCount: number;
  channelMap: PatchChannelDef[];
  preferredZones: MountZone[];
}

export interface InventoryDb {
  version: 1;
  items: InventoryItem[];
  updatedAt: string;
}

export interface StageForm {
  widthM: number;
  depthM: number;
  trussHeightM: number;
  hasFront: boolean;
  hasBack: boolean;
  hasSide: boolean;
  hasFloor: boolean;
  venue: VenueType;
  eventStyle: EventStyle;
}

export interface ShortageItem {
  category: FixtureCategory;
  name: string;
  quantity: number;
  reason: string;
}

export interface PlacementItem {
  id: string;
  /** 인벤토리에서 왔으면 id, 부족 권장이면 null */
  inventoryItemId: string | null;
  name: string;
  category: FixtureCategory;
  fromInventory: boolean;
  /** 정규화 좌표 0–1 (무대 가로/세로) */
  x: number;
  y: number;
  mountZone: MountZone;
  role: PlacementRole;
  reason: string;
  universe: number;
  /** DMX 시작 주소 1–512 */
  startChannel: number;
  channelMap: PatchChannelDef[];
  beamAngleDeg?: number;
}

export interface PlacementRecommendation {
  source: 'llm' | 'ollama' | 'rules';
  placements: PlacementItem[];
  shortage: ShortageItem[];
  notes: string;
  generatedAt: string;
}

export type LlmProvider = 'openai-compatible' | 'ollama' | 'none';

/** 엔드포인트·모델만 저장. API 키는 secrets/ 또는 환경변수 */
export interface LlmSettings {
  provider: LlmProvider;
  endpoint: string;
  model: string;
  /** true면 요청 시 secrets에서 키를 읽음 */
  hasApiKey: boolean;
}
