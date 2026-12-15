import { useEffect, useRef } from 'react';
import {
  IDLE_FAILOVER,
  tickFailoverWatchdog,
  type FailoverState,
} from '../failover/watchdog';
import { dispatchCompanionCommand } from '../companion/dispatch';
import { useSessionStore } from '../engine/sessionStore';
import { syncBridge } from '../shared/syncBridge';

/**
 * 오디오 침묵·Ableton/Resolume 싱크 중단·Art-Net 네트워크 오류 시
 * Blackout 없이 Hold 또는 Safe Look으로 전환.
 */
export function useFailoverWatch() {
  const stateRef = useRef<FailoverState>({ ...IDLE_FAILOVER });
  const lastAudioEnergyAt = useRef(Date.now());
  const lastAbletonAt = useRef(0);
  const lastResolumeAt = useRef(0);
  const artnetErrorSince = useRef<number | null>(null);

  useEffect(() => {
    const unsub = useSessionStore.subscribe((s, prev) => {
      if (s.reactiveLevel > 0.02) {
        lastAudioEnergyAt.current = Date.now();
      }
      if (s.lastInputSummary.startsWith('ableton:')) {
        lastAbletonAt.current = Date.now();
      }
      if (s.lastInputSummary.startsWith('resolume:')) {
        lastResolumeAt.current = Date.now();
      }
      // 재생 시작 시 에너지 타임스탬프 리셋(즉시 페일오버 방지)
      if (s.playing && !prev.playing) {
        lastAudioEnergyAt.current = Date.now();
      }
    });

    const tick = async () => {
      const s = useSessionStore.getState();
      let artnetLastError: string | null = null;
      try {
        const status = await window.aiLighting?.getBackendStatus?.();
        artnetLastError = status?.artnetStats?.lastError ?? null;
      } catch {
        artnetLastError = 'backend-unreachable';
      }

      const now = Date.now();
      if (artnetLastError) {
        if (artnetErrorSince.current == null) artnetErrorSince.current = now;
      } else {
        artnetErrorSince.current = null;
      }

      const ableton = s.abletonProfiles.find(
        (p) => p.id === s.activeAbletonProfileId,
      );
      const resolume = s.resolumeProfiles.find(
        (p) => p.id === s.activeResolumeProfileId,
      );

      // 프로파일 활성 직후 last*가 0이면 아직 "한 번도 신호 없음" — 타임아웃 시작점으로 now 사용
      if (ableton?.enabled && lastAbletonAt.current === 0) {
        lastAbletonAt.current = now;
      }
      if (resolume?.enabled && lastResolumeAt.current === 0) {
        lastResolumeAt.current = now;
      }

      const result = tickFailoverWatchdog(stateRef.current, {
        now,
        playing: s.playing,
        reactiveLevel: s.reactiveLevel,
        lastAudioEnergyAt: lastAudioEnergyAt.current,
        abletonEnabled: Boolean(ableton?.enabled),
        lastAbletonAt: lastAbletonAt.current,
        resolumeEnabled: Boolean(resolume?.enabled),
        lastResolumeAt: lastResolumeAt.current,
        artnetLastError,
        artnetErrorSince: artnetErrorSince.current,
        blackout: s.blackout,
        hold: s.hold,
        safeLook: s.safeLook,
      });

      stateRef.current = result.state;

      if (result.apply === 'hold') {
        dispatchCompanionCommand({
          op: 'setHold',
          value: true,
          source: 'failover',
        });
      } else if (result.apply === 'safeLook') {
        dispatchCompanionCommand({
          op: 'setSafeLook',
          value: true,
          source: 'failover',
        });
      }

      if (result.clear) {
        // Hold/Safe는 자동 해제하지 않음 — 운영자가 확인 후 끔.
        // Tally만 갱신.
      }

      if (result.apply || result.clear || result.state.active) {
        const next = useSessionStore.getState();
        void syncBridge.patch({
          failoverActive: result.state.active,
          failoverReason: result.state.reason,
          failoverAction: result.state.action,
          hold: next.hold,
          safeLook: next.safeLook,
        });
        void window.aiLighting?.publishTallyHints?.({
          failoverActive: result.state.active,
          failoverReason: result.state.reason,
          failoverAction: result.state.action,
          hold: next.hold,
          safeLook: next.safeLook,
          blackout: next.blackout,
        });
      }
    };

    const id = setInterval(() => {
      void tick();
    }, 500);
    void tick();
    return () => {
      clearInterval(id);
      unsub();
    };
  }, []);
}
