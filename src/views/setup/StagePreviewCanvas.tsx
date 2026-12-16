/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import { useEffect, useRef } from 'react';
import { useLightingStore } from '../../engine/store';
import { getActivePatchSet } from '../../patch/storeFields';
import { buildFixturePreviews } from '../../patch/universe';

interface Props {
  /** Live 임베드용 — 헤더 없이 영역 채움 */
  compact?: boolean;
  /**
   * false면 rAF·getOutput 중단 (Setup 카테고리 비활성·창 숨김 등).
   * 기본 true. document.hidden이면 자동으로 멈춘다.
   */
  active?: boolean;
}

/**
 * Setup / Live용 2D 무대 프리뷰.
 * 픽스처 위치·이름 + 출력 색/밝기/스트로브/빔을 실시간으로 그린다.
 */
export default function StagePreviewCanvas({
  compact,
  active = true,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const getOutput = useLightingStore((s) => s.getOutput);
  const patchSets = useLightingStore((s) => s.patchSets);
  const activePatchSetId = useLightingStore((s) => s.activePatchSetId);
  const blackout = useLightingStore((s) => s.blackout);
  const masterDimmer = useLightingStore((s) => s.masterDimmer);
  const activeMode = useLightingStore((s) => s.activeMode);
  const stageForm = useLightingStore((s) => s.stageForm);
  const placement = useLightingStore((s) => s.placementRecommendation);
  const rafRef = useRef(0);
  const strobePhase = useRef(0);
  const activeRef = useRef(active);
  activeRef.current = active;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const draw = (now: number) => {
      // active=false → 루프 완전 중단. document.hidden → getOutput만 건너뛰고 대기
      if (!activeRef.current) {
        rafRef.current = 0;
        return;
      }
      if (document.hidden) {
        rafRef.current = requestAnimationFrame(draw);
        return;
      }

      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#121820');
      grad.addColorStop(1, '#0a0d12');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 1;
      ctx.strokeRect(12, 12, w - 24, h - 24);
      ctx.fillStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.fillRect(w * 0.15, h * 0.55, w * 0.7, h * 0.28);

      if (!compact) {
        ctx.font = '11px "IBM Plex Sans", sans-serif';
        ctx.fillStyle = 'rgba(148, 163, 184, 0.7)';
        ctx.textAlign = 'left';
        ctx.fillText(
          `${stageForm.widthM}×${stageForm.depthM}m · truss ${stageForm.trussHeightM}m`,
          20,
          28,
        );
      }

      if (placement && !compact) {
        for (const p of placement.placements.filter((x) => !x.fromInventory)) {
          const x = p.x * w;
          const y = p.y * h;
          ctx.beginPath();
          ctx.setLineDash([4, 4]);
          ctx.arc(x, y, 12, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.7)';
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = 'rgba(251, 191, 36, 0.85)';
          ctx.font = '10px "IBM Plex Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(p.category, x, y + 22);
        }
      }

      const patch = getActivePatchSet({
        patchSets,
        activePatchSetId,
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
      const previews = buildFixturePreviews(patch, getOutput());
      strobePhase.current = (now / 1000) * 8;

      for (const fx of previews) {
        const x = fx.x * w;
        const y = fx.y * h;
        const strobeOn =
          fx.strobe > 0.05
            ? Math.sin(strobePhase.current * (1 + fx.strobe * 6)) > 0
            : true;
        const bright = strobeOn ? fx.brightness : fx.brightness * 0.15;
        const r = Math.round(fx.r * bright);
        const g = Math.round(fx.g * bright);
        const b = Math.round(fx.b * bright);

        const angle = ((fx.beamAngleDeg - 90) * Math.PI) / 180;
        const beamLen = 40 + (fx.tilt / 255) * 70;
        const tipX = x + Math.cos(angle) * beamLen;
        const tipY = y + Math.sin(angle) * beamLen;
        const beam = ctx.createLinearGradient(x, y, tipX, tipY);
        beam.addColorStop(0, `rgba(${r},${g},${b},${0.55 * bright})`);
        beam.addColorStop(1, `rgba(${r},${g},${b},0)`);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(
          tipX + Math.cos(angle + Math.PI / 2) * 18,
          tipY + Math.sin(angle + Math.PI / 2) * 18,
        );
        ctx.lineTo(
          tipX + Math.cos(angle - Math.PI / 2) * 18,
          tipY + Math.sin(angle - Math.PI / 2) * 18,
        );
        ctx.closePath();
        ctx.fillStyle = beam;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(x, y, 10 + bright * 6, 0, Math.PI * 2);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.stroke();

        if (!compact) {
          ctx.font = '11px "IBM Plex Sans", sans-serif';
          ctx.fillStyle = 'rgba(226,232,240,0.9)';
          ctx.textAlign = 'center';
          ctx.fillText(fx.name, x, y + 26);
        }
      }

      rafRef.current = requestAnimationFrame(draw);
    };

    if (active) {
      rafRef.current = requestAnimationFrame(draw);
    }
    return () => {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    };
  }, [
    active,
    getOutput,
    patchSets,
    activePatchSetId,
    blackout,
    masterDimmer,
    activeMode,
    stageForm,
    placement,
    compact,
  ]);

  if (compact) {
    return (
      <div className="flex h-full min-h-0 flex-col bg-black/40">
        <canvas ref={canvasRef} className="h-full w-full" />
      </div>
    );
  }

  return (
    <section className="rounded-sm border border-stage-line bg-stage-panel/70 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-stage-accent">
          무대 프리뷰 (2D)
        </h2>
        <span className="text-[11px] text-stage-mute">
          색·밝기·빔 · 노란 점선=부족 권장
        </span>
      </div>
      <canvas
        ref={canvasRef}
        className="h-[280px] w-full rounded-sm border border-stage-line/60 bg-black/40"
      />
    </section>
  );
}
