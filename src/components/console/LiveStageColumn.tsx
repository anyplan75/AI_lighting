import LiveStageCanvas from '../../stage/LiveStageCanvas';
import type { LiveMode } from '../../engine/types';

interface BandProps {
  active?: boolean;
}

/** Live 중앙 상단 — 가로로 넓은 2D 무대 */
export function LiveStageBand({ active = true }: BandProps) {
  return (
    <div className="h-full min-h-0 overflow-hidden border-b border-stage-line bg-black/40">
      <LiveStageCanvas compact active={active} />
    </div>
  );
}

interface StripProps {
  activeMode: LiveMode;
  crossfadeSec: number;
  crossfadeActive: boolean;
  safeLook: boolean;
  blackout: boolean;
  hold: boolean;
  overrideLabel: string | null;
  lookHint: string;
}

/** 무대 아래 한 줄 — 우선순위·룩·XF·오버라이드 요약 (설정 아님) */
export function LiveLookStrip({
  activeMode,
  crossfadeSec,
  crossfadeActive,
  safeLook,
  blackout,
  hold,
  overrideLabel,
  lookHint,
}: StripProps) {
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
    <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b border-stage-line bg-stage-panel/90 px-3 py-1 text-[11px]">
      <Chip label="우선순위" value={priority} accent={blackout || safeLook} />
      <Chip label="룩" value={lookHint} />
      <Chip
        label="XF"
        value={`${crossfadeSec.toFixed(1)}s${crossfadeActive ? ' · 진행중' : ''}`}
      />
      <Chip
        label="오버라이드"
        value={overrideLabel ?? '해제'}
        accent={!!overrideLabel}
      />
    </div>
  );
}

function Chip({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className="flex items-baseline gap-1.5">
      <span className="uppercase tracking-wider text-stage-mute">{label}</span>
      <span
        className={[
          'font-mono tabular-nums',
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

/** 이전 좌측 칸 이름 — 상단 무대 밴드로 연결 */
export default function LiveStageColumn(props: StripProps) {
  return (
    <aside className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1">
        <LiveStageBand />
      </div>
      <LiveLookStrip {...props} />
    </aside>
  );
}
