/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
/**
 * 무대 좌표(0–1)를 Pan/Tilt 0–255로 바꾼다.
 * 조명 위치에서 목표점을 바라보는 각도를 쓴다.
 *
 * 무대 렌더러와 Art-Net은 Pan 128을 아래(객석), Pan이 커지면 왼쪽,
 * Pan이 작아지면 오른쪽으로 본다. 오른쪽 목표는 작은 Pan, 왼쪽 목표는
 * 큰 Pan을 만들어 손가락과 빛줄기가 같은 쪽으로 가게 한다.
 */

function clampByte(n: number): number {
  return Math.min(255, Math.max(0, Math.round(n)));
}

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.min(1, Math.max(0, n));
}

/** 조명에서 목표점까지의 방향으로 Pan/Tilt를 만든다. */
export function aimToPanTilt(
  fixtureX: number,
  fixtureY: number,
  aimX: number,
  aimY: number,
): { pan: number; tilt: number } {
  const dx = clamp01(aimX) - clamp01(fixtureX);
  const dy = clamp01(aimY) - clamp01(fixtureY);
  // dx 부호를 뒤집어, 오른쪽 목표가 무대 렌더러의 오른쪽 Pan이 되게 한다.
  const angle = Math.atan2(-dx, dy);
  const pan = ((angle / Math.PI) * 0.5 + 0.5) * 255;
  const dist = Math.min(1, Math.hypot(dx, dy));
  const tilt = (0.22 + dist * 0.62) * 255;
  return { pan: clampByte(pan), tilt: clampByte(tilt) };
}

/** 0–1 비율로 두 값을 섞는다. */
export function lerpByte(from: number, to: number, t: number): number {
  const tt = Math.min(1, Math.max(0, t));
  return clampByte(from + (to - from) * tt);
}

export function clamp01Coord(n: number): number {
  return clamp01(n);
}

export function clampMix(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.min(1, Math.max(0, n));
}
