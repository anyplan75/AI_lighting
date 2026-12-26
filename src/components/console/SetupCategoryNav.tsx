export type SetupCategory =
  | 'stage'
  | 'output'
  | 'external'
  | 'audio'
  | 'show'
  | 'reactive';

export const SETUP_CATEGORIES: Array<{
  id: SetupCategory;
  label: string;
  hint: string;
}> = [
  { id: 'stage', label: '무대·장비', hint: '인벤토리·배치·AI' },
  { id: 'output', label: '출력·DMX', hint: '패치·Art-Net·모니터' },
  { id: 'external', label: '외부연동', hint: 'I/O·Companion·싱크' },
  { id: 'audio', label: '음원·큐', hint: '분석·행사 큐시트' },
  { id: 'show', label: '타임코드 쇼', hint: 'TC 큐·패턴·마커' },
  { id: 'reactive', label: '반응 튜닝', hint: '게이트·Gain·AR' },
];

interface Props {
  active: SetupCategory;
  onChange: (id: SetupCategory) => void;
}

/** Setup 좌측 카테고리 네비 */
export default function SetupCategoryNav({ active, onChange }: Props) {
  return (
    <nav
      className="flex h-full w-44 shrink-0 flex-col gap-1 border-r border-stage-line bg-black/40 p-2"
      aria-label="Setup 카테고리"
    >
      <p className="mb-1 px-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-stage-mute">
        카테고리
      </p>
      {SETUP_CATEGORIES.map((cat, i) => {
        const on = cat.id === active;
        return (
          <button
            key={cat.id}
            type="button"
            onClick={() => onChange(cat.id)}
            className={[
              'rounded-sm border px-2.5 py-2.5 text-left transition',
              on
                ? 'border-stage-accent bg-stage-accent/15 text-white shadow-[inset_0_0_0_1px_rgba(232,163,23,0.4)]'
                : 'border-stage-line bg-stage-panel/50 text-stage-mute hover:border-stage-mute hover:text-white',
            ].join(' ')}
          >
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] tabular-nums text-stage-mute">
                {i + 1}
              </span>
              <span className="text-sm font-semibold">{cat.label}</span>
            </div>
            <div className="mt-0.5 pl-5 text-[10px] opacity-70">{cat.hint}</div>
          </button>
        );
      })}
    </nav>
  );
}
