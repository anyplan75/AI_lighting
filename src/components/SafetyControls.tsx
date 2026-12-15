interface Props {
  safeLook: boolean;
  blackout: boolean;
  hold: boolean;
  onSafeLook: () => void;
  onBlackout: () => void;
  onHold: () => void;
}

export default function SafetyControls({
  safeLook,
  blackout,
  hold,
  onSafeLook,
  onBlackout,
  onHold,
}: Props) {
  return (
    <div className="flex flex-wrap items-stretch gap-3">
      <button
        type="button"
        onClick={onSafeLook}
        className={[
          'min-w-[10rem] rounded-md border-2 px-6 py-4 text-lg font-bold tracking-[0.12em] transition',
          safeLook
            ? 'border-stage-safe bg-stage-safe text-black'
            : 'border-stage-safe/70 bg-stage-safe/10 text-stage-safe hover:bg-stage-safe/20',
        ].join(' ')}
      >
        SAFE LOOK
      </button>
      <button
        type="button"
        onClick={onBlackout}
        className={[
          'min-w-[10rem] rounded-md border-2 px-6 py-4 text-lg font-bold tracking-[0.12em] transition',
          blackout
            ? 'border-stage-danger bg-stage-danger text-white'
            : 'border-stage-danger/70 bg-stage-danger/10 text-rose-300 hover:bg-stage-danger/20',
        ].join(' ')}
      >
        BLACKOUT
      </button>
      <button
        type="button"
        onClick={onHold}
        className={[
          'min-w-[7rem] rounded-md border px-4 py-4 text-sm font-semibold tracking-wider transition',
          hold
            ? 'border-sky-400 bg-sky-400/20 text-sky-200'
            : 'border-stage-line bg-stage-panel text-stage-mute hover:text-white',
        ].join(' ')}
      >
        HOLD
      </button>
    </div>
  );
}
