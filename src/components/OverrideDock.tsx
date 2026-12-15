import type { OverridePad } from '../engine/types';

interface Props {
  pads: OverridePad[];
  activeId: string | null;
  masterDimmer: number;
  onPad: (id: string | null) => void;
  onMaster: (value: number) => void;
}

export default function OverrideDock({
  pads,
  activeId,
  masterDimmer,
  onPad,
  onMaster,
}: Props) {
  return (
    <div className="rounded-xl border border-stage-line bg-stage-panel/70 p-4 backdrop-blur">
      <div className="mb-3 flex items-end justify-between gap-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-stage-mute">
            Override
          </div>
          <p className="mt-1 text-xs text-stage-mute/80">
            패드만 표시 · 채널 주소·수치 세팅은 숨김
          </p>
        </div>
        <div className="flex min-w-[14rem] flex-col gap-1">
          <div className="flex items-center justify-between text-xs text-stage-mute">
            <span>마스터 디머</span>
            <span className="font-mono text-white">
              {Math.round(masterDimmer * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(masterDimmer * 100)}
            onChange={(e) => onMaster(Number(e.target.value) / 100)}
            className="h-2 w-full cursor-pointer accent-stage-accent"
            aria-label="마스터 디머"
          />
        </div>
      </div>
      <div className="grid grid-cols-4 gap-2 md:grid-cols-8">
        {pads.map((pad) => {
          const on = pad.id === activeId;
          return (
            <button
              key={pad.id}
              type="button"
              onClick={() => onPad(on ? null : pad.id)}
              className={[
                'aspect-[4/3] rounded-md border text-sm font-bold tracking-wider transition',
                on
                  ? 'border-stage-accent bg-stage-accent text-black'
                  : 'border-stage-line bg-black/30 text-white hover:border-stage-mute',
              ].join(' ')}
            >
              {pad.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
