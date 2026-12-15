import { useMemo, useRef, useState } from 'react';
import { useSessionStore } from '../../../engine/sessionStore';

const RATES = [0.5, 1, 2] as const;

/** 모드2 — 구간 대형 카드 · LOOP · JUMP · TAP TEMPO · 배율 */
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
    <div className="flex h-full min-h-[300px] flex-col gap-5 rounded-xl border border-stage-line/80 bg-gradient-to-b from-stage-panel/90 to-stage-bg/40 px-5 py-6 shadow-[0_20px_60px_rgba(0,0,0,0.35)]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.28em] text-stage-accent">
            Section Live
          </p>
          <h2 className="mt-1 font-display text-3xl font-bold text-white">
            {active?.label ?? '구간 없음'}
          </h2>
        </div>
        <div className="font-mono text-sm text-stage-mute">BPM {bpm}</div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {sections.length === 0 && (
          <p className="col-span-full text-sm text-stage-mute">
            Setup에서 음원을 분석하면 구간 카드가 나타납니다.
          </p>
        )}
        {sections.map((sec) => {
          const isActive = sec.id === (active?.id ?? '');
          const isLoop = loopEnabled && loopSectionId === sec.id;
          return (
            <button
              key={sec.id}
              type="button"
              onClick={() => jumpToSection(sec.id)}
              className={[
                'min-h-[7.5rem] rounded-lg border px-3 py-4 text-left transition',
                isActive
                  ? 'border-stage-accent bg-stage-accent/20 shadow-[0_0_0_1px_rgba(56,189,248,0.35)]'
                  : 'border-stage-line bg-black/30 hover:border-stage-mute',
              ].join(' ')}
            >
              <div className="text-xs uppercase tracking-[0.16em] text-stage-mute">
                JUMP
              </div>
              <div className="mt-2 font-display text-2xl font-bold text-white">
                {sec.label}
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-stage-mute">
                <span>E {(sec.energy * 100).toFixed(0)}%</span>
                {isLoop && <span className="text-stage-accent">LOOP</span>}
              </div>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => setPlaying(!playing)}
          className="rounded-md border border-stage-accent bg-stage-accent/20 px-5 py-3 text-sm font-semibold text-stage-accent hover:bg-stage-accent hover:text-black"
        >
          {playing ? '일시정지' : '재생'}
        </button>
        <button
          type="button"
          onClick={() => {
            if (!active) return;
            if (loopEnabled && loopSectionId === active.id) {
              setLoop(false, null);
            } else {
              setLoop(true, active.id);
            }
          }}
          className={[
            'rounded-md border px-5 py-3 text-sm font-semibold',
            loopEnabled
              ? 'border-stage-accent bg-stage-accent text-black'
              : 'border-stage-line text-white hover:border-stage-accent',
          ].join(' ')}
        >
          LOOP
        </button>
        <button
          type="button"
          onClick={onTapTempo}
          className={[
            'rounded-md border px-5 py-3 text-sm font-semibold transition',
            tapFlash
              ? 'border-stage-accent bg-stage-accent text-black'
              : 'border-stage-line text-white hover:border-stage-accent',
          ].join(' ')}
        >
          TAP TEMPO
        </button>
        <div className="flex overflow-hidden rounded-md border border-stage-line">
          {RATES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setPlaybackRate(r)}
              className={[
                'px-4 py-3 text-sm font-semibold',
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
