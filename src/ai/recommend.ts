/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
/**
 * 렌더러용 AI 배치 추천 — Electron main IPC만 호출.
 * 프롬프트·규칙 폴백·API 키는 main(`electron/ai`)에만 존재한다.
 */
import type {
  InventoryDb,
  LlmSettings,
  PlacementRecommendation,
  StageForm,
} from '../inventory/types';

export interface RecommendOptions {
  inventory: InventoryDb;
  stage: StageForm;
  settings: LlmSettings;
  /** @deprecated 키는 main에서만 읽음. 무시됨 */
  apiKey?: string | null;
  forceRules?: boolean;
  timeoutMs?: number;
}

export async function recommendPlacement(
  opts: RecommendOptions,
): Promise<PlacementRecommendation> {
  const api = window.aiLighting;
  if (!api?.recommendPlacement) {
    throw new Error(
      'AI 배치는 Electron main API가 필요합니다 (브라우저 단독 실행 불가)',
    );
  }
  const { provider, endpoint, model } = opts.settings;
  return api.recommendPlacement({
    inventory: opts.inventory,
    stage: opts.stage,
    settings: { provider, endpoint, model },
    forceRules: opts.forceRules,
    timeoutMs: opts.timeoutMs,
  });
}
