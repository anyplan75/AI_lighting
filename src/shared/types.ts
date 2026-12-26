import type { AudioAnalysisResult, FftBands, ReactivePreset } from '../audio/types';
import type { CueTimeline } from '../cues/types';
import type { ShowCueSheetState } from '../cues/showCueSheet';
import type { ChannelValue } from '../engine/types';
import type { LiveMode } from '../engine/types';
import type { Stage3SyncFields } from '../patch/storeFields';
import type { LiveTouchRemoteSnapshot, LiveTouchState } from '../liveTouch/types';
import type { AudioSyncLiveStatus, AudioSyncSettings } from '../audioSync/types';
import type { TcLiveStatus, TcShowState, TcTransportCommand } from '../timecode/types';

/** Live ↔ Setup 창이 IPC로 동기화하는 공유 상태 (blob URL 제외) */
export interface SharedSyncState extends Stage3SyncFields {
  bpm: number;
  syncSource: string;
  outputProfile: string;
  activeMode: LiveMode;
  masterDimmer: number;
  /** Stage 5 Companion / 페일오버 */
  blackout: boolean;
  safeLook: boolean;
  hold: boolean;
  activeOverrideId: string | null;
  failoverActive: boolean;
  failoverReason: string | null;
  failoverAction: 'hold' | 'safeLook' | null;
  companionSeq: number;
  companionCommand: Record<string, unknown> | null;
  analysis: AudioAnalysisResult | null;
  cueTimeline: CueTimeline | null;
  showCueSheet: ShowCueSheetState;
  manualLive: boolean;
  manualOverrideValues: ChannelValue[] | null;
  liveTouch: LiveTouchState;
  liveTouchSnapshot: LiveTouchRemoteSnapshot | null;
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
  /** Live 반응속도 페이더 0(느림)–1(빠름). FFT attack/release 배율에 반영 */
  responseSpeed: number;
  audioFileName: string | null;
  /** 메인 프로세스에 저장된 음원 상대 키 (있으면 재로드 가능) */
  audioStorageKey: string | null;
  audioSyncSettings: AudioSyncSettings;
  audioSyncStatus: AudioSyncLiveStatus;
  /** 타임코드 큐 쇼 (큐·설정). Setup에서 고치고 Live가 재생한다 */
  tcShow: TcShowState;
  /** Live 창이 알려 주는 쇼 진행 상태 (바뀔 때·2초마다) */
  tcStatus: TcLiveStatus;
  /** Setup → Live 운전 명령. seq가 커질 때만 Live가 실행한다 */
  tcTransport: TcTransportCommand | null;
}

export type SharedSyncPatch = Partial<SharedSyncState>;
