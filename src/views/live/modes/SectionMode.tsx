import { useMemo, useRef, useState } from 'react';
import { useSessionStore } from '../../../engine/sessionStore';
import ConsoleLitButton from '../../../components/console/ConsoleLitButton';

const RATES = [0.5, 1, 2] as const;

/** 모드2 — 구간 JUMP · LOOP · TAP · 배율 (밀도↑) */
export default function SectionMode() {
  const analysis = useSessionStore((s) => s.analysis);
  const activeSectionId = useSessionStore((s) => s.activeSectionId);
  const loopEnabled = useSessionStore((s) => s.loopEnabled);
  const loopSectionId = useSessionStore((s) => s.loopSectionId);
  const playbackRate = useSessionStore((s) => s.playbackRate);
  const bpm = useSessionStore((s) => s.bpm);
  const playing = useSessionStore((s) => s.playing);
  const jumpToSection = useSessionStore((s) => s.jumpToSection);
  const setLoop = useSessionStore((s) => s.setLoop);
  const setPlaybackRate = useSessionStore((s) => s.setPlaybackRate);
  const setBpm = useSessionStore((s) => s.setBpm);
  const setPlaying = useSessionStore((s) => s.setPlaying);

  const tapTimes = useRef<number[]>([]);
  const [tapFlash, setTapFlash] = useState(false);

  const sections = analysis?.sections ?? [];

  const active = useMemo(
    () => sections.find((s) => s.id === activeSectionId) ?? sections[0],
    [sections, activeSectionId],
  );

  const onTapTempo = () => {
    const now = performance.now();
    tapTimes.current.push(now);
    tapTimes.current = tapTimes.current.filter((t) => now - t < 3000);
    setTapFlash(true);
    window.setTimeout(() => setTapFlash(false), 120);
    if (tapTimes.current.length < 2) return;
    const intervals: number[] = [];
    for (let i = 1; i < tapTimes.current.length; i++) {
      intervals.push(tapTimes.current[i]! - tapTimes.current[i - 1]!);
    }
    const avg =
      intervals.reduce((a, b) => a + b, 0) / Math.max(1, intervals.length);
    if (avg > 0) {
      const nextBpm = Math.round(60000 / avg);
      if (nextBpm >= 40 && nextBpm <= 240) setBpm(nextBpm);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-1.5 overflow-hidden rounded-sm border border-stage-line bg-stage-panel/80 p-2">
      <div className="flex shrink-0 flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-[10px] font-medium uppercase tracking-[0.24em] text-stage-accent">
            Section Live
          </p>
          <h2 className="mt-0.5 font-display text-base font-bold text-white">
            {active?.label ?? '구간 없음'}
          </h2>
        </div>
        <div className="font-mono text-xs text-stage-mute tabular-nums">
          BPM {bpm}
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-2 gap-1.5 overflow-hidden md:grid-cols-4">
        {sections.length === 0 && (
          <p className="col-span-full self-center text-sm text-stage-mute">
            Setup에서 음원을 분석하면 구간 카드가 나타납니다.
          </p>
        )}
        {sections.map((sec) => {
          const isActive = sec.id === (active?.id ?? '');
          const isLoop = loopEnabled && loopSectionId === sec.id;
          return (
            <ConsoleLitButton
              key={sec.id}
              lit={isActive}
              tone="accent"
              onClick={() => jumpToSection(sec.id)}
              className="flex min-h-0 flex-col items-stretch justify-between px-2.5 py-2 text-left"
            >
              <div className="text-[10px] uppercase tracking-[0.16em] opacity-70">
                JUMP
              </div>
              <div className="mt-1 truncate font-display text-lg font-bold">
                {sec.label}
              </div>
              <div className="mt-1 flex items-center justify-between text-[10px] opacity-70 tabular-nums">
                <span>E {(sec.energy * 100).toFixed(0)}%</span>
                {isLoop && <span>LOOP</span>}
              </div>
            </ConsoleLitButton>
          );
        })}
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
        <ConsoleLitButton
          lit={playing}
          tone="accent"
          onClick={() => setPlaying(!playing)}
          className="px-4 py-2.5 text-sm"
        >
          {playing ? '일시정지' : '재생'}
        </ConsoleLitButton>
        <ConsoleLitButton
          lit={loopEnabled}
          tone="accent"
          onClick={() => {
            if (!active) return;
            if (loopEnabled && loopSectionId === active.id) {
              setLoop(false, null);
            } else {
              setLoop(true, active.id);
            }
          }}
          className="px-4 py-2.5 text-sm"
        >
          LOOP
        </ConsoleLitButton>
        <ConsoleLitButton
          lit={tapFlash}
          tone="accent"
          onClick={onTapTempo}
          className="px-4 py-2.5 text-sm"
        >
          TAP TEMPO
        </ConsoleLitButton>
        <div className="flex overflow-hidden rounded-sm border border-stage-line">
          {RATES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setPlaybackRate(r)}
              className={[
                'px-3 py-2.5 text-sm font-semibold tabular-nums',
                playbackRate === r
                  ? 'bg-stage-accent text-black'
                  : 'bg-black/30 text-white hover:bg-black/50',
              ].join(' ')}
            >
              {r}x
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
