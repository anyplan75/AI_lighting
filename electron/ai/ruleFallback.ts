/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import { presetForCategory } from '../../src/inventory/channelPresets';
import type {
  EventStyle,
  FixtureCategory,
  InventoryDb,
  InventoryItem,
  MountZone,
  PlacementItem,
  PlacementRecommendation,
  PlacementRole,
  ShortageItem,
  StageForm,
} from '../../src/inventory/types';

interface DesiredSlot {
  category: FixtureCategory;
  role: PlacementRole;
  mountZone: MountZone;
  x: number;
  y: number;
  beamAngleDeg: number;
  reason: string;
  /** 부족해도 권장에 넣을지 */
  recommendIfMissing: boolean;
}

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}

/** 행사·무대 구역에 따른 이상적 슬롯 목록 */
export function buildDesiredSlots(stage: StageForm): DesiredSlot[] {
  const slots: DesiredSlot[] = [];
  const style = stage.eventStyle;

  if (stage.hasFront) {
    slots.push(
      {
        category: 'Wash',
        role: 'wash',
        mountZone: 'Front',
        x: 0.22,
        y: 0.26,
        beamAngleDeg: 200,
        reason: '프론트 워시 L — 무대 기본 면광',
        recommendIfMissing: true,
      },
      {
        category: 'Wash',
        role: 'wash',
        mountZone: 'Front',
        x: 0.78,
        y: 0.26,
        beamAngleDeg: 160,
        reason: '프론트 워시 R — 무대 기본 면광',
        recommendIfMissing: true,
      },
    );
    if (style === 'worship' || style === 'general') {
      slots.push({
        category: 'Spot',
        role: 'key',
        mountZone: 'Front',
        x: 0.5,
        y: 0.16,
        beamAngleDeg: 180,
        reason: '센터 키라이트(스팟) — 설교/인도자',
        recommendIfMissing: true,
      });
    } else {
      slots.push({
        category: 'Spot',
        role: 'key',
        mountZone: 'Front',
        x: 0.5,
        y: 0.16,
        beamAngleDeg: 180,
        reason: '센터 스팟 — 보컬/메인 포커스',
        recommendIfMissing: true,
      });
    }
    if (style === 'band' || style === 'dance') {
      slots.push(
        {
          category: 'PAR',
          role: 'accent',
          mountZone: 'Front',
          x: 0.35,
          y: 0.3,
          beamAngleDeg: 190,
          reason: '프론트 PAR 액센트 L',
          recommendIfMissing: false,
        },
        {
          category: 'PAR',
          role: 'accent',
          mountZone: 'Front',
          x: 0.65,
          y: 0.3,
          beamAngleDeg: 170,
          reason: '프론트 PAR 액센트 R',
          recommendIfMissing: false,
        },
      );
    }
  }

  if (stage.hasBack) {
    slots.push(
      {
        category: 'Wash',
        role: 'wash',
        mountZone: 'Back',
        x: 0.28,
        y: 0.12,
        beamAngleDeg: 0,
        reason: '백라이트 워시 L — 실루엣',
        recommendIfMissing: style !== 'worship',
      },
      {
        category: 'Wash',
        role: 'wash',
        mountZone: 'Back',
        x: 0.72,
        y: 0.12,
        beamAngleDeg: 0,
        reason: '백라이트 워시 R — 실루엣',
        recommendIfMissing: style !== 'worship',
      },
    );
    if (style === 'band' || style === 'dance' || stage.venue === 'outdoor') {
      slots.push({
        category: 'Beam',
        role: 'effect',
        mountZone: 'Effect',
        x: 0.5,
        y: 0.1,
        beamAngleDeg: 20,
        reason: '센터 빔 — 이펙트/에어',
        recommendIfMissing: true,
      });
    }
  }

  if (stage.hasSide) {
    slots.push(
      {
        category: 'PAR',
        role: 'accent',
        mountZone: 'Front',
        x: 0.08,
        y: 0.4,
        beamAngleDeg: 110,
        reason: '사이드 필 L',
        recommendIfMissing: false,
      },
      {
        category: 'PAR',
        role: 'accent',
        mountZone: 'Front',
        x: 0.92,
        y: 0.4,
        beamAngleDeg: 250,
        reason: '사이드 필 R',
        recommendIfMissing: false,
      },
    );
  }

  if (stage.hasFloor) {
    slots.push({
      category: 'Bar',
      role: 'floor',
      mountZone: 'Floor',
      x: 0.5,
      y: 0.78,
      beamAngleDeg: 90,
      reason: '플로어 바 — 하단 라인',
      recommendIfMissing: true,
    });
    if (style === 'dance' || style === 'band') {
      slots.push(
        {
          category: 'PAR',
          role: 'floor',
          mountZone: 'Floor',
          x: 0.2,
          y: 0.72,
          beamAngleDeg: 70,
          reason: '플로어 PAR L',
          recommendIfMissing: false,
        },
        {
          category: 'PAR',
          role: 'floor',
          mountZone: 'Floor',
          x: 0.8,
          y: 0.72,
          beamAngleDeg: 110,
          reason: '플로어 PAR R',
          recommendIfMissing: false,
        },
      );
    }
  }

  if (style === 'dance' || style === 'band') {
    slots.push(
      {
        category: 'Strobe',
        role: 'strobe',
        mountZone: 'Effect',
        x: 0.4,
        y: 0.2,
        beamAngleDeg: 180,
        reason: '스트로브 — 드롭/하이라이트',
        recommendIfMissing: true,
      },
      {
        category: 'Blinder',
        role: 'blinder',
        mountZone: 'Front',
        x: 0.5,
        y: 0.88,
        beamAngleDeg: 270,
        reason: '오디언스 블라인더',
        recommendIfMissing: style === 'dance',
      },
    );
  }

  // 트러스 높이에 따라 y를 살짝 조정 (높을수록 프론트 줄이 무대 앞쪽으로)
  const heightBias = clamp01((stage.trussHeightM - 4) / 8) * 0.04;
  return slots.map((s) => ({
    ...s,
    x: clamp01(s.x),
    y: clamp01(s.mountZone === 'Front' ? s.y + heightBias : s.y),
  }));
}

function takeFromPool(
  pool: Map<string, { item: InventoryItem; left: number }>,
  category: FixtureCategory,
  preferredZones: MountZone[],
): InventoryItem | null {
  const candidates = [...pool.values()]
    .filter((p) => p.left > 0 && p.item.category === category)
    .sort((a, b) => {
      const aPref = a.item.preferredZones.some((z) => preferredZones.includes(z))
        ? 0
        : 1;
      const bPref = b.item.preferredZones.some((z) => preferredZones.includes(z))
        ? 0
        : 1;
      return aPref - bPref;
    });
  const hit = candidates[0];
  if (!hit) return null;
  hit.left -= 1;
  return hit.item;
}

function assignAddresses(
  placements: PlacementItem[],
): PlacementItem[] {
  let universe = 1;
  let next = 1;
  return placements.map((p) => {
    const ch = Math.max(1, p.channelMap.length);
    if (next + ch - 1 > 512) {
      universe += 1;
      next = 1;
    }
    const startChannel = next;
    next += ch;
    return { ...p, universe, startChannel };
  });
}

/**
 * 오프라인 규칙 폴백: 보유 수량 우선 배치, 부족은 shortage로 분리.
 */
export function recommendWithRules(
  inventory: InventoryDb,
  stage: StageForm,
): PlacementRecommendation {
  const slots = buildDesiredSlots(stage);
  const pool = new Map(
    inventory.items.map((item) => [
      item.id,
      { item, left: Math.max(0, item.quantity) },
    ]),
  );

  const placements: PlacementItem[] = [];
  const shortage: ShortageItem[] = [];
  const shortageCount = new Map<string, ShortageItem>();

  let seq = 0;
  for (const slot of slots) {
    const inv = takeFromPool(pool, slot.category, [slot.mountZone]);
    if (inv) {
      seq += 1;
      placements.push({
        id: `place-${seq}`,
        inventoryItemId: inv.id,
        name: `${inv.name} #${seq}`,
        category: inv.category,
        fromInventory: true,
        x: slot.x,
        y: slot.y,
        mountZone: slot.mountZone,
        role: slot.role,
        reason: slot.reason,
        universe: 1,
        startChannel: 1,
        channelMap: inv.channelMap.map((c) => ({ ...c })),
        beamAngleDeg: slot.beamAngleDeg,
      });
    } else if (slot.recommendIfMissing) {
      const key = slot.category;
      const existing = shortageCount.get(key);
      if (existing) {
        existing.quantity += 1;
      } else {
        const item: ShortageItem = {
          category: slot.category,
          name: `권장 ${slot.category}`,
          quantity: 1,
          reason: slot.reason,
        };
        shortageCount.set(key, item);
        shortage.push(item);
      }
      // 부족 권장도 배치 미리보기에 점선으로 넣을 수 있게 별도 항목
      seq += 1;
      placements.push({
        id: `place-rec-${seq}`,
        inventoryItemId: null,
        name: `[권장] ${slot.category}`,
        category: slot.category,
        fromInventory: false,
        x: slot.x,
        y: slot.y,
        mountZone: slot.mountZone,
        role: slot.role,
        reason: `부족 권장: ${slot.reason}`,
        universe: 1,
        startChannel: 1,
        channelMap: presetForCategory(slot.category),
        beamAngleDeg: slot.beamAngleDeg,
      });
    }
  }

  const assigned = assignAddresses(
    placements.filter((p) => p.fromInventory),
  );
  // 부족 권장은 패치에 넣지 않되 좌표는 유지(프리뷰용). 주소는 0으로.
  const recommendations = placements
    .filter((p) => !p.fromInventory)
    .map((p) => ({ ...p, universe: 0, startChannel: 0 }));

  const styleNote =
    stage.eventStyle === 'worship'
      ? '찬양·예배: 프론트 워시·키 스팟 중심'
      : stage.eventStyle === 'band'
        ? '밴드: 백라이트·빔·스트로브 보강'
        : stage.eventStyle === 'dance'
          ? '댄스: 플로어·이펙트·블라인더 보강'
          : '일반: 균형 배치';

  return {
    source: 'rules',
    placements: [...assigned, ...recommendations],
    shortage,
    notes: `규칙 폴백 · ${stage.widthM}×${stage.depthM}m · 트러스 ${stage.trussHeightM}m · ${stage.venue === 'indoor' ? '실내' : '야외'} · ${styleNote}`,
    generatedAt: new Date().toISOString(),
  };
}

/** 행사 스타일 라벨(한국어) */
export function eventStyleLabel(style: EventStyle): string {
  switch (style) {
    case 'worship':
      return '찬양·예배';
    case 'band':
      return '밴드';
    case 'dance':
      return '댄스';
    default:
      return '일반';
  }
}
