import type { OverridePad } from '../engine/types';
import ConsoleLitButton from './console/ConsoleLitButton';

interface Props {
  pads: OverridePad[];
  activeId: string | null;
  onPad: (id: string | null) => void;
}

/** Live 하단 오버라이드 8패드 (마스터 디머는 우측 페이더) */
export default function OverrideDock({ pads, activeId, onPad }: Props) {
  return (
    <div className="shrink-0 border-t border-stage-line bg-black/45 px-3 pb-2 pt-2">
      <div className="mb-1.5 flex items-center justify-between">
        <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-stage-mute">
          Override
        </div>
        <p className="text-[10px] text-stage-mute/80">
          패드만 · 채널 주소·세팅 수치 숨김
        </p>
      </div>
      <div className="grid grid-cols-8 gap-1.5">
        {pads.map((pad) => {
          const on = pad.id === activeId;
          return (
            <ConsoleLitButton
              key={pad.id}
              lit={on}
              tone="accent"
              onClick={() => onPad(on ? null : pad.id)}
              className="min-h-[3.25rem] text-sm font-bold tracking-wider"
            >
              {pad.label}
            </ConsoleLitButton>
          );
        })}
      </div>
    </div>
  );
}
