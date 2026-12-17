/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import { describe, expect, it } from 'vitest';
import { clampRayLength } from './drawStage';

describe('clampRayLength', () => {
  const stage = { x: 40, y: 40, w: 400, h: 200 };

  it('아래를 향한 레이저는 무대 아래 경계 앞에서 멈춘다', () => {
    const len = clampRayLength(240, 220, Math.PI / 2, 180, stage);
    const tipY = 220 + len;
    expect(tipY).toBeLessThanOrEqual(stage.y + stage.h - 4);
    expect(len).toBeGreaterThan(0);
  });

  it('무대 안에 있는 짧은 빛줄기는 길이를 그대로 둔다', () => {
    expect(clampRayLength(200, 120, 0, 30, stage)).toBe(30);
  });
});
