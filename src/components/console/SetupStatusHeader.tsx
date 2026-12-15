interface Props {
  artnet: boolean;
  osc: boolean;
  http: boolean;
  frames: number;
  packets: number;
  outputProfile: string;
  outputMode: string;
  consoleTarget: string;
}

/** Setup 상단 상태 배지 */
export default function SetupStatusHeader({
  artnet,
  osc,
  http,
  frames,
  packets,
  outputProfile,
  outputMode,
  consoleTarget,
}: Props) {
  return (
    <header className="shrink-0 border-b border-stage-line bg-black/50 px-4 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-sm font-bold tracking-wide text-white">
            Setup & Stage
          </h1>
          <p className="text-[11px] text-stage-mute">
            Live와 IPC 동기화 · 세팅은 여기서만
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <Badge on={artnet} label="Art-Net" />
          <Badge on={osc} label="OSC" />
          <Badge on={http} label="HTTP" />
          <span className="rounded-sm border border-stage-line bg-stage-panel px-2 py-1 font-mono text-stage-mute tabular-nums">
            frames {frames} · packets {packets}
          </span>
          <span className="rounded-sm border border-stage-line bg-stage-panel px-2 py-1 text-stage-mute">
            {outputProfile} · {outputMode}
            {consoleTarget !== 'none' ? ` / ${consoleTarget}` : ''}
          </span>
        </div>
      </div>
    </header>
  );
}

function Badge({ label, on }: { label: string; on: boolean }) {
  return (
    <span
      className={[
        'rounded-sm border px-2 py-1 font-semibold tracking-wider',
        on
          ? 'border-stage-safe/50 bg-stage-safe/10 text-stage-safe'
          : 'border-stage-line text-stage-mute',
      ].join(' ')}
    >
      {label} {on ? 'ON' : '—'}
    </span>
  );
}
