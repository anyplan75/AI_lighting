interface Props {
  bpm: number;
  syncSource: string;
  outputProfile: string;
}

export default function StatusBadges({ bpm, syncSource, outputProfile }: Props) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="live-badge">
        BPM <strong>{bpm}</strong>
      </span>
      <span className="live-badge">
        싱크 <strong>{syncSource}</strong>
      </span>
      <span className="live-badge">
        출력 <strong>{outputProfile}</strong>
      </span>
    </div>
  );
}
