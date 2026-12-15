import type { PatchChannelDef } from '../patch/types';
import type { FixtureCategory } from './types';

/** 카테고리별 기본 채널 맵 */
export const CATEGORY_CHANNEL_PRESETS: Record<
  FixtureCategory,
  PatchChannelDef[]
> = {
  Wash: [
    { offset: 0, role: 'dimmer', label: 'Dim' },
    { offset: 1, role: 'R', label: 'R' },
    { offset: 2, role: 'G', label: 'G' },
    { offset: 3, role: 'B', label: 'B' },
    { offset: 4, role: 'W', label: 'W' },
    { offset: 5, role: 'A', label: 'A' },
    { offset: 6, role: 'strobe', label: 'Strobe' },
  ],
  Spot: [
    { offset: 0, role: 'dimmer', label: 'Dim' },
    { offset: 1, role: 'pan', label: 'Pan' },
    { offset: 2, role: 'tilt', label: 'Tilt' },
    { offset: 3, role: 'R', label: 'R' },
    { offset: 4, role: 'G', label: 'G' },
    { offset: 5, role: 'B', label: 'B' },
    { offset: 6, role: 'strobe', label: 'Strobe' },
    { offset: 7, role: 'control', label: 'Reset' },
  ],
  Beam: [
    { offset: 0, role: 'dimmer', label: 'Dim' },
    { offset: 1, role: 'pan', label: 'Pan' },
    { offset: 2, role: 'tilt', label: 'Tilt' },
    { offset: 3, role: 'R', label: 'R' },
    { offset: 4, role: 'G', label: 'G' },
    { offset: 5, role: 'B', label: 'B' },
    { offset: 6, role: 'strobe', label: 'Strobe' },
    { offset: 7, role: 'control', label: 'Reset' },
  ],
  PAR: [
    { offset: 0, role: 'dimmer', label: 'Dim' },
    { offset: 1, role: 'R', label: 'R' },
    { offset: 2, role: 'G', label: 'G' },
    { offset: 3, role: 'B', label: 'B' },
    { offset: 4, role: 'W', label: 'W' },
  ],
  Bar: [
    { offset: 0, role: 'virtualDimmer', label: 'VDim' },
    { offset: 1, role: 'R', label: 'R' },
    { offset: 2, role: 'G', label: 'G' },
    { offset: 3, role: 'B', label: 'B' },
    { offset: 4, role: 'W', label: 'W' },
  ],
  Strobe: [
    { offset: 0, role: 'dimmer', label: 'Dim' },
    { offset: 1, role: 'strobe', label: 'Strobe' },
    { offset: 2, role: 'R', label: 'R' },
    { offset: 3, role: 'G', label: 'G' },
    { offset: 4, role: 'B', label: 'B' },
  ],
  Blinder: [
    { offset: 0, role: 'dimmer', label: 'Dim' },
    { offset: 1, role: 'R', label: 'R' },
    { offset: 2, role: 'G', label: 'G' },
    { offset: 3, role: 'B', label: 'B' },
    { offset: 4, role: 'W', label: 'W' },
  ],
};

export function presetForCategory(category: FixtureCategory): PatchChannelDef[] {
  return CATEGORY_CHANNEL_PRESETS[category].map((c) => ({ ...c }));
}
