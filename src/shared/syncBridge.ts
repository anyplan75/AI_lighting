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
        this.state = { ...this.state, ...s } as SharedSyncState;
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
      } catch {
        /* ignore */
      }
    } else {
      const analysis = loadAnalysisLocal();
      const cues = loadCuesLocal();
      if (analysis) this.state.analysis = analysis;
      if (cues) this.state.cueTimeline = cues;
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
    this.state = { ...this.state, ...patch };

    if (patch.analysis) {
      saveAnalysisLocal(patch.analysis);
      void window.aiLighting?.saveAnalysisJson?.(
        serializeAnalysis(patch.analysis),
      );
    }
    if (patch.cueTimeline) {
      saveCuesLocal(patch.cueTimeline);
      void window.aiLighting?.saveCuesJson?.(
        serializeCueTimeline(patch.cueTimeline),
      );
    }

    if (typeof window !== 'undefined' && window.aiLighting?.patchSharedState) {
      try {
        const remote = await window.aiLighting.patchSharedState(patch);
        this.state = { ...this.state, ...remote } as SharedSyncState;
      } catch {
        /* local already updated */
      }
    } else if (typeof window !== 'undefined') {
      this.channel?.postMessage({ type: 'patch', patch });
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
  return merged;
}

export const syncBridge = new SyncBridge();
