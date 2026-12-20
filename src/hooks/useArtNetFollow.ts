/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
/**
 * Art-Net 수신 → external 레이어 반영.
 * Setup에서 따라가기를 켠 뒤에만 수신·폴링한다. Live UI에는 세팅을 두지 않는다.
 */
import { useEffect, useRef } from 'react';
import { useLightingStore } from '../engine/store';
import { mapArtNetFramesToChannels } from '../io/ma2/artnetFollow';
import { mapMa2OscStatus } from '../io/ma2/telnetParse';
import {
  getActiveArtNetProfile,
  getActivePatchSet,
} from '../patch/storeFields';

const POLL_MS = 50;

export function useArtNetFollow() {
  const artNetFollowEnabled = useLightingStore((s) => s.artNetFollowEnabled);
  const artNetFollowSourceIp = useLightingStore((s) => s.artNetFollowSourceIp);
  const setExternalValues = useLightingStore((s) => s.setExternalValues);
  const setMa2StatusSummary = useLightingStore((s) => s.setMa2StatusSummary);
  const setLastInputSummary = useLightingStore((s) => s.setLastInputSummary);
  const startedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | null = null;

    const stop = async () => {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
      if (startedRef.current) {
        startedRef.current = false;
        await window.aiLighting?.stopArtNetRx?.();
      }
      setExternalValues([]);
    };

    if (!artNetFollowEnabled) {
      void stop();
      return () => {
        cancelled = true;
      };
    }

    void (async () => {
      await window.aiLighting?.startArtNetRx?.({
        sourceIp: artNetFollowSourceIp || null,
      });
      if (cancelled) return;
      startedRef.current = true;

      timer = setInterval(() => {
        void (async () => {
          const frames = (await window.aiLighting?.drainArtNetRx?.()) ?? [];
          if (frames.length) {
            const s = useLightingStore.getState();
            const fields = {
              patchSets: s.patchSets,
              activePatchSetId: s.activePatchSetId,
              artNetProfiles: s.artNetProfiles,
              activeArtNetProfileId: s.activeArtNetProfileId,
              outputRouting: s.outputRouting,
              abletonProfiles: s.abletonProfiles,
              activeAbletonProfileId: s.activeAbletonProfileId,
              resolumeProfiles: s.resolumeProfiles,
              activeResolumeProfileId: s.activeResolumeProfileId,
              titanProfiles: s.titanProfiles,
              activeTitanProfileId: s.activeTitanProfileId,
              ma2Profiles: s.ma2Profiles,
              activeMa2ProfileId: s.activeMa2ProfileId,
              lastInputSummary: s.lastInputSummary,
            };
            const patch = getActivePatchSet(fields);
            const profile = getActiveArtNetProfile(fields);
            const values = mapArtNetFramesToChannels(
              patch,
              frames.map((f) => ({
                universe: f.universe,
                net: f.net,
                subnet: f.subnet,
                data: f.data,
                at: f.at,
              })),
              profile,
            );
            if (values.length) {
              setExternalValues(values);
              setLastInputSummary(
                `Art-Net RX ${frames[frames.length - 1]?.from ?? '?'} u${frames[frames.length - 1]?.universe ?? '?'}`,
              );
            }
          }

          const ma2Osc = (await window.aiLighting?.drainMa2Osc?.()) ?? [];
          if (ma2Osc.length) {
            const last = ma2Osc[ma2Osc.length - 1]!;
            const mapped = mapMa2OscStatus(last.address, last.args);
            if (mapped) setMa2StatusSummary(mapped.summary);
          }
        })();
      }, POLL_MS);
    })();

    return () => {
      cancelled = true;
      void stop();
    };
  }, [
    artNetFollowEnabled,
    artNetFollowSourceIp,
    setExternalValues,
    setMa2StatusSummary,
    setLastInputSummary,
  ]);
}
