import type { LiveMode } from '../engine/types';

interface Props {
  mode: LiveMode;
}

const COPY: Record<
  LiveMode,
  { title: string; body: string; action: string }
> = {
  timeline: {
    title: '타임라인 MR',
    body: '마커와 큐를 따라 자동 주행합니다. 라이브에서는 재생·일시정지·다음 마커만 다룹니다.',
    action: '다음 마커',
  },
  section: {
    title: '섹션 라이브',
    body: '예배·공연 구간을 큰 버튼으로 점프합니다. 채널·주소는 Setup에서만 다룹니다.',
    action: '다음 섹션',
  },
  reactive: {
    title: '실시간 반응',
    body: '오디오 게이트가 켜진 반응 프리셋을 탑니다. 임계값 세부는 Setup에서 조정합니다.',
    action: '프리셋 전환',
  },
};

export default function ModeControl({ mode }: Props) {
  const c = COPY[mode];
  return (
    <div className="flex h-full min-h-[280px] flex-col items-center justify-center rounded-xl border border-stage-line/80 bg-gradient-to-b from-stage-panel/90 to-stage-bg/40 px-8 py-10 text-center shadow-[0_20px_60px_rgba(0,0,0,0.35)]">
      <p className="text-xs font-medium uppercase tracking-[0.28em] text-stage-accent">
        Active Mode
      </p>
      <h2 className="mt-3 font-display text-4xl font-bold tracking-tight text-white md:text-5xl">
        {c.title}
      </h2>
      <p className="mt-4 max-w-xl text-sm leading-relaxed text-stage-mute md:text-base">
        {c.body}
      </p>
      <button
        type="button"
        className="mt-8 min-w-[14rem] rounded-md border border-stage-accent bg-stage-accent/20 px-8 py-4 text-base font-semibold tracking-wide text-stage-accent transition hover:bg-stage-accent hover:text-black"
      >
        {c.action}
      </button>
    </div>
  );
}
