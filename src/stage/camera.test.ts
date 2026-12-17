import { describe, expect, it } from 'vitest';
import {
  clampZoom,
  fitCamera,
  iconRadius,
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

  it('무대 비율을 캔버스 안에 넣는다', () => {
    const r = stageScreenRect(1000, 500, 12, 8);
    expect(r.w / r.h).toBeCloseTo(12 / 8, 2);
    expect(r.x).toBeGreaterThanOrEqual(0);
    expect(r.y).toBeGreaterThanOrEqual(0);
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

  it('장비가 많을수록 아이콘이 작아진다', () => {
    const stage = stageScreenRect(900, 420, 12, 8);
    const few = iconRadius(4, stage, 1);
    const many = iconRadius(48, stage, 1);
    expect(many).toBeLessThanOrEqual(few);
    expect(many).toBeGreaterThanOrEqual(9);
  });
});
