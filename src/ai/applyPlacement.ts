import type { PatchFixture, PatchSet } from '../patch/types';
import type { PlacementItem, PlacementRecommendation } from '../inventory/types';
import { buildSceneMapping, type SceneMappingResult } from './sceneMapping';

/** 보유 장비 배치만 패치로 변환 (부족 권장은 제외) */
export function placementsToPatchSet(
  rec: PlacementRecommendation,
  patchId = 'patch-ai',
  patchName = 'AI Placement',
): PatchSet {
  const owned = rec.placements.filter((p) => p.fromInventory);
  const fixtures: PatchFixture[] = owned.map((p) => placementToFixture(p));
  return {
    id: patchId,
    name: patchName,
    fixtures,
    updatedAt: new Date().toISOString(),
  };
}

export function placementToFixture(p: PlacementItem): PatchFixture {
  return {
    id: p.id,
    name: p.name,
    universe: Math.max(1, p.universe),
    address: Math.max(1, Math.min(512, p.startChannel)),
    channels: p.channelMap.map((c) => ({ ...c })),
    position: { x: p.x, y: p.y },
    beamAngleDeg: p.beamAngleDeg ?? 180,
    group: `${p.category}/${p.role}`,
  };
}

export interface ApplyPlacementResult {
  patchSet: PatchSet;
  scene: SceneMappingResult;
  ownedCount: number;
  shortageCount: number;
}

/** 추천 → 패치 + 씬 매핑 일괄 생성 */
export function applyPlacementRecommendation(
  rec: PlacementRecommendation,
): ApplyPlacementResult {
  const patchSet = placementsToPatchSet(rec);
  const scene = buildSceneMapping(
    patchSet,
    rec.placements.filter((p) => p.fromInventory),
  );
  return {
    patchSet,
    scene,
    ownedCount: rec.placements.filter((p) => p.fromInventory).length,
    shortageCount: rec.shortage.reduce((n, s) => n + s.quantity, 0),
  };
}
