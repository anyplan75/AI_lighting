import { useSessionStore } from '../../../engine/sessionStore';

/** 모드3 — FFT 저/중/고 + 프리셋 원터치 (Threshold 세부는 Setup) */
export default function ReactiveMode() {
  const fftBands = useSessionStore((s) => s.fftBands);
  const reactiveLevel = useSessionStore((s) => s.reactiveLevel);
  const presets = useSessionStore((s) => s.reactivePresets);
  const reactivePresetId = useSessionStore((s) => s.reactivePresetId);
  const setReactivePreset = useSessionStore((s) => s.setReactivePreset);
  const playing = useSessionStore((s) => s.playing);
  const setPlaying = useSessionStore((s) => s.setPlaying);
  const audioFileName = useSessionStore((s) => s.audioFileName);

  const active = presets.find((p) => p.id === reactivePresetId) ?? presets[0];

  return (
    <div className="flex h-full min-h-[300px] flex-col gap-6 rounded-xl border border-stage-line/80 bg-gradient-to-b from-stage-panel/90 to-stage-bg/40 px-6 py-8 shadow-[0_20px_60px_rgba(0,0,0,0.35)]">
      <div className="text-center">
        <p className="text-xs font-medium uppercase tracking-[0.28em] text-stage-accent">
          Reactive Live
        </p>
        <h2 className="mt-2 font-display text-3xl font-bold text-white md:text-4xl">
          {active?.label ?? '반응 프리셋'}
        </h2>
        <p className="mt-2 text-sm text-stage-mute">
          {audioFileName
            ? '게이트가 켜진 실시간 FFT 반응'
            : 'Setup에서 음원을 불러오면 마이크/파일 FFT가 연결됩니다'}
        </p>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <BandMeter label="LOW" value={fftBands.low} />
        <BandMeter label="MID" value={fftBands.mid} />
        <BandMeter label="HIGH" value={fftBands.high} />
      </div>

      <div className="mx-auto h-3 w-full max-w-xl overflow-hidden rounded-full bg-black/50">
        <div
          className="h-full rounded-full bg-stage-accent transition-[width] duration-75"
          style={{ width: `${Math.min(100, reactiveLevel * 100)}%` }}
        />
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {presets.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setReactivePreset(p.id)}
            className={[
              'rounded-lg border px-3 py-4 text-left transition',
              p.id === reactivePresetId
                ? 'border-stage-accent bg-stage-accent/20'
                : 'border-stage-line bg-black/30 hover:border-stage-mute',
            ].join(' ')}
          >
            <div className="font-semibold text-white">{p.label}</div>
            <div className="mt-2 text-[10px] uppercase tracking-wider text-stage-mute">
              Gate on
            </div>
          </button>
        ))}
      </div>

      <div className="flex justify-center">
        <button
          type="button"
          onClick={() => setPlaying(!playing)}
          className="min-w-[12rem] rounded-md border border-stage-accent bg-stage-accent/20 px-8 py-3 text-base font-semibold text-stage-accent hover:bg-stage-accent hover:text-black"
        >
          {playing ? '반응 일시정지' : '반응 시작'}
        </button>
      </div>
    </div>
  );
}

function BandMeter({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-stage-line bg-black/30 px-3 py-4 text-center">
      <div className="text-[11px] uppercase tracking-[0.2em] text-stage-mute">
        {label}
      </div>
      <div className="mt-3 mx-auto flex h-28 w-8 items-end overflow-hidden rounded bg-black/50">
        <div
          className="w-full bg-gradient-to-t from-stage-accent/80 to-stage-accent"
          style={{ height: `${Math.min(100, value * 100)}%` }}
        />
      </div>
    </div>
  );
}
