/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
/**
 * 아이패드 원격 무대. 메인 Live와 같은 2D 렌더러(drawStage)를 쓴다.
 */
import {
  fitCamera,
  layoutStage,
  screenToWorld,
  worldToScreen,
} from './camera';
import { drawStage, type ScreenFixture } from './drawStage';
import type { FixtureLook, StageFilterId } from './types';

export type RemoteLook = Omit<FixtureLook, 'universe' | 'address'>;

function asLooks(looks: RemoteLook[]): FixtureLook[] {
  return looks.map((look) => ({
    ...look,
    kind: look.kind as FixtureLook['kind'],
    filter: look.filter as FixtureLook['filter'],
    universe: 0,
    address: 0,
  }));
}

/** 원격 캔버스에 현재 패치 조명·빛줄기를 그린다. */
export function paintRemoteStage(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  looks: RemoteLook[],
  opts: {
    selectedId: string | null;
    widthM: number;
    depthM: number;
    timeSec: number;
  },
): { screens: ScreenFixture[]; stage: { x: number; y: number; w: number; h: number }; camera: { zoom: number; panX: number; panY: number } } {
  const widthM = opts.widthM > 0 ? opts.widthM : 12;
  const depthM = opts.depthM > 0 ? opts.depthM : 8;
  const layout = layoutStage(canvasW, canvasH, widthM, depthM, looks.length);
  const camera = fitCamera(
    looks.map((lk) => ({ x: lk.x, y: lk.y })),
    layout.stage,
    canvasW,
    canvasH,
    layout.extentPx,
  );
  const selected = new Set<string>();
  if (opts.selectedId) selected.add(opts.selectedId);
  const screens = drawStage({
    ctx,
    canvasW,
    canvasH,
    stage: layout.stage,
    camera,
    looks: asLooks(looks),
    filter: 'all' as StageFilterId,
    selectedIds: selected,
    hoverId: null,
    iconR: layout.iconR,
    timeSec: opts.timeSec,
    audioLevel: 0,
    widthM,
    depthM,
    marquee: null,
  });
  return { screens, stage: layout.stage, camera };
}

export function remoteWorldToScreen(
  nx: number,
  ny: number,
  stage: { x: number; y: number; w: number; h: number },
  camera: { zoom: number; panX: number; panY: number },
  canvasW: number,
  canvasH: number,
): { x: number; y: number } {
  return worldToScreen(nx, ny, stage, camera, canvasW, canvasH);
}

export function remoteEventToWorld(
  canvas: HTMLCanvasElement,
  clientX: number,
  clientY: number,
  stage: { x: number; y: number; w: number; h: number },
  camera: { zoom: number; panX: number; panY: number },
): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  const sx = clientX - rect.left;
  const sy = clientY - rect.top;
  return screenToWorld(sx, sy, stage, camera, rect.width, rect.height);
}
