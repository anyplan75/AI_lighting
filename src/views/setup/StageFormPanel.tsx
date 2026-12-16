import { useLightingStore } from '../../engine/store';
import type { EventStyle, VenueType } from '../../inventory/types';

export default function StageFormPanel() {
  const stageForm = useLightingStore((s) => s.stageForm);
  const setStageForm = useLightingStore((s) => s.setStageForm);

  const patch = (partial: Partial<typeof stageForm>) => {
    setStageForm({ ...stageForm, ...partial });
  };

  return (
    <section className="rounded-sm border border-stage-line bg-stage-panel/70 p-5">
      <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-stage-accent">
        무대 · 트러스
      </h2>
      <p className="mt-1 text-xs text-stage-mute">
        가로/세로/트러스 높이(m) · 프론트·백·사이드·플로어 · 실내/야외 · 행사
      </p>

      <div className="mt-4 grid grid-cols-3 gap-2">
        <Num
          label="가로 m"
          value={stageForm.widthM}
          onChange={(widthM) => patch({ widthM })}
        />
        <Num
          label="세로 m"
          value={stageForm.depthM}
          onChange={(depthM) => patch({ depthM })}
        />
        <Num
          label="트러스 m"
          value={stageForm.trussHeightM}
          onChange={(trussHeightM) => patch({ trussHeightM })}
        />
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {(
          [
            ['hasFront', '프론트'],
            ['hasBack', '백'],
            ['hasSide', '사이드'],
            ['hasFloor', '플로어'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={[
              'rounded border px-2.5 py-1 text-[11px]',
              stageForm[key]
                ? 'border-stage-accent/60 bg-stage-accent/20 text-stage-accent'
                : 'border-stage-line text-stage-mute',
            ].join(' ')}
            onClick={() => patch({ [key]: !stageForm[key] })}
          >
            {label}
          </button>
        ))}
      </div>

      <label className="mt-3 block text-xs text-stage-mute">
        실내 · 야외
        <select
          className="mt-1 w-full rounded border border-stage-line bg-black/40 px-3 py-2 text-sm text-white"
          value={stageForm.venue}
          onChange={(e) => patch({ venue: e.target.value as VenueType })}
        >
          <option value="indoor">실내</option>
          <option value="outdoor">야외</option>
        </select>
      </label>

      <label className="mt-3 block text-xs text-stage-mute">
        행사 성격
        <select
          className="mt-1 w-full rounded border border-stage-line bg-black/40 px-3 py-2 text-sm text-white"
          value={stageForm.eventStyle}
          onChange={(e) =>
            patch({ eventStyle: e.target.value as EventStyle })
          }
        >
          <option value="worship">찬양·예배</option>
          <option value="band">밴드</option>
          <option value="dance">댄스</option>
          <option value="general">일반</option>
        </select>
      </label>
    </section>
  );
}

function Num({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <label className="text-[11px] text-stage-mute">
      {label}
      <input
        type="number"
        min={1}
        step={0.5}
        className="mt-1 w-full rounded border border-stage-line bg-black/40 px-2 py-1.5 text-sm text-white"
        value={value}
        onChange={(e) => onChange(Math.max(0.5, Number(e.target.value) || 0.5))}
      />
    </label>
  );
}
