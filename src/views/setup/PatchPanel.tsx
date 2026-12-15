import { useLightingStore } from '../../engine/store';

export default function PatchPanel() {
  const patchSets = useLightingStore((s) => s.patchSets);
  const activePatchSetId = useLightingStore((s) => s.activePatchSetId);
  const setActivePatchSet = useLightingStore((s) => s.setActivePatchSet);
  const active =
    patchSets.find((p) => p.id === activePatchSetId) ?? patchSets[0];

  if (!active) return null;

  return (
    <section className="rounded-xl border border-stage-line bg-stage-panel/70 p-5">
      <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-stage-accent">
        픽스처 패치
      </h2>
      <p className="mt-1 text-xs text-stage-mute">
        채널 역할: dimmer / RGBWA / pan·tilt / strobe / control · 가상 디머
      </p>

      <label className="mt-4 block text-xs text-stage-mute">
        패치 세트
        <select
          className="mt-1 w-full rounded border border-stage-line bg-black/40 px-3 py-2 text-sm text-white"
          value={active.id}
          onChange={(e) => setActivePatchSet(e.target.value)}
        >
          {patchSets.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>

      <ul className="mt-4 max-h-64 space-y-2 overflow-y-auto">
        {active.fixtures.map((fx) => (
          <li
            key={fx.id}
            className="rounded border border-stage-line/80 bg-black/25 px-3 py-2 text-sm"
          >
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-medium text-white">{fx.name}</span>
              <span className="font-mono text-[11px] text-stage-mute">
                U{fx.universe} @{fx.address}
              </span>
            </div>
            <div className="mt-1 font-mono text-[10px] leading-relaxed text-stage-mute">
              {fx.channels
                .map((ch) => `${ch.offset}:${ch.role}`)
                .join(' · ')}
            </div>
            <div className="mt-1 text-[10px] text-stage-mute">
              위치 ({fx.position.x.toFixed(2)}, {fx.position.y.toFixed(2)})
              {fx.channels.some((c) => c.role === 'virtualDimmer')
                ? ' · 가상 디머'
                : ''}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
