import type { LiveMode } from '../engine/types';
import { useSessionStore } from '../engine/sessionStore';
import TimelineMode from '../views/live/modes/TimelineMode';
import SectionMode from '../views/live/modes/SectionMode';
import ReactiveMode from '../views/live/modes/ReactiveMode';
import CueSheetLivePanel from '../views/live/modes/CueSheetLivePanel';

interface Props {
  mode: LiveMode;
}

export default function ModeControl({ mode }: Props) {
  const follow = useSessionStore((s) => s.showCueSheet.currentIndex >= 0);
  if (follow) {
    return (
      <div className="h-full min-h-0 overflow-hidden">
        <CueSheetLivePanel />
      </div>
    );
  }
  return (
    <div className="h-full min-h-0 overflow-hidden">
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
