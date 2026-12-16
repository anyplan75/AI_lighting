import type { LiveMode } from '../engine/types';
import TimelineMode from '../views/live/modes/TimelineMode';
import SectionMode from '../views/live/modes/SectionMode';
import ReactiveMode from '../views/live/modes/ReactiveMode';

interface Props {
  mode: LiveMode;
}

export default function ModeControl({ mode }: Props) {
  return (
    <div className="h-full min-h-0">
      {mode === 'timeline' ? (
        <TimelineMode />
      ) : mode === 'section' ? (
        <SectionMode />
      ) : (
        <ReactiveMode />
      )}
    </div>
  );
}
