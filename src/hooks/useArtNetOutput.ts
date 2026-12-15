/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import { useEffect, useRef } from 'react';
import { useLightingStore } from '../engine/store';
import {
  getActiveArtNetProfile,
  getActivePatchSet,
} from '../patch/storeFields';
import { buildUniverseBuffers } from '../patch/universe';
import { normalizeProfile } from '../patch/jsonIo';

export type UseArtNetOutputOptions = {
  /** false면 타이머·송출 중단 (Setup 창 등) */
  active?: boolean;
};

function buffersEqual(
  a: Record<string, number[]>,
  b: Record<string, number[]> | null,
): boolean {
  if (!b) return false;
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (const k of keysA) {
    const va = a[k];
    const vb = b[k];
    if (!va || !vb || va.length !== vb.length) return false;
    for (let i = 0; i < va.length; i++) {
      if (va[i] !== vb[i]) return false;
    }
  }
  return true;
}

/**
 * 엔진 출력을 Art-Net FPS로 메인에 송출.
 * 앱 최상위에서 1회만 마운트하고, Live 라우트에서만 active=true.
 * 채널 변화가 없으면 IPC를 건너뛴다.
 */
export function useArtNetOutput(opts: UseArtNetOutputOptions = {}) {
  const active = opts.active !== false;
  const getOutput = useLightingStore((s) => s.getOutput);
  const patchSets = useLightingStore((s) => s.patchSets);
  const activePatchSetId = useLightingStore((s) => s.activePatchSetId);
  const artNetProfiles = useLightingStore((s) => s.artNetProfiles);
  const activeArtNetProfileId = useLightingStore((s) => s.activeArtNetProfileId);
  const outputRouting = useLightingStore((s) => s.outputRouting);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastPayloadRef = useRef<Record<string, number[]> | null>(null);
  const lastSentAtRef = useRef(0);

  useEffect(() => {
    if (!active) {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      lastPayloadRef.current = null;
      return;
    }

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
    // 30–40 FPS 구간으로 클램프 (프로파일 값은 유지하되 과도한 호출 방지)
    const fps = Math.min(40, Math.max(30, profile.fps || 40));
    const interval = Math.round(1000 / fps);

    void window.aiLighting?.setArtNetProfile?.(profile);
    void window.aiLighting?.setOutputMode?.(
      outputRouting.mode,
      outputRouting.consoleTarget,
    );

    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      if (outputRouting.mode === 'console') return;
      const now = performance.now();
      // 주기 내 중복 호출 가드 (타이머 지터·이중 마운트 잔여)
      if (now - lastSentAtRef.current < interval * 0.85) return;

      const patch = getActivePatchSet(fields);
      const values = getOutput();
      const buffers = buildUniverseBuffers(patch, values);
      const payload: Record<string, number[]> = {};
      for (const [u, buf] of buffers) {
        payload[String(u)] = Array.from(buf);
      }
      if (buffersEqual(payload, lastPayloadRef.current)) return;

      lastPayloadRef.current = payload;
      lastSentAtRef.current = now;
      void window.aiLighting?.sendArtNetFrame?.(payload);
    }, interval);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = null;
    };
  }, [
    active,
    getOutput,
    patchSets,
    activePatchSetId,
    artNetProfiles,
    activeArtNetProfileId,
    outputRouting,
  ]);
}
