import { useEffect, useRef } from 'react';
import { dispatchCompanionCommand } from '../companion/dispatch';
import {
  isLiveOnlyCompanionOp,
  parseCompanionCommand,
} from '../companion/commands';
import { useSessionStore } from '../engine/sessionStore';
import { syncBridge } from '../shared/syncBridge';

/**
 * Companion REST/WS/OSC 명령을 IPC로 받아 엔진에 적용.
 * 적용 후 안전·모드 상태를 공유 스토어·Tally에 반영.
 * 창을 다시 열거나 새로고침해도, 이미 처리한 마지막 명령은 다시 실행하지 않는다.
 */
export function useCompanionBridge() {
  const lastSeq = useRef(0);
  const readyRef = useRef(false);
  const pendingRef = useRef<Array<{ seq: number; command: unknown }>>([]);

  useEffect(() => {
    let cancelled = false;

    const applyAndPublish = (raw: unknown) => {
      const cmd = parseCompanionCommand(raw);
      if (!cmd) return;
      // 큐시트·수동은 Live 창만 실행한다. Setup이 같이 받으면 진행이 두 칸 넘어간다.
      const setupHash =
        typeof window !== 'undefined' &&
        window.location.hash.replace('#', '').startsWith('/setup');
      if (setupHash && isLiveOnlyCompanionOp(cmd.op)) return;
      dispatchCompanionCommand(cmd);
      const s = useSessionStore.getState();
      void window.aiLighting?.publishTallyHints?.({
        blackout: s.blackout,
        safeLook: s.safeLook,
        hold: s.hold,
        activeOverrideId: s.activeOverrideId,
        activeMode: s.activeMode,
        masterDimmer: s.masterDimmer,
        bpm: s.bpm,
        reactivePresetId: s.reactivePresetId,
        loopEnabled: s.loopEnabled,
        loopSectionId: s.loopSectionId,
        activeSectionId: s.activeSectionId,
        playing: s.playing,
        showCueSheet: s.showCueSheet,
        manualLive: s.manualLive,
        manualOverrideValues: s.manualOverrideValues,
        liveTouch: s.liveTouch,
      });
      void syncBridge.patch({
        blackout: s.blackout,
        safeLook: s.safeLook,
        hold: s.hold,
        activeOverrideId: s.activeOverrideId,
        activeMode: s.activeMode,
        masterDimmer: s.masterDimmer,
        showCueSheet: s.showCueSheet,
        playing: s.playing,
        analysis: s.analysis,
        cueTimeline: s.cueTimeline,
        audioFileName: s.audioFileName,
        audioStorageKey: s.audioStorageKey,
        playheadSec: s.playheadSec,
        manualLive: s.manualLive,
        manualOverrideValues: s.manualOverrideValues,
        liveTouch: s.liveTouch,
      });
    };

    const accept = (seq: number, command: unknown) => {
      if (!seq || seq <= lastSeq.current) return;
      // 공유 상태가 오기 전에 빈 큐시트로 진행하면 저장된 순서가 지워진다.
      if (!readyRef.current) {
        pendingRef.current.push({ seq, command });
        return;
      }
      lastSeq.current = seq;
      applyAndPublish(command);
    };

    const unsubIpc = window.aiLighting?.onCompanionCommand?.((payload) => {
      accept(payload.seq, payload.command);
    });

    // 공유 스토어 companionSeq 폴백 (브라우저 단독·늦은 구독)
    const unsubShared = syncBridge.subscribe((shared) => {
      if (!shared.companionCommand) return;
      accept(shared.companionSeq ?? 0, shared.companionCommand);
    });

    void syncBridge.whenReady().then(() => {
      if (cancelled) return;
      const shared = syncBridge.getState();
      useSessionStore.getState().applyShared(shared);
      // 구독 직후 바로 오는 마지막 명령은 이미 끝난 일이다. 다시 진행하지 않는다.
      lastSeq.current = shared.companionSeq ?? 0;
      readyRef.current = true;
      const queued = pendingRef.current.splice(0);
      for (const item of queued) accept(item.seq, item.command);
    });

    return () => {
      cancelled = true;
      readyRef.current = false;
      unsubIpc?.();
      unsubShared();
    };
  }, []);
}
