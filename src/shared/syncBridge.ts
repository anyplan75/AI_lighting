import type { SharedSyncPatch, SharedSyncState } from './types';
import { createDefaultSharedState } from './defaultState';
import {
  loadAnalysisLocal,
  loadCuesLocal,
  parseAnalysisJson,
  parseCueTimelineJson,
  saveAnalysisLocal,
  saveCuesLocal,
  serializeAnalysis,
  serializeCueTimeline,
} from '../audio/jsonIo';
import {
  loadShowCueSheetLocal,
  parseShowCueSheet,
  saveShowCueSheetLocal,
  serializeShowCueSheet,
  SHOW_CUE_FILE,
} from '../cues/showCueSheet';
import { normalizeTcShow, parseTcShow, serializeTcShow } from '../timecode/show';
import { reconcileSharedState } from './reconcileShared';

/** 타임코드 쇼 저장 파일 (userData/cues/ 아래) */
const TC_SHOW_FILE = 'timecode-show.json';
const TC_SHOW_STORAGE_KEY = 'aiLighting.timecodeShow';

type Listener = (state: SharedSyncState) => void;

/**
 * Live/Setup 렌더러용 공유 상태 브리지.
 * Electron IPC가 있으면 메인 스토어를 원본으로 쓰고,
 * 브라우저 단독에서는 localStorage + BroadcastChannel로 흉내 낸다.
 */
class SyncBridge {
  private state: SharedSyncState = createDefaultSharedState();
  private listeners = new Set<Listener>();
  private channel: BroadcastChannel | null = null;
  private ready: Promise<void>;
  private writeSeq = 0;
  private localWriteRev = new Map<string, number>();
  private ackedRev = new Map<string, number>();

  constructor() {
    this.ready = this.init();
  }

  private async init() {
    if (typeof window === 'undefined') return;

    if (window.aiLighting?.getSharedState) {
      try {
        const remote = await window.aiLighting.getSharedState();
        const base = createDefaultSharedState();
        this.state = mergeShared(base, remote);
        // 메인 스토어에 Stage3 기본값이 비어 있으면 시드
        if (
          !Array.isArray(remote.patchSets) ||
          remote.patchSets.length === 0
        ) {
          void window.aiLighting.patchSharedState?.({
            patchSets: base.patchSets,
            activePatchSetId: base.activePatchSetId,
            artNetProfiles: base.artNetProfiles,
            activeArtNetProfileId: base.activeArtNetProfileId,
            outputRouting: base.outputRouting,
            abletonProfiles: base.abletonProfiles,
            activeAbletonProfileId: base.activeAbletonProfileId,
            resolumeProfiles: base.resolumeProfiles,
            activeResolumeProfileId: base.activeResolumeProfileId,
            titanProfiles: base.titanProfiles,
            activeTitanProfileId: base.activeTitanProfileId,
            ma2Profiles: base.ma2Profiles,
            activeMa2ProfileId: base.activeMa2ProfileId,
            lastInputSummary: base.lastInputSummary,
            outputProfile: base.outputProfile,
          });
        }
      } catch {
        /* keep default */
      }
      window.aiLighting.onSharedState?.((s) => {
        this.state = reconcileSharedState(
          this.state,
          s,
          this.localWriteRev,
          this.ackedRev,
          null,
        );
        this.emit();
      });

      // 디스크에 저장된 분석/큐 복구
      try {
        const analysisRaw = await window.aiLighting.loadAnalysisJson?.();
        if (analysisRaw) {
          this.state.analysis = parseAnalysisJson(analysisRaw);
        }
        const cuesRaw = await window.aiLighting.loadCuesJson?.();
        if (cuesRaw) {
          this.state.cueTimeline = parseCueTimelineJson(cuesRaw);
        }
        const showRaw = await window.aiLighting.loadCuesJson?.(SHOW_CUE_FILE);
        if (showRaw) {
          const diskSheet = parseShowCueSheet(showRaw);
          const remoteSheet = this.state.showCueSheet;
          const remoteCount =
            (remoteSheet?.items?.length ?? 0) + (remoteSheet?.songs?.length ?? 0);
          const diskCount = diskSheet.items.length + diskSheet.songs.length;
          // 실행 중에는 메인 스토어가 원본. 앱을 다시 켜 메인이 비었을 때만 디스크를 올린다.
          if (remoteCount === 0 && diskCount > 0) {
            this.state.showCueSheet = diskSheet;
            void window.aiLighting.patchSharedState?.({
              showCueSheet: diskSheet,
            });
          }
        }
        const remoteTc = this.state.tcShow as SharedSyncState['tcShow'] | null;
        if (!remoteTc || !Array.isArray(remoteTc.cues) || remoteTc.cues.length === 0) {
          const tcRaw = await window.aiLighting.loadCuesJson?.(TC_SHOW_FILE);
          if (tcRaw) {
            const diskTc = parseTcShow(tcRaw);
            if (diskTc.cues.length > 0) {
              this.state.tcShow = diskTc;
              void window.aiLighting.patchSharedState?.({ tcShow: diskTc });
            }
          }
        }
      } catch {
        /* ignore */
      }
    } else {
      const analysis = loadAnalysisLocal();
      const cues = loadCuesLocal();
      const show = loadShowCueSheetLocal();
      if (analysis) this.state.analysis = analysis;
      if (cues) this.state.cueTimeline = cues;
      if (show) this.state.showCueSheet = show;
      try {
        const tcRaw = localStorage.getItem(TC_SHOW_STORAGE_KEY);
        if (tcRaw) this.state.tcShow = parseTcShow(tcRaw);
      } catch {
        /* 저장본이 깨졌으면 빈 쇼 */
      }
      try {
        this.channel = new BroadcastChannel('ai-lighting-shared');
        this.channel.onmessage = (ev) => {
          if (ev.data?.type === 'patch') {
            this.state = { ...this.state, ...ev.data.patch };
            this.emit();
          }
        };
      } catch {
        this.channel = null;
      }
    }
    this.emit();
  }

  whenReady(): Promise<void> {
    return this.ready;
  }

  getState(): SharedSyncState {
    return this.state;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }

  private emit() {
    for (const l of this.listeners) l(this.state);
  }

  async patch(patch: SharedSyncPatch): Promise<SharedSyncState> {
    await this.ready;
    const rev = ++this.writeSeq;
    const keys = Object.keys(patch);
    for (const key of keys) this.localWriteRev.set(key, rev);
    this.state = { ...this.state, ...patch };
    // 클릭 값은 IPC를 기다리지 않고 바로 알린다. 늦은 응답이 덮지 못하게 한다.
    this.emit();

    if (patch.analysis) {
      saveAnalysisLocal(patch.analysis);
      if (typeof window !== 'undefined') {
        void window.aiLighting?.saveAnalysisJson?.(
          serializeAnalysis(patch.analysis),
        );
      }
    }
    if (patch.cueTimeline) {
      saveCuesLocal(patch.cueTimeline);
      if (typeof window !== 'undefined') {
        void window.aiLighting?.saveCuesJson?.(
          serializeCueTimeline(patch.cueTimeline),
        );
      }
    }
    if (patch.showCueSheet) {
      saveShowCueSheetLocal(patch.showCueSheet);
      if (typeof window !== 'undefined') {
        void window.aiLighting?.saveCuesJson?.(
          serializeShowCueSheet(patch.showCueSheet),
          SHOW_CUE_FILE,
        );
      }
    }

    if (patch.tcShow) {
      const json = serializeTcShow(normalizeTcShow(patch.tcShow));
      try {
        localStorage.setItem(TC_SHOW_STORAGE_KEY, json);
      } catch {
        /* 용량 초과 등은 무시 — IPC 파일 저장이 본경로 */
      }
      if (typeof window !== 'undefined') {
        void window.aiLighting?.saveCuesJson?.(json, TC_SHOW_FILE);
      }
    }

    if (typeof window !== 'undefined' && window.aiLighting?.patchSharedState) {
      try {
        const remote = await window.aiLighting.patchSharedState(patch);
        this.state = reconcileSharedState(
          this.state,
          remote,
          this.localWriteRev,
          this.ackedRev,
          rev,
          keys,
        );
        for (const key of keys) {
          if (this.localWriteRev.get(key) === rev) this.ackedRev.set(key, rev);
        }
      } catch {
        /* local already updated */
      }
    } else if (typeof window !== 'undefined') {
      this.channel?.postMessage({ type: 'patch', patch });
      for (const key of keys) {
        if (this.localWriteRev.get(key) === rev) this.ackedRev.set(key, rev);
      }
    }

    this.emit();
    return this.state;
  }
}

function mergeShared(
  base: SharedSyncState,
  remote: Partial<SharedSyncState>,
): SharedSyncState {
  const merged = { ...base, ...remote } as SharedSyncState;
  const keepIfEmpty = <K extends keyof SharedSyncState>(key: K) => {
    const value = remote[key];
    if (Array.isArray(value) && value.length === 0) {
      merged[key] = base[key];
    }
  };
  keepIfEmpty('patchSets');
  keepIfEmpty('artNetProfiles');
  keepIfEmpty('abletonProfiles');
  keepIfEmpty('resolumeProfiles');
  keepIfEmpty('titanProfiles');
  keepIfEmpty('ma2Profiles');
  // 메인 스토어는 처음에 타임코드 값을 null로 둔다. 그럴 땐 기본값을 쓴다.
  if (!remote.tcShow) merged.tcShow = base.tcShow;
  if (!remote.tcStatus) merged.tcStatus = base.tcStatus;
  return merged;
}

export const syncBridge = new SyncBridge();
