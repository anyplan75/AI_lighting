interface Props {
  masterDimmer: number;
  crossfadeSec: number;
  responseSpeed: number;
  onMaster: (v: number) => void;
  onCrossfade: (sec: number) => void;
  onResponse: (speed: number) => void;
}

/** Live 우측 세로 페이더 3 — 마스터 디머 · XF시간 · 반응속도 */
export default function LiveFaderColumn({
  masterDimmer,
  crossfadeSec,
  responseSpeed,
  onMaster,
  onCrossfade,
  onResponse,
}: Props) {
  return (
    <aside className="flex h-full min-h-0 flex-col gap-2 border-l border-stage-line bg-black/35 px-2 py-2">
      <p className="shrink-0 text-center text-[10px] font-semibold uppercase tracking-[0.2em] text-stage-mute">
        페이더
      </p>
      <div className="grid min-h-0 flex-1 grid-cols-3 gap-1">
        <VerticalFader
          label="마스터"
          unit="%"
          display={Math.round(masterDimmer * 100)}
          value={masterDimmer}
          min={0}
          max={1}
          step={0.01}
          onChange={onMaster}
        />
        <VerticalFader
          label="XF"
          unit="s"
          display={crossfadeSec}
          displayDigits={1}
          value={crossfadeSec}
          min={0.1}
          max={3}
          step={0.1}
          onChange={onCrossfade}
        />
        <VerticalFader
          label="반응"
          unit="%"
          display={Math.round(responseSpeed * 100)}
          value={responseSpeed}
          min={0}
          max={1}
          step={0.01}
          onChange={onResponse}
        />
      </div>
    </aside>
  );
}

function VerticalFader({
  label,
  unit,
  display,
  displayDigits = 0,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  unit: string;
  display: number;
  displayDigits?: number;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  const shown =
    displayDigits > 0 ? display.toFixed(displayDigits) : String(display);

  return (
    <div className="flex min-h-0 flex-col items-center gap-1 rounded-sm border border-stage-line bg-stage-panel/80 px-1 py-2">
      <div className="shrink-0 text-[10px] uppercase tracking-wider text-stage-mute">
        {label}
      </div>
      <div className="shrink-0 rounded-sm border border-stage-line bg-black/40 px-1 py-0.5 font-mono text-xs text-white tabular-nums">
        {shown}
        <span className="text-stage-mute">{unit}</span>
      </div>
      <div className="console-v-fader-wrap relative flex min-h-0 w-full flex-1 items-center justify-center py-2">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="console-v-fader"
          aria-label={label}
        />
      </div>
    </div>
  );
}
