import { useState } from 'react';
import { useLightingStore } from '../../engine/store';

export default function AiPlacementPanel() {
  const inventory = useLightingStore((s) => s.inventory);
  const stageForm = useLightingStore((s) => s.stageForm);
  const llmSettings = useLightingStore((s) => s.llmSettings);
  const placement = useLightingStore((s) => s.placementRecommendation);
  const runAiPlacement = useLightingStore((s) => s.runAiPlacement);
  const applyPlacementToProject = useLightingStore(
    (s) => s.applyPlacementToProject,
  );

  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');

  const run = async (forceRules: boolean) => {
    setBusy(true);
    setStatus(forceRules ? '규칙으로 생성 중…' : 'AI 추천 요청 중…');
    try {
      await runAiPlacement({ forceRules });
      setStatus('추천 완료');
    } catch (e) {
      setStatus(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const apply = () => {
    if (!placement) {
      setStatus('먼저 추천을 생성하세요');
      return;
    }
    const r = applyPlacementToProject();
    setStatus(
      `프로젝트에 적용 · 보유 ${r.ownedCount}대 · 부족 권장 ${r.shortageCount} · 패치·2D·SAFE LOOK·오버라이드·모드3 갱신`,
    );
  };

  const owned = placement?.placements.filter((p) => p.fromInventory) ?? [];
  const missing = placement?.placements.filter((p) => !p.fromInventory) ?? [];

  return (
    <section className="rounded-xl border border-stage-line bg-stage-panel/70 p-5 lg:col-span-2">
      <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-stage-accent">
        AI 무대 배치
      </h2>
      <p className="mt-1 text-xs text-stage-mute">
        인벤토리 {inventory.items.length}종 · 무대 {stageForm.widthM}×
        {stageForm.depthM}m · 제공자 {llmSettings.provider}
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => void run(false)}
          className="rounded border border-stage-accent/50 bg-stage-accent/15 px-3 py-2 text-xs text-stage-accent disabled:opacity-40"
        >
          AI 추천 생성
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void run(true)}
          className="rounded border border-stage-line px-3 py-2 text-xs text-white/80 disabled:opacity-40"
        >
          규칙 폴백만
        </button>
        <button
          type="button"
          disabled={!placement || busy}
          onClick={apply}
          className="rounded border border-stage-safe/50 bg-stage-safe/15 px-3 py-2 text-xs text-stage-safe disabled:opacity-40"
        >
          프로젝트에 적용
        </button>
      </div>

      {status ? (
        <p className="mt-2 text-[11px] text-stage-mute">{status}</p>
      ) : null}

      {placement ? (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div>
            <h3 className="text-xs font-semibold text-white/90">
              보유 내 배치 ({owned.length})
              <span className="ml-2 font-normal text-stage-mute">
                {placement.source}
              </span>
            </h3>
            <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto text-[11px]">
              {owned.map((p) => (
                <li
                  key={p.id}
                  className="rounded border border-stage-line/60 bg-black/20 px-2 py-1.5"
                >
                  <div className="flex justify-between gap-2">
                    <span className="text-white">{p.name}</span>
                    <span className="font-mono text-stage-mute">
                      U{p.universe} @{p.startChannel}
                    </span>
                  </div>
                  <div className="text-stage-mute">
                    {p.mountZone}/{p.role} · ({p.x.toFixed(2)}, {p.y.toFixed(2)})
                    · {p.reason}
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-xs font-semibold text-amber-200/90">
              부족 권장 ({placement.shortage.length})
            </h3>
            <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto text-[11px]">
              {placement.shortage.map((s, i) => (
                <li
                  key={`${s.category}-${i}`}
                  className="rounded border border-amber-500/30 bg-amber-500/5 px-2 py-1.5 text-amber-100/90"
                >
                  {s.name} ×{s.quantity} ({s.category}) — {s.reason}
                </li>
              ))}
              {missing.length > 0 && placement.shortage.length === 0
                ? missing.map((p) => (
                    <li
                      key={p.id}
                      className="rounded border border-amber-500/30 bg-amber-500/5 px-2 py-1.5"
                    >
                      {p.name} — {p.reason}
                    </li>
                  ))
                : null}
            </ul>
            <p className="mt-2 text-[11px] text-stage-mute">{placement.notes}</p>
          </div>
        </div>
      ) : null}
    </section>
  );
}
