/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import { useEffect, useRef, useState } from 'react';
import { liveFrameBus } from '../../../audio/liveFrameBus';
import { resolveActiveCues } from '../../../cues/timeline';
import { useSessionStore } from '../../../engine/sessionStore';
import ConsoleLitButton from '../../../components/console/ConsoleLitButton';
import WaveformBar from './WaveformBar';

function formatTime(sec: number): string {
  if (!Number.isFinite(sec)) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

/** 모드1 — 진행·현재/다음 큐·재생. playhead는 버스→DOM (React 60Hz 커밋 없음) */
export default function TimelineMode() {
  const analysis = useSessionStore((s) => s.analysis);
  const cueTimeline = useSessionStore((s) => s.cueTimeline);
  const playing = useSessionStore((s) => s.playing);
  const setPlaying = useSessionStore((s) => s.setPlaying);
  const setPlayhead = useSessionStore((s) => s.setPlayhead);

  const duration = analysis?.durationSec ?? 0;
  const sectionMarks =
    analysis?.sections.map((s) =>
      duration > 0 ? s.startSec / duration : 0,
    ) ?? [];

  const timeRef = useRef<HTMLDivElement>(null);
  const progressFillRef = useRef<HTMLDivElement>(null);
  const [cueSnap, setCueSnap] = useState(() =>
    resolveActiveCues(cueTimeline, liveFrameBus.get().playheadSec),
  );
  const lastCueKey = useRef('');

  useEffect(() => {
    return liveFrameBus.subscribe((snap) => {
      const t = snap.playheadSec;
      const progress = duration > 0 ? t / duration : 0;
      if (timeRef.current) {
        timeRef.current.textContent = `${formatTime(t)} / ${formatTime(duration)}`;
      }
      if (progressFillRef.current) {
        progressFillRef.current.style.width = `${Math.min(100, progress * 100)}%`;
      }
      const { current, next } = resolveActiveCues(cueTimeline, t);
      const key = `${current?.id ?? ''}|${next?.id ?? ''}`;
      if (key !== lastCueKey.current) {
        lastCueKey.current = key;
        setCueSnap({ current, next });
      }
    });
  }, [cueTimeline, duration]);

  const jumpNext = () => {
    const next = cueSnap.next;
    if (!next) return;
    setPlayhead(next.timeSec);
    liveFrameBus.publish({ playheadSec: next.timeSec });
  };

  const progress0 =
    duration > 0 ? liveFrameBus.get().playheadSec / duration : 0;

  return (
    <div className="flex h-full min-h-0 flex-col gap-1 overflow-hidden rounded-sm border border-stage-line bg-stage-panel/80 p-2">
      <div className="flex shrink-0 items-baseline justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-medium uppercase tracking-[0.24em] text-stage-accent">
            Timeline MR
          </p>
          <h2 className="truncate font-display text-sm font-bold text-white">
            {analysis?.fileName ?? '음원을 Setup에서 불러오세요'}
          </h2>
        </div>
        <div
          ref={timeRef}
          className="shrink-0 font-mono text-xs text-stage-mute tabular-nums"
        >
          {formatTime(liveFrameBus.get().playheadSec)} / {formatTime(duration)}
        </div>
      </div>

      <div className="shrink-0 space-y-1">
        <WaveformBar
          compact
          peaks={analysis?.waveform.peaks ?? []}
          durationSec={duration}
          markers={sectionMarks}
        />
        <div className="relative h-1.5 overflow-hidden rounded-sm bg-black/50">
          <div
            ref={progressFillRef}
            className="absolute inset-y-0 left-0 bg-stage-accent"
            style={{ width: `${Math.min(100, progress0 * 100)}%` }}
          />
        </div>
      </div>

      {/* 현재/다음 큐 — 재생 줄과 분리. 높이가 줄어도 글자가 아래로 넘치지 않음 */}
      <div className="grid shrink-0 grid-cols-2 gap-2">
        <CueCard
          title="현재 큐"
          cueLabel={cueSnap.current?.label}
          time={cueSnap.current?.timeSec}
        />
        <CueCard
          title="Next Cue"
          cueLabel={cueSnap.next?.label}
          time={cueSnap.next?.timeSec}
          accent
        />
      </div>

      <div className="mt-auto flex shrink-0 items-center gap-2">
        <ConsoleLitButton
          lit={playing}
          tone="accent"
          onClick={() => setPlaying(!playing)}
          className="min-w-[7rem] px-4 py-1.5 text-sm"
        >
          {playing ? '일시정지' : '재생'}
        </ConsoleLitButton>
        <ConsoleLitButton
          tone="neutral"
          onClick={jumpNext}
          disabled={!cueSnap.next}
          className="min-w-[7rem] px-4 py-1.5 text-sm disabled:opacity-40"
        >
          Next Cue
        </ConsoleLitButton>
      </div>
    </div>
  );
}

function CueCard({
  title,
  cueLabel,
  time,
  accent,
}: {
  title: string;
  cueLabel?: string;
  time?: number;
  accent?: boolean;
}) {
  return (
    <div
      className={[
        'flex min-h-[3.25rem] min-w-0 flex-col justify-center overflow-hidden rounded-sm border px-3 py-1.5',
        accent
          ? 'border-stage-accent/40 bg-stage-accent/10'
          : 'border-stage-line bg-black/25',
      ].join(' ')}
    >
      <p className="shrink-0 text-[10px] uppercase tracking-[0.2em] text-stage-mute">
        {title}
      </p>
      <p className="mt-0.5 truncate text-sm font-semibold text-white">
        {cueLabel ?? '—'}
      </p>
      <p className="mt-0.5 shrink-0 font-mono text-[11px] text-stage-mute tabular-nums">
        {time != null ? formatTime(time) : '\u00a0'}
      </p>
    </div>
  );
}
