/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import { presetForCategory } from '../../src/inventory/channelPresets';
import type {
  FixtureCategory,
  InventoryDb,
  LlmSettings,
  MountZone,
  PlacementItem,
  PlacementRecommendation,
  PlacementRole,
  ShortageItem,
  StageForm,
} from '../../src/inventory/types';
import { callLlmForPlacement, coerceLlmRecommendation } from './llmClient';
import { recommendWithRules } from './ruleFallback';

const CATEGORIES = new Set([
  'Beam',
  'Spot',
  'Wash',
  'PAR',
  'Bar',
  'Strobe',
  'Blinder',
]);
const ZONES = new Set(['Front', 'Back', 'Floor', 'Effect']);
const ROLES = new Set([
  'wash',
  'key',
  'accent',
  'strobe',
  'blinder',
  'effect',
  'floor',
]);

function asCategory(v: unknown, fallback: FixtureCategory): FixtureCategory {
  return typeof v === 'string' && CATEGORIES.has(v)
    ? (v as FixtureCategory)
    : fallback;
}

function asZone(v: unknown, fallback: MountZone): MountZone {
  return typeof v === 'string' && ZONES.has(v) ? (v as MountZone) : fallback;
}

function asRole(v: unknown, fallback: PlacementRole): PlacementRole {
  return typeof v === 'string' && ROLES.has(v)
    ? (v as PlacementRole)
    : fallback;
}

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0.5;
  return Math.min(1, Math.max(0, n));
}

function normalizeFromLlm(
  raw: ReturnType<typeof coerceLlmRecommendation>,
  inventory: InventoryDb,
): PlacementRecommendation {
  const byId = new Map(inventory.items.map((i) => [i.id, i]));
  const used = new Map<string, number>();

  const placements: PlacementItem[] = [];
  let seq = 0;

  for (const row of raw.placements) {
    seq += 1;
    const invId =
      typeof row.inventoryItemId === 'string' ? row.inventoryItemId : null;
    const inv = invId ? byId.get(invId) : undefined;
    const category = asCategory(
      row.category,
      inv?.category ?? 'Wash',
    );
    let fromInventory = Boolean(row.fromInventory) && Boolean(inv);

    if (inv && fromInventory) {
      const usedN = used.get(inv.id) ?? 0;
      if (usedN >= inv.quantity) {
        fromInventory = false;
      } else {
        used.set(inv.id, usedN + 1);
      }
    } else if (!inv) {
      fromInventory = false;
    }

    const channelMap = inv
      ? inv.channelMap.map((c) => ({ ...c }))
      : presetForCategory(category);

    placements.push({
      id: `place-llm-${seq}`,
      inventoryItemId: fromInventory && inv ? inv.id : null,
      name:
        typeof row.name === 'string' && row.name.trim()
          ? row.name.trim()
          : fromInventory && inv
            ? `${inv.name} #${seq}`
            : `[권장] ${category}`,
      category,
      fromInventory,
      x: clamp01(Number(row.x)),
      y: clamp01(Number(row.y)),
      mountZone: asZone(row.mountZone, 'Front'),
      role: asRole(row.role, 'wash'),
      reason:
        typeof row.reason === 'string' ? row.reason : 'LLM 배치',
      universe: Math.max(0, Math.floor(Number(row.universe) || 1)),
      startChannel: Math.max(0, Math.floor(Number(row.startChannel) || 1)),
      channelMap,
      beamAngleDeg: 180,
    });
  }

  // 주소 재할당(보유분만) — LLM이 겹쳐도 안전하게
  let universe = 1;
  let next = 1;
  for (const p of placements) {
    if (!p.fromInventory) {
      p.universe = 0;
      p.startChannel = 0;
      continue;
    }
    const ch = Math.max(1, p.channelMap.length);
    if (next + ch - 1 > 512) {
      universe += 1;
      next = 1;
    }
    p.universe = universe;
    p.startChannel = next;
    next += ch;
  }

  const shortage: ShortageItem[] = raw.shortage
    .map((s) => ({
      category: asCategory(s.category, 'Wash'),
      name: typeof s.name === 'string' ? s.name : '권장 장비',
      quantity: Math.max(1, Math.floor(Number(s.quantity) || 1)),
      reason: typeof s.reason === 'string' ? s.reason : '',
    }))
    .filter((s) => s.quantity > 0);

  // LLM이 shortage를 비웠는데 fromInventory:false가 있으면 집계
  if (shortage.length === 0) {
    const miss = new Map<FixtureCategory, number>();
    for (const p of placements.filter((x) => !x.fromInventory)) {
      miss.set(p.category, (miss.get(p.category) ?? 0) + 1);
    }
    for (const [category, quantity] of miss) {
      shortage.push({
        category,
        name: `권장 ${category}`,
        quantity,
        reason: '보유 수량 부족',
      });
    }
  }

  return {
    source: raw.source,
    placements,
    shortage,
    notes: raw.notes,
    generatedAt: new Date().toISOString(),
  };
}

export interface RecommendOptions {
  inventory: InventoryDb;
  stage: StageForm;
  settings: LlmSettings;
  apiKey?: string | null;
  /** 테스트용: LLM 강제 스킵 */
  forceRules?: boolean;
  timeoutMs?: number;
}

/**
 * LLM/Ollama 시도 → 실패 시 규칙 폴백.
 */
export async function recommendPlacement(
  opts: RecommendOptions,
): Promise<PlacementRecommendation> {
  if (
    opts.forceRules ||
    opts.settings.provider === 'none'
  ) {
    return recommendWithRules(opts.inventory, opts.stage);
  }

  try {
    const raw = await callLlmForPlacement({
      settings: opts.settings,
      apiKey: opts.apiKey,
      inventory: opts.inventory,
      stage: opts.stage,
      timeoutMs: opts.timeoutMs,
    });
    const source =
      opts.settings.provider === 'ollama' ? 'ollama' : 'llm';
    const coerced = coerceLlmRecommendation(raw, source);
    if (!coerced.placements.length) {
      throw new Error('LLM 배치가 비어 있음');
    }
    return normalizeFromLlm(coerced, opts.inventory);
  } catch (err) {
    const fallback = recommendWithRules(opts.inventory, opts.stage);
    const reason = err instanceof Error ? err.message : String(err);
    return {
      ...fallback,
      notes: `${fallback.notes} (LLM 실패 → 규칙 폴백: ${reason})`,
    };
  }
}
