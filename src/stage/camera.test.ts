import { describe, expect, it } from 'vitest';
import {
  clampZoom,
  fitCamera,
  fixtureExtentPx,
  iconRadius,
  layoutStage,
  stageScreenRect,
  worldToScreen,
  zoomAt,
  ZOOM_MAX,
  ZOOM_MIN,
} from './camera';

describe('camera', () => {
  it('줌을 50%~400%로 막는다', () => {
    expect(clampZoom(0.1)).toBe(ZOOM_MIN);
    expect(clampZoom(9)).toBe(ZOOM_MAX);
    expect(clampZoom(1.2)).toBe(1.2);
  });

  it('무대가 캔버스 가로와 세로를 채운다', () => {
    const r = stageScreenRect(1000, 500, 12, 8);
    expect(r.w).toBeGreaterThan(940);
    expect(r.h).toBeGreaterThan(450);
    expect(r.x).toBeGreaterThanOrEqual(0);
    expect(r.y).toBeGreaterThanOrEqual(0);
    expect(r.x + r.w).toBeLessThanOrEqual(1000);
    expect(r.y + r.h).toBeLessThanOrEqual(500);
  });

  it('장비가 가운데 모이면 자동 맞춤이 화면 안으로 넣는다', () => {
    const stage = stageScreenRect(800, 400, 12, 8);
    const cam = fitCamera(
      [
        { x: 0.4, y: 0.4 },
        { x: 0.6, y: 0.55 },
      ],
      stage,
      800,
      400,
    );
    expect(cam.zoom).toBeGreaterThanOrEqual(ZOOM_MIN);
    expect(cam.zoom).toBeLessThanOrEqual(ZOOM_MAX);
    const p = worldToScreen(0.5, 0.5, stage, cam, 800, 400);
    expect(p.x).toBeGreaterThan(0);
    expect(p.x).toBeLessThan(800);
  });

  it('커서 기준 줌 뒤에도 줌 범위를 지킨다', () => {
    const next = zoomAt({ zoom: 1, panX: 0, panY: 0 }, 1.5, 100, 80, 800, 400);
    expect(next.zoom).toBe(1.5);
    const before = worldToScreen(0.4, 0.4, stageScreenRect(800, 400, 12, 8), { zoom: 1, panX: 0, panY: 0 }, 800, 400);
    const afterCam = zoomAt({ zoom: 1, panX: 0, panY: 0 }, 1.5, before.x, before.y, 800, 400);
    const after = worldToScreen(0.4, 0.4, stageScreenRect(800, 400, 12, 8), afterCam, 800, 400);
    expect(after.x).toBeCloseTo(before.x, 5);
    expect(after.y).toBeCloseTo(before.y, 5);
  });

  it('장비가 많을수록 아이콘이 작아지되 타입을 알아볼 크기를 남긴다', () => {
    const stage = stageScreenRect(1400, 480, 12, 8);
    const few = iconRadius(4, stage, 1);
    const many = iconRadius(48, stage, 1);
    expect(few).toBeGreaterThanOrEqual(20);
    expect(many).toBeLessThan(few);
    expect(many).toBeGreaterThanOrEqual(15);
  });

  it('장비가 무대에 퍼져 있으면 맞춤이 전체 무대를 보여 준다', () => {
    const stage = stageScreenRect(1400, 480, 12, 8);
    const cam = fitCamera(
      [
        { x: 0.12, y: 0.2 },
        { x: 0.88, y: 0.8 },
      ],
      stage,
      1400,
      480,
    );
    expect(cam.zoom).toBe(1);
    expect(cam.panX).toBe(0);
    expect(cam.panY).toBe(0);
  });

  it('맞춤은 아이콘과 빛줄기 여백까지 캔버스 안에 넣는다', () => {
    const layout = layoutStage(1440, 498, 12, 8, 4);
    expect(layout.stage.w).toBeGreaterThan(1440 * 0.78);
    const points = [
      { x: 0.22, y: 0.28 },
      { x: 0.78, y: 0.28 },
      { x: 0.5, y: 0.18 },
      { x: 0.08, y: 0.72 },
    ];
    const cam = fitCamera(
      points,
      layout.stage,
      1440,
      498,
      layout.extentPx,
    );
    for (const p of points) {
      const s = worldToScreen(p.x, p.y, layout.stage, cam, 1440, 498);
      expect(s.x - layout.extentPx).toBeGreaterThanOrEqual(8);
      expect(s.x + layout.extentPx).toBeLessThanOrEqual(1432);
      expect(s.y - layout.extentPx).toBeGreaterThanOrEqual(8);
      expect(s.y + layout.extentPx).toBeLessThanOrEqual(490);
    }
    expect(fixtureExtentPx(layout.iconR)).toBeCloseTo(layout.extentPx, 5);
  });

  it('가장자리 장비도 42대 맞춤에서 잘리지 않는다', () => {
    const layout = layoutStage(1440, 498, 12, 8, 42);
    const points = [
      { x: 0.04, y: 0.12 },
      { x: 0.96, y: 0.12 },
      { x: 0.05, y: 0.88 },
      { x: 0.95, y: 0.9 },
    ];
    const cam = fitCamera(
      points,
      layout.stage,
      1440,
      498,
      layout.extentPx,
    );
    for (const p of points) {
      const s = worldToScreen(p.x, p.y, layout.stage, cam, 1440, 498);
      expect(s.x - layout.extentPx).toBeGreaterThanOrEqual(8);
      expect(s.x + layout.extentPx).toBeLessThanOrEqual(1432);
      expect(s.y - layout.extentPx).toBeGreaterThanOrEqual(8);
      expect(s.y + layout.extentPx).toBeLessThanOrEqual(490);
    }
  });
});
