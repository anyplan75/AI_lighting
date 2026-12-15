import type { LiveMode } from '../engine/types';
import TimelineMode from '../views/live/modes/TimelineMode';
import SectionMode from '../views/live/modes/SectionMode';
import ReactiveMode from '../views/live/modes/ReactiveMode';

interface Props {
  mode: LiveMode;
}

export default function ModeControl({ mode }: Props) {
  if (mode === 'timeline') return <TimelineMode />;
  if (mode === 'section') return <SectionMode />;
  return <ReactiveMode />;
}
