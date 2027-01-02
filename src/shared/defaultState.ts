import { DEFAULT_REACTIVE_PRESETS } from '../audio/presets';
import { DEFAULT_CROSSFADE_SEC } from '../engine/crossfade';
import { createDefaultStage3Fields } from '../patch/storeFields';
import { createEmptyShowCueSheet } from '../cues/showCueSheet';
import { createDefaultLiveTouch } from '../liveTouch/defaults';
import { DEFAULT_PATCH_SET } from '../patch/defaultPatch';
import { patchFixtureToDef } from '../patch/types';
import type { SharedSyncState } from './types';
import {
  DEFAULT_AUDIO_SYNC_SETTINGS,
  DEFAULT_AUDIO_SYNC_STATUS,
} from '../audioSync/types';
import { createEmptyTcShow } from '../timecode/show';
import { DEFAULT_TC_LIVE_STATUS } from '../timecode/types';

export function createDefaultSharedState(): SharedSyncState {
  const stage3 = createDefaultStage3Fields();
  return {
    bpm: 120,
    syncSource: 'Audio File',
    outputProfile: stage3.artNetProfiles[0]?.name ?? 'Art-Net Main',
    activeMode: 'timeline',
    masterDimmer: 1,
    blackout: false,
    safeLook: false,
    hold: false,
    activeOverrideId: null,
    failoverActive: false,
    failoverReason: null,
    failoverAction: null,
    companionSeq: 0,
    companionCommand: null,
    analysis: null,
    cueTimeline: null,
    showCueSheet: createEmptyShowCueSheet(),
    manualLive: false,
    manualOverrideValues: null,
    liveTouch: createDefaultLiveTouch(
      DEFAULT_PATCH_SET.fixtures.map(patchFixtureToDef),
      DEFAULT_PATCH_SET.fixtures,
    ),
    liveTouchSnapshot: null,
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
    responseSpeed: 0.5,
    audioFileName: null,
    audioStorageKey: null,
    audioSyncSettings: {
      ...DEFAULT_AUDIO_SYNC_SETTINGS,
      zoneAllow: { ...DEFAULT_AUDIO_SYNC_SETTINGS.zoneAllow },
    },
    audioSyncStatus: { ...DEFAULT_AUDIO_SYNC_STATUS },
    tcShow: createEmptyTcShow(),
    tcStatus: { ...DEFAULT_TC_LIVE_STATUS },
    tcTransport: null,
    ...stage3,
  };
}
