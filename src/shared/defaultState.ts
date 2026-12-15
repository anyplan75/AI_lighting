import { DEFAULT_REACTIVE_PRESETS } from '../audio/presets';
import { DEFAULT_CROSSFADE_SEC } from '../engine/crossfade';
import type { SharedSyncState } from './types';

export function createDefaultSharedState(): SharedSyncState {
  return {
    bpm: 120,
    syncSource: 'Audio File',
    outputProfile: 'Art-Net Main',
    activeMode: 'timeline',
    masterDimmer: 1,
    analysis: null,
    cueTimeline: null,
    playheadSec: 0,
    playing: false,
    playbackRate: 1,
    loopEnabled: false,
    loopSectionId: null,
    activeSectionId: null,
    reactivePresetId: DEFAULT_REACTIVE_PRESETS[0]!.id,
    reactivePresets: DEFAULT_REACTIVE_PRESETS.map((p) => ({
      ...p,
      bandWeights: { ...p.bandWeights },
    })),
    fftBands: { low: 0, mid: 0, high: 0 },
    reactiveLevel: 0,
    crossfadeSec: DEFAULT_CROSSFADE_SEC,
    audioFileName: null,
    audioStorageKey: null,
  };
}
