/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */

/**
 * 동시에 켜진 대수가 많을수록 발광을 낮춘다.
 * 30~60대가 한꺼번에 켜져도 화면이 하얗게 타지 않게 한다.
 */
export function glowScale(litCount: number): number {
  if (litCount <= 1) return 1;
  if (litCount <= 8) return 0.92;
  return Math.max(0.32, Math.min(1, Math.sqrt(10 / litCount)));
}

/** 스트로브 0이면 항상 켜짐. 값이 있으면 대략 1~20Hz로 점멸 */
export function strobeHz(strobe01: number): number {
  if (strobe01 <= 0.04) return 0;
  return 1 + strobe01 * 19;
}

export function strobeGate(strobe01: number, timeSec: number): number {
  const hz = strobeHz(strobe01);
  if (hz <= 0) return 1;
  const phase = (timeSec * hz) % 1;
  return phase < 0.45 ? 1 : 0.08;
}

export function litCount(dimmers: number[]): number {
  return dimmers.filter((d) => d > 0.04).length;
}
