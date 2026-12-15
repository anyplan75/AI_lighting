import { presetForCategory } from './channelPresets';
import type { InventoryDb, InventoryItem, LlmSettings, StageForm } from './types';

function item(
  partial: Omit<InventoryItem, 'channelMap' | 'channelCount'> & {
    channelCount?: number;
  },
): InventoryItem {
  const channelMap = presetForCategory(partial.category);
  return {
    ...partial,
    channelCount: partial.channelCount ?? channelMap.length,
    channelMap,
  };
}

/** 기본 보유 장비 샘플 */
export const DEFAULT_INVENTORY: InventoryDb = {
  version: 1,
  updatedAt: '2026-12-15T00:00:00+09:00',
  items: [
    item({
      id: 'inv-wash',
      name: 'LED Wash 19x15',
      category: 'Wash',
      quantity: 4,
      preferredZones: ['Front', 'Back'],
    }),
    item({
      id: 'inv-spot',
      name: 'Moving Spot 300',
      category: 'Spot',
      quantity: 2,
      preferredZones: ['Front', 'Effect'],
    }),
    item({
      id: 'inv-beam',
      name: 'Beam 230',
      category: 'Beam',
      quantity: 2,
      preferredZones: ['Effect', 'Back'],
    }),
    item({
      id: 'inv-par',
      name: 'LED PAR',
      category: 'PAR',
      quantity: 6,
      preferredZones: ['Front', 'Floor'],
    }),
    item({
      id: 'inv-bar',
      name: 'RGB Bar',
      category: 'Bar',
      quantity: 2,
      preferredZones: ['Floor', 'Back'],
    }),
    item({
      id: 'inv-strobe',
      name: 'LED Strobe',
      category: 'Strobe',
      quantity: 2,
      preferredZones: ['Back', 'Effect'],
    }),
    item({
      id: 'inv-blinder',
      name: 'Audience Blinder',
      category: 'Blinder',
      quantity: 2,
      preferredZones: ['Front', 'Effect'],
    }),
  ],
};

export const DEFAULT_STAGE_FORM: StageForm = {
  widthM: 12,
  depthM: 8,
  trussHeightM: 6,
  hasFront: true,
  hasBack: true,
  hasSide: true,
  hasFloor: true,
  venue: 'indoor',
  eventStyle: 'worship',
};

export const DEFAULT_LLM_SETTINGS: LlmSettings = {
  provider: 'none',
  endpoint: 'http://127.0.0.1:11434',
  model: 'llama3.2',
  hasApiKey: false,
};

export const FIXTURE_CATEGORIES = [
  'Beam',
  'Spot',
  'Wash',
  'PAR',
  'Bar',
  'Strobe',
  'Blinder',
] as const;

export const MOUNT_ZONES = ['Front', 'Back', 'Floor', 'Effect'] as const;
