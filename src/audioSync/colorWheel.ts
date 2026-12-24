/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 *
 * RGB를 직접 덮지 않고, 기존 색상환 각도만 범위 안에서 옮긴다.
 * 범위: 차가운 파랑(약 220°) ↔ 따뜻한 주황(약 30°). 보간은 시안·초록을 지나지 않는 짧은 호.
 */

export const COOL_BLUE_HUE = 220;
export const WARM_ORANGE_HUE = 30;

export interface Hsv {
  h: number;
  s: number;
  v: number;
}

export function rgbToHsv(r: number, g: number, b: number): Hsv {
  const rn = clamp255(r) / 255;
  const gn = clamp255(g) / 255;
  const bn = clamp255(b) / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

export function hsvToRgb(h: number, s: number, v: number): { r: number; g: number; b: number } {
  const hh = ((h % 360) + 360) % 360;
  const c = v * s;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = v - c;
  let rp = 0;
  let gp = 0;
  let bp = 0;
  if (hh < 60) [rp, gp, bp] = [c, x, 0];
  else if (hh < 120) [rp, gp, bp] = [x, c, 0];
  else if (hh < 180) [rp, gp, bp] = [0, c, x];
  else if (hh < 240) [rp, gp, bp] = [0, x, c];
  else if (hh < 300) [rp, gp, bp] = [x, 0, c];
  else [rp, gp, bp] = [c, 0, x];
  return {
    r: Math.round((rp + m) * 255),
    g: Math.round((gp + m) * 255),
    b: Math.round((bp + m) * 255),
  };
}

/** 파랑(220)에서 주황(30)까지, 보라·빨강을 지나는 호 위의 각도 */
export function hueOnCoolWarmArc(normalized: number): number {
  const t = Math.min(1, Math.max(0, normalized));
  // 220 → 360/0 → 30, 총 170°
  const span = 360 - COOL_BLUE_HUE + WARM_ORANGE_HUE;
  return (COOL_BLUE_HUE + span * t) % 360;
}

function hueToArcT(hue: number): number {
  const h = ((hue % 360) + 360) % 360;
  const span = 360 - COOL_BLUE_HUE + WARM_ORANGE_HUE;
  let delta: number;
  if (h >= COOL_BLUE_HUE) delta = h - COOL_BLUE_HUE;
  else if (h <= WARM_ORANGE_HUE) delta = 360 - COOL_BLUE_HUE + h;
  else {
    // 호 밖이면 가까운 끝으로
    const distBlue = Math.min(Math.abs(h - COOL_BLUE_HUE), 360 - Math.abs(h - COOL_BLUE_HUE));
    const distOrange = Math.min(Math.abs(h - WARM_ORANGE_HUE), 360 - Math.abs(h - WARM_ORANGE_HUE));
    return distBlue <= distOrange ? 0 : 1;
  }
  return Math.min(1, Math.max(0, delta / span));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * 현재 RGB의 색상환 각도를 목표(normalized) 쪽으로 amount(0~1)만큼 옮긴다.
 * 채도·명도는 기존 값을 유지한다. 무채색이면 목표 쪽으로 채도를 조금 올린다.
 */
export function shiftHueOnCoolWarmArc(
  r: number,
  g: number,
  b: number,
  normalized: number,
  amount: number,
): { r: number; g: number; b: number } {
  const hsv = rgbToHsv(r, g, b);
  const targetT = Math.min(1, Math.max(0, normalized));
  const currentT = hsv.s < 0.04 ? targetT : hueToArcT(hsv.h);
  const nextT = lerp(currentT, targetT, Math.min(1, Math.max(0, amount)));
  const nextH = hueOnCoolWarmArc(nextT);
  const nextS = hsv.s < 0.04 ? Math.max(hsv.s, 0.35 * amount) : hsv.s;
  return hsvToRgb(nextH, nextS, hsv.v === 0 ? 1 : hsv.v);
}

function clamp255(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.min(255, Math.max(0, n));
}
