import StagePreviewCanvas from '../../views/setup/StagePreviewCanvas';
import type { LiveMode } from '../../engine/types';

interface Props {
  activeMode: LiveMode;
  crossfadeSec: number;
  crossfadeActive: boolean;
  safeLook: boolean;
  blackout: boolean;
  hold: boolean;
  overrideLabel: string | null;
  lookHint: string;
}

/** Live 좌측 ~28% — 무대 모니터 + 룩/XF/오버라이드 요약 */
export default function LiveStageColumn({
  activeMode,
  crossfadeSec,
  crossfadeActive,
  safeLook,
  blackout,
  hold,
  overrideLabel,
  lookHint,
}: Props) {
  const priority = blackout
    ? 'BLACKOUT'
    : safeLook
      ? 'SAFE LOOK'
      : hold
        ? 'HOLD'
        : overrideLabel
          ? `OVERRIDE ${overrideLabel}`
          : `MODE · ${modeLabel(activeMode)}`;

  return (
    <aside className="flex h-full min-h-0 flex-col gap-2 border-r border-stage-line bg-black/30 p-2">
      <div className="min-h-0 flex-1 overflow-hidden rounded-sm border border-stage-line">
        <StagePreviewCanvas compact />
      </div>

      <div className="shrink-0 space-y-1.5 rounded-sm border border-stage-line bg-stage-panel/90 p-2">
        <Row label="우선순위" value={priority} accent={blackout || safeLook} />
        <Row
          label="룩"
          value={lookHint}
        />
        <Row
          label="XF"
          value={`${crossfadeSec.toFixed(1)}s${crossfadeActive ? ' · 진행중' : ''}`}
        />
        <Row
          label="오버라이드"
          value={overrideLabel ?? '해제'}
          accent={!!overrideLabel}
        />
      </div>
    </aside>
  );
}

function Row({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-2 text-[11px]">
      <span className="uppercase tracking-wider text-stage-mute">{label}</span>
      <span
        className={[
          'truncate font-mono tabular-nums',
          accent ? 'text-stage-accent' : 'text-white',
        ].join(' ')}
      >
        {value}
      </span>
    </div>
  );
}

function modeLabel(mode: LiveMode): string {
  if (mode === 'timeline') return '타임라인 MR';
  if (mode === 'section') return '섹션';
  return '실시간';
}
