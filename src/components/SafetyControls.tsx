import ConsoleLitButton from './console/ConsoleLitButton';

interface Props {
  safeLook: boolean;
  blackout: boolean;
  hold: boolean;
  onSafeLook: () => void;
  onBlackout: () => void;
  onHold: () => void;
  compact?: boolean;
}

export default function SafetyControls({
  safeLook,
  blackout,
  hold,
  onSafeLook,
  onBlackout,
  onHold,
  compact,
}: Props) {
  const size = compact
    ? 'min-w-[4.5rem] px-2.5 py-2 text-xs'
    : 'min-w-[9rem] px-5 py-4 text-base';

  return (
    <div className="flex items-stretch gap-1.5">
      <ConsoleLitButton
        lit={safeLook}
        tone="safe"
        onClick={onSafeLook}
        className={size}
      >
        SAFE
      </ConsoleLitButton>
      <ConsoleLitButton
        lit={blackout}
        tone="danger"
        onClick={onBlackout}
        className={size}
      >
        BLACKOUT
      </ConsoleLitButton>
      <ConsoleLitButton
        lit={hold}
        tone="hold"
        onClick={onHold}
        className={size}
      >
        HOLD
      </ConsoleLitButton>
    </div>
  );
}
