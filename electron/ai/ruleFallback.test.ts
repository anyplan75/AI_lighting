import { describe, expect, it } from 'vitest';
import { DEFAULT_INVENTORY, DEFAULT_STAGE_FORM } from '../../src/inventory/defaults';
import { recommendWithRules } from './ruleFallback';
import { applyPlacementRecommendation } from '../../src/ai/applyPlacement';
import { buildSceneMapping } from '../../src/ai/sceneMapping';

describe('ruleFallback', () => {
  it('보유 수량 안에서 배치하고 부족은 shortage로 분리한다', () => {
    const tiny = {
      ...DEFAULT_INVENTORY,
      items: DEFAULT_INVENTORY.items.map((i) =>
        i.category === 'Wash' ? { ...i, quantity: 1 } : { ...i, quantity: 0 },
      ),
    };
    const stage = { ...DEFAULT_STAGE_FORM, eventStyle: 'worship' as const };
    const rec = recommendWithRules(tiny, stage);
    expect(rec.source).toBe('rules');
    const owned = rec.placements.filter((p) => p.fromInventory);
    expect(owned.length).toBe(1);
    expect(owned[0]!.category).toBe('Wash');
    expect(rec.shortage.some((s) => s.category === 'Spot')).toBe(true);
  });

  it('유니버스·시작채널이 겹치지 않는다', () => {
    const rec = recommendWithRules(DEFAULT_INVENTORY, DEFAULT_STAGE_FORM);
    const owned = rec.placements.filter((p) => p.fromInventory);
    const spans: Array<{ u: number; a: number; b: number }> = [];
    for (const p of owned) {
      const len = p.channelMap.length;
      const a = p.startChannel;
      const b = a + len - 1;
      for (const s of spans) {
        if (s.u === p.universe) {
          expect(b < s.a || a > s.b).toBe(true);
        }
      }
      spans.push({ u: p.universe, a, b });
    }
  });
});

describe('applyPlacement + sceneMapping', () => {
  it('적용 시 패치와 SAFE LOOK·오버라이드·모드3 타겟을 만든다', () => {
    const rec = recommendWithRules(DEFAULT_INVENTORY, {
      ...DEFAULT_STAGE_FORM,
      eventStyle: 'band',
    });
    const applied = applyPlacementRecommendation(rec);
    expect(applied.patchSet.fixtures.length).toBeGreaterThan(0);
    expect(applied.scene.safeLookValues.length).toBeGreaterThan(0);
    expect(applied.scene.overridePads.length).toBeGreaterThanOrEqual(6);
    expect(applied.scene.modeBaseValues.reactive.length).toBeGreaterThan(0);
    expect(applied.scene.reactiveTargetGroups.length).toBeGreaterThan(0);

    const scene = buildSceneMapping(
      applied.patchSet,
      rec.placements.filter((p) => p.fromInventory),
    );
    expect(scene.overridePads.find((p) => p.id === 'pad-warm')).toBeTruthy();
  });

  it('부족 권장은 패치에 넣지 않는다', () => {
    const empty = { ...DEFAULT_INVENTORY, items: [] };
    const rec = recommendWithRules(empty, DEFAULT_STAGE_FORM);
    const applied = applyPlacementRecommendation(rec);
    expect(applied.patchSet.fixtures.length).toBe(0);
    expect(rec.shortage.length).toBeGreaterThan(0);
  });
});
