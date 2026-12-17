/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import { useEffect, useRef } from 'react';
import { liveFrameBus } from '../../../audio/liveFrameBus';

interface Props {
  peaks: number[];
  /** 초기/정적 진행 (버스가 durationSec와 함께 갱신) */
  durationSec: number;
  markers?: number[]; // 0–1
  /** Live 하단처럼 세로가 좁을 때 파형을 낮춤 */
  compact?: boolean;
}

/** 파형 + 플레이헤드. 진행은 liveFrameBus로 SVG 속성만 갱신. */
export default function WaveformBar({
  peaks,
  durationSec,
  markers = [],
  compact = false,
}: Props) {
  const w = 800;
  const h = 64;
  const mid = h / 2;
  const fillRef = useRef<SVGRectElement>(null);
  const lineRef = useRef<SVGLineElement>(null);

  const path = peaks
    .map((p, i) => {
      const x = (i / Math.max(1, peaks.length - 1)) * w;
      const y = p * (h * 0.45);
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${(mid - y).toFixed(1)}`;
    })
    .join(' ');
  const path2 = peaks
    .map((p, i) => {
      const x = (i / Math.max(1, peaks.length - 1)) * w;
      const y = p * (h * 0.45);
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${(mid + y).toFixed(1)}`;
    })
    .join(' ');

  useEffect(() => {
    return liveFrameBus.subscribe((snap) => {
      const progress =
        durationSec > 0 ? Math.min(1, Math.max(0, snap.playheadSec / durationSec)) : 0;
      const x = progress * w;
      if (fillRef.current) fillRef.current.setAttribute('width', String(x));
      if (lineRef.current) {
        lineRef.current.setAttribute('x1', String(x));
        lineRef.current.setAttribute('x2', String(x));
      }
    });
  }, [durationSec]);

  const progress0 =
    durationSec > 0
      ? Math.min(1, Math.max(0, liveFrameBus.get().playheadSec / durationSec))
      : 0;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className={[
        compact ? 'h-9' : 'h-16',
        'w-full overflow-hidden rounded-md bg-black/40',
      ].join(' ')}
      preserveAspectRatio="none"
      aria-hidden
    >
      <path d={path} fill="none" stroke="rgba(56,189,248,0.55)" strokeWidth="1.5" />
      <path d={path2} fill="none" stroke="rgba(56,189,248,0.35)" strokeWidth="1.5" />
      {markers.map((m, i) => (
        <line
          key={i}
          x1={m * w}
          x2={m * w}
          y1={0}
          y2={h}
          stroke="rgba(255,255,255,0.2)"
          strokeWidth="1"
        />
      ))}
      <rect
        ref={fillRef}
        x={0}
        y={0}
        width={progress0 * w}
        height={h}
        fill="rgba(56,189,248,0.12)"
      />
      <line
        ref={lineRef}
        x1={progress0 * w}
        x2={progress0 * w}
        y1={0}
        y2={h}
        stroke="#38bdf8"
        strokeWidth="2"
      />
    </svg>
  );
}
