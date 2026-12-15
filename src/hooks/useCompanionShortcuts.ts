import { useEffect } from 'react';
import { matchShortcut } from '../companion/shortcuts';
import { dispatchCompanionCommand } from '../companion/dispatch';
import { useSessionStore } from '../engine/sessionStore';
import { syncBridge } from '../shared/syncBridge';

/**
 * Live 키보드 단축키 → Companion 명령.
 * 입력 필드에 포커스가 있으면 무시한다.
 */
export function useCompanionShortcuts() {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const cmd = matchShortcut(event);
      if (!cmd) return;
      event.preventDefault();
      dispatchCompanionCommand(cmd);
      const s = useSessionStore.getState();
      void syncBridge.patch({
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
      });
      void window.aiLighting?.publishTallyHints?.({
        blackout: s.blackout,
        safeLook: s.safeLook,
        hold: s.hold,
        activeOverrideId: s.activeOverrideId,
        activeMode: s.activeMode,
        masterDimmer: s.masterDimmer,
        bpm: s.bpm,
      });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
