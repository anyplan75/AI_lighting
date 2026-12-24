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
    showCueSheet: {
      version: 1,
      items: [],
      songs: [],
      currentIndex: -1,
      standbyIndex: 0,
      songEnded: false,
    },
    manualLive: false,
    manualOverrideValues: null,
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
    audioSyncSettings: {
      url: '',
      enabled: false,
      zoneAllow: { KEY_LIGHT: false, BACK_WASH: true, MOVING_HEAD: true, FX_STROBE: true },
      effectStrength: 0.7,
      pulseMax: 230,
    },
    audioSyncStatus: {
      connection: 'disconnected',
      bpm: null,
      musicState: 'OFF',
      lastError: null,
    },
    ...partial,
  };
}

describe('buildRemoteCatalog', () => {
  it('큐 이름과 오버라이드 라벨만 주고 채널·패치는 없다', () => {
    const catalog = buildRemoteCatalog(
      baseState({
        showCueSheet: {
          version: 1,
          items: [
            { id: 'c1', kind: 'fixed', label: '입장' },
            { id: 'c2', kind: 'song', label: '오프닝 곡' },
          ],
          songs: [],
          currentIndex: 0,
          standbyIndex: 1,
          songEnded: false,
        },
      }),
    );
    expect(catalog.currentLabel).toBe('입장');
    expect(catalog.nextLabel).toBe('오프닝 곡');
    expect(catalog.cues).toEqual([
      { id: 'c1', label: '입장', kind: 'fixed' },
      { id: 'c2', label: '오프닝 곡', kind: 'song' },
    ]);
    expect(catalog.overrides).toEqual(DEFAULT_REMOTE_OVERRIDES);
    expect(JSON.stringify(catalog)).not.toMatch(/dimmer|universe|channel|patch/i);
  });

  it('큐시트가 없으면 시작 전', () => {
    expect(buildRemoteCatalog(baseState()).currentLabel).toBe('큐시트 없음');
  });
});
