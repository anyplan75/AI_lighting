/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import { useEffect, useRef, useState } from 'react';
import { liveFrameBus } from '../audio/liveFrameBus';
import { useLightingStore } from '../engine/store';
import { getActivePatchSet } from '../patch/storeFields';
import {
  fitCamera,
  iconRadius,
  layoutStage,
  zoomAt,
} from './camera';
import { STAGE_FILTERS } from './classify';
import { drawStage, tooltipLines, type ScreenFixture } from './drawStage';
import { fixturesInRect, hitFixture } from './hitTest';
import { buildFixtureLooks } from './look';
import type { FixtureLook, StageCamera, StageFilterId } from './types';

interface Props {
  /** Live 임베드 — 헤더 없이 영역을 채움 */
  compact?: boolean;
  /** false면 rAF 중단 */
  active?: boolean;
  /** Setup에서 부족 권장 점선 표시 */
  showShortage?: boolean;
}

const FIT_CAM: StageCamera = { zoom: 1, panX: 0, panY: 0 };

/**
 * 독립 Canvas + rAF로만 무대를 그린다.
 * 출력값은 루프 안에서 getOutput()으로 읽고, React는 필터·선택·툴팁만 갱신한다.
 */
export default function LiveStageCanvas({
  compact,
  active = true,
  showShortage = false,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const getOutput = useLightingStore((s) => s.getOutput);
  const patchSets = useLightingStore((s) => s.patchSets);
  const activePatchSetId = useLightingStore((s) => s.activePatchSetId);
  const stageForm = useLightingStore((s) => s.stageForm);
  const placement = useLightingStore((s) => s.placementRecommendation);

  const [filter, setFilter] = useState<StageFilterId>('all');
  const [zoomPct, setZoomPct] = useState(100);
  const [selected, setSelected] = useState<string[]>([]);
  const [tooltip, setTooltip] = useState<{
    x: number;
    y: number;
    lines: string[];
  } | null>(null);
  const hoverKey = useRef<string | null>(null);

  const filterRef = useRef(filter);
  filterRef.current = filter;
  const selectedRef = useRef(new Set(selected));
  selectedRef.current = new Set(selected);
  const camRef = useRef<StageCamera>({ ...FIT_CAM });
  const fitCamRef = useRef<StageCamera>({ ...FIT_CAM });
  const hoverIdRef = useRef<string | null>(null);
  const looksRef = useRef<FixtureLook[]>([]);
  const screensRef = useRef<ScreenFixture[]>([]);
  const fittedKey = useRef('');
  const activeRef = useRef(active);
  activeRef.current = active;
  const patchRef = useRef({ patchSets, activePatchSetId, stageForm, placement });
  patchRef.current = { patchSets, activePatchSetId, stageForm, placement };
  const showShortageRef = useRef(showShortage);
  showShortageRef.current = showShortage;

  const dragRef = useRef<{
    mode: 'pan' | 'marquee' | null;
    x: number;
    y: number;
    panX: number;
    panY: number;
    moved: boolean;
  }>({ mode: null, x: 0, y: 0, panX: 0, panY: 0, moved: false });
  const marqueeRef = useRef<{
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  } | null>(null);

  const applyFit = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const looks = looksRef.current;
    const form = patchRef.current.stageForm;
    const layout = layoutStage(
      canvas.clientWidth,
      canvas.clientHeight,
      form.widthM,
      form.depthM,
      looks.length,
    );
    const next = fitCamera(
      looks.map((l) => ({ x: l.x, y: l.y })),
      layout.stage,
      canvas.clientWidth,
      canvas.clientHeight,
      layout.extentPx,
    );
    camRef.current = next;
    fitCamRef.current = next;
    setZoomPct(100);
  };

  const bumpZoom = (factor: number, cx?: number, cy?: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const fitZ = fitCamRef.current.zoom || 1;
    const nextAbs = camRef.current.zoom * factor;
    const rel = nextAbs / fitZ;
    const clampedRel = Math.max(0.5, Math.min(4, rel));
    camRef.current = zoomAt(
      camRef.current,
      fitZ * clampedRel,
      cx ?? w / 2,
      cy ?? h / 2,
      w,
      h,
    );
    setZoomPct(Math.round((camRef.current.zoom / fitZ) * 100));
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;

    const draw = () => {
      if (!activeRef.current) {
        raf = 0;
        return;
      }
      if (document.hidden) {
        raf = requestAnimationFrame(draw);
        return;
      }

      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (
        canvas.width !== Math.floor(w * dpr) ||
        canvas.height !== Math.floor(h * dpr)
      ) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      const snap = patchRef.current;
      const patch = getActivePatchSet({
        patchSets: snap.patchSets,
        activePatchSetId: snap.activePatchSetId,
        artNetProfiles: [],
        activeArtNetProfileId: '',
        outputRouting: {
          mode: 'direct',
          consoleTarget: 'none',
          activeArtNetProfileId: '',
        },
        abletonProfiles: [],
        activeAbletonProfileId: '',
        resolumeProfiles: [],
        activeResolumeProfileId: '',
        titanProfiles: [],
        activeTitanProfileId: '',
        ma2Profiles: [],
        activeMa2ProfileId: '',
        lastInputSummary: '',
      });
      const looks = buildFixtureLooks(patch, getOutput());
      looksRef.current = looks;

      const key = `${patch.id}:${looks.length}:${snap.stageForm.widthM}x${snap.stageForm.depthM}:${w}x${h}`;
      if (fittedKey.current !== key && w > 8 && h > 8) {
        fittedKey.current = key;
        const layout0 = layoutStage(
          w,
          h,
          snap.stageForm.widthM,
          snap.stageForm.depthM,
          looks.length,
        );
        const fitted = fitCamera(
          looks.map((l) => ({ x: l.x, y: l.y })),
          layout0.stage,
          w,
          h,
          layout0.extentPx,
        );
        camRef.current = fitted;
        fitCamRef.current = fitted;
        setZoomPct((prev) => (prev === 100 ? prev : 100));
      }

      const layout = layoutStage(
        w,
        h,
        snap.stageForm.widthM,
        snap.stageForm.depthM,
        looks.length,
      );
      const stage = layout.stage;
      const iconR = iconRadius(looks.length, stage, camRef.current.zoom);
      const frame = liveFrameBus.get();
      const timeSec = performance.now() / 1000 + frame.playheadSec * 0.001;

      screensRef.current = drawStage({
        ctx,
        canvasW: w,
        canvasH: h,
        stage,
        camera: camRef.current,
        looks,
        filter: filterRef.current,
        selectedIds: selectedRef.current,
        hoverId: hoverIdRef.current,
        iconR,
        timeSec,
        audioLevel: frame.level,
        widthM: snap.stageForm.widthM,
        depthM: snap.stageForm.depthM,
        marquee: marqueeRef.current,
        shortage: showShortageRef.current
          ? snap.placement?.placements
              .filter((p) => !p.fromInventory)
              .map((p) => ({ x: p.x, y: p.y, category: p.category }))
          : undefined,
      });

      raf = requestAnimationFrame(draw);
    };

    if (active) raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
    };
  }, [active, getOutput]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const local = (e: PointerEvent | WheelEvent) => {
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const { x, y } = local(e);
      const pinch = e.ctrlKey ? 0.012 : 0.0018;
      const factor = Math.exp(-e.deltaY * pinch);
      const fitZ = fitCamRef.current.zoom || 1;
      const rel = (camRef.current.zoom * factor) / fitZ;
      const clampedRel = Math.max(0.5, Math.min(4, rel));
      camRef.current = zoomAt(
        camRef.current,
        fitZ * clampedRel,
        x,
        y,
        canvas.clientWidth,
        canvas.clientHeight,
      );
      setZoomPct(Math.round((camRef.current.zoom / fitZ) * 100));
    };

    const onPointerDown = (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId);
      const { x, y } = local(e);
      const hit = hitFixture(looksRef.current, screensRef.current, x, y);
      if (e.shiftKey) {
        dragRef.current = {
          mode: 'marquee',
          x,
          y,
          panX: camRef.current.panX,
          panY: camRef.current.panY,
          moved: false,
        };
        marqueeRef.current = { x0: x, y0: y, x1: x, y1: y };
        return;
      }
      if (hit && !e.shiftKey) {
        setSelected((prev) =>
          prev.length === 1 && prev[0] === hit.fixtureId ? [] : [hit.fixtureId],
        );
      }
      dragRef.current = {
        mode: 'pan',
        x,
        y,
        panX: camRef.current.panX,
        panY: camRef.current.panY,
        moved: false,
      };
    };

    const onPointerMove = (e: PointerEvent) => {
      const { x, y } = local(e);
      const drag = dragRef.current;
      if (drag.mode === 'pan') {
        const dx = x - drag.x;
        const dy = y - drag.y;
        if (Math.hypot(dx, dy) > 3) drag.moved = true;
        if (drag.moved) {
          camRef.current = {
            ...camRef.current,
            panX: drag.panX + dx,
            panY: drag.panY + dy,
          };
        }
      } else if (drag.mode === 'marquee' && marqueeRef.current) {
        drag.moved = true;
        marqueeRef.current = { ...marqueeRef.current, x1: x, y1: y };
      }

      const hit = hitFixture(looksRef.current, screensRef.current, x, y);
      hoverIdRef.current = hit?.fixtureId ?? null;
      const nextKey = hit && drag.mode == null ? hit.fixtureId : null;
      if (nextKey !== hoverKey.current) {
        hoverKey.current = nextKey;
        setTooltip(
          hit && nextKey
            ? { x: x + 12, y: y + 12, lines: tooltipLines(hit) }
            : null,
        );
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const { x, y } = local(e);
      const drag = dragRef.current;
      if (drag.mode === 'marquee' && marqueeRef.current) {
        const ids = fixturesInRect(
          screensRef.current,
          marqueeRef.current.x0,
          marqueeRef.current.y0,
          x,
          y,
        );
        setSelected(ids);
      } else if (drag.mode === 'pan' && !drag.moved) {
        const hit = hitFixture(looksRef.current, screensRef.current, x, y);
        if (!hit) setSelected([]);
      }
      dragRef.current.mode = null;
      marqueeRef.current = null;
    };

    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    const onLeave = () => {
      hoverIdRef.current = null;
      hoverKey.current = null;
      setTooltip(null);
    };
    canvas.addEventListener('pointerleave', onLeave);
    return () => {
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  const toggleFullscreen = () => {
    const el = wrapRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void el.requestFullscreen();
    }
  };

  const reset100 = () => {
    camRef.current = { ...fitCamRef.current };
    setZoomPct(100);
  };

  return (
    <div
      ref={wrapRef}
      className={[
        'relative h-full min-h-0 w-full overflow-hidden bg-black/50',
        compact ? '' : 'rounded-sm border border-stage-line',
      ].join(' ')}
    >
      {!compact && (
        <div className="flex items-center justify-between px-3 pt-2">
          <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-stage-accent">
            무대 프리뷰 (2D)
          </h2>
          <span className="text-[11px] text-stage-mute">
            휠 줌 · 드래그 이동 · Shift+드래그 다중 선택
          </span>
        </div>
      )}

      <div className={`relative ${compact ? 'h-full' : 'h-[320px]'} min-h-0`}>
        <canvas
          ref={canvasRef}
          className="h-full w-full cursor-crosshair touch-none"
        />

        <div className="pointer-events-none absolute inset-x-2 top-2 flex items-start justify-between gap-2">
          <div className="pointer-events-auto flex flex-wrap gap-1">
            {STAGE_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={[
                  'rounded-sm border px-2 py-0.5 text-[10px] font-semibold tracking-wide',
                  filter === f.id
                    ? 'border-stage-accent bg-stage-accent text-black'
                    : 'border-stage-line bg-black/60 text-stage-mute hover:text-white',
                ].join(' ')}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1">
            <ToolBtn onClick={() => bumpZoom(1 / 1.2)}>-</ToolBtn>
            <ToolBtn onClick={reset100}>100%</ToolBtn>
            <span className="px-1 font-mono text-[10px] text-stage-mute tabular-nums">
              {zoomPct}%
            </span>
            <ToolBtn onClick={() => bumpZoom(1.2)}>+</ToolBtn>
            <ToolBtn onClick={applyFit}>자동 맞춤</ToolBtn>
            <ToolBtn onClick={toggleFullscreen}>전체화면</ToolBtn>
          </div>
        </div>

        {tooltip && (
          <div
            className="pointer-events-none absolute z-10 max-w-[16rem] rounded-sm border border-stage-line bg-black/85 px-2 py-1 text-[11px] leading-snug text-white shadow"
            style={{ left: tooltip.x, top: tooltip.y }}
          >
            {tooltip.lines.map((line) => (
              <div key={line}>{line}</div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ToolBtn({
  children,
  onClick,
}: {
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-sm border border-stage-line bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-white hover:border-stage-accent"
    >
      {children}
    </button>
  );
}
