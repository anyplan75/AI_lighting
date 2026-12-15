import { describe, expect, it } from 'vitest';
import {
  buildRemoteCatalog,
  DEFAULT_REMOTE_OVERRIDES,
} from './remoteCatalog';
import type { SharedSyncState } from './sharedStore';

function baseState(partial: Partial<SharedSyncState> = {}): SharedSyncState {
  return {
    bpm: 120,
    syncSource: 'Audio File',
    outputProfile: 'Art-Net Main',
    activeMode: 'section',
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
    playheadSec: 0,
    playing: false,
    playbackRate: 1,
    loopEnabled: false,
    loopSectionId: null,
    activeSectionId: null,
    reactivePresetId: 'worship-ballad',
    reactivePresets: [
      {
        id: 'worship-ballad',
        label: '예배/발라드',
        threshold: 0.1,
        gain: 1,
        attackSec: 0.1,
        releaseSec: 0.2,
        bandWeights: { low: 1, mid: 1, high: 1 },
      },
    ],
    fftBands: { low: 0, mid: 0, high: 0 },
    reactiveLevel: 0,
    crossfadeSec: 1,
    audioFileName: null,
    audioStorageKey: null,
    patchSets: [],
    activePatchSetId: '',
    artNetProfiles: [],
    activeArtNetProfileId: '',
    outputRouting: {
      mode: 'direct',
      consoleTarget: 'none',
      activeArtNetProfileId: '',
    },
    abletonProfiles: [],
    activeAbletonProfileId: '',
    resolumeProfiles: [],
    activeResolumeProfileId: '',
    titanProfiles: [],
    activeTitanProfileId: '',
    ma2Profiles: [],
    activeMa2ProfileId: '',
    lastInputSummary: '',
    ...partial,
  };
}

describe('buildRemoteCatalog', () => {
  it('섹션·프리셋 id/label만 노출하고 오버라이드 기본 목록을 준다', () => {
    const catalog = buildRemoteCatalog(
      baseState({
        analysis: {
          sections: [
            { id: 'sec-1', label: 'Verse' },
            { id: 'sec-2', label: 'Chorus' },
          ],
        },
      }),
    );
    expect(catalog.sections).toEqual([
      { id: 'sec-1', label: 'Verse' },
      { id: 'sec-2', label: 'Chorus' },
    ]);
    expect(catalog.presets[0]).toEqual({
      id: 'worship-ballad',
      label: '예배/발라드',
    });
    expect(catalog.overrides).toEqual(DEFAULT_REMOTE_OVERRIDES);
    expect(JSON.stringify(catalog)).not.toMatch(/dimmer|universe|channel/i);
  });

  it('analysis 없으면 빈 섹션', () => {
    expect(buildRemoteCatalog(baseState()).sections).toEqual([]);
  });
});
