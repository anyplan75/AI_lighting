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

/**
 * Live 상단 밴드의 가로·세로를 채우는 무대 사각형.
 * 무대 미터 비율로 레터박스를 만들지 않는다. 격자 칸 수는 widthM/depthM을 쓴다.
 */
export function stageScreenRect(
  canvasW: number,
  canvasH: number,
  _widthM: number,
  _depthM: number,
  pad = 16,
): StageWorldRect {
  const w = Math.max(40, canvasW - pad * 2);
  const h = Math.max(40, canvasH - pad * 2);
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
 * 아이콘 중심에서 발광·바·빛줄기 끝까지의 대략적인 화면 거리.
 * Fit가 이 거리만큼 여백을 남겨 가장자리 장비가 잘리지 않게 한다.
 */
export function fixtureExtentPx(iconR: number): number {
  // 아이콘·워시 발광·디머 링이 캔버스 안에 남도록 중심 여백을 잡는다.
  // 빛줄기 길이는 그리기에서 캔버스 안으로 줄인다. 화면 픽셀 길이라 줌만으로는 다 못 넣는다.
  return iconR * 3.2 + 16;
}

/** 무대 격자를 캔버스 끝에 붙이지 않고, 아이콘·바가 들어갈 여백을 둔다. */
export function stagePadForIcons(
  iconR: number,
  canvasW: number,
  canvasH: number,
): number {
  const want = Math.ceil(Math.max(iconR * 3.4, iconR * 4.8) + 18);
  const maxPadX = Math.max(20, Math.floor(canvasW * 0.1));
  const maxPadY = Math.max(20, Math.floor(canvasH * 0.14));
  return Math.max(20, Math.min(want, maxPadX, maxPadY));
}

/** 장비 수에 맞춰 무대 사각형과 아이콘 크기를 같이 정한다. */
export function layoutStage(
  canvasW: number,
  canvasH: number,
  widthM: number,
  depthM: number,
  fixtureCount: number,
): { stage: StageWorldRect; iconR: number; extentPx: number; pad: number } {
  const provisional = stageScreenRect(canvasW, canvasH, widthM, depthM, 24);
  const guessR = iconRadius(Math.max(1, fixtureCount), provisional, 1);
  const pad = stagePadForIcons(guessR, canvasW, canvasH);
  const stage = stageScreenRect(canvasW, canvasH, widthM, depthM, pad);
  const iconR = iconRadius(Math.max(1, fixtureCount), stage, 1);
  return { stage, iconR, extentPx: fixtureExtentPx(iconR), pad };
}

function contentBounds(
  points: { x: number; y: number }[],
  stage: StageWorldRect,
  cam: StageCamera,
  canvasW: number,
  canvasH: number,
  extentPx: number,
): { minX: number; maxX: number; minY: number; maxY: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    const s = worldToScreen(p.x, p.y, stage, cam, canvasW, canvasH);
    minX = Math.min(minX, s.x - extentPx);
    minY = Math.min(minY, s.y - extentPx);
    maxX = Math.max(maxX, s.x + extentPx);
    maxY = Math.max(maxY, s.y + extentPx);
  }
  return { minX, maxX, minY, maxY };
}

/** 아이콘과 빛줄기 상자가 캔버스 여백 안에 들어오도록 줌·팬을 고친다. */
export function keepExtentsInside(
  points: { x: number; y: number }[],
  stage: StageWorldRect,
  canvasW: number,
  canvasH: number,
  cam: StageCamera,
  extentPx: number,
  margin = 10,
): StageCamera {
  if (points.length === 0 || extentPx <= 0) return cam;
  let next = { ...cam };
  for (let i = 0; i < 6; i++) {
    const box = contentBounds(
      points,
      stage,
      next,
      canvasW,
      canvasH,
      extentPx,
    );
    const fits =
      box.minX >= margin &&
      box.maxX <= canvasW - margin &&
      box.minY >= margin &&
      box.maxY <= canvasH - margin;
    if (fits) return next;
    const needW = Math.max(1, box.maxX - box.minX);
    const needH = Math.max(1, box.maxY - box.minY);
    const availW = canvasW - margin * 2;
    const availH = canvasH - margin * 2;
    let zoom = next.zoom;
    if (needW > availW || needH > availH) {
      zoom = clampZoom(
        next.zoom * Math.min(availW / needW, availH / needH) * 0.98,
      );
    }
    const scaled = { ...next, zoom };
    const box2 = contentBounds(
      points,
      stage,
      scaled,
      canvasW,
      canvasH,
      extentPx,
    );
    let panX = scaled.panX;
    let panY = scaled.panY;
    if (box2.minX < margin) panX += margin - box2.minX;
    if (box2.maxX > canvasW - margin) panX -= box2.maxX - (canvasW - margin);
    if (box2.minY < margin) panY += margin - box2.minY;
    if (box2.maxY > canvasH - margin) panY -= box2.maxY - (canvasH - margin);
    next = { zoom, panX, panY };
  }
  return next;
}

/**
 * 초기·자동 맞춤: 무대 전체가 캔버스 가로를 채운 상태를 100%로 둔다.
 * 장비가 무대 한쪽에만 몰려 있을 때만 그쪽으로 조금 당긴다.
 * 아이콘·발광·빛줄기까지 캔버스 안에 들어오도록 여백을 남긴다.
 */
export function fitCamera(
  points: { x: number; y: number }[],
  stage: StageWorldRect,
  canvasW: number,
  canvasH: number,
  extentPx = 0,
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
  const spanX = maxX - minX;
  const spanY = maxY - minY;
  let cam: StageCamera = { zoom: 1, panX: 0, panY: 0 };
  // 무대 대부분을 쓰면 전체를 보여 가로 밴드를 비우지 않는다.
  if (!(spanX >= 0.55 || spanY >= 0.55 || points.length >= 12)) {
    const margin = 0.16;
    const needX = Math.max(0.28, spanX + margin * 2) * stage.w;
    const needY = Math.max(0.28, spanY + margin * 2) * stage.h;
    const zoom = clampZoom(
      Math.min((canvasW * 0.9) / needX, (canvasH * 0.9) / needY, 1.6),
    );
    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;
    const fitted = worldToScreen(
      midX,
      midY,
      stage,
      { zoom, panX: 0, panY: 0 },
      canvasW,
      canvasH,
    );
    cam = {
      zoom,
      panX: canvasW / 2 - fitted.x,
      panY: canvasH / 2 - fitted.y,
    };
  }
  return keepExtentsInside(
    points,
    stage,
    canvasW,
    canvasH,
    cam,
    extentPx,
  );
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

/**
 * 장비 수와 무대 픽셀 면적으로 아이콘 크기를 정한다.
 * 4대는 크게, 50대 전후도 타입 윤곽이 보이게 최소 크기를 둔다.
 */
export function iconRadius(
  fixtureCount: number,
  stage: StageWorldRect,
  zoom: number,
): number {
  const count = Math.max(1, fixtureCount);
  const cell = Math.sqrt((stage.w * stage.h) / count);
  const raw = cell * 0.4 * Math.sqrt(Math.max(0.6, zoom));
  const minR = count <= 6 ? 20 : count <= 20 ? 16 : 15;
  const maxR = count <= 6 ? 32 : count <= 20 ? 26 : 22;
  return Math.max(minR, Math.min(maxR, raw));
}
