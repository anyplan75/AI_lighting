import { useEffect, useRef } from 'react';
import { useLightingStore } from '../engine/store';
import {
  getActiveArtNetProfile,
  getActivePatchSet,
} from '../patch/storeFields';
import { buildUniverseBuffers } from '../patch/universe';
import { normalizeProfile } from '../patch/jsonIo';

/**
 * Live 창에서 엔진 출력을 Art-Net FPS로 메인 프로세스에 송출.
 * console-only 모드면 프레임은 보내지 않는다(메인이 차단).
 */
export function useArtNetOutput() {
  const getOutput = useLightingStore((s) => s.getOutput);
  const patchSets = useLightingStore((s) => s.patchSets);
  const activePatchSetId = useLightingStore((s) => s.activePatchSetId);
  const artNetProfiles = useLightingStore((s) => s.artNetProfiles);
  const activeArtNetProfileId = useLightingStore((s) => s.activeArtNetProfileId);
  const outputRouting = useLightingStore((s) => s.outputRouting);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    const fields = {
      patchSets,
      activePatchSetId,
      artNetProfiles,
      activeArtNetProfileId,
      outputRouting,
      abletonProfiles: [],
      activeAbletonProfileId: '',
      resolumeProfiles: [],
      activeResolumeProfileId: '',
      titanProfiles: [],
      activeTitanProfileId: '',
      ma2Profiles: [],
      activeMa2ProfileId: '',
      lastInputSummary: '',
    };
    const profile = normalizeProfile(getActiveArtNetProfile(fields));
    const fps = profile.fps;
    const interval = Math.round(1000 / fps);

    void window.aiLighting?.setArtNetProfile?.(profile);
    void window.aiLighting?.setOutputMode?.(
      outputRouting.mode,
      outputRouting.consoleTarget,
    );

    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      if (outputRouting.mode === 'console') return;
      const patch = getActivePatchSet(fields);
      const values = getOutput();
      const buffers = buildUniverseBuffers(patch, values);
      const payload: Record<string, number[]> = {};
      for (const [u, buf] of buffers) {
        payload[String(u)] = Array.from(buf);
      }
      void window.aiLighting?.sendArtNetFrame?.(payload);
    }, interval);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [
    getOutput,
    patchSets,
    activePatchSetId,
    artNetProfiles,
    activeArtNetProfileId,
    outputRouting,
  ]);
}
