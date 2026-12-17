/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import { useEffect, useRef } from 'react';
import { liveFrameBus } from '../../../audio/liveFrameBus';
import { currentShowItem, describeShowCues } from '../../../cues/showCueSheet';
import { useSessionStore } from '../../../engine/sessionStore';
import WaveformBar from './WaveformBar';

function formatTime(sec: number): string {
  if (!Number.isFinite(sec)) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

/** Live — 큐시트 진행 상태만. 편집·채널 없음. 순서 진행은 패드. */
export default function CueSheetLivePanel() {
  const sheet = useSessionStore((s) => s.showCueSheet);
  const analysis = useSessionStore((s) => s.analysis);
  const playing = useSessionStore((s) => s.playing);
  const labels = describeShowCues(sheet);
  const item = currentShowItem(sheet);
  const duration = analysis?.durationSec ?? 0;
  const timeRef = useRef<HTMLDivElement>(null);
  const progressFillRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return liveFrameBus.subscribe((snap) => {
      const t = snap.playheadSec;
      if (timeRef.current) {
        timeRef.current.textContent = `${formatTime(t)} / ${formatTime(duration)}`;
      }
      if (progressFillRef.current) {
        const progress = duration > 0 ? t / duration : 0;
        progressFillRef.current.style.width = `${Math.min(100, progress * 100)}%`;
      }
    });
  }, [duration]);

  const songHint =
    item?.kind === 'song'
      ? sheet.songEnded
        ? '곡 끝 · 패드에서 진행'
        : playing
          ? '곡 플레이 중'
          : '곡 대기'
      : '고정 조명 유지';

  return (
    <div className="flex h-full min-h-0 flex-col gap-1 overflow-hidden rounded-sm border border-stage-line bg-stage-panel/80 p-2">
      <div className="flex shrink-0 items-baseline justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-medium uppercase tracking-[0.24em] text-stage-accent">
            행사 큐시트
          </p>
          <h2 className="truncate font-display text-sm font-bold text-white">
            {labels.currentLabel}
          </h2>
        </div>
        <div
          ref={timeRef}
          className="shrink-0 font-mono text-xs text-stage-mute tabular-nums"
        >
          {item?.kind === 'song'
            ? `${formatTime(liveFrameBus.get().playheadSec)} / ${formatTime(duration)}`
            : songHint}
        </div>
      </div>

      {item?.kind === 'song' && (
        <div className="shrink-0 space-y-1">
          <WaveformBar
            compact
            peaks={analysis?.waveform.peaks ?? []}
            durationSec={duration}
          />
          <div className="relative h-1.5 overflow-hidden rounded-sm bg-black/50">
            <div
              ref={progressFillRef}
              className="absolute inset-y-0 left-0 bg-stage-accent"
              style={{
                width: `${Math.min(
                  100,
                  duration > 0
                    ? (liveFrameBus.get().playheadSec / duration) * 100
                    : 0,
                )}%`,
              }}
            />
          </div>
        </div>
      )}

      <div className="grid min-h-0 shrink-0 grid-cols-2 gap-2">
        <div className="flex min-h-[3.25rem] min-w-0 flex-col justify-center overflow-hidden rounded-sm border border-stage-line bg-black/25 px-3 py-1.5">
          <p className="shrink-0 text-[10px] uppercase tracking-[0.2em] text-stage-mute">
            현재 큐
          </p>
          <p className="mt-0.5 truncate text-sm font-semibold text-white">
            {labels.currentLabel}
          </p>
          <p className="mt-0.5 truncate text-[11px] text-stage-mute">{songHint}</p>
        </div>
        <div className="flex min-h-[3.25rem] min-w-0 flex-col justify-center overflow-hidden rounded-sm border border-stage-accent/40 bg-stage-accent/10 px-3 py-1.5">
          <p className="shrink-0 text-[10px] uppercase tracking-[0.2em] text-stage-mute">
            다음 큐
          </p>
          <p className="mt-0.5 truncate text-sm font-semibold text-white">
            {labels.nextLabel}
          </p>
          <p className="mt-0.5 truncate text-[11px] text-stage-mute">패드에서 진행</p>
        </div>
      </div>
    </div>
  );
}
