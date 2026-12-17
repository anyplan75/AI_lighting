/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import type { FixtureLook } from './types';

export function hitFixture(
  looks: FixtureLook[],
  screenPts: { id: string; x: number; y: number; r: number }[],
  x: number,
  y: number,
): FixtureLook | null {
  let best: { look: FixtureLook; d: number } | null = null;
  for (const pt of screenPts) {
    const dx = pt.x - x;
    const dy = pt.y - y;
    const d = Math.hypot(dx, dy);
    if (d <= pt.r + 4) {
      const look = looks.find((f) => f.fixtureId === pt.id);
      if (look && (!best || d < best.d)) best = { look, d };
    }
  }
  return best?.look ?? null;
}

export function fixturesInRect(
  screenPts: { id: string; x: number; y: number }[],
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): string[] {
  const left = Math.min(x0, x1);
  const right = Math.max(x0, x1);
  const top = Math.min(y0, y1);
  const bottom = Math.max(y0, y1);
  return screenPts
    .filter((p) => p.x >= left && p.x <= right && p.y >= top && p.y <= bottom)
    .map((p) => p.id);
}
