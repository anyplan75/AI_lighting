/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import type { PatchChannelDef, PatchFixture } from '../patch/types';
import type { PixelCell } from './types';

function clampByte(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(255, Math.round(n)));
}

function mixWhiteAmber(r: number, g: number, b: number, w: number, a: number) {
  return {
    r: clampByte(r + w + a),
    g: clampByte(g + w + a * 0.55),
    b: clampByte(b + w),
  };
}

/**
 * 채널 값에서 바 픽셀 색을 읽는다.
 * RGB 묶음이 여러 개면 칸마다 따로, 하나면 막대 전체를 같은 색으로 채운다.
 */
export function extractPixels(
  fx: PatchFixture,
  values: Map<number, number>,
  pixelCount: number,
  dimmer: number,
): PixelCell[] {
  const cells: PixelCell[] = [];
  const ch = fx.channels;
  let i = 0;
  while (i < ch.length) {
    if (ch[i]!.role === 'R' && ch[i + 1]?.role === 'G' && ch[i + 2]?.role === 'B') {
      const r = values.get(ch[i]!.offset) ?? 0;
      const g = values.get(ch[i + 1]!.offset) ?? 0;
      const b = values.get(ch[i + 2]!.offset) ?? 0;
      let w = 0;
      let a = 0;
      let next = i + 3;
      if (ch[next]?.role === 'W') {
        w = values.get(ch[next]!.offset) ?? 0;
        next += 1;
      }
      if (ch[next]?.role === 'A') {
        a = values.get(ch[next]!.offset) ?? 0;
        next += 1;
      }
      const mixed = mixWhiteAmber(r, g, b, w, a);
      cells.push({ ...mixed, brightness: dimmer });
      i = next;
      continue;
    }
    i += 1;
  }

  if (cells.length === 0) {
    cells.push({ r: 255, g: 220, b: 180, brightness: dimmer });
  }

  if (cells.length === 1 && pixelCount > 1) {
    return Array.from({ length: pixelCount }, () => ({ ...cells[0]! }));
  }

  if (cells.length > pixelCount) {
    return cells.slice(0, pixelCount);
  }

  while (cells.length < pixelCount) {
    cells.push({ ...cells[cells.length - 1]! });
  }
  return cells;
}

export function mixRgbwa(r: number, g: number, b: number, w: number, a: number) {
  return mixWhiteAmber(r, g, b, w, a);
}

export function roleMap(channels: PatchChannelDef[], values: Map<number, number>) {
  const get = (role: PatchChannelDef['role'], fallback = 0) => {
    const found = channels.find((c) => c.role === role);
    if (!found) return fallback;
    return values.get(found.offset) ?? fallback;
  };
  return get;
}
