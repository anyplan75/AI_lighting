/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import { useSessionStore } from '../../engine/sessionStore';
import { formatTimecode } from '../../timecode/timecode';
import { clockStatusLabel, useTcClockText } from '../../hooks/useTcClockText';

/**
 * Live 타임코드 줄 — 시계·소스 상태·현재/다음 큐·GO·수동 해제만.
 * 타임라인·채널·주파수 편집은 Setup에만 있다.
 */
export default function TimecodeLiveStrip() {
  const enabled = useSessionStore((s) => s.tcShow.settings.enabled);
  const source = useSessionStore((s) => s.tcShow.settings.source);
  const fps = useSessionStore((s) => s.tcShow.settings.fps);
  const cues = useSessionStore((s) => s.tcShow.cues);
  const status = useSessionStore((s) => s.tcStatus);
  const tcCommand = useSessionStore((s) => s.tcCommand);
  const clockRef = useTcClockText();
  if (!enabled) return null;

  const current = cues.find((c) => c.id === status.currentCueId);
  const next = cues.find((c) => c.id === status.nextCueId);
  const lost = status.clockStatus.startsWith('lost');

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-stage-line bg-stage-panel/90 px-3 py-1 text-[11px]">
      <span className="text-[10px] uppercase tracking-[0.2em] text-stage-mute">TC</span>
      <span ref={clockRef} className="font-mono text-sm text-white tabular-nums">
        {formatTimecode(status.tcSec, fps)}
      </span>
      <span className={lost ? 'rounded bg-red-500/25 px-1.5 text-red-200' : 'text-stage-mute'}>
        {clockStatusLabel(status, source)}
      </span>
      {status.score?.title && (
        <span className="min-w-0 max-w-40 truncate text-stage-mute">{status.score.title}</span>
      )}
      <span className="min-w-0 truncate text-white">
        현재 <b>{current?.name ?? '—'}</b>
        <span className="text-stage-mute"> → 다음 </span>
        <b>{next?.name ?? '—'}</b>
      </span>
      {source === 'internal' && (
        <span className="ml-auto flex gap-1">
          <button
            type="button"
            className="rounded-sm border border-stage-line px-3 py-1 text-white"
            onClick={() => tcCommand(status.clockStatus === 'internal' ? 'stop' : 'play')}
          >
            {status.clockStatus === 'internal' ? '정지' : '재생'}
          </button>
        </span>
      )}
      {source === 'score' && (
        <button
          type="button"
          className="ml-auto rounded-sm border border-stage-line px-3 py-1 text-white"
          onClick={() => tcCommand(status.score?.halted ? 'play' : 'stop')}
        >
          {status.score?.halted ? '스코어 따라가기' : '멈춤'}
        </button>
      )}
      <button
        type="button"
        className={`${source === 'internal' || source === 'score' ? '' : 'ml-auto '}rounded-sm border border-stage-accent px-3 py-1 font-semibold text-white`}
        onClick={() => tcCommand('go')}
        disabled={!next}
      >
        GO
      </button>
      {status.manualLocked && (
        <button
          type="button"
          className="rounded-sm border border-amber-400 px-3 py-1 text-amber-200"
          onClick={() => tcCommand('releaseManual')}
        >
          수동 우선 중 · 해제
        </button>
      )}
    </div>
  );
}
