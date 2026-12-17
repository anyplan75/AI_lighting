/**
 * Companion 상태 Tally 스냅샷.
 */

import type { CompanionTally } from './commands';
import type { LiveMode } from '../engine/types';

export interface TallyInput {
  blackout: boolean;
  safeLook: boolean;
  hold: boolean;
  activeMode: LiveMode;
  activeOverrideId: string | null;
  masterDimmer: number;
  bpm: number;
  syncSource: string;
  playing: boolean;
  loopEnabled: boolean;
  loopSectionId: string | null;
  activeSectionId: string | null;
  reactivePresetId: string;
  failoverActive?: boolean;
  failoverReason?: string | null;
  failoverAction?: 'hold' | 'safeLook' | null;
  artnetRunning?: boolean;
  artnetFrames?: number;
  artnetPackets?: number;
  artnetLastError?: string | null;
  outputMode?: string;
  companionPort?: number;
  showFollow?: boolean;
  showCurrentLabel?: string;
  showNextLabel?: string;
  showSongEnded?: boolean;
  showCurrentIndex?: number;
  showStandbyIndex?: number;
  manualLive?: boolean;
  manualR?: number;
  manualG?: number;
  manualB?: number;
  manualPan?: number;
  manualTilt?: number;
  now?: number;
}

export function buildTally(input: TallyInput): CompanionTally {
  return {
    blackout: input.blackout,
    safeLook: input.safeLook,
    hold: input.hold,
    activeMode: input.activeMode,
    activeOverrideId: input.activeOverrideId,
    masterDimmer: input.masterDimmer,
    bpm: input.bpm,
    syncSource: input.syncSource,
    playing: input.playing,
    loopEnabled: input.loopEnabled,
    loopSectionId: input.loopSectionId,
    activeSectionId: input.activeSectionId,
    reactivePresetId: input.reactivePresetId,
    failoverActive: Boolean(input.failoverActive),
    failoverReason: input.failoverReason ?? null,
    failoverAction: input.failoverAction ?? null,
    artnetRunning: Boolean(input.artnetRunning),
    artnetFrames: input.artnetFrames ?? 0,
    artnetPackets: input.artnetPackets ?? 0,
    artnetLastError: input.artnetLastError ?? null,
    outputMode: input.outputMode ?? 'direct',
    companionPort: input.companionPort ?? 3920,
    showFollow: Boolean(input.showFollow),
    showCurrentLabel: input.showCurrentLabel ?? '시작 전',
    showNextLabel: input.showNextLabel ?? '—',
    showSongEnded: Boolean(input.showSongEnded),
    showCurrentIndex: input.showCurrentIndex ?? -1,
    showStandbyIndex: input.showStandbyIndex ?? 0,
    manualLive: Boolean(input.manualLive),
    manualR: input.manualR ?? 255,
    manualG: input.manualG ?? 180,
    manualB: input.manualB ?? 80,
    manualPan: input.manualPan ?? 128,
    manualTilt: input.manualTilt ?? 128,
    updatedAt: input.now ?? Date.now(),
  };
}
