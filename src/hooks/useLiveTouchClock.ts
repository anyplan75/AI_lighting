/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import { useEffect } from 'react';
import { useSessionStore } from '../engine/sessionStore';
import { getActiveArtNetProfile, getActivePatchSet } from '../patch/storeFields';
import { buildLiveTouchSnapshot } from '../liveTouch/snapshot';
import { syncBridge } from '../shared/syncBridge';

/**
 * 라이브 터치 XF·추적 복귀·박자 펄스를 돌리고,
 * 원격 무대 스냅샷을 공유 스토어에 올린다. Live 레이아웃은 바꾸지 않는다.
 */
export function useLiveTouchClock() {
  useEffect(() => {
    let raf = 0;
    let lastPub = 0;
    const loop = (now: number) => {
      const s = useSessionStore.getState();
      if (s.liveTouch.engaged) s.liveTouchTick(Date.now());
      if (now - lastPub > 80) {
        lastPub = now;
        const cur = useSessionStore.getState();
        const patch = getActivePatchSet(cur);
        const profile = getActiveArtNetProfile(cur);
        const preview =
          cur.liveTouch.editMode === 'blind' && cur.liveTouch.draft
            ? cur.liveTouch.draft.values
            : null;
        const snapshot = buildLiveTouchSnapshot({
          state: cur.liveTouch,
          patchFixtures: patch.fixtures,
          patch,
          fixtures: cur.fixtures,
          widthM: cur.stageForm?.widthM,
          depthM: cur.stageForm?.depthM,
          output: cur.getOutput(),
          preview,
          blackout: cur.blackout,
          hold: cur.hold,
          masterDimmer: cur.masterDimmer,
          crossfadeSec: cur.crossfadeSec,
          bpm: cur.bpm,
          fps: profile.fps,
          artnetRunning: Boolean(
            typeof window !== 'undefined' && window.aiLighting,
          ),
        });
        void syncBridge.patch({
          liveTouch: cur.liveTouch,
          liveTouchSnapshot: snapshot,
        });
        void window.aiLighting?.publishTallyHints?.({
          liveTouch: cur.liveTouch,
          liveTouchSnapshot: snapshot,
        });
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
}
