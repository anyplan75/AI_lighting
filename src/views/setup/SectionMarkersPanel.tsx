import type { SectionLabel } from '../../audio/types';
import { useSessionStore } from '../../engine/sessionStore';

const LABELS: SectionLabel[] = [
  'Intro',
  'Verse',
  'Chorus',
  'Bridge',
  'Build',
  'Drop',
  'Outro',
  'Other',
];

export default function SectionMarkersPanel() {
  const analysis = useSessionStore((s) => s.analysis);
  const patchSection = useSessionStore((s) => s.patchSection);
  const regenerateCues = useSessionStore((s) => s.regenerateCues);

  if (!analysis) {
    return (
      <section className="rounded-sm border border-stage-line bg-stage-panel/70 p-5">
        <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-stage-accent">
          섹션 마커
        </h2>
        <p className="mt-3 text-sm text-stage-mute">음원을 먼저 분석하세요.</p>
      </section>
    );
  }

  return (
    <section className="rounded-sm border border-stage-line bg-stage-panel/70 p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-stage-accent">
          섹션 마커
        </h2>
        <button
          type="button"
          onClick={() => regenerateCues()}
          className="rounded border border-stage-line px-2 py-1 text-[11px] text-white hover:border-stage-accent"
        >
          마커 반영 후 큐 재생성
        </button>
      </div>
      <ul className="mt-4 max-h-72 space-y-2 overflow-auto">
        {analysis.sections.map((sec) => (
          <li
            key={sec.id}
            className="rounded border border-stage-line/80 bg-black/25 px-3 py-2"
          >
            <div className="flex flex-wrap items-center gap-2">
              <select
                className="rounded border border-stage-line bg-black/40 px-2 py-1 text-xs text-white"
                value={sec.label}
                onChange={(e) =>
                  patchSection(sec.id, {
                    label: e.target.value as SectionLabel,
                  })
                }
              >
                {LABELS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
              <label className="text-[11px] text-stage-mute">
                시작
                <input
                  type="number"
                  step="0.1"
                  className="ml-1 w-20 rounded border border-stage-line bg-black/40 px-2 py-1 text-xs text-white"
                  value={Number(sec.startSec.toFixed(2))}
                  onChange={(e) =>
                    patchSection(sec.id, {
                      startSec: Number(e.target.value) || 0,
                    })
                  }
                />
              </label>
              <label className="text-[11px] text-stage-mute">
                끝
                <input
                  type="number"
                  step="0.1"
                  className="ml-1 w-20 rounded border border-stage-line bg-black/40 px-2 py-1 text-xs text-white"
                  value={Number(sec.endSec.toFixed(2))}
                  onChange={(e) =>
                    patchSection(sec.id, {
                      endSec: Number(e.target.value) || 0,
                    })
                  }
                />
              </label>
              <span className="text-[11px] text-stage-mute">
                E {(sec.energy * 100).toFixed(0)}%
              </span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
