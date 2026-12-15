import type { LiveMode } from '../engine/types';
import ConsoleLitButton from './console/ConsoleLitButton';

const MODES: Array<{ id: LiveMode; label: string; short: string }> = [
  { id: 'timeline', label: '타임라인 MR', short: 'MR' },
  { id: 'section', label: '섹션 라이브', short: '섹션' },
  { id: 'reactive', label: '실시간 반응', short: '실시간' },
];

interface Props {
  active: LiveMode;
  onChange: (mode: LiveMode) => void;
  /** 상태바용 콤팩트 */
  compact?: boolean;
}

export default function ModeTabs({ active, onChange, compact }: Props) {
  return (
    <div
      className={['flex gap-1.5', compact ? '' : 'gap-2'].join(' ')}
      role="tablist"
      aria-label="라이브 모드"
    >
      {MODES.map((m) => {
        const selected = m.id === active;
        return (
          <ConsoleLitButton
            key={m.id}
            role="tab"
            aria-selected={selected}
            lit={selected}
            tone="accent"
            onClick={() => onChange(m.id)}
            className={
              compact
                ? 'min-w-[4.5rem] px-2.5 py-2 text-xs'
                : 'min-w-[9rem] px-4 py-3 text-left text-sm'
            }
          >
            {compact ? (
              m.short
            ) : (
              <>
                <div>{m.label}</div>
              </>
            )}
          </ConsoleLitButton>
        );
      })}
    </div>
  );
}
