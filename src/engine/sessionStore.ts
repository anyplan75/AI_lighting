import { create } from 'zustand';
import type { AudioAnalysisResult, FftBands, ReactivePreset } from '../audio/types';
import { DEFAULT_REACTIVE_PRESETS, findPreset, updatePreset } from '../audio/presets';
import { updateSectionMarker } from '../audio/sections';
import type { SongSection } from '../audio/types';
import { generateCueTimeline, patchCue } from '../cues/generate';
import type { CueEvent, CueTimeline } from '../cues/types';
import { gatherCueValuesAt } from '../cues/timeline';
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
  allFixtureChannels,
  DUMMY_FIXTURES,
} from './dummyData';
import { mergeLayers, type LayerContribution } from './merge';
import { applyMasterDimmer } from './masterDimmer';
import type { ChannelValue, LiveMode, OverridePad } from './types';
import { syncBridge } from '../shared/syncBridge';
import type { SharedSyncState } from '../shared/types';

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

  analysis: AudioAnalysisResult | null;
  cueTimeline: CueTimeline | null;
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
  audioFileName: string | null;
  audioStorageKey: string | null;
  crossfade: CrossfadeState | null;
  /** 크로스페이드 대상(모드 레이어) 최종 값 */
  modeTargetValues: ChannelValue[];

  setMode: (mode: LiveMode) => void;
  toggleBlackout: () => void;
  toggleSafeLook: () => void;
  toggleHold: () => void;
  setOverride: (padId: string | null) => void;
  setMasterDimmer: (value: number) => void;
  setBpm: (bpm: number) => void;
  setSyncSource: (source: string) => void;
  setOutputProfile: (profile: string) => void;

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

  getModeLayerValues: () => ChannelValue[];
  getOutput: () => ChannelValue[];
}

function buildLayers(state: {
  blackout: boolean;
  safeLook: boolean;
  hold: boolean;
  heldValues: ChannelValue[] | null;
  activeOverrideId: string | null;
  modeValues: ChannelValue[];
  overridePads: OverridePad[];
}): LayerContribution[] {
  const overridePad = state.overridePads.find(
    (p) => p.id === state.activeOverrideId,
  );

  return [
    {
      layer: 'blackout',
      active: state.blackout,
      values: allFixtureChannels(),
    },
    {
      layer: 'safeLook',
      active: state.safeLook,
      values: SAFE_LOOK_VALUES,
    },
    {
      layer: 'hold',
      active: state.hold && state.heldValues !== null,
      values: state.heldValues ?? [],
    },
    {
      layer: 'override',
      active: Boolean(overridePad),
      values: overridePad?.values ?? [],
    },
    {
      layer: 'mode',
      active: true,
      values: state.modeValues,
    },
  ];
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
  crossfade: null,
  modeTargetValues: MODE_VALUES.timeline ?? [],

  setMode: (mode) => {
    const s = get();
    const target = computeModeValues({
      activeMode: mode,
      cueTimeline: s.cueTimeline,
      playheadSec: s.playheadSec,
      reactiveLevel: s.reactiveLevel,
      fftBands: s.fftBands,
    });
    s.beginCrossfadeTo(target);
    set({ activeMode: mode, modeTargetValues: target });
    void syncBridge.patch({ activeMode: mode });
  },

  toggleBlackout: () => set((s) => ({ blackout: !s.blackout })),
  toggleSafeLook: () => set((s) => ({ safeLook: !s.safeLook })),

  toggleHold: () => {
    const s = get();
    if (s.hold) {
      set({ hold: false, heldValues: null });
      return;
    }
    const snapshot = s.getOutput();
    set({ hold: true, heldValues: snapshot });
  },

  setOverride: (padId) => set({ activeOverrideId: padId }),
  setMasterDimmer: (value) => {
    const masterDimmer = Math.min(1, Math.max(0, value));
    set({ masterDimmer });
    void syncBridge.patch({ masterDimmer });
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

  applyShared: (shared) => {
    set({
      bpm: shared.bpm,
      syncSource: shared.syncSource,
      outputProfile: shared.outputProfile,
      activeMode: shared.activeMode,
      masterDimmer: shared.masterDimmer,
      analysis: shared.analysis,
      cueTimeline: shared.cueTimeline,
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
      audioFileName: shared.audioFileName,
      audioStorageKey: shared.audioStorageKey,
      modeTargetValues: computeModeValues({
        activeMode: shared.activeMode,
        cueTimeline: shared.cueTimeline,
        playheadSec: shared.playheadSec,
        reactiveLevel: shared.reactiveLevel,
        fftBands: shared.fftBands,
      }),
    });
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
    const modeTargetValues = computeModeValues({
      activeMode: s.activeMode,
      cueTimeline: s.cueTimeline,
      playheadSec,
      reactiveLevel: s.reactiveLevel,
      fftBands: s.fftBands,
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
    const modeTargetValues = computeModeValues({
      activeMode: s.activeMode,
      cueTimeline: s.cueTimeline,
      playheadSec: s.playheadSec,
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

  getModeLayerValues: () => {
    const s = get();
    s.tickCrossfade();
    const cf = get().crossfade;
    if (cf) {
      const sample = sampleCrossfade(cf);
      if (sample && !sample.done) return sample.values;
    }
    return get().modeTargetValues;
  },

  getOutput: () => {
    const s = get();
    const modeValues = s.getModeLayerValues();
    const merged = mergeLayers(
      buildLayers({
        blackout: s.blackout,
        safeLook: s.safeLook,
        hold: s.hold,
        heldValues: s.heldValues,
        activeOverrideId: s.activeOverrideId,
        modeValues,
        overridePads: s.overridePads,
      }),
    );
    return applyMasterDimmer(merged, s.masterDimmer);
  },
}));

function computeModeValues(params: {
  activeMode: LiveMode;
  cueTimeline?: CueTimeline | null;
  playheadSec?: number;
  reactiveLevel?: number;
  fftBands?: FftBands;
}): ChannelValue[] {
  if (params.activeMode === 'timeline' || params.activeMode === 'section') {
    const fromCues = gatherCueValuesAt(
      params.cueTimeline ?? null,
      params.playheadSec ?? 0,
    );
    if (fromCues.length > 0) return fromCues;
    return MODE_VALUES[params.activeMode] ?? [];
  }
  const base = MODE_VALUES.reactive ?? [];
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
}): ChannelValue[] {
  const pads = params.overridePads ?? OVERRIDE_PADS;
  const modeValues =
    params.modeValues ?? MODE_VALUES[params.activeMode] ?? [];
  const merged = mergeLayers(
    buildLayers({
      blackout: params.blackout,
      safeLook: params.safeLook,
      hold: params.hold,
      heldValues: params.heldValues,
      activeOverrideId: params.activeOverrideId,
      modeValues,
      overridePads: pads,
    }),
  );
  return applyMasterDimmer(merged, params.masterDimmer);
}

// 기존 import 호환
export { useSessionStore as useLightingStore };
export { findPreset };
