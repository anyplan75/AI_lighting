import type { ButtonHTMLAttributes, ReactNode } from 'react';

type LitTone = 'neutral' | 'accent' | 'safe' | 'danger' | 'hold';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  lit?: boolean;
  tone?: LitTone;
  children: ReactNode;
}

const TONE: Record<
  LitTone,
  { idle: string; lit: string; ring: string }
> = {
  neutral: {
    idle: 'border-stage-line bg-stage-panel text-stage-mute hover:text-white hover:border-stage-mute',
    lit: 'border-white bg-white/15 text-white',
    ring: 'shadow-[inset_0_0_0_1px_rgba(255,255,255,0.45)]',
  },
  accent: {
    idle: 'border-stage-accent/50 bg-stage-accent/10 text-stage-accent hover:bg-stage-accent/20',
    lit: 'border-stage-accent bg-stage-accent text-black',
    ring: 'shadow-[inset_0_0_0_1px_rgba(232,163,23,0.7),0_0_12px_rgba(232,163,23,0.25)]',
  },
  safe: {
    idle: 'border-stage-safe/60 bg-stage-safe/10 text-stage-safe hover:bg-stage-safe/20',
    lit: 'border-stage-safe bg-stage-safe text-black',
    ring: 'shadow-[inset_0_0_0_1px_rgba(34,197,94,0.7),0_0_12px_rgba(34,197,94,0.25)]',
  },
  danger: {
    idle: 'border-stage-danger/60 bg-stage-danger/10 text-rose-300 hover:bg-stage-danger/20',
    lit: 'border-stage-danger bg-stage-danger text-white',
    ring: 'shadow-[inset_0_0_0_1px_rgba(225,29,72,0.75),0_0_14px_rgba(225,29,72,0.3)]',
  },
  hold: {
    idle: 'border-sky-500/50 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20',
    lit: 'border-sky-400 bg-sky-400/25 text-sky-100',
    ring: 'shadow-[inset_0_0_0_1px_rgba(56,189,248,0.7),0_0_12px_rgba(56,189,248,0.25)]',
  },
};

/** 콘솔형 큰 실행 버튼 — 활성 시 점등 테두리 */
export default function ConsoleLitButton({
  lit = false,
  tone = 'neutral',
  className = '',
  children,
  type = 'button',
  ...rest
}: Props) {
  const t = TONE[tone];
  return (
    <button
      type={type}
      className={[
        'console-btn rounded-sm border px-3 py-2 font-semibold tracking-wider transition',
        lit ? `${t.lit} ${t.ring}` : t.idle,
        className,
      ].join(' ')}
      {...rest}
    >
      {children}
    </button>
  );
}
