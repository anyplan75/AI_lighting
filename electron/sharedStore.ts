/**
 * 메인 프로세스 공유 스토어.
 * src와 타입을 맞추되, Electron 번들이 src 런타임에 묶이지 않도록
 * 기본값은 여기서 직접 둔다.
 */

export interface SharedFftBands {
  low: number;
  mid: number;
  high: number;
}

export interface SharedReactivePreset {
  id: string;
  label: string;
  threshold: number;
  gain: number;
  attackSec: number;
  releaseSec: number;
  bandWeights: SharedFftBands;
}

export interface SharedSyncState {
  bpm: number;
  syncSource: string;
  outputProfile: string;
  activeMode: 'timeline' | 'section' | 'reactive';
  masterDimmer: number;
  /** Stage 5 — Companion/페일오버 동기화 */
  blackout: boolean;
  safeLook: boolean;
  hold: boolean;
  activeOverrideId: string | null;
  failoverActive: boolean;
  failoverReason: string | null;
  failoverAction: 'hold' | 'safeLook' | null;
  companionSeq: number;
  companionCommand: Record<string, unknown> | null;
  analysis: unknown | null;
  cueTimeline: unknown | null;
  showCueSheet: unknown;
  manualLive: boolean;
  manualOverrideValues: unknown[] | null;
  liveTouch?: unknown;
  liveTouchSnapshot?: unknown;
  playheadSec: number;
  playing: boolean;
  playbackRate: number;
  loopEnabled: boolean;
  loopSectionId: string | null;
  activeSectionId: string | null;
  reactivePresetId: string;
  reactivePresets: SharedReactivePreset[];
  fftBands: SharedFftBands;
  reactiveLevel: number;
  crossfadeSec: number;
  audioFileName: string | null;
  audioStorageKey: string | null;
  /** Stage 3 — 패치·Art-Net·I/O (구조는 렌더러와 동일) */
  patchSets: unknown[];
  activePatchSetId: string;
  artNetProfiles: unknown[];
  activeArtNetProfileId: string;
  outputRouting: {
    mode: 'direct' | 'console' | 'parallel';
    consoleTarget: 'none' | 'titan' | 'ma2';
    activeArtNetProfileId: string;
  };
  abletonProfiles: unknown[];
  activeAbletonProfileId: string;
  resolumeProfiles: unknown[];
  activeResolumeProfileId: string;
  titanProfiles: unknown[];
  activeTitanProfileId: string;
  ma2Profiles: unknown[];
  activeMa2ProfileId: string;
  lastInputSummary: string;
  audioSyncSettings: {
    url: string;
    enabled: boolean;
    zoneAllow: {
      KEY_LIGHT: false;
      BACK_WASH: boolean;
      MOVING_HEAD: boolean;
      FX_STROBE: boolean;
    };
    effectStrength: number;
    pulseMax: number;
  };
  audioSyncStatus: {
    connection: 'disconnected' | 'connecting' | 'connected';
    bpm: number | null;
    musicState: 'PLAYING' | 'TALK_CALM' | 'OFF';
    lastError: string | null;
  };
  /** 타임코드 큐 쇼 — 모양은 src/timecode/types.ts. 메인은 그대로 보관·전달만 한다 */
  tcShow: unknown;
  tcStatus: unknown;
  tcTransport: unknown;
}

export type SharedSyncPatch = Partial<SharedSyncState>;

const DEFAULT_PRESETS: SharedReactivePreset[] = [
  {
    id: 'worship-ballad',
    label: '예배/발라드',
    threshold: 0.12,
    gain: 1.4,
    attackSec: 0.18,
    releaseSec: 0.55,
    bandWeights: { low: 0.45, mid: 1, high: 0.35 },
  },
  {
    id: 'band-rock',
    label: '밴드/록',
    threshold: 0.18,
    gain: 1.8,
    attackSec: 0.05,
    releaseSec: 0.28,
    bandWeights: { low: 1, mid: 0.9, high: 0.7 },
  },
  {
    id: 'edm-festival',
    label: 'EDM/페스티벌',
    threshold: 0.22,
    gain: 2.2,
    attackSec: 0.02,
    releaseSec: 0.15,
    bandWeights: { low: 1.2, mid: 0.6, high: 1 },
  },
  {
    id: 'calm-breath',
    label: '잔잔한 호흡',
    threshold: 0.08,
    gain: 1.1,
    attackSec: 0.35,
    releaseSec: 0.9,
    bandWeights: { low: 0.6, mid: 0.8, high: 0.25 },
  },
];

function createDefaultSharedState(): SharedSyncState {
  return {
    bpm: 120,
    syncSource: 'Audio File',
    outputProfile: 'Art-Net Main',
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
    liveTouch: undefined,
    liveTouchSnapshot: null,
    playheadSec: 0,
    playing: false,
    playbackRate: 1,
    loopEnabled: false,
    loopSectionId: null,
    activeSectionId: null,
    reactivePresetId: DEFAULT_PRESETS[0]!.id,
    reactivePresets: DEFAULT_PRESETS.map((p) => ({
      ...p,
      bandWeights: { ...p.bandWeights },
    })),
    fftBands: { low: 0, mid: 0, high: 0 },
    reactiveLevel: 0,
    crossfadeSec: 0.5,
    audioFileName: null,
    audioStorageKey: null,
    patchSets: [],
    activePatchSetId: 'patch-main',
    artNetProfiles: [],
    activeArtNetProfileId: 'artnet-main',
    outputRouting: {
      mode: 'direct',
      consoleTarget: 'none',
      activeArtNetProfileId: 'artnet-main',
    },
    abletonProfiles: [],
    activeAbletonProfileId: 'ableton-link',
    resolumeProfiles: [],
    activeResolumeProfileId: 'resolume-osc',
    titanProfiles: [],
    activeTitanProfileId: 'titan-webapi',
    ma2Profiles: [],
    activeMa2ProfileId: 'ma2-telnet',
    lastInputSummary: 'local-audio',
    audioSyncSettings: {
      url: '',
      enabled: false,
      zoneAllow: {
        KEY_LIGHT: false,
        BACK_WASH: true,
        MOVING_HEAD: true,
        FX_STROBE: true,
      },
      effectStrength: 0.7,
      pulseMax: 230,
    },
    audioSyncStatus: {
      connection: 'disconnected',
      bpm: null,
      musicState: 'OFF',
      lastError: null,
    },
    tcShow: null,
    tcStatus: null,
    tcTransport: null,
  };
}

let state: SharedSyncState = createDefaultSharedState();

export function getSharedState(): SharedSyncState {
  return state;
}

export function patchSharedState(patch: SharedSyncPatch): SharedSyncState {
  state = { ...state, ...patch };
  return state;
}

export function replaceSharedState(next: SharedSyncState): SharedSyncState {
  state = next;
  return state;
}
