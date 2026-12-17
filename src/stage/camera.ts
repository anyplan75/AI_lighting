/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import type { StageCamera, StageWorldRect } from './types';

export const ZOOM_MIN = 0.5;
export const ZOOM_MAX = 4;

export function clampZoom(z: number): number {
  if (!Number.isFinite(z)) return 1;
  return Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z));
}

/** 무대 가로/세로(m)와 캔버스에 맞춰 0–1 무대를 넣을 화면 사각형 */
export function stageScreenRect(
  canvasW: number,
  canvasH: number,
  widthM: number,
  depthM: number,
  pad = 28,
): StageWorldRect {
  const aspect = Math.max(0.4, widthM) / Math.max(0.4, depthM);
  const availW = Math.max(40, canvasW - pad * 2);
  const availH = Math.max(40, canvasH - pad * 2);
  let w = availW;
  let h = w / aspect;
  if (h > availH) {
    h = availH;
    w = h * aspect;
  }
  return {
    x: (canvasW - w) / 2,
    y: (canvasH - h) / 2,
    w,
    h,
  };
}

export function worldToScreen(
  nx: number,
  ny: number,
  stage: StageWorldRect,
  cam: StageCamera,
  canvasW: number,
  canvasH: number,
): { x: number; y: number } {
  const cx = canvasW / 2;
  const cy = canvasH / 2;
  const sx = stage.x + nx * stage.w;
  const sy = stage.y + ny * stage.h;
  return {
    x: cx + (sx - cx) * cam.zoom + cam.panX,
    y: cy + (sy - cy) * cam.zoom + cam.panY,
  };
}

export function screenToWorld(
  x: number,
  y: number,
  stage: StageWorldRect,
  cam: StageCamera,
  canvasW: number,
  canvasH: number,
): { x: number; y: number } {
  const cx = canvasW / 2;
  const cy = canvasH / 2;
  const sx = cx + (x - cam.panX - cx) / cam.zoom;
  const sy = cy + (y - cam.panY - cy) / cam.zoom;
  return {
    x: stage.w === 0 ? 0 : (sx - stage.x) / stage.w,
    y: stage.h === 0 ? 0 : (sy - stage.y) / stage.h,
  };
}

/**
 * 장비 위치와 무대 크기를 보고 아이콘이 겹치지 않게 맞춘다.
 * 반환 zoom=1 이 이 맞춤 상태다.
 */
export function fitCamera(
  points: { x: number; y: number }[],
  stage: StageWorldRect,
  canvasW: number,
  canvasH: number,
): StageCamera {
  if (points.length === 0) {
    return { zoom: 1, panX: 0, panY: 0 };
  }
  let minX = 1;
  let minY = 1;
  let maxX = 0;
  let maxY = 0;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  const spanX = Math.max(0.18, maxX - minX);
  const spanY = Math.max(0.18, maxY - minY);
  const margin = points.length > 24 ? 0.08 : 0.14;
  const needX = (spanX + margin * 2) * stage.w;
  const needY = (spanY + margin * 2) * stage.h;
  const zoom = clampZoom(
    Math.min((canvasW * 0.92) / needX, (canvasH * 0.92) / needY, 1.35),
  );
  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;
  const fitted = worldToScreen(midX, midY, stage, { zoom, panX: 0, panY: 0 }, canvasW, canvasH);
  return {
    zoom,
    panX: canvasW / 2 - fitted.x,
    panY: canvasH / 2 - fitted.y,
  };
}

/** 커서 아래 점이 그대로 있도록 줌 */
export function zoomAt(
  cam: StageCamera,
  nextZoom: number,
  cursorX: number,
  cursorY: number,
  canvasW: number,
  canvasH: number,
): StageCamera {
  const zoom = nextZoom;
  const cx = canvasW / 2;
  const cy = canvasH / 2;
  const worldX = cx + (cursorX - cam.panX - cx) / cam.zoom;
  const worldY = cy + (cursorY - cam.panY - cy) / cam.zoom;
  return {
    zoom,
    panX: cursorX - (cx + (worldX - cx) * zoom),
    panY: cursorY - (cy + (worldY - cy) * zoom),
  };
}

/** 장비 수와 무대 픽셀 크기로 아이콘 반지름을 정한다 */
export function iconRadius(
  fixtureCount: number,
  stage: StageWorldRect,
  zoom: number,
): number {
  const base = Math.min(stage.w, stage.h);
  const density = Math.sqrt(Math.max(1, fixtureCount));
  const raw = (base / (density * 5.4)) * Math.sqrt(zoom);
  return Math.max(9, Math.min(28, raw));
}
