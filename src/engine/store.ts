import { create } from 'zustand';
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

export interface LightingStore {
  blackout: boolean;
  safeLook: boolean;
  hold: boolean;
  activeMode: LiveMode;
  activeOverrideId: string | null;
  masterDimmer: number;
  bpm: number;
  syncSource: string;
  outputProfile: string;
  /** Hold 시점에 고정한 출력 */
  heldValues: ChannelValue[] | null;
  fixtures: typeof DUMMY_FIXTURES;
  overridePads: OverridePad[];

  setMode: (mode: LiveMode) => void;
  toggleBlackout: () => void;
  toggleSafeLook: () => void;
  toggleHold: () => void;
  setOverride: (padId: string | null) => void;
  setMasterDimmer: (value: number) => void;
  setBpm: (bpm: number) => void;
  setSyncSource: (source: string) => void;
  setOutputProfile: (profile: string) => void;

  /** 현재 레이어 병합 + 마스터 디머 적용 결과 */
  getOutput: () => ChannelValue[];
}

function buildLayers(state: {
  blackout: boolean;
  safeLook: boolean;
  hold: boolean;
  heldValues: ChannelValue[] | null;
  activeOverrideId: string | null;
  activeMode: LiveMode;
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
      values: MODE_VALUES[state.activeMode] ?? [],
    },
  ];
}

export const useLightingStore = create<LightingStore>((set, get) => ({
  blackout: false,
  safeLook: false,
  hold: false,
  activeMode: 'timeline',
  activeOverrideId: null,
  masterDimmer: 1,
  bpm: 120,
  syncSource: 'Internal',
  outputProfile: 'Art-Net Main',
  heldValues: null,
  fixtures: DUMMY_FIXTURES,
  overridePads: OVERRIDE_PADS,

  setMode: (mode) => set({ activeMode: mode }),

  toggleBlackout: () => set((s) => ({ blackout: !s.blackout })),

  toggleSafeLook: () => set((s) => ({ safeLook: !s.safeLook })),

  toggleHold: () => {
    const s = get();
    if (s.hold) {
      set({ hold: false, heldValues: null });
      return;
    }
    // Hold 켤 때: 현재 출력(홀드 레이어 제외)을 스냅샷
    const snapshot = computeOutput({
      blackout: s.blackout,
      safeLook: s.safeLook,
      hold: false,
      heldValues: null,
      activeOverrideId: s.activeOverrideId,
      activeMode: s.activeMode,
      masterDimmer: s.masterDimmer,
      overridePads: s.overridePads,
    });
    set({ hold: true, heldValues: snapshot });
  },

  setOverride: (padId) => set({ activeOverrideId: padId }),

  setMasterDimmer: (value) =>
    set({ masterDimmer: Math.min(1, Math.max(0, value)) }),

  setBpm: (bpm) => set({ bpm }),
  setSyncSource: (syncSource) => set({ syncSource }),
  setOutputProfile: (outputProfile) => set({ outputProfile }),

  getOutput: () => {
    const s = get();
    return computeOutput({
      blackout: s.blackout,
      safeLook: s.safeLook,
      hold: s.hold,
      heldValues: s.heldValues,
      activeOverrideId: s.activeOverrideId,
      activeMode: s.activeMode,
      masterDimmer: s.masterDimmer,
      overridePads: s.overridePads,
    });
  },
}));

/** 테스트·Node에서 스토어 없이 출력 계산 */
export function computeOutput(params: {
  blackout: boolean;
  safeLook: boolean;
  hold: boolean;
  heldValues: ChannelValue[] | null;
  activeOverrideId: string | null;
  activeMode: LiveMode;
  masterDimmer: number;
  overridePads?: OverridePad[];
}): ChannelValue[] {
  const pads = params.overridePads ?? OVERRIDE_PADS;
  const merged = mergeLayers(
    buildLayers({
      blackout: params.blackout,
      safeLook: params.safeLook,
      hold: params.hold,
      heldValues: params.heldValues,
      activeOverrideId: params.activeOverrideId,
      activeMode: params.activeMode,
      overridePads: pads,
    }),
  );
  return applyMasterDimmer(merged, params.masterDimmer);
}
