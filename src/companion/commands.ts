/**
 * Companion 원격·단축키 공통 명령.
 * Live UI를 늘리지 않고 엔진·공유 스토어만 조작한다.
 */

import type { LiveMode } from '../engine/types';

export type CompanionOp =
  | 'setMode'
  | 'sectionJump'
  | 'sectionLoop'
  | 'tapTempo'
  | 'setPreset'
  | 'setOverride'
  | 'setSafeLook'
  | 'setBlackout'
  | 'setHold'
  | 'setMasterDimmer'
  | 'toggleSafeLook'
  | 'toggleBlackout'
  | 'toggleHold'
  | 'cueSheetGo'
  | 'cueSheetNext'
  | 'cueSheetPrev'
  | 'setManualLive'
  | 'setManualAdjust';

export interface CompanionCommand {
  op: CompanionOp;
  /** setMode: 1|2|3 또는 timeline|section|reactive */
  mode?: LiveMode | 1 | 2 | 3;
  sectionId?: string;
  loopEnabled?: boolean;
  presetId?: string;
  overrideId?: string | null;
  value?: boolean | number;
  /** 수동 색·위치 0–255 */
  r?: number;
  g?: number;
  b?: number;
  pan?: number;
  tilt?: number;
  /** 명령 출처 (단축키·REST·WS·OSC·페일오버) */
  source?: string;
  at?: number;
}

export interface CompanionTally {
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
  failoverActive: boolean;
  failoverReason: string | null;
  failoverAction: 'hold' | 'safeLook' | null;
  artnetRunning: boolean;
  artnetFrames: number;
  artnetPackets: number;
  artnetLastError: string | null;
  outputMode: string;
  companionPort: number;
  showFollow: boolean;
  showCurrentLabel: string;
  showNextLabel: string;
  showSongEnded: boolean;
  showCurrentIndex: number;
  showStandbyIndex: number;
  manualLive: boolean;
  manualR: number;
  manualG: number;
  manualB: number;
  manualPan: number;
  manualTilt: number;
  updatedAt: number;
}

export function modeFromCompanion(
  mode: LiveMode | 1 | 2 | 3 | undefined,
): LiveMode | null {
  if (mode === 1 || mode === 'timeline') return 'timeline';
  if (mode === 2 || mode === 'section') return 'section';
  if (mode === 3 || mode === 'reactive') return 'reactive';
  return null;
}

const ALLOWED_OPS: CompanionOp[] = [
  'setMode',
  'sectionJump',
  'sectionLoop',
  'tapTempo',
  'setPreset',
  'setOverride',
  'setSafeLook',
  'setBlackout',
  'setHold',
  'setMasterDimmer',
  'toggleSafeLook',
  'toggleBlackout',
  'toggleHold',
  'cueSheetGo',
  'cueSheetNext',
  'cueSheetPrev',
  'setManualLive',
  'setManualAdjust',
];

function asByte(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return Math.min(255, Math.max(0, value));
}

export function parseCompanionCommand(
  raw: unknown,
): CompanionCommand | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const op = obj.op;
  if (typeof op !== 'string') return null;
  if (!ALLOWED_OPS.includes(op as CompanionOp)) return null;
  return {
    op: op as CompanionOp,
    mode: obj.mode as CompanionCommand['mode'],
    sectionId: typeof obj.sectionId === 'string' ? obj.sectionId : undefined,
    loopEnabled:
      typeof obj.loopEnabled === 'boolean' ? obj.loopEnabled : undefined,
    presetId: typeof obj.presetId === 'string' ? obj.presetId : undefined,
    overrideId:
      obj.overrideId === null
        ? null
        : typeof obj.overrideId === 'string'
          ? obj.overrideId
          : undefined,
    value:
      typeof obj.value === 'boolean' || typeof obj.value === 'number'
        ? obj.value
        : undefined,
    r: asByte(obj.r),
    g: asByte(obj.g),
    b: asByte(obj.b),
    pan: asByte(obj.pan),
    tilt: asByte(obj.tilt),
    source: typeof obj.source === 'string' ? obj.source : undefined,
    at: typeof obj.at === 'number' ? obj.at : Date.now(),
  };
}

export function isLiveOnlyCompanionOp(op: CompanionOp): boolean {
  return (
    op === 'cueSheetGo' ||
    op === 'cueSheetNext' ||
    op === 'cueSheetPrev' ||
    op === 'setManualLive' ||
    op === 'setManualAdjust'
  );
}
