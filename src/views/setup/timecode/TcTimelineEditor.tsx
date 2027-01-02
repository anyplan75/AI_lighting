/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import { useRef, useState } from 'react';
import { useSessionStore } from '../../../engine/sessionStore';
import { makeCue } from '../../../timecode/show';
import { formatTimecode, snapToFrame } from '../../../timecode/timecode';
import type { TcCue } from '../../../timecode/types';
import { useTcClockText } from '../../../hooks/useTcClockText';

const ZOOMS = [5, 10, 20, 50, 100];

const TRIGGER_COLOR: Record<TcCue['trigger'], string> = {
  time: 'bg-sky-500/70 border-sky-300',
  follow: 'bg-emerald-500/70 border-emerald-300',
  go: 'bg-amber-500/70 border-amber-300',
};

interface Props {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}

/**
 * Setup 전용 타임라인 편집기 (Live에는 없다).
 * - 빈 곳을 두 번 누르면 그 시각에 큐를 넣는다
 * - 큐 막대를 끌면 시각이 바뀐다(손을 뗄 때 프레임에 맞춰 저장)
 * - 눈금을 누르면 그 위치로 이동(locate)
 */
export default function TcTimelineEditor({ selectedId, onSelect }: Props) {
  const show = useSessionStore((s) => s.tcShow);
  const updateTcCue = useSessionStore((s) => s.updateTcCue);
  const addTcCue = useSessionStore((s) => s.addTcCue);
  const tcCommand = useSessionStore((s) => s.tcCommand);
  const [zoom, setZoom] = useState(20);
  const [drag, setDrag] = useState<{ id: string; startX: number; startSec: number; sec: number } | null>(null);
  const laneRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const { fps, lengthSec } = show.settings;
  const width = Math.max(600, lengthSec * zoom);

  useTcClockText((sec) => {
    if (headRef.current) headRef.current.style.left = `${sec * zoom}px`;
  });

  const secAt = (clientX: number) => {
    const rect = laneRef.current?.getBoundingClientRect();
    if (!rect) return 0;
    return snapToFrame(Math.max(0, (clientX - rect.left) / zoom), fps);
  };

  const ticks: number[] = [];
  const step = zoom >= 50 ? 1 : zoom >= 20 ? 5 : zoom >= 10 ? 10 : 30;
  for (let t = 0; t <= lengthSec; t += step) ticks.push(t);

  return (
    <div className="rounded border border-stage-line/80 bg-black/25 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] uppercase tracking-wider text-stage-mute">
          타임라인 · 빈 곳 두 번 눌러 큐 추가 · 막대를 끌어 시각 이동 · 눈금 눌러 위치 이동
        </p>
        <label className="text-[11px] text-stage-mute">
          확대
          <select
            className="ml-1 rounded border border-stage-line bg-black/40 px-1 py-0.5 text-white"
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
          >
            {ZOOMS.map((z) => (
              <option key={z} value={z}>
                {z}px/초
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="mt-2 overflow-x-auto">
        <div className="relative" style={{ width }}>
          <div
            className="relative h-5 cursor-pointer border-b border-stage-line text-[10px] text-stage-mute"
            onClick={(e) => tcCommand('locate', secAt(e.clientX))}
          >
            {ticks.map((t) => (
              <span key={t} className="absolute top-0 border-l border-stage-line/60 pl-0.5 font-mono" style={{ left: t * zoom }}>
                {formatTimecode(t, fps).slice(3, 8)}
              </span>
            ))}
          </div>
          <div
            ref={laneRef}
            className="relative h-16 bg-black/30"
            onDoubleClick={(e) => {
              if (e.target !== e.currentTarget) return;
              const cue = makeCue('CUE', secAt(e.clientX));
              addTcCue(cue);
              onSelect(cue.id);
            }}
            onPointerMove={(e) => {
              if (!drag) return;
              const sec = snapToFrame(Math.max(0, drag.startSec + (e.clientX - drag.startX) / zoom), fps);
              setDrag({ ...drag, sec });
            }}
            onPointerUp={() => {
              if (!drag) return;
              if (drag.sec !== drag.startSec) updateTcCue(drag.id, { timeSec: drag.sec });
              setDrag(null);
            }}
            onPointerCancel={() => setDrag(null)}
          >
            {show.cues.map((cue, i) => {
              const sec = drag?.id === cue.id ? drag.sec : cue.timeSec;
              const next = show.cues[i + 1];
              // 막대 길이 = 다음 큐까지 (마지막 큐는 Delay+Fade+Duration, 최소 1초)
              const span = cue.delaySec + cue.fadeSec + cue.durationSec;
              const until = next ? next.timeSec - sec : Math.max(1, span);
              const w = Math.max(6, until * zoom);
              return (
                <div
                  key={cue.id}
                  role="button"
                  tabIndex={0}
                  title={`${cue.name} · ${formatTimecode(sec, fps)} · ${cue.trigger}`}
                  className={[
                    'absolute top-2 h-12 cursor-grab touch-none overflow-hidden rounded-sm border px-1 text-[10px] leading-tight text-white',
                    TRIGGER_COLOR[cue.trigger],
                    selectedId === cue.id ? 'ring-2 ring-white' : '',
                  ].join(' ')}
                  style={{ left: sec * zoom, width: w }}
                  onPointerDown={(e) => {
                    (e.currentTarget.parentElement as HTMLElement).setPointerCapture?.(e.pointerId);
                    onSelect(cue.id);
                    setDrag({ id: cue.id, startX: e.clientX, startSec: cue.timeSec, sec: cue.timeSec });
                  }}
                >
                  <div className="truncate font-semibold">{cue.name}</div>
                  <div className="truncate font-mono opacity-80">{formatTimecode(sec, fps)}</div>
                  <div className="truncate opacity-80">{cue.mode === 'timecode' ? 'TC' : cue.mode === 'audio' ? '음향' : '혼합'}</div>
                </div>
              );
            })}
            <div ref={headRef} className="pointer-events-none absolute inset-y-0 w-px bg-red-500" />
          </div>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-3 text-[10px] text-stage-mute">
        <span><i className="mr-1 inline-block h-2 w-2 bg-sky-500" />Time(시각)</span>
        <span><i className="mr-1 inline-block h-2 w-2 bg-emerald-500" />Follow(앞 큐 끝나면)</span>
        <span><i className="mr-1 inline-block h-2 w-2 bg-amber-500" />Go(수동)</span>
      </div>
    </div>
  );
}
