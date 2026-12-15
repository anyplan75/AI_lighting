import { useSessionStore } from '../../engine/sessionStore';

export default function CueEditorPanel() {
  const cueTimeline = useSessionStore((s) => s.cueTimeline);
  const updateCue = useSessionStore((s) => s.updateCue);
  const regenerateCues = useSessionStore((s) => s.regenerateCues);

  return (
    <section className="rounded-xl border border-stage-line bg-stage-panel/70 p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-stage-accent">
          큐 타임라인
        </h2>
        <button
          type="button"
          onClick={() => regenerateCues()}
          className="rounded border border-stage-line px-2 py-1 text-[11px] text-white hover:border-stage-accent"
        >
          자동 재생성
        </button>
      </div>
      <p className="mt-2 text-xs text-stage-mute">
        그룹(Wash/Spot/Bar)별 큐 · 시간·라벨·강도 수정
      </p>
      {!cueTimeline && (
        <p className="mt-4 text-sm text-stage-mute">큐가 없습니다.</p>
      )}
      {cueTimeline && (
        <ul className="mt-4 max-h-80 space-y-2 overflow-auto">
          {cueTimeline.cues.map((cue) => (
            <li
              key={cue.id}
              className="rounded border border-stage-line/80 bg-black/25 px-3 py-2 text-xs"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-stage-accent">
                  {cue.groupId}
                </span>
                <input
                  className="min-w-[10rem] flex-1 rounded border border-stage-line bg-black/40 px-2 py-1 text-white"
                  value={cue.label}
                  onChange={(e) =>
                    updateCue(cue.id, { label: e.target.value })
                  }
                />
                <label className="text-stage-mute">
                  t
                  <input
                    type="number"
                    step="0.01"
                    className="ml-1 w-20 rounded border border-stage-line bg-black/40 px-2 py-1 text-white"
                    value={Number(cue.timeSec.toFixed(2))}
                    onChange={(e) =>
                      updateCue(cue.id, {
                        timeSec: Number(e.target.value) || 0,
                      })
                    }
                  />
                </label>
                <label className="text-stage-mute">
                  I
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    max={1}
                    className="ml-1 w-16 rounded border border-stage-line bg-black/40 px-2 py-1 text-white"
                    value={Number(cue.intensity.toFixed(2))}
                    onChange={(e) =>
                      updateCue(cue.id, {
                        intensity: Math.min(
                          1,
                          Math.max(0, Number(e.target.value) || 0),
                        ),
                      })
                    }
                  />
                </label>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
