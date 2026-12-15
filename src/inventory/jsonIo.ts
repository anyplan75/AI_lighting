import { DEFAULT_INVENTORY, DEFAULT_STAGE_FORM, DEFAULT_LLM_SETTINGS } from './defaults';
import { presetForCategory } from './channelPresets';
import type {
  FixtureCategory,
  InventoryDb,
  InventoryItem,
  LlmSettings,
  MountZone,
  StageForm,
} from './types';

const CATEGORIES = new Set<string>([
  'Beam',
  'Spot',
  'Wash',
  'PAR',
  'Bar',
  'Strobe',
  'Blinder',
]);

const ZONES = new Set<string>(['Front', 'Back', 'Floor', 'Effect']);

function isCategory(v: unknown): v is FixtureCategory {
  return typeof v === 'string' && CATEGORIES.has(v);
}

function isZone(v: unknown): v is MountZone {
  return typeof v === 'string' && ZONES.has(v);
}

function parseItem(raw: unknown, index: number): InventoryItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.name !== 'string' || !o.name.trim()) return null;
  if (!isCategory(o.category)) return null;
  const quantity = Number(o.quantity);
  if (!Number.isFinite(quantity) || quantity < 0) return null;

  const preferredZones = Array.isArray(o.preferredZones)
    ? (o.preferredZones.filter(isZone) as MountZone[])
    : (['Front'] as MountZone[]);

  const channelMap = Array.isArray(o.channelMap)
    ? (o.channelMap as InventoryItem['channelMap']).filter(
        (c) =>
          c &&
          typeof c === 'object' &&
          typeof (c as { offset?: unknown }).offset === 'number' &&
          typeof (c as { role?: unknown }).role === 'string',
      )
    : presetForCategory(o.category);

  const channelCount =
    Number(o.channelCount) > 0 ? Number(o.channelCount) : channelMap.length;

  return {
    id:
      typeof o.id === 'string' && o.id
        ? o.id
        : `inv-${index}-${Date.now().toString(36)}`,
    name: o.name.trim(),
    category: o.category,
    quantity: Math.floor(quantity),
    channelCount,
    channelMap: channelMap.length ? channelMap : presetForCategory(o.category),
    preferredZones: preferredZones.length ? preferredZones : ['Front'],
  };
}

export function parseInventoryJson(text: string): InventoryDb {
  try {
    const data = JSON.parse(text) as unknown;
    if (!data || typeof data !== 'object') {
      return structuredClone(DEFAULT_INVENTORY);
    }
    const o = data as Record<string, unknown>;
    const items = Array.isArray(o.items)
      ? o.items
          .map((it, i) => parseItem(it, i))
          .filter((x): x is InventoryItem => x !== null)
      : [];
    return {
      version: 1,
      items: items.length ? items : structuredClone(DEFAULT_INVENTORY.items),
      updatedAt:
        typeof o.updatedAt === 'string'
          ? o.updatedAt
          : new Date().toISOString(),
    };
  } catch {
    return structuredClone(DEFAULT_INVENTORY);
  }
}

export function serializeInventory(db: InventoryDb): string {
  return JSON.stringify(db, null, 2);
}

export function parseStageFormJson(text: string): StageForm {
  try {
    const o = JSON.parse(text) as Partial<StageForm>;
    return {
      widthM: Number(o.widthM) > 0 ? Number(o.widthM) : DEFAULT_STAGE_FORM.widthM,
      depthM: Number(o.depthM) > 0 ? Number(o.depthM) : DEFAULT_STAGE_FORM.depthM,
      trussHeightM:
        Number(o.trussHeightM) > 0
          ? Number(o.trussHeightM)
          : DEFAULT_STAGE_FORM.trussHeightM,
      hasFront: o.hasFront !== false,
      hasBack: o.hasBack !== false,
      hasSide: o.hasSide !== false,
      hasFloor: o.hasFloor !== false,
      venue: o.venue === 'outdoor' ? 'outdoor' : 'indoor',
      eventStyle:
        o.eventStyle === 'band' ||
        o.eventStyle === 'dance' ||
        o.eventStyle === 'general' ||
        o.eventStyle === 'worship'
          ? o.eventStyle
          : 'worship',
    };
  } catch {
    return { ...DEFAULT_STAGE_FORM };
  }
}

export function serializeStageForm(form: StageForm): string {
  return JSON.stringify(form, null, 2);
}

export function parseLlmSettingsJson(text: string): LlmSettings {
  try {
    const o = JSON.parse(text) as Partial<LlmSettings>;
    const provider =
      o.provider === 'openai-compatible' ||
      o.provider === 'ollama' ||
      o.provider === 'none'
        ? o.provider
        : 'none';
    return {
      provider,
      endpoint:
        typeof o.endpoint === 'string' && o.endpoint.trim()
          ? o.endpoint.trim()
          : DEFAULT_LLM_SETTINGS.endpoint,
      model:
        typeof o.model === 'string' && o.model.trim()
          ? o.model.trim()
          : DEFAULT_LLM_SETTINGS.model,
      hasApiKey: Boolean(o.hasApiKey),
    };
  } catch {
    return { ...DEFAULT_LLM_SETTINGS };
  }
}

export function serializeLlmSettings(settings: LlmSettings): string {
  // API 키 값은 절대 포함하지 않음
  return JSON.stringify(
    {
      provider: settings.provider,
      endpoint: settings.endpoint,
      model: settings.model,
      hasApiKey: settings.hasApiKey,
    },
    null,
    2,
  );
}

export function upsertInventoryItem(
  db: InventoryDb,
  item: InventoryItem,
): InventoryDb {
  const items = [...db.items];
  const idx = items.findIndex((x) => x.id === item.id);
  if (idx >= 0) items[idx] = item;
  else items.push(item);
  return {
    version: 1,
    items,
    updatedAt: new Date().toISOString(),
  };
}

export function removeInventoryItem(db: InventoryDb, id: string): InventoryDb {
  return {
    version: 1,
    items: db.items.filter((x) => x.id !== id),
    updatedAt: new Date().toISOString(),
  };
}

export function newInventoryId(): string {
  return `inv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
