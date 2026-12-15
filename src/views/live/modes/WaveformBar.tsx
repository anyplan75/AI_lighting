interface Props {
  peaks: number[];
  progress: number; // 0–1
  markers?: number[]; // 0–1
}

export default function WaveformBar({ peaks, progress, markers = [] }: Props) {
  const w = 800;
  const h = 64;
  const mid = h / 2;
  const path = peaks
    .map((p, i) => {
      const x = (i / Math.max(1, peaks.length - 1)) * w;
      const y = p * (h * 0.45);
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${(mid - y).toFixed(1)}`;
    })
    .join(' ');
  const path2 = peaks
    .map((p, i) => {
      const x = (i / Math.max(1, peaks.length - 1)) * w;
      const y = p * (h * 0.45);
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${(mid + y).toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="h-16 w-full overflow-hidden rounded-md bg-black/40"
      preserveAspectRatio="none"
      aria-hidden
    >
      <path d={path} fill="none" stroke="rgba(56,189,248,0.55)" strokeWidth="1.5" />
      <path d={path2} fill="none" stroke="rgba(56,189,248,0.35)" strokeWidth="1.5" />
      {markers.map((m, i) => (
        <line
          key={i}
          x1={m * w}
          x2={m * w}
          y1={0}
          y2={h}
          stroke="rgba(255,255,255,0.2)"
          strokeWidth="1"
        />
      ))}
      <rect
        x={0}
        y={0}
        width={Math.min(w, Math.max(0, progress * w))}
        height={h}
        fill="rgba(56,189,248,0.12)"
      />
      <line
        x1={progress * w}
        x2={progress * w}
        y1={0}
        y2={h}
        stroke="#38bdf8"
        strokeWidth="2"
      />
    </svg>
  );
}
