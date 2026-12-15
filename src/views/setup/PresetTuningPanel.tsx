import { useSessionStore } from '../../engine/sessionStore';

export default function PresetTuningPanel() {
  const presets = useSessionStore((s) => s.reactivePresets);
  const reactivePresetId = useSessionStore((s) => s.reactivePresetId);
  const setReactivePreset = useSessionStore((s) => s.setReactivePreset);
  const patchReactivePreset = useSessionStore((s) => s.patchReactivePreset);
  const crossfadeSec = useSessionStore((s) => s.crossfadeSec);

  const active =
    presets.find((p) => p.id === reactivePresetId) ?? presets[0];

  return (
    <section className="rounded-xl border border-stage-line bg-stage-panel/70 p-5">
      <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-stage-accent">
        반응 프리셋 튜닝
      </h2>
      <p className="mt-2 text-xs text-stage-mute">
        Threshold(게이트)·Gain·Attack/Release · Crossfade 기본{' '}
        {crossfadeSec.toFixed(1)}s
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {presets.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setReactivePreset(p.id)}
            className={[
              'rounded border px-3 py-1.5 text-xs',
              p.id === reactivePresetId
                ? 'border-stage-accent bg-stage-accent/20 text-stage-accent'
                : 'border-stage-line text-stage-mute hover:text-white',
            ].join(' ')}
          >
            {p.label}
          </button>
        ))}
      </div>
      {active && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Slider
            label="Threshold (게이트)"
            min={0}
            max={1}
            step={0.01}
            value={active.threshold}
            onChange={(threshold) =>
              patchReactivePreset(active.id, { threshold })
            }
          />
          <Slider
            label="Gain"
            min={0}
            max={4}
            step={0.05}
            value={active.gain}
            onChange={(gain) => patchReactivePreset(active.id, { gain })}
          />
          <Slider
            label="Attack (초)"
            min={0}
            max={1}
            step={0.01}
            value={active.attackSec}
            onChange={(attackSec) =>
              patchReactivePreset(active.id, { attackSec })
            }
          />
          <Slider
            label="Release (초)"
            min={0}
            max={2}
            step={0.01}
            value={active.releaseSec}
            onChange={(releaseSec) =>
              patchReactivePreset(active.id, { releaseSec })
            }
          />
        </div>
      )}
    </section>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block text-xs text-stage-mute">
      <span className="flex justify-between">
        <span>{label}</span>
        <span className="font-mono text-white">{value.toFixed(2)}</span>
      </span>
      <input
        type="range"
        className="mt-1 w-full"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}
