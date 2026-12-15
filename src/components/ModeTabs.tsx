import type { LiveMode } from '../engine/types';

const MODES: Array<{ id: LiveMode; label: string; hint: string }> = [
  { id: 'timeline', label: '타임라인 MR', hint: '큐·마커 주행' },
  { id: 'section', label: '섹션 라이브', hint: '구간 점프' },
  { id: 'reactive', label: '실시간 반응', hint: '오디오 게이트' },
];

interface Props {
  active: LiveMode;
  onChange: (mode: LiveMode) => void;
}

export default function ModeTabs({ active, onChange }: Props) {
  return (
    <div className="flex gap-2" role="tablist" aria-label="라이브 모드">
      {MODES.map((m) => {
        const selected = m.id === active;
        return (
          <button
            key={m.id}
            role="tab"
            aria-selected={selected}
            type="button"
            onClick={() => onChange(m.id)}
            className={[
              'min-w-[9.5rem] rounded-md border px-4 py-3 text-left transition',
              selected
                ? 'border-stage-accent bg-stage-accent/15 text-white shadow-[inset_0_0_0_1px_rgba(232,163,23,0.35)]'
                : 'border-stage-line bg-stage-panel/60 text-stage-mute hover:border-stage-mute hover:text-white',
            ].join(' ')}
          >
            <div className="text-sm font-semibold tracking-wide">{m.label}</div>
            <div className="mt-0.5 text-[11px] opacity-70">{m.hint}</div>
          </button>
        );
      })}
    </div>
  );
}
