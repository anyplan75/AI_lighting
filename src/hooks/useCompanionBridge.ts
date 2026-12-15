import { useEffect, useRef } from 'react';
import { dispatchCompanionCommand } from '../companion/dispatch';
import { parseCompanionCommand } from '../companion/commands';
import { useSessionStore } from '../engine/sessionStore';
import { syncBridge } from '../shared/syncBridge';

/**
 * Companion REST/WS/OSC 명령을 IPC로 받아 엔진에 적용.
 * 적용 후 안전·모드 상태를 공유 스토어·Tally에 반영.
 */
export function useCompanionBridge() {
  const lastSeq = useRef(0);

  useEffect(() => {
    const applyAndPublish = (raw: unknown) => {
      const cmd = parseCompanionCommand(raw);
      if (!cmd) return;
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
      });
      void syncBridge.patch({
        blackout: s.blackout,
        safeLook: s.safeLook,
        hold: s.hold,
        activeOverrideId: s.activeOverrideId,
        activeMode: s.activeMode,
        masterDimmer: s.masterDimmer,
      });
    };

    const unsubIpc = window.aiLighting?.onCompanionCommand?.((payload) => {
      if (payload.seq <= lastSeq.current) return;
      lastSeq.current = payload.seq;
      applyAndPublish(payload.command);
    });

    // 공유 스토어 companionSeq 폴백 (브라우저 단독·늦은 구독)
    const unsubShared = syncBridge.subscribe((shared) => {
      if (!shared.companionSeq || shared.companionSeq <= lastSeq.current) return;
      if (!shared.companionCommand) return;
      lastSeq.current = shared.companionSeq;
      applyAndPublish(shared.companionCommand);
    });

    return () => {
      unsubIpc?.();
      unsubShared();
    };
  }, []);
}
