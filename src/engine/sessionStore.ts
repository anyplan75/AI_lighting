import { create } from 'zustand';
import type { AudioAnalysisResult, FftBands, ReactivePreset } from '../audio/types';
import { DEFAULT_REACTIVE_PRESETS, findPreset, updatePreset } from '../audio/presets';
import { updateSectionMarker } from '../audio/sections';
import type { SongSection } from '../audio/types';
import { generateCueTimeline, patchCue } from '../cues/generate';
import type { CueEvent, CueTimeline } from '../cues/types';
import { gatherCueValuesAt } from '../cues/timeline';
import { buildFixedLookValues } from '../cues/fixedLooks';
import {
  applyManualAdjust,
  type ManualAdjust,
} from '../cues/manualOverride';
import {
  addFixedCue,
  addSongCue,
  createEmptyShowCueSheet,
  cueSheetGo as goShowCue,
  cueSheetNext as nextShowCue,
  cueSheetPrev as prevShowCue,
  currentShowItem,
  findShowSong,
  markSongEnded,
  moveShowCue,
  removeShowCue,
  songIdFromSourceKey,
  updateShowCue,
  upsertShowSong,
  type ShowCueSheetState,
  type ShowSongRecord,
} from '../cues/showCueSheet';
import {
  DEFAULT_CROSSFADE_SEC,
  sampleCrossfade,
  startCrossfade,
  type CrossfadeState,
} from './crossfade';
import {
  OVERRIDE_PADS,
  MODE_VALUES,
  SAFE_LOOK_VALUES,
  DUMMY_FIXTURES,
} from './dummyData';
import { mergeLayers, type LayerContribution } from './merge';
import { applyMasterDimmer } from './masterDimmer';
import { DEFAULT_PATCH_SET } from '../patch/defaultPatch';
import { createDefaultLiveTouch, rebuildLiveTouchLooks } from '../liveTouch/defaults';
import {
  aimStage,
  beginEdit,
  cancelEdit,
  clearImprov,
  firePreset,
  patchDraft,
  placeTrackerStart,
  refreshLook,
  resetPreset,
  saveEdit,
  selectFixture,
  setAutoFollow,
  setBank,
  setBeatSync,
  setEditMode,
  setFlash,
  setFullWhite,
  setLock,
  setSceneMix,
  setTempoMul,
  setTrackingMaster,
  startAddTracker,
  togglePresetTracking,
  toggleScene,
} from '../liveTouch/runtime';
import type { LiveTouchBank, LiveTouchEditMode, LiveTouchState, TempoMul } from '../liveTouch/types';
import type {
  ChannelValue,
  FixtureDef,
  LiveMode,
  OverridePad,
} from './types';
import { syncBridge } from '../shared/syncBridge';
import type { SharedSyncState } from '../shared/types';
import {
  createDefaultStage3Fields,
  getActivePatchSet,
} from '../patch/storeFields';
import { patchFixtureToDef } from '../patch/types';
import type { ArtNetProfile, OutputRouting, PatchSet } from '../patch/types';
import type {
  AbletonInputProfile,
  Ma2OutputProfile,
  ResolumeInputProfile,
  TitanOutputProfile,
} from '../io/types';
import { serializeArtNetProfiles } from '../patch/jsonIo';
import {
  DEFAULT_INVENTORY,
  DEFAULT_LLM_SETTINGS,
  DEFAULT_STAGE_FORM,
} from '../inventory/defaults';
import {
  serializeInventory,
  serializeLlmSettings,
  serializeStageForm,
} from '../inventory/jsonIo';
import type {
  InventoryDb,
  LlmSettings,
  PlacementItem,
  PlacementRecommendation,
  PlacementRole,
  StageForm,
} from '../inventory/types';
import { applyPlacementRecommendation } from '../ai/applyPlacement';
import { recommendPlacement } from '../ai/recommend';
import {
  DEFAULT_AUDIO_SYNC_SETTINGS,
  DEFAULT_AUDIO_SYNC_STATUS,
  type AudioSyncLiveStatus,
  type AudioSyncSettings,
  type AudioZone,
} from '../audioSync/types';
import { lockKeyLightAllow, classifyAllZones } from '../audioSync/zones';
import {
  composeLiveAudio,
  getAudioRuntime,
  ingestAudioMessage,
  releaseAudioZones,
  resumeLiveAudio,
  setAudioRuntimeSettings,
} from '../audioSync/liveRuntime';
import type { InboundLightMessage } from '../audioSync/protocol';
import { lerpChannelValues } from './crossfade';
import {
  addTcCue as addTcCueToShow,
  createEmptyTcShow,
  normalizeTcShow,
  removeTcCue as removeTcCueFromShow,
  replaceTcCues,
  setTcSettings,
  updateTcCue as updateTcCueInShow,
} from '../timecode/show';
import {
  DEFAULT_TC_LIVE_STATUS,
  type TcCue,
  type TcLiveStatus,
  type TcShowSettings,
  type TcShowState,
  type TcTransportAction,
  type TcTransportCommand,
} from '../timecode/types';
import { buildTcCueLook } from '../timecode/cueLook';
import {
  getTcRole,
  tcAudioWeight,
  tcFollowScore,
  tcFrame,
  tcGo,
  tcLocate,
  tcPatternSec,
  tcPlay,
  tcRemap,
  tcStatusSnapshot,
  tcStop,
} from '../timecode/liveRuntime';

const STAGE3_DEFAULTS = createDefaultStage3Fields();

function channelsFromFixtures(fixtures: FixtureDef[]): ChannelValue[] {
  const out: ChannelValue[] = [];
  for (const fx of fixtures) {
    for (const ch of fx.channels) {
      out.push({
        fixtureId: fx.id,
        channel: ch.offset,
        kind: ch.kind,
        value: 0,
        changedAt: 0,
      });
    }
  }
  return out;
}

export interface SessionStore {
  blackout: boolean;
  safeLook: boolean;
  hold: boolean;
  activeMode: LiveMode;
  activeOverrideId: string | null;
  masterDimmer: number;
  bpm: number;
  syncSource: string;
  outputProfile: string;
  heldValues: ChannelValue[] | null;
  fixtures: typeof DUMMY_FIXTURES;
  overridePads: OverridePad[];
  /** 동적 SAFE LOOK (AI 적용 시 갱신) */
  safeLookValues: ChannelValue[];
  /** 모드별 베이스 채널 (큐 없을 때·모드3 반응) */
  modeBaseValues: {
    timeline: ChannelValue[];
    section: ChannelValue[];
    reactive: ChannelValue[];
  };
  reactiveTargetGroups: Array<{ role: PlacementRole; fixtureIds: string[] }>;

  inventory: InventoryDb;
  stageForm: StageForm;
  llmSettings: LlmSettings;
  placementRecommendation: PlacementRecommendation | null;

  patchSets: PatchSet[];
  activePatchSetId: string;
  artNetProfiles: ArtNetProfile[];
  activeArtNetProfileId: string;
  outputRouting: OutputRouting;
  abletonProfiles: AbletonInputProfile[];
  activeAbletonProfileId: string;
  resolumeProfiles: ResolumeInputProfile[];
  activeResolumeProfileId: string;
  titanProfiles: TitanOutputProfile[];
  activeTitanProfileId: string;
  ma2Profiles: Ma2OutputProfile[];
  activeMa2ProfileId: string;
  lastInputSummary: string;
  /** Setup: Art-Net으로 MA2 라이브 따라가기 */
  artNetFollowEnabled: boolean;
  /** Art-Net 수신 소스 IP (비우면 전체). 비밀 아님 */
  artNetFollowSourceIp: string;
  /** external 레이어 채널 스냅샷 */
  externalValues: ChannelValue[];
  /** MA2 OSC/Telnet 상태 한 줄 */
  ma2StatusSummary: string;

  analysis: AudioAnalysisResult | null;
  cueTimeline: CueTimeline | null;
  /** 행사 순서 큐시트. currentIndex>=0이면 모드 레이어가 이 순서를 따른다. */
  showCueSheet: ShowCueSheetState;
  /** 패드 스와이프 수동. Override 레이어로 큐보다 위에 올린다. */
  manualLive: boolean;
  manualOverrideValues: ChannelValue[] | null;
  /** 아이패드 라이브 터치. 켜지면 수동보다 먼저 Override로 쓴다. */
  liveTouch: LiveTouchState;
  playheadSec: number;
  playing: boolean;
  playbackRate: number;
  loopEnabled: boolean;
  loopSectionId: string | null;
  activeSectionId: string | null;
  reactivePresetId: string;
  reactivePresets: ReactivePreset[];
  fftBands: FftBands;
  reactiveLevel: number;
  crossfadeSec: number;
  /** Live 반응속도 0(느림)–1(빠름) */
  responseSpeed: number;
  audioFileName: string | null;
  audioStorageKey: string | null;
  audioSyncSettings: AudioSyncSettings;
  audioSyncStatus: AudioSyncLiveStatus;
  crossfade: CrossfadeState | null;
  /** 크로스페이드 대상(모드 레이어) 최종 값 */
  modeTargetValues: ChannelValue[];
  /** 타임코드 큐 쇼. 켜지면 Mode 층 값을 쇼가 맡는다(우선순위는 그대로 Mode 자리) */
  tcShow: TcShowState;
  tcStatus: TcLiveStatus;
  tcTransport: TcTransportCommand | null;

  setMode: (mode: LiveMode) => void;
  toggleBlackout: () => void;
  toggleSafeLook: () => void;
  toggleHold: () => void;
  setOverride: (padId: string | null) => void;
  setMasterDimmer: (value: number) => void;
  setCrossfadeSec: (sec: number) => void;
  setResponseSpeed: (speed: number) => void;
  setBpm: (bpm: number) => void;
  setSyncSource: (source: string) => void;
  setOutputProfile: (profile: string) => void;
  setOutputRouting: (routing: Partial<OutputRouting>) => void;
  setActiveArtNetProfile: (id: string) => void;
  upsertArtNetProfile: (profile: ArtNetProfile) => void;
  setActivePatchSet: (id: string) => void;
  upsertPatchSet: (set: PatchSet) => void;
  setActiveAbletonProfile: (id: string) => void;
  upsertAbletonProfile: (profile: AbletonInputProfile) => void;
  setActiveResolumeProfile: (id: string) => void;
  upsertResolumeProfile: (profile: ResolumeInputProfile) => void;
  setActiveTitanProfile: (id: string) => void;
  upsertTitanProfile: (profile: TitanOutputProfile) => void;
  setActiveMa2Profile: (id: string) => void;
  upsertMa2Profile: (profile: Ma2OutputProfile) => void;
  setLastInputSummary: (summary: string) => void;
  setArtNetFollowEnabled: (enabled: boolean) => void;
  setArtNetFollowSourceIp: (ip: string) => void;
  setExternalValues: (values: ChannelValue[]) => void;
  setMa2StatusSummary: (summary: string) => void;
  /** Setup Host → main ioHub.setEndpoints */
  applyMa2Endpoints: () => void;
  persistPatchAndProfiles: () => void;
  setInventory: (db: InventoryDb) => void;
  setStageForm: (form: StageForm) => void;
  setLlmSettings: (settings: LlmSettings) => void;
  runAiPlacement: (opts?: { forceRules?: boolean }) => Promise<PlacementRecommendation>;
  applyPlacementToProject: () => {
    ownedCount: number;
    shortageCount: number;
  };
  loadStage4Persisted: () => Promise<void>;

  applyShared: (shared: SharedSyncState) => void;
  setAnalysis: (analysis: AudioAnalysisResult | null, fileName?: string) => void;
  regenerateCues: () => void;
  setCueTimeline: (timeline: CueTimeline | null) => void;
  updateCue: (
    cueId: string,
    patch: Partial<Pick<CueEvent, 'timeSec' | 'label' | 'intensity'>>,
  ) => void;
  setPlayhead: (sec: number, opts?: { sync?: boolean }) => void;
  setPlaying: (playing: boolean) => void;
  setPlaybackRate: (rate: number) => void;
  setLoop: (enabled: boolean, sectionId?: string | null) => void;
  jumpToSection: (sectionId: string) => void;
  setActiveSection: (sectionId: string | null) => void;
  updateSections: (sections: SongSection[]) => void;
  patchSection: (
    id: string,
    patch: Partial<Pick<SongSection, 'label' | 'startSec' | 'endSec'>>,
  ) => void;
  setReactivePreset: (id: string) => void;
  patchReactivePreset: (
    id: string,
    patch: Partial<Omit<ReactivePreset, 'id'>>,
  ) => void;
  setFftBands: (bands: FftBands, level: number) => void;
  setAudioStorage: (key: string | null, fileName: string | null) => void;
  beginCrossfadeTo: (target: ChannelValue[]) => void;
  tickCrossfade: (nowMs?: number) => void;

  setShowCueSheet: (sheet: ShowCueSheetState) => void;
  addShowFixedCue: (label: string, lookId: string) => void;
  addShowSongCue: (songId: string, label?: string) => void;
  removeShowCue: (cueId: string) => void;
  moveShowCue: (cueId: string, dir: -1 | 1) => void;
  updateShowCue: (
    cueId: string,
    patch: Partial<{ label: string; lookId: string; songId: string }>,
  ) => void;
  upsertShowSong: (song: ShowSongRecord) => void;
  registerLoadedSong: (
    analysis: AudioAnalysisResult,
    audioStorageKey: string,
  ) => void;
  cueSheetGo: () => void;
  cueSheetNext: () => void;
  cueSheetPrev: () => void;
  markShowSongEnded: () => void;
  setManualLive: (on: boolean) => void;
  setManualAdjust: (adjust: ManualAdjust) => void;
  liveTouchFirePreset: (presetId: string) => void;
  liveTouchSetBank: (bank: LiveTouchBank) => void;
  liveTouchSetLock: (locked: boolean) => void;
  liveTouchBeginEdit: (presetId: string) => void;
  liveTouchSetEditMode: (mode: LiveTouchEditMode) => void;
  liveTouchPatchDraft: (
    fixtureId: string,
    patch: { r?: number; g?: number; b?: number; pan?: number; tilt?: number; beam?: number },
  ) => void;
  liveTouchSaveEdit: () => void;
  liveTouchCancelEdit: () => void;
  liveTouchResetPreset: (presetId: string) => void;
  liveTouchSetTracking: (on: boolean) => void;
  liveTouchTogglePresetTracking: (presetId: string) => void;
  liveTouchSelectFixture: (fixtureId: string) => void;
  liveTouchAddTracker: () => void;
  liveTouchPlaceTracker: (fixtureId: string, x: number, y: number) => void;
  liveTouchAim: (x: number, y: number) => void;
  liveTouchFlash: (flashId: string, held: boolean) => void;
  liveTouchSceneMix: (sceneId: string, mix: number) => void;
  liveTouchToggleScene: (sceneId: string) => void;
  liveTouchFullWhite: (on: boolean) => void;
  liveTouchAuto: (on: boolean) => void;
  liveTouchTempoMul: (mul: TempoMul) => void;
  liveTouchBeatSync: (on: boolean) => void;
  liveTouchClear: () => void;
  liveTouchSetXf: (sec: number) => void;
  liveTouchTick: (nowMs?: number) => void;
  rebuildLiveTouchForPatch: () => void;

  getModeLayerValues: () => ChannelValue[];
  getOutput: () => ChannelValue[];
  setAudioSyncSettings: (patch: Partial<AudioSyncSettings>) => void;
  applyAudioSyncStatus: (patch: Partial<AudioSyncLiveStatus>) => void;
  applyAudioSyncBpm: (bpm: number) => void;
  ingestAudioSyncMessage: (message: InboundLightMessage) => void;
  noteAudioManualZones: (zones: AudioZone[]) => void;
  resumeAudioSync: () => void;

  setTcShow: (show: TcShowState) => void;
  setTcSettings: (patch: Partial<TcShowSettings>) => void;
  addTcCue: (cue: TcCue) => void;
  updateTcCue: (cueId: string, patch: Partial<TcCue>) => void;
  removeTcCue: (cueId: string) => void;
  replaceTcCues: (cues: TcCue[]) => void;
  /** 재생·정지·위치·GO·수동 해제. Live 창이면 바로, Setup이면 Live로 보낸다 */
  tcCommand: (action: TcTransportAction, sec?: number) => void;
  /** Live 창: 받은 운전 명령을 실행한다 */
  applyTcCommand: (cmd: TcTransportCommand) => void;
  /** 수동(Override·수동·라이브 터치)을 풀고 쇼로 돌아간다 */
  releaseManualForTc: () => void;
  /** 쇼 상태를 공유한다(Live 창). force면 바뀐 게 없어도 보낸다 */
  publishTcStatus: (force?: boolean) => void;
}

/** 지금 Override 층에 수동 조작이 올라가 있는지 */
function isManualActive(s: {
  activeOverrideId: string | null;
  manualLive: boolean;
  liveTouch: LiveTouchState;
}): boolean {
  return s.activeOverrideId !== null || s.manualLive || s.liveTouch.engaged;
}

function buildLayers(state: {
  blackout: boolean;
  safeLook: boolean;
  hold: boolean;
  heldValues: ChannelValue[] | null;
  activeOverrideId: string | null;
  manualLive?: boolean;
  manualOverrideValues?: ChannelValue[] | null;
  liveTouchOn?: boolean;
  liveTouchValues?: ChannelValue[] | null;
  /** Art-Net/MA2 따라가기 — Override 아래 · Mode 위 */
  artNetFollowEnabled?: boolean;
  externalValues?: ChannelValue[] | null;
  modeValues: ChannelValue[];
  overridePads: OverridePad[];
  safeLookValues: ChannelValue[];
  fixtures: FixtureDef[];
}): LayerContribution[] {
  const overridePad = state.overridePads.find(
    (p) => p.id === state.activeOverrideId,
  );
  const liveOn =
    Boolean(state.liveTouchOn) &&
    Array.isArray(state.liveTouchValues) &&
    (state.liveTouchValues?.length ?? 0) > 0;
  const manualOn =
    Boolean(state.manualLive) &&
    Array.isArray(state.manualOverrideValues) &&
    (state.manualOverrideValues?.length ?? 0) > 0;
  const overrideValues = liveOn
    ? (state.liveTouchValues ?? [])
    : manualOn
      ? (state.manualOverrideValues ?? [])
      : (overridePad?.values ?? []);
  const externalOn =
    Boolean(state.artNetFollowEnabled) &&
    Array.isArray(state.externalValues) &&
    (state.externalValues?.length ?? 0) > 0;

  return [
    {
      layer: 'blackout',
      active: state.blackout,
      values: channelsFromFixtures(state.fixtures),
    },
    {
      layer: 'safeLook',
      active: state.safeLook,
      values: state.safeLookValues,
    },
    {
      layer: 'hold',
      active: state.hold && state.heldValues !== null,
      values: state.heldValues ?? [],
    },
    {
      layer: 'override',
      active: liveOn || manualOn || Boolean(overridePad),
      values: overrideValues,
    },
    {
      layer: 'external',
      active: externalOn,
      values: state.externalValues ?? [],
    },
    {
      layer: 'mode',
      active: true,
      values: state.modeValues,
    },
  ];
}

function sendManualOverride(zones: AudioZone[]): void {
  if (typeof window === 'undefined') return;
  for (const zone of zones) {
    void window.aiLighting?.sendAudioManualOverride?.(zone, 10_000);
  }
}

function zonesForFixtureIds(
  fixtureIds: string[],
  fixtures: FixtureDef[],
  patchFixtures: { id: string }[],
  placements: PlacementItem[],
): AudioZone[] {
  const map = classifyAllZones(
    fixtures,
    patchFixtures as import('../patch/types').PatchFixture[],
    placements,
  );
  const zones = new Set<AudioZone>();
  for (const id of fixtureIds) {
    const zone = map.get(id);
    if (zone && zone !== 'KEY_LIGHT') zones.add(zone);
  }
  return [...zones];
}

function reactiveValues(
  level: number,
  bands: FftBands,
  base: ChannelValue[],
): ChannelValue[] {
  const mul = Math.min(1, Math.max(0, level));
  return base.map((v) => {
    if (v.kind === 'dimmer' || v.kind === 'virtualDimmer') {
      return {
        ...v,
        value: Math.round(v.value * (0.15 + 0.85 * mul)),
        changedAt: Date.now(),
      };
    }
    if (v.kind === 'strobe') {
      return {
        ...v,
        value: Math.round(bands.high * mul * 180),
        changedAt: Date.now(),
      };
    }
    if (v.kind === 'color') {
      // 채널 오프셋 1/2/3 ≈ R/G/B 관례
      const boost =
        v.channel % 4 === 1
          ? bands.low
          : v.channel % 4 === 2
            ? bands.mid
            : bands.high;
      return {
        ...v,
        value: Math.round(
          Math.min(255, v.value * (0.4 + 0.6 * mul) + boost * 40),
        ),
        changedAt: Date.now(),
      };
    }
    return { ...v, changedAt: Date.now() };
  });
}

export const useSessionStore = create<SessionStore>((set, get) => ({
  blackout: false,
  safeLook: false,
  hold: false,
  activeMode: 'timeline',
  activeOverrideId: null,
  masterDimmer: 1,
  bpm: 120,
  syncSource: 'Audio File',
  outputProfile: 'Art-Net Main',
  heldValues: null,
  fixtures: DUMMY_FIXTURES,
  overridePads: OVERRIDE_PADS,
  safeLookValues: SAFE_LOOK_VALUES.map((v) => ({ ...v })),
  modeBaseValues: {
    timeline: (MODE_VALUES.timeline ?? []).map((v) => ({ ...v })),
    section: (MODE_VALUES.section ?? []).map((v) => ({ ...v })),
    reactive: (MODE_VALUES.reactive ?? []).map((v) => ({ ...v })),
  },
  reactiveTargetGroups: [],

  inventory: structuredClone(DEFAULT_INVENTORY),
  stageForm: { ...DEFAULT_STAGE_FORM },
  llmSettings: { ...DEFAULT_LLM_SETTINGS },
  placementRecommendation: null,

  patchSets: STAGE3_DEFAULTS.patchSets,
  activePatchSetId: STAGE3_DEFAULTS.activePatchSetId,
  artNetProfiles: STAGE3_DEFAULTS.artNetProfiles,
  activeArtNetProfileId: STAGE3_DEFAULTS.activeArtNetProfileId,
  outputRouting: STAGE3_DEFAULTS.outputRouting,
  abletonProfiles: STAGE3_DEFAULTS.abletonProfiles,
  activeAbletonProfileId: STAGE3_DEFAULTS.activeAbletonProfileId,
  resolumeProfiles: STAGE3_DEFAULTS.resolumeProfiles,
  activeResolumeProfileId: STAGE3_DEFAULTS.activeResolumeProfileId,
  titanProfiles: STAGE3_DEFAULTS.titanProfiles,
  activeTitanProfileId: STAGE3_DEFAULTS.activeTitanProfileId,
  ma2Profiles: STAGE3_DEFAULTS.ma2Profiles,
  activeMa2ProfileId: STAGE3_DEFAULTS.activeMa2ProfileId,
  lastInputSummary: STAGE3_DEFAULTS.lastInputSummary,
  artNetFollowEnabled: false,
  artNetFollowSourceIp: '',
  externalValues: [],
  ma2StatusSummary: '—',

  analysis: null,
  cueTimeline: null,
  showCueSheet: createEmptyShowCueSheet(),
  manualLive: false,
  manualOverrideValues: null,
  liveTouch: createDefaultLiveTouch(DUMMY_FIXTURES, DEFAULT_PATCH_SET.fixtures),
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
  crossfade: null,
  modeTargetValues: MODE_VALUES.timeline ?? [],
  tcShow: createEmptyTcShow(),
  tcStatus: { ...DEFAULT_TC_LIVE_STATUS },
  tcTransport: null,

  setMode: (mode) => {
    const s = get();
    const target = computeModeValues({
      activeMode: mode,
      cueTimeline: s.cueTimeline,
      playheadSec: s.playheadSec,
      reactiveLevel: s.reactiveLevel,
      fftBands: s.fftBands,
      modeBaseValues: s.modeBaseValues,
    });
    s.beginCrossfadeTo(target);
    set({ activeMode: mode, modeTargetValues: target });
    void syncBridge.patch({ activeMode: mode });
    if (get().showCueSheet.currentIndex >= 0) {
      refreshShowModeValues();
    }
  },

  toggleBlackout: () => {
    const blackout = !get().blackout;
    set({ blackout });
    void syncBridge.patch({ blackout });
  },
  toggleSafeLook: () => {
    const safeLook = !get().safeLook;
    set({ safeLook });
    void syncBridge.patch({ safeLook });
  },

  toggleHold: () => {
    const s = get();
    if (s.hold) {
      set({ hold: false, heldValues: null });
      void syncBridge.patch({ hold: false });
      return;
    }
    const snapshot = s.getOutput();
    set({ hold: true, heldValues: snapshot });
    void syncBridge.patch({ hold: true });
  },

  setOverride: (padId) => {
    const pad = get().overridePads.find((p) => p.id === padId);
    if (pad) {
      const ids = [...new Set(pad.values.map((v) => v.fixtureId))];
      get().noteAudioManualZones(
        zonesForFixtureIds(
          ids,
          get().fixtures,
          getActivePatchSet(get()).fixtures,
          get().placementRecommendation?.placements ?? [],
        ),
      );
    }
    if (get().manualLive && pad) {
      const snapshot = pad.values.map((v) => ({ ...v, changedAt: Date.now() }));
      set({
        activeOverrideId: padId,
        manualOverrideValues: snapshot,
      });
      void syncBridge.patch({
        activeOverrideId: padId,
        manualOverrideValues: snapshot,
      });
      return;
    }
    set({ activeOverrideId: padId });
    void syncBridge.patch({ activeOverrideId: padId });
  },
  setMasterDimmer: (value) => {
    const masterDimmer = Math.min(1, Math.max(0, value));
    set({ masterDimmer });
    void syncBridge.patch({ masterDimmer });
  },
  setCrossfadeSec: (sec) => {
    const crossfadeSec = Math.min(5, Math.max(0.05, sec));
    set({ crossfadeSec });
    void syncBridge.patch({ crossfadeSec });
  },
  setResponseSpeed: (speed) => {
    const responseSpeed = Math.min(1, Math.max(0, speed));
    set({ responseSpeed });
    void syncBridge.patch({ responseSpeed });
  },
  setBpm: (bpm) => {
    set({ bpm });
    void syncBridge.patch({ bpm });
  },
  setSyncSource: (syncSource) => {
    set({ syncSource });
    void syncBridge.patch({ syncSource });
  },
  setOutputProfile: (outputProfile) => {
    set({ outputProfile });
    void syncBridge.patch({ outputProfile });
  },

  setOutputRouting: (routing) => {
    const outputRouting = { ...get().outputRouting, ...routing };
    const outputProfile =
      get().artNetProfiles.find(
        (p) => p.id === outputRouting.activeArtNetProfileId,
      )?.name ?? get().outputProfile;
    set({
      outputRouting,
      activeArtNetProfileId: outputRouting.activeArtNetProfileId,
      outputProfile,
    });
    void syncBridge.patch({
      outputRouting,
      activeArtNetProfileId: outputRouting.activeArtNetProfileId,
      outputProfile,
    });
    if (typeof window !== 'undefined') {
      void window.aiLighting?.setOutputMode?.(
        outputRouting.mode,
        outputRouting.consoleTarget,
      );
    }
  },

  setActiveArtNetProfile: (id) => {
    get().setOutputRouting({ activeArtNetProfileId: id });
  },

  upsertArtNetProfile: (profile) => {
    const artNetProfiles = [...get().artNetProfiles];
    const idx = artNetProfiles.findIndex((p) => p.id === profile.id);
    if (idx >= 0) artNetProfiles[idx] = profile;
    else artNetProfiles.push(profile);
    set({ artNetProfiles });
    void syncBridge.patch({ artNetProfiles });
    get().persistPatchAndProfiles();
  },

  setActivePatchSet: (id) => {
    const setData = get().patchSets.find((p) => p.id === id);
    const fixtures = setData
      ? setData.fixtures.map(patchFixtureToDef)
      : get().fixtures;
    set({ activePatchSetId: id, fixtures });
    void syncBridge.patch({ activePatchSetId: id });
    get().rebuildLiveTouchForPatch();
  },

  upsertPatchSet: (patchSet) => {
    const patchSets = [...get().patchSets];
    const idx = patchSets.findIndex((p) => p.id === patchSet.id);
    if (idx >= 0) patchSets[idx] = patchSet;
    else patchSets.push(patchSet);
    const fixtures =
      patchSet.id === get().activePatchSetId
        ? patchSet.fixtures.map(patchFixtureToDef)
        : get().fixtures;
    set({ patchSets, fixtures });
    void syncBridge.patch({ patchSets });
    get().persistPatchAndProfiles();
  },

  setActiveAbletonProfile: (id) => {
    set({ activeAbletonProfileId: id });
    void syncBridge.patch({ activeAbletonProfileId: id });
  },

  upsertAbletonProfile: (profile) => {
    const abletonProfiles = [...get().abletonProfiles];
    const idx = abletonProfiles.findIndex((p) => p.id === profile.id);
    if (idx >= 0) abletonProfiles[idx] = profile;
    else abletonProfiles.push(profile);
    set({ abletonProfiles });
    void syncBridge.patch({ abletonProfiles });
  },

  setActiveResolumeProfile: (id) => {
    set({ activeResolumeProfileId: id });
    void syncBridge.patch({ activeResolumeProfileId: id });
  },

  upsertResolumeProfile: (profile) => {
    const resolumeProfiles = [...get().resolumeProfiles];
    const idx = resolumeProfiles.findIndex((p) => p.id === profile.id);
    if (idx >= 0) resolumeProfiles[idx] = profile;
    else resolumeProfiles.push(profile);
    set({ resolumeProfiles });
    void syncBridge.patch({ resolumeProfiles });
  },

  setActiveTitanProfile: (id) => {
    set({ activeTitanProfileId: id });
    void syncBridge.patch({ activeTitanProfileId: id });
  },

  upsertTitanProfile: (profile) => {
    const titanProfiles = [...get().titanProfiles];
    const idx = titanProfiles.findIndex((p) => p.id === profile.id);
    if (idx >= 0) titanProfiles[idx] = profile;
    else titanProfiles.push(profile);
    set({ titanProfiles });
    void syncBridge.patch({ titanProfiles });
  },

  upsertMa2Profile: (profile) => {
    const ma2Profiles = [...get().ma2Profiles];
    const idx = ma2Profiles.findIndex((p) => p.id === profile.id);
    if (idx >= 0) ma2Profiles[idx] = profile;
    else ma2Profiles.push(profile);
    set({ ma2Profiles });
    void syncBridge.patch({ ma2Profiles });
    // Setup Host/포트가 바뀌면 실제 Telnet·OSC 송신 대상도 같이 맞춘다.
    get().applyMa2Endpoints();
  },

  setActiveMa2Profile: (id) => {
    set({ activeMa2ProfileId: id });
    void syncBridge.patch({ activeMa2ProfileId: id });
    get().applyMa2Endpoints();
  },

  applyMa2Endpoints: () => {
    const s = get();
    const ma2 = s.ma2Profiles.find((p) => p.id === s.activeMa2ProfileId);
    if (!ma2 || typeof window === 'undefined') return;
    void window.aiLighting?.setConsoleEndpoints?.({
      ma2Host: ma2.host,
      ma2TelnetPort: ma2.telnetPort,
      ma2OscPort: ma2.oscPort,
    });
  },

  setArtNetFollowEnabled: (enabled) => {
    set({
      artNetFollowEnabled: enabled,
      externalValues: enabled ? get().externalValues : [],
    });
  },

  setArtNetFollowSourceIp: (ip) => {
    set({ artNetFollowSourceIp: ip.trim() });
  },

  setExternalValues: (values) => {
    set({ externalValues: values });
  },

  setMa2StatusSummary: (ma2StatusSummary) => {
    if (get().ma2StatusSummary === ma2StatusSummary) return;
    set({ ma2StatusSummary });
  },

  setLastInputSummary: (lastInputSummary) => {
    if (get().lastInputSummary === lastInputSummary) return;
    set({ lastInputSummary });
    void syncBridge.patch({ lastInputSummary });
  },

  persistPatchAndProfiles: () => {
    const s = get();
    const patchJson = JSON.stringify(s.patchSets, null, 2);
    const profilesJson = serializeArtNetProfiles(s.artNetProfiles);
    void window.aiLighting?.savePatchJson?.(patchJson);
    void window.aiLighting?.saveArtNetProfilesJson?.(profilesJson);
  },

  setInventory: (inventory) => {
    set({ inventory });
    void window.aiLighting?.saveInventoryJson?.(serializeInventory(inventory));
  },

  setStageForm: (stageForm) => {
    set({ stageForm });
    void window.aiLighting?.saveStageFormJson?.(serializeStageForm(stageForm));
  },

  setLlmSettings: (llmSettings) => {
    set({ llmSettings });
    void window.aiLighting?.saveLlmSettingsJson?.(
      serializeLlmSettings(llmSettings),
    );
  },

  runAiPlacement: async (opts) => {
    const s = get();
    // 키·프롬프트·규칙 폴백은 main IPC에서만 처리 (렌더러 평문 키 금지)
    const placementRecommendation = await recommendPlacement({
      inventory: s.inventory,
      stage: s.stageForm,
      settings: s.llmSettings,
      forceRules: opts?.forceRules,
    });
    set({ placementRecommendation });
    void window.aiLighting?.savePlacementJson?.(
      JSON.stringify(placementRecommendation, null, 2),
    );
    return placementRecommendation;
  },

  applyPlacementToProject: () => {
    const s = get();
    if (!s.placementRecommendation) {
      return { ownedCount: 0, shortageCount: 0 };
    }
    const applied = applyPlacementRecommendation(s.placementRecommendation);
    const patchSets = [...s.patchSets];
    const idx = patchSets.findIndex((p) => p.id === applied.patchSet.id);
    if (idx >= 0) patchSets[idx] = applied.patchSet;
    else patchSets.push(applied.patchSet);

    // 활성 Art-Net 프로파일이 이 패치를 쓰도록 연결
    const artNetProfiles = s.artNetProfiles.map((p) =>
      p.id === s.outputRouting.activeArtNetProfileId ||
      p.id === s.activeArtNetProfileId
        ? { ...p, patchSetId: applied.patchSet.id }
        : p,
    );

    const fixtures = applied.patchSet.fixtures.map(patchFixtureToDef);
    const modeBaseValues = applied.scene.modeBaseValues;
    const modeTargetValues = computeModeValues({
      activeMode: s.activeMode,
      cueTimeline: s.cueTimeline,
      playheadSec: s.playheadSec,
      reactiveLevel: s.reactiveLevel,
      fftBands: s.fftBands,
      modeBaseValues,
    });

    set({
      patchSets,
      activePatchSetId: applied.patchSet.id,
      artNetProfiles,
      fixtures,
      safeLookValues: applied.scene.safeLookValues,
      overridePads: applied.scene.overridePads,
      modeBaseValues,
      reactiveTargetGroups: applied.scene.reactiveTargetGroups,
      modeTargetValues,
      activeOverrideId: null,
    });
    get().rebuildLiveTouchForPatch();

    void syncBridge.patch({
      patchSets,
      activePatchSetId: applied.patchSet.id,
      artNetProfiles,
    });
    get().persistPatchAndProfiles();
    void window.aiLighting?.savePlacementJson?.(
      JSON.stringify(s.placementRecommendation, null, 2),
    );

    return {
      ownedCount: applied.ownedCount,
      shortageCount: applied.shortageCount,
    };
  },

  loadStage4Persisted: async () => {
    const api = window.aiLighting;
    if (!api) return;
    const [inv, stage, llm, place] = await Promise.all([
      api.loadInventoryJson?.(),
      api.loadStageFormJson?.(),
      api.loadLlmSettingsJson?.(),
      api.loadPlacementJson?.(),
    ]);
    const patch: Partial<SessionStore> = {};
    if (inv) {
      const { parseInventoryJson } = await import('../inventory/jsonIo');
      patch.inventory = parseInventoryJson(inv);
    }
    if (stage) {
      const { parseStageFormJson } = await import('../inventory/jsonIo');
      patch.stageForm = parseStageFormJson(stage);
    }
    if (llm) {
      const { parseLlmSettingsJson } = await import('../inventory/jsonIo');
      patch.llmSettings = parseLlmSettingsJson(llm);
      const has = await api.hasLlmApiKey?.();
      if (patch.llmSettings) {
        patch.llmSettings = {
          ...patch.llmSettings,
          hasApiKey: Boolean(has?.hasApiKey),
        };
      }
    }
    if (place) {
      try {
        patch.placementRecommendation = JSON.parse(
          place,
        ) as PlacementRecommendation;
      } catch {
        /* ignore */
      }
    }
    if (Object.keys(patch).length) set(patch);
  },

  applyShared: (shared) => {
    const patchSets = shared.patchSets?.length
      ? shared.patchSets
      : get().patchSets;
    const activePatchSetId =
      shared.activePatchSetId ?? get().activePatchSetId;
    const activePatch =
      patchSets.find((p) => p.id === activePatchSetId) ??
      getActivePatchSet({
        ...STAGE3_DEFAULTS,
        patchSets,
        activePatchSetId,
      });
    set({
      bpm: shared.bpm,
      syncSource: shared.syncSource,
      outputProfile: shared.outputProfile,
      activeMode: shared.activeMode,
      masterDimmer: shared.masterDimmer,
      blackout: shared.blackout ?? get().blackout,
      safeLook: shared.safeLook ?? get().safeLook,
      hold: (() => {
        const nextHold = shared.hold ?? get().hold;
        // 원격 Hold ON인데 스냅샷이 없으면 현재 출력으로 고정(돌발 암전 방지)
        if (nextHold && !get().heldValues) {
          // getOutput은 set 전에 호출 — 아래 heldValues와 함께 넣음
        }
        return nextHold;
      })(),
      heldValues: (() => {
        const nextHold = shared.hold ?? get().hold;
        if (!nextHold) return null;
        if (get().heldValues) return get().heldValues;
        return get().getOutput();
      })(),
      activeOverrideId:
        shared.activeOverrideId !== undefined
          ? shared.activeOverrideId
          : get().activeOverrideId,
      analysis: shared.analysis,
      cueTimeline: shared.cueTimeline,
      showCueSheet: shared.showCueSheet ?? get().showCueSheet,
      manualLive: shared.manualLive ?? get().manualLive,
      manualOverrideValues:
        shared.manualOverrideValues !== undefined
          ? shared.manualOverrideValues
          : get().manualOverrideValues,
      liveTouch:
        shared.liveTouch && Array.isArray(shared.liveTouch.presets)
          ? shared.liveTouch
          : get().liveTouch,
      playheadSec: shared.playheadSec,
      playing: shared.playing,
      playbackRate: shared.playbackRate,
      loopEnabled: shared.loopEnabled,
      loopSectionId: shared.loopSectionId,
      activeSectionId: shared.activeSectionId,
      reactivePresetId: shared.reactivePresetId,
      reactivePresets: shared.reactivePresets,
      fftBands: shared.fftBands,
      reactiveLevel: shared.reactiveLevel,
      crossfadeSec: shared.crossfadeSec,
      responseSpeed:
        shared.responseSpeed !== undefined
          ? shared.responseSpeed
          : get().responseSpeed,
      audioFileName: shared.audioFileName,
      audioStorageKey: shared.audioStorageKey,
      patchSets,
      activePatchSetId,
      artNetProfiles: shared.artNetProfiles?.length
        ? shared.artNetProfiles
        : get().artNetProfiles,
      activeArtNetProfileId:
        shared.activeArtNetProfileId ?? get().activeArtNetProfileId,
      outputRouting: shared.outputRouting ?? get().outputRouting,
      abletonProfiles: shared.abletonProfiles?.length
        ? shared.abletonProfiles
        : get().abletonProfiles,
      activeAbletonProfileId:
        shared.activeAbletonProfileId ?? get().activeAbletonProfileId,
      resolumeProfiles: shared.resolumeProfiles?.length
        ? shared.resolumeProfiles
        : get().resolumeProfiles,
      activeResolumeProfileId:
        shared.activeResolumeProfileId ?? get().activeResolumeProfileId,
      titanProfiles: shared.titanProfiles?.length
        ? shared.titanProfiles
        : get().titanProfiles,
      activeTitanProfileId:
        shared.activeTitanProfileId ?? get().activeTitanProfileId,
      ma2Profiles: shared.ma2Profiles?.length
        ? shared.ma2Profiles
        : get().ma2Profiles,
      activeMa2ProfileId:
        shared.activeMa2ProfileId ?? get().activeMa2ProfileId,
      lastInputSummary: shared.lastInputSummary ?? get().lastInputSummary,
      audioSyncSettings: shared.audioSyncSettings
        ? {
            ...shared.audioSyncSettings,
            zoneAllow: lockKeyLightAllow(shared.audioSyncSettings.zoneAllow),
          }
        : get().audioSyncSettings,
      audioSyncStatus: shared.audioSyncStatus ?? get().audioSyncStatus,
      tcShow: tcShowFromShared(shared),
      tcStatus: shared.tcStatus ?? get().tcStatus,
      tcTransport: shared.tcTransport ?? get().tcTransport,
      fixtures: activePatch.fixtures.map(patchFixtureToDef),
      modeTargetValues: computeFollowModeValues({
        ...get(),
        activeMode: shared.activeMode,
        cueTimeline: shared.cueTimeline,
        playheadSec: shared.playheadSec,
        reactiveLevel: shared.reactiveLevel,
        fftBands: shared.fftBands,
        showCueSheet: shared.showCueSheet ?? get().showCueSheet,
      }),
    });
    setAudioRuntimeSettings(get().audioSyncSettings);
  },

  setAnalysis: (analysis, fileName) => {
    const audioFileName = fileName ?? analysis?.fileName ?? null;
    let cueTimeline: CueTimeline | null = null;
    if (analysis) {
      cueTimeline = generateCueTimeline(analysis, get().fixtures);
      set({
        analysis,
        audioFileName,
        cueTimeline,
        bpm: analysis.beatGrid.bpm,
        syncSource: 'Audio File',
        playheadSec: 0,
        activeSectionId: analysis.sections[0]?.id ?? null,
      });
      void syncBridge.patch({
        analysis,
        audioFileName,
        cueTimeline,
        bpm: analysis.beatGrid.bpm,
        syncSource: 'Audio File',
        playheadSec: 0,
        activeSectionId: analysis.sections[0]?.id ?? null,
      });
    } else {
      set({ analysis: null, audioFileName, cueTimeline: null });
      void syncBridge.patch({
        analysis: null,
        audioFileName,
        cueTimeline: null,
      });
    }
  },

  regenerateCues: () => {
    const { analysis, fixtures } = get();
    if (!analysis) return;
    const cueTimeline = generateCueTimeline(analysis, fixtures);
    set({ cueTimeline });
    void syncBridge.patch({ cueTimeline });
  },

  setCueTimeline: (cueTimeline) => {
    set({ cueTimeline });
    void syncBridge.patch({ cueTimeline });
  },

  updateCue: (cueId, patch) => {
    const { cueTimeline } = get();
    if (!cueTimeline) return;
    const next = patchCue(cueTimeline, cueId, patch);
    set({ cueTimeline: next });
    void syncBridge.patch({ cueTimeline: next });
  },

  setPlayhead: (sec, opts) => {
    const playheadSec = Math.max(0, sec);
    const s = get();
    const section =
      s.analysis?.sections.find(
        (secItem) =>
          playheadSec >= secItem.startSec && playheadSec < secItem.endSec,
      ) ?? null;
    const modeTargetValues = computeFollowModeValues({
      ...s,
      playheadSec,
    });
    set({
      playheadSec,
      activeSectionId: section?.id ?? s.activeSectionId,
      modeTargetValues,
    });
    if (opts?.sync !== false) {
      void syncBridge.patch({
        playheadSec,
        activeSectionId: section?.id ?? s.activeSectionId,
      });
    }
  },

  setPlaying: (playing) => {
    set({ playing });
    void syncBridge.patch({ playing });
  },

  setPlaybackRate: (rate) => {
    const playbackRate = rate;
    set({ playbackRate });
    void syncBridge.patch({ playbackRate });
  },

  setLoop: (enabled, sectionId = null) => {
    set({
      loopEnabled: enabled,
      loopSectionId: enabled ? sectionId : null,
    });
    void syncBridge.patch({
      loopEnabled: enabled,
      loopSectionId: enabled ? sectionId : null,
    });
  },

  jumpToSection: (sectionId) => {
    const s = get();
    const section = s.analysis?.sections.find((x) => x.id === sectionId);
    if (!section) return;
    const target = computeModeValues({
      activeMode: s.activeMode,
      cueTimeline: s.cueTimeline,
      playheadSec: section.startSec,
      reactiveLevel: s.reactiveLevel,
      fftBands: s.fftBands,
      modeBaseValues: s.modeBaseValues,
    });
    s.beginCrossfadeTo(target);
    set({
      playheadSec: section.startSec,
      activeSectionId: sectionId,
      modeTargetValues: target,
    });
    void syncBridge.patch({
      playheadSec: section.startSec,
      activeSectionId: sectionId,
    });
  },

  setActiveSection: (activeSectionId) => {
    set({ activeSectionId });
    void syncBridge.patch({ activeSectionId });
  },

  updateSections: (sections) => {
    const { analysis } = get();
    if (!analysis) return;
    const next = { ...analysis, sections };
    get().setAnalysis(next, analysis.fileName);
  },

  patchSection: (id, patch) => {
    const { analysis } = get();
    if (!analysis) return;
    const sections = updateSectionMarker(analysis.sections, id, patch);
    // 구간만 바꾸고 큐는 수동 재생성 유도 — energy는 유지
    const next = { ...analysis, sections };
    set({ analysis: next });
    void syncBridge.patch({ analysis: next });
  },

  setReactivePreset: (id) => {
    const s = get();
    const target = computeModeValues({
      activeMode: 'reactive',
      cueTimeline: s.cueTimeline,
      playheadSec: s.playheadSec,
      reactiveLevel: s.reactiveLevel,
      fftBands: s.fftBands,
      modeBaseValues: s.modeBaseValues,
    });
    s.beginCrossfadeTo(target);
    set({ reactivePresetId: id, modeTargetValues: target });
    void syncBridge.patch({ reactivePresetId: id });
  },

  patchReactivePreset: (id, patch) => {
    const reactivePresets = updatePreset(get().reactivePresets, id, patch);
    set({ reactivePresets });
    void syncBridge.patch({ reactivePresets });
  },

  setFftBands: (fftBands, reactiveLevel) => {
    const s = get();
    if (s.activeMode !== 'reactive') {
      set({ fftBands, reactiveLevel });
      return;
    }
    const modeTargetValues = computeFollowModeValues({
      ...s,
      fftBands,
      reactiveLevel,
    });
    set({ fftBands, reactiveLevel, modeTargetValues });
  },

  setAudioStorage: (audioStorageKey, audioFileName) => {
    set({ audioStorageKey, audioFileName });
    void syncBridge.patch({ audioStorageKey, audioFileName });
  },

  beginCrossfadeTo: (target) => {
    const s = get();
    const from = s.crossfade
      ? sampleCrossfade(s.crossfade)?.values ?? s.modeTargetValues
      : s.modeTargetValues;
    set({
      crossfade: startCrossfade(from, target, s.crossfadeSec),
      modeTargetValues: target,
    });
  },

  tickCrossfade: (nowMs = Date.now()) => {
    const { crossfade } = get();
    if (!crossfade) return;
    const sample = sampleCrossfade(crossfade, nowMs);
    if (!sample) return;
    if (sample.done) {
      set({ crossfade: null, modeTargetValues: sample.values });
    }
  },

  setShowCueSheet: (sheet) => {
    set({ showCueSheet: sheet });
    persistShowCueSheet(sheet);
  },

  addShowFixedCue: (label, lookId) => {
    const sheet = addFixedCue(get().showCueSheet, label, lookId);
    get().setShowCueSheet(sheet);
  },

  addShowSongCue: (songId, label) => {
    const sheet = addSongCue(get().showCueSheet, songId, label);
    get().setShowCueSheet(sheet);
  },

  removeShowCue: (cueId) => {
    const sheet = removeShowCue(get().showCueSheet, cueId);
    get().setShowCueSheet(sheet);
    if (sheet.currentIndex < 0) refreshShowModeValues();
    else applyShowCueExecution(sheet.currentIndex);
  },

  moveShowCue: (cueId, dir) => {
    get().setShowCueSheet(moveShowCue(get().showCueSheet, cueId, dir));
  },

  updateShowCue: (cueId, patch) => {
    const sheet = updateShowCue(get().showCueSheet, cueId, patch);
    get().setShowCueSheet(sheet);
    if (sheet.currentIndex >= 0) applyShowCueExecution(sheet.currentIndex);
  },

  upsertShowSong: (song) => {
    get().setShowCueSheet(upsertShowSong(get().showCueSheet, song));
  },

  registerLoadedSong: (analysis, audioStorageKey) => {
    const cueTimeline = generateCueTimeline(analysis, get().fixtures);
    const song: ShowSongRecord = {
      id: songIdFromSourceKey(analysis.sourceKey),
      fileName: analysis.fileName,
      audioStorageKey,
      analysis,
      cueTimeline,
    };
    get().upsertShowSong(song);
  },

  cueSheetGo: () => {
    const next = goShowCue(get().showCueSheet);
    get().setShowCueSheet(next);
    if (next.currentIndex >= 0) applyShowCueExecution(next.currentIndex);
  },

  cueSheetNext: () => {
    get().setShowCueSheet(nextShowCue(get().showCueSheet));
  },

  cueSheetPrev: () => {
    const next = prevShowCue(get().showCueSheet);
    get().setShowCueSheet(next);
    if (next.currentIndex >= 0) applyShowCueExecution(next.currentIndex);
  },

  markShowSongEnded: () => {
    const sheet = markSongEnded(get().showCueSheet);
    set({ showCueSheet: sheet, playing: false });
    persistShowCueSheet(sheet);
    void syncBridge.patch({ playing: false, showCueSheet: sheet });
  },

  setManualLive: (on) => {
    if (!on) {
      set({ manualLive: false, manualOverrideValues: null });
      void syncBridge.patch({
        manualLive: false,
        manualOverrideValues: null,
      });
      return;
    }
    // 마스터 디머를 곱하기 전 값을 Override 스냅샷으로 잡는다. 디머가 두 번 곱해지지 않게.
    const s = get();
    const snapshot = mergeLayers(
      buildLayers({
        blackout: s.blackout,
        safeLook: s.safeLook,
        hold: s.hold,
        heldValues: s.heldValues,
        activeOverrideId: s.activeOverrideId,
        manualLive: s.manualLive,
        manualOverrideValues: s.manualOverrideValues,
        liveTouchOn: s.liveTouch.engaged,
        liveTouchValues: s.liveTouch.lookValues,
        artNetFollowEnabled: s.artNetFollowEnabled,
        externalValues: s.externalValues,
        modeValues: s.getModeLayerValues(),
        overridePads: s.overridePads,
        safeLookValues: s.safeLookValues,
        fixtures: s.fixtures,
      }),
    ).map((v) => ({ ...v }));
    set({
      manualLive: true,
      manualOverrideValues: snapshot,
      activeOverrideId: null,
    });
    void syncBridge.patch({
      manualLive: true,
      manualOverrideValues: snapshot,
      activeOverrideId: null,
    });
  },

  setManualAdjust: (adjust) => {
    const s = get();
    if (!s.manualLive) s.setManualLive(true);
    const base =
      get().manualOverrideValues ?? get().getOutput().map((v) => ({ ...v }));
    const next = applyManualAdjust(base, adjust, get().fixtures);
    get().noteAudioManualZones(['BACK_WASH', 'MOVING_HEAD', 'FX_STROBE']);
    set({ manualLive: true, manualOverrideValues: next });
    void syncBridge.patch({
      manualLive: true,
      manualOverrideValues: next,
    });
  },

  setAudioSyncSettings: (patch) => {
    const prev = get().audioSyncSettings;
    const next: AudioSyncSettings = {
      ...prev,
      ...patch,
      zoneAllow: lockKeyLightAllow({
        ...prev.zoneAllow,
        ...(patch.zoneAllow ?? {}),
        KEY_LIGHT: false,
      }),
      effectStrength: Math.min(
        1,
        Math.max(0, patch.effectStrength ?? prev.effectStrength),
      ),
      pulseMax: Math.min(255, Math.max(0, Math.round(patch.pulseMax ?? prev.pulseMax))),
    };
    setAudioRuntimeSettings(next);
    set({ audioSyncSettings: next });
    void syncBridge.patch({ audioSyncSettings: next });
  },

  applyAudioSyncStatus: (patch) => {
    const next = { ...get().audioSyncStatus, ...patch };
    set({ audioSyncStatus: next });
    void syncBridge.patch({ audioSyncStatus: next });
  },

  applyAudioSyncBpm: (bpm) => {
    if (!Number.isFinite(bpm) || bpm <= 0) return;
    set({
      audioSyncStatus: { ...get().audioSyncStatus, bpm },
    });
    void syncBridge.patch({
      audioSyncStatus: { ...get().audioSyncStatus, bpm },
    });
  },

  ingestAudioSyncMessage: (message) => {
    ingestAudioMessage(message);
    const runtime = getAudioRuntime();
    const status = {
      ...get().audioSyncStatus,
      bpm: runtime.bpm,
      musicState: runtime.musicState,
    };
    set({ audioSyncStatus: status });
    void syncBridge.patch({ audioSyncStatus: status });
  },

  noteAudioManualZones: (zones) => {
    const released = releaseAudioZones(zones);
    sendManualOverride(released);
  },

  resumeAudioSync: () => {
    resumeLiveAudio();
  },

  setTcShow: (show) => {
    const prev = get().tcShow;
    const next = normalizeTcShow(show);
    tcRemap(prev, next);
    set({ tcShow: next });
    void syncBridge.patch({ tcShow: next });
  },
  setTcSettings: (patch) => {
    get().setTcShow(setTcSettings(get().tcShow, patch));
  },
  addTcCue: (cue) => {
    get().setTcShow(addTcCueToShow(get().tcShow, cue));
  },
  updateTcCue: (cueId, patch) => {
    get().setTcShow(updateTcCueInShow(get().tcShow, cueId, patch));
  },
  removeTcCue: (cueId) => {
    get().setTcShow(removeTcCueFromShow(get().tcShow, cueId));
  },
  replaceTcCues: (cues) => {
    get().setTcShow(replaceTcCues(get().tcShow, cues));
  },

  tcCommand: (action, sec) => {
    const cmd: TcTransportCommand = {
      seq: Math.max(Date.now(), (get().tcTransport?.seq ?? 0) + 1),
      action,
      ...(sec !== undefined ? { sec } : {}),
    };
    if (getTcRole() === 'live') {
      set({ tcTransport: cmd });
      get().applyTcCommand(cmd);
      return;
    }
    set({ tcTransport: cmd });
    void syncBridge.patch({ tcTransport: cmd });
  },

  applyTcCommand: (cmd) => {
    const now = Date.now();
    const s = get();
    switch (cmd.action) {
      case 'play':
        if (s.tcShow.settings.source === 'score') tcFollowScore(true);
        else tcPlay(now);
        break;
      case 'stop':
        if (s.tcShow.settings.source === 'score') tcFollowScore(false);
        else tcStop(now);
        break;
      case 'locate':
        tcLocate(Math.max(0, cmd.sec ?? 0), now);
        break;
      case 'go': {
        const fired = tcGo(s.tcShow, now);
        if (fired.length > 0) onTcCuesFired();
        break;
      }
      case 'releaseManual':
        s.releaseManualForTc();
        break;
    }
    get().publishTcStatus(true);
  },

  releaseManualForTc: () => {
    const s = get();
    const liveTouch = s.liveTouch.engaged
      ? setAutoFollow(s.liveTouch, true)
      : s.liveTouch;
    resumeLiveAudio();
    set({
      activeOverrideId: null,
      manualLive: false,
      manualOverrideValues: null,
      liveTouch,
    });
    void syncBridge.patch({
      activeOverrideId: null,
      manualLive: false,
      manualOverrideValues: null,
      liveTouch,
    });
  },

  publishTcStatus: (force = false) => {
    const s = get();
    if (getTcRole() !== 'live') return;
    const next = tcStatusSnapshot(s.tcShow, s.tcShow.settings.enabled && isManualActive(s));
    const prev = s.tcStatus;
    const running =
      next.clockStatus === 'internal' ||
      next.clockStatus === 'locked' ||
      next.clockStatus === 'lostInternal';
    const changed =
      prev.clockStatus !== next.clockStatus ||
      prev.currentCueId !== next.currentCueId ||
      prev.nextCueId !== next.nextCueId ||
      prev.manualLocked !== next.manualLocked ||
      JSON.stringify(prev.score) !== JSON.stringify(next.score) ||
      (running && next.updatedAt - prev.updatedAt >= 2000) ||
      (!running && Math.abs(prev.tcSec - next.tcSec) > 0.01);
    if (!force && !changed) return;
    set({ tcStatus: next });
    void syncBridge.patch({ tcStatus: next });
  },

  getModeLayerValues: () => {
    const s = get();
    s.tickCrossfade();
    const cf = get().crossfade;
    let base = get().modeTargetValues;
    if (cf) {
      const sample = sampleCrossfade(cf);
      if (sample && !sample.done) base = sample.values;
    }
    return tcModeValues(base);
  },

  getOutput: () => {
    const s = get();
    if (s.liveTouch.engaged) s.liveTouchTick();
    const now = get();
    const patchSet = getActivePatchSet(now);
    const plain = now.getModeLayerValues();
    const withAudio = composeLiveAudio(
      plain,
      now.fixtures,
      patchSet.fixtures,
      now.placementRecommendation?.placements ?? [],
    );
    // 타임코드 큐가 timecode 모드면 음향 효과 층을 빼고, 큐가 바뀔 때는 페이드에 맞춰 섞는다
    const w = tcAudioWeight(now.tcShow);
    const modeValues =
      w >= 1 ? withAudio : w <= 0 ? plain : lerpChannelValues(plain, withAudio, w);
    const merged = mergeLayers(
      buildLayers({
        blackout: now.blackout,
        safeLook: now.safeLook,
        hold: now.hold,
        heldValues: now.heldValues,
        activeOverrideId: now.activeOverrideId,
        manualLive: now.manualLive,
        manualOverrideValues: now.manualOverrideValues,
        liveTouchOn: now.liveTouch.engaged,
        liveTouchValues: now.liveTouch.lookValues,
        artNetFollowEnabled: now.artNetFollowEnabled,
        externalValues: now.externalValues,
        modeValues,
        overridePads: now.overridePads,
        safeLookValues: now.safeLookValues,
        fixtures: now.fixtures,
      }),
    );
    return applyMasterDimmer(merged, now.masterDimmer);
  },

  liveTouchTick: (nowMs) => {
    const s = get();
    if (!s.liveTouch.engaged) return;
    const patch = getActivePatchSet(s);
    const next = refreshLook(
      s.liveTouch,
      s.fixtures,
      patch.fixtures,
      s.getModeLayerValues(),
      s.bpm,
      s.crossfadeSec,
      nowMs ?? Date.now(),
    );
    set({ liveTouch: next });
  },

  rebuildLiveTouchForPatch: () => {
    const s = get();
    const patch = getActivePatchSet(s);
    const liveTouch = rebuildLiveTouchLooks(s.liveTouch, s.fixtures, patch.fixtures);
    set({ liveTouch });
    void syncBridge.patch({ liveTouch });
  },

  liveTouchFirePreset: (presetId) => {
    const s = get();
    const patch = getActivePatchSet(s);
    const liveTouch = firePreset(
      s.liveTouch,
      presetId,
      s.getOutput(),
      s.fixtures,
      patch.fixtures,
      s.bpm,
      s.crossfadeSec,
    );
    set({ liveTouch, manualLive: false });
    void syncBridge.patch({ liveTouch, manualLive: false });
    const ids = [
      ...new Set(
        (liveTouch.lookValues ?? []).map((v) => v.fixtureId),
      ),
    ];
    get().noteAudioManualZones(
      zonesForFixtureIds(
        ids,
        get().fixtures,
        patch.fixtures,
        get().placementRecommendation?.placements ?? [],
      ),
    );
  },
  liveTouchSetBank: (bank) => {
    const liveTouch = setBank(get().liveTouch, bank);
    set({ liveTouch });
    void syncBridge.patch({ liveTouch });
  },
  liveTouchSetLock: (locked) => {
    const liveTouch = setLock(get().liveTouch, locked);
    set({ liveTouch });
    void syncBridge.patch({ liveTouch });
  },
  liveTouchBeginEdit: (presetId) => {
    const liveTouch = beginEdit(get().liveTouch, presetId);
    set({ liveTouch });
    void syncBridge.patch({ liveTouch });
  },
  liveTouchSetEditMode: (mode) => {
    const liveTouch = setEditMode(get().liveTouch, mode);
    set({ liveTouch });
    void syncBridge.patch({ liveTouch });
  },
  liveTouchPatchDraft: (fixtureId, patch) => {
    const s = get();
    get().noteAudioManualZones(
      zonesForFixtureIds(
        [fixtureId],
        s.fixtures,
        getActivePatchSet(s).fixtures,
        s.placementRecommendation?.placements ?? [],
      ),
    );
    let liveTouch = patchDraft(s.liveTouch, fixtureId, patch, s.fixtures);
    if (liveTouch.editMode === 'live') {
      const active = getActivePatchSet(s);
      liveTouch = refreshLook(
        { ...liveTouch, engaged: true },
        s.fixtures,
        active.fixtures,
        s.getModeLayerValues(),
        s.bpm,
        s.crossfadeSec,
      );
    }
    set({ liveTouch });
    void syncBridge.patch({ liveTouch });
  },
  liveTouchSaveEdit: () => {
    const liveTouch = saveEdit(get().liveTouch);
    set({ liveTouch });
    void syncBridge.patch({ liveTouch });
  },
  liveTouchCancelEdit: () => {
    const liveTouch = cancelEdit(get().liveTouch);
    set({ liveTouch });
    void syncBridge.patch({ liveTouch });
  },
  liveTouchResetPreset: (presetId) => {
    const s = get();
    const liveTouch = resetPreset(s.liveTouch, presetId, s.fixtures);
    set({ liveTouch });
    void syncBridge.patch({ liveTouch });
  },
  liveTouchSetTracking: (on) => {
    const liveTouch = setTrackingMaster(get().liveTouch, on);
    set({ liveTouch });
    get().liveTouchTick();
    void syncBridge.patch({ liveTouch: get().liveTouch });
  },
  liveTouchTogglePresetTracking: (presetId) => {
    const liveTouch = togglePresetTracking(get().liveTouch, presetId);
    set({ liveTouch });
    void syncBridge.patch({ liveTouch });
  },
  liveTouchSelectFixture: (fixtureId) => {
    const liveTouch = selectFixture(get().liveTouch, fixtureId);
    set({ liveTouch });
    void syncBridge.patch({ liveTouch });
  },
  liveTouchAddTracker: () => {
    const liveTouch = startAddTracker(get().liveTouch);
    set({ liveTouch });
    void syncBridge.patch({ liveTouch });
  },
  liveTouchPlaceTracker: (fixtureId, x, y) => {
    const liveTouch = placeTrackerStart(get().liveTouch, fixtureId, x, y);
    set({ liveTouch });
    get().liveTouchTick();
    void syncBridge.patch({ liveTouch: get().liveTouch });
  },
  liveTouchAim: (x, y) => {
    const s = get();
    const patch = getActivePatchSet(s);
    const liveTouch = aimStage(
      s.liveTouch,
      x,
      y,
      s.fixtures,
      patch.fixtures,
      s.getModeLayerValues(),
      s.bpm,
      s.crossfadeSec,
    );
    set({ liveTouch, manualLive: false });
    void syncBridge.patch({ liveTouch, manualLive: false });
  },
  liveTouchFlash: (flashId, held) => {
    const s = get();
    get().noteAudioManualZones(['BACK_WASH', 'MOVING_HEAD', 'FX_STROBE']);
    const patch = getActivePatchSet(s);
    const liveTouch = setFlash(
      s.liveTouch,
      flashId,
      held,
      s.fixtures,
      patch.fixtures,
      s.getModeLayerValues(),
      s.bpm,
      s.crossfadeSec,
    );
    set({ liveTouch });
    void syncBridge.patch({ liveTouch });
  },
  liveTouchSceneMix: (sceneId, mix) => {
    const s = get();
    get().noteAudioManualZones(['BACK_WASH', 'MOVING_HEAD', 'FX_STROBE']);
    const patch = getActivePatchSet(s);
    const liveTouch = setSceneMix(
      s.liveTouch,
      sceneId,
      mix,
      s.fixtures,
      patch.fixtures,
      s.getModeLayerValues(),
      s.bpm,
      s.crossfadeSec,
    );
    set({ liveTouch });
    void syncBridge.patch({ liveTouch });
  },
  liveTouchToggleScene: (sceneId) => {
    const s = get();
    const patch = getActivePatchSet(s);
    const liveTouch = toggleScene(
      s.liveTouch,
      sceneId,
      s.fixtures,
      patch.fixtures,
      s.getModeLayerValues(),
      s.bpm,
      s.crossfadeSec,
    );
    set({ liveTouch });
    void syncBridge.patch({ liveTouch });
  },
  liveTouchFullWhite: (on) => {
    const liveTouch = setFullWhite(get().liveTouch, on);
    set({ liveTouch });
    get().liveTouchTick();
    void syncBridge.patch({ liveTouch: get().liveTouch });
  },
  liveTouchAuto: (on) => {
    const s = get();
    if (s.hold) s.toggleHold();
    if (s.blackout && on) s.toggleBlackout();
    const liveTouch = setAutoFollow(get().liveTouch, on);
    set({ liveTouch });
    void syncBridge.patch({ liveTouch });
  },
  liveTouchTempoMul: (mul) => {
    const liveTouch = setTempoMul(get().liveTouch, mul);
    set({ liveTouch });
    void syncBridge.patch({ liveTouch });
  },
  liveTouchBeatSync: (on) => {
    const liveTouch = setBeatSync(get().liveTouch, on);
    set({ liveTouch });
    get().liveTouchTick();
    void syncBridge.patch({ liveTouch: get().liveTouch });
  },
  liveTouchClear: () => {
    const liveTouch = clearImprov(get().liveTouch);
    set({ liveTouch });
    get().liveTouchTick();
    void syncBridge.patch({ liveTouch: get().liveTouch });
  },
  liveTouchSetXf: (sec) => {
    const crossfadeSec = Math.min(3, Math.max(0.5, sec));
    set({ crossfadeSec });
    void syncBridge.patch({ crossfadeSec });
  },
}));

function persistShowCueSheet(sheet: ShowCueSheetState) {
  void syncBridge.patch({ showCueSheet: sheet });
}

/**
 * 타임코드 쇼가 켜져 있으면 Mode 층 값을 쇼 값으로 바꾼다.
 * 쇼가 아직 아무 큐도 안 냈으면 원래 Mode 값(base)을 그대로 쓴다.
 */
function tcModeValues(base: ChannelValue[]): ChannelValue[] {
  const s = useSessionStore.getState();
  const show = s.tcShow;
  if (!show.settings.enabled || show.cues.length === 0) return base;
  const nowMs = Date.now();
  const patchFixtures = getActivePatchSet(s).fixtures;
  const frame = tcFrame(show, nowMs, base, (cue) =>
    buildTcCueLook(cue, {
      fixtures: s.fixtures,
      patchFixtures,
      nowMs,
      patternSec: (rateHz) => tcPatternSec(show, rateHz, nowMs),
      reactiveValues: () =>
        computeModeValues({
          activeMode: 'reactive',
          reactiveLevel: s.reactiveLevel,
          fftBands: s.fftBands,
          modeBaseValues: s.modeBaseValues,
        }),
    }),
  );
  if (frame.fired.length > 0) onTcCuesFired();
  return frame.values ?? base;
}

/**
 * 새 큐가 발동했을 때. 정책이 「다음 큐 진입 시 자동 복귀」면 수동을 푼다.
 * 출력 계산 도중이라 상태 변경은 바로 다음 마이크로태스크로 미룬다.
 */
function onTcCuesFired() {
  if (getTcRole() !== 'live') return;
  // 큐가 발동한 그 순간에 켜져 있던 수동만 푼다. 발동 직후에 새로 누른 수동은 두어야 한다.
  const s0 = useSessionStore.getState();
  const release =
    s0.tcShow.settings.manualPolicy === 'releaseOnNextCue' && isManualActive(s0);
  queueMicrotask(() => {
    if (release) useSessionStore.getState().releaseManualForTc();
    useSessionStore.getState().publishTcStatus(true);
  });
}

let lastSharedTcShow: unknown = null;

function tcShowFromShared(shared: SharedSyncState): TcShowState {
  const current = useSessionStore.getState().tcShow;
  const incoming = shared.tcShow as TcShowState | null | undefined;
  if (!incoming || !Array.isArray(incoming.cues)) return current;
  if (incoming === lastSharedTcShow) return current;
  lastSharedTcShow = incoming;
  const next = normalizeTcShow(incoming);
  tcRemap(current, next);
  return next;
}

function computeFollowModeValues(s: {
  activeMode: LiveMode;
  cueTimeline: CueTimeline | null;
  playheadSec: number;
  reactiveLevel: number;
  fftBands: FftBands;
  modeBaseValues: {
    timeline: ChannelValue[];
    section: ChannelValue[];
    reactive: ChannelValue[];
  };
  fixtures: FixtureDef[];
  showCueSheet: ShowCueSheetState;
}): ChannelValue[] {
  const item = currentShowItem(s.showCueSheet);
  if (item?.kind === 'fixed') {
    return buildFixedLookValues(item.lookId ?? 'house', s.fixtures);
  }
  if (item?.kind === 'song') {
    const song = findShowSong(s.showCueSheet, item.songId);
    const timeline = song?.cueTimeline ?? s.cueTimeline;
    const fromCues = gatherCueValuesAt(timeline, s.playheadSec);
    if (fromCues.length > 0) return fromCues;
  }
  return computeModeValues({
    activeMode: s.activeMode,
    cueTimeline: s.cueTimeline,
    playheadSec: s.playheadSec,
    reactiveLevel: s.reactiveLevel,
    fftBands: s.fftBands,
    modeBaseValues: s.modeBaseValues,
  });
}

function refreshShowModeValues() {
  const s = useSessionStore.getState();
  const target = computeFollowModeValues(s);
  s.beginCrossfadeTo(target);
  useSessionStore.setState({ modeTargetValues: target });
}

function applyShowCueExecution(index: number) {
  const s = useSessionStore.getState();
  const item = s.showCueSheet.items[index];
  if (!item) return;

  if (item.kind === 'fixed') {
    const target = buildFixedLookValues(item.lookId ?? 'house', s.fixtures);
    s.beginCrossfadeTo(target);
    useSessionStore.setState({
      playing: false,
      modeTargetValues: target,
      activeMode: 'timeline',
    });
    void syncBridge.patch({
      playing: false,
      activeMode: 'timeline',
      showCueSheet: s.showCueSheet,
    });
    return;
  }

  const song = findShowSong(s.showCueSheet, item.songId);
  if (!song) return;
  const playheadSec = 0;
  const target = gatherCueValuesAt(song.cueTimeline, playheadSec);
  const modeTargetValues =
    target.length > 0
      ? target
      : computeModeValues({
          activeMode: 'timeline',
          cueTimeline: song.cueTimeline,
          playheadSec,
          modeBaseValues: s.modeBaseValues,
        });
  s.beginCrossfadeTo(modeTargetValues);
  useSessionStore.setState({
    analysis: song.analysis,
    cueTimeline: song.cueTimeline,
    audioFileName: song.fileName,
    audioStorageKey: song.audioStorageKey,
    bpm: song.analysis.beatGrid.bpm,
    playheadSec,
    playing: true,
    loopEnabled: false,
    loopSectionId: null,
    activeSectionId: song.analysis.sections[0]?.id ?? null,
    activeMode: 'timeline',
    modeTargetValues,
  });
  void syncBridge.patch({
    analysis: song.analysis,
    cueTimeline: song.cueTimeline,
    audioFileName: song.fileName,
    audioStorageKey: song.audioStorageKey,
    bpm: song.analysis.beatGrid.bpm,
    playheadSec,
    playing: true,
    loopEnabled: false,
    loopSectionId: null,
    activeSectionId: song.analysis.sections[0]?.id ?? null,
    activeMode: 'timeline',
    showCueSheet: s.showCueSheet,
  });
}

function computeModeValues(params: {
  activeMode: LiveMode;
  cueTimeline?: CueTimeline | null;
  playheadSec?: number;
  reactiveLevel?: number;
  fftBands?: FftBands;
  modeBaseValues?: {
    timeline: ChannelValue[];
    section: ChannelValue[];
    reactive: ChannelValue[];
  };
}): ChannelValue[] {
  const bases = params.modeBaseValues ?? {
    timeline: MODE_VALUES.timeline ?? [],
    section: MODE_VALUES.section ?? [],
    reactive: MODE_VALUES.reactive ?? [],
  };
  if (params.activeMode === 'timeline' || params.activeMode === 'section') {
    const fromCues = gatherCueValuesAt(
      params.cueTimeline ?? null,
      params.playheadSec ?? 0,
    );
    if (fromCues.length > 0) return fromCues;
    return bases[params.activeMode] ?? [];
  }
  const base = bases.reactive ?? [];
  return reactiveValues(
    params.reactiveLevel ?? 0,
    params.fftBands ?? { low: 0, mid: 0, high: 0 },
    base,
  );
}

/** 테스트용 — 스토어 없이 출력 */
export function computeOutput(params: {
  blackout: boolean;
  safeLook: boolean;
  hold: boolean;
  heldValues: ChannelValue[] | null;
  activeOverrideId: string | null;
  activeMode: LiveMode;
  masterDimmer: number;
  overridePads?: OverridePad[];
  modeValues?: ChannelValue[];
  safeLookValues?: ChannelValue[];
  fixtures?: FixtureDef[];
  artNetFollowEnabled?: boolean;
  externalValues?: ChannelValue[];
}): ChannelValue[] {
  const pads = params.overridePads ?? OVERRIDE_PADS;
  const modeValues =
    params.modeValues ?? MODE_VALUES[params.activeMode] ?? [];
  const fixtures = params.fixtures ?? DUMMY_FIXTURES;
  const merged = mergeLayers(
    buildLayers({
      blackout: params.blackout,
      safeLook: params.safeLook,
      hold: params.hold,
      heldValues: params.heldValues,
      activeOverrideId: params.activeOverrideId,
      artNetFollowEnabled: params.artNetFollowEnabled,
      externalValues: params.externalValues,
      modeValues,
      overridePads: pads,
      safeLookValues: params.safeLookValues ?? SAFE_LOOK_VALUES,
      fixtures,
    }),
  );
  return applyMasterDimmer(merged, params.masterDimmer);
}

// 기존 import 호환
export { useSessionStore as useLightingStore };
export { findPreset };
