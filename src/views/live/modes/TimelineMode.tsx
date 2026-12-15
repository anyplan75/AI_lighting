import { resolveActiveCues } from '../../../cues/timeline';
import { useSessionStore } from '../../../engine/sessionStore';
import WaveformBar from './WaveformBar';

function formatTime(sec: number): string {
  if (!Number.isFinite(sec)) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

/** 모드1 — 대형 진행바·파형·현재 큐·Next Cue만 (세팅 비노출) */
export default function TimelineMode() {
  const analysis = useSessionStore((s) => s.analysis);
  const cueTimeline = useSessionStore((s) => s.cueTimeline);
  const playheadSec = useSessionStore((s) => s.playheadSec);
  const playing = useSessionStore((s) => s.playing);
  const setPlaying = useSessionStore((s) => s.setPlaying);
  const setPlayhead = useSessionStore((s) => s.setPlayhead);

  const duration = analysis?.durationSec ?? 0;
  const progress = duration > 0 ? playheadSec / duration : 0;
  const { current, next } = resolveActiveCues(cueTimeline, playheadSec);
  const sectionMarks =
    analysis?.sections.map((s) =>
      duration > 0 ? s.startSec / duration : 0,
    ) ?? [];

  const jumpNext = () => {
    if (!next) return;
    setPlayhead(next.timeSec);
  };

  return (
    <div className="flex h-full min-h-[300px] flex-col justify-center gap-6 rounded-xl border border-stage-line/80 bg-gradient-to-b from-stage-panel/90 to-stage-bg/40 px-6 py-8 shadow-[0_20px_60px_rgba(0,0,0,0.35)]">
      <div className="text-center">
        <p className="text-xs font-medium uppercase tracking-[0.28em] text-stage-accent">
          Timeline MR
        </p>
        <h2 className="mt-2 font-display text-3xl font-bold text-white md:text-4xl">
          {analysis?.fileName ?? '음원을 Setup에서 불러오세요'}
        </h2>
      </div>

      <div className="space-y-3">
        <WaveformBar
          peaks={analysis?.waveform.peaks ?? []}
          progress={progress}
          markers={sectionMarks}
        />
        <div className="relative h-4 overflow-hidden rounded-full bg-black/50">
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-stage-accent transition-[width] duration-100"
            style={{ width: `${Math.min(100, progress * 100)}%` }}
          />
        </div>
        <div className="flex justify-between font-mono text-xs text-stage-mute">
          <span>{formatTime(playheadSec)}</span>
          <span>{formatTime(duration)}</span>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <CueCard title="현재 큐" cueLabel={current?.label} time={current?.timeSec} />
        <CueCard title="Next Cue" cueLabel={next?.label} time={next?.timeSec} accent />
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => setPlaying(!playing)}
          className="min-w-[10rem] rounded-md border border-stage-accent bg-stage-accent/20 px-6 py-3 text-base font-semibold text-stage-accent transition hover:bg-stage-accent hover:text-black"
        >
          {playing ? '일시정지' : '재생'}
        </button>
        <button
          type="button"
          onClick={jumpNext}
          disabled={!next}
          className="min-w-[10rem] rounded-md border border-stage-line bg-black/30 px-6 py-3 text-base font-semibold text-white transition hover:border-stage-accent disabled:opacity-40"
        >
          Next Cue
        </button>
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
        'rounded-lg border px-4 py-4',
        accent
          ? 'border-stage-accent/40 bg-stage-accent/10'
          : 'border-stage-line bg-black/25',
      ].join(' ')}
    >
      <p className="text-[11px] uppercase tracking-[0.2em] text-stage-mute">
        {title}
      </p>
      <p className="mt-2 text-lg font-semibold text-white">
        {cueLabel ?? '—'}
      </p>
      <p className="mt-1 font-mono text-xs text-stage-mute">
        {time != null ? formatTime(time) : ''}
      </p>
    </div>
  );
}
