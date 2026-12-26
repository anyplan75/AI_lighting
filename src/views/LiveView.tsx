/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import { useEffect, useMemo, useState } from 'react';
import ModeControl from '../components/ModeControl';
import OverrideDock from '../components/OverrideDock';
import LiveStatusBar from '../components/console/LiveStatusBar';
import {
  LiveLookStrip,
  LiveStageBand,
} from '../components/console/LiveStageColumn';
import LiveFaderColumn from '../components/console/LiveFaderColumn';
import { useLightingStore } from '../engine/store';
import { getActiveArtNetProfile } from '../patch/storeFields';
import { normalizeProfile } from '../patch/jsonIo';
import { useSharedSync } from '../hooks/useSharedSync';
import { useAudioEngine } from '../hooks/useAudioEngine';
import { useExternalInputs } from '../hooks/useExternalInputs';
import { useCompanionBridge } from '../hooks/useCompanionBridge';
import { useCompanionShortcuts } from '../hooks/useCompanionShortcuts';
import { useFailoverWatch } from '../hooks/useFailoverWatch';
import { useLiveTouchClock } from '../hooks/useLiveTouchClock';
import { useTimecodeShow } from '../hooks/useTimecodeShow';
import TimecodeLiveStrip from './live/TimecodeLiveStrip';

/** Live 콘솔 — 1화면 고정, 세팅·채널 주소 비노출. Store는 좁은 selector만. */
export default function LiveView() {
  useSharedSync();
  useAudioEngine();
  useExternalInputs();
  useCompanionBridge();
  useCompanionShortcuts();
  useFailoverWatch();
  useLiveTouchClock();
  useTimecodeShow('live');

  const activeMode = useLightingStore((s) => s.activeMode);
  const setMode = useLightingStore((s) => s.setMode);
  const blackout = useLightingStore((s) => s.blackout);
  const safeLook = useLightingStore((s) => s.safeLook);
  const hold = useLightingStore((s) => s.hold);
  const toggleBlackout = useLightingStore((s) => s.toggleBlackout);
  const toggleSafeLook = useLightingStore((s) => s.toggleSafeLook);
  const toggleHold = useLightingStore((s) => s.toggleHold);
  const bpm = useLightingStore((s) => s.bpm);
  const syncSource = useLightingStore((s) => s.syncSource);
  const outputProfile = useLightingStore((s) => s.outputProfile);
  const outputRouting = useLightingStore((s) => s.outputRouting);
  const overridePads = useLightingStore((s) => s.overridePads);
  const activeOverrideId = useLightingStore((s) => s.activeOverrideId);
  const setOverride = useLightingStore((s) => s.setOverride);
  const masterDimmer = useLightingStore((s) => s.masterDimmer);
  const setMasterDimmer = useLightingStore((s) => s.setMasterDimmer);
  const crossfadeSec = useLightingStore((s) => s.crossfadeSec);
  const setCrossfadeSec = useLightingStore((s) => s.setCrossfadeSec);
  const responseSpeed = useLightingStore((s) => s.responseSpeed);
  const setResponseSpeed = useLightingStore((s) => s.setResponseSpeed);
  const crossfade = useLightingStore((s) => s.crossfade);
  const lastInputSummary = useLightingStore((s) => s.lastInputSummary);
  const artNetProfiles = useLightingStore((s) => s.artNetProfiles);
  const activeArtNetProfileId = useLightingStore((s) => s.activeArtNetProfileId);
  const patchSets = useLightingStore((s) => s.patchSets);
  const activePatchSetId = useLightingStore((s) => s.activePatchSetId);
  const getOutput = useLightingStore((s) => s.getOutput);
  const audioSyncSettings = useLightingStore((s) => s.audioSyncSettings);
  const audioSyncStatus = useLightingStore((s) => s.audioSyncStatus);
  const setAudioSyncSettings = useLightingStore((s) => s.setAudioSyncSettings);
  const resumeAudioSync = useLightingStore((s) => s.resumeAudioSync);

  const [channelCount, setChannelCount] = useState(0);

  useEffect(() => {
    setChannelCount(getOutput().length);
  }, [
    getOutput,
    blackout,
    safeLook,
    hold,
    activeMode,
    activeOverrideId,
    masterDimmer,
  ]);

  const profile = useMemo(() => {
    return normalizeProfile(
      getActiveArtNetProfile({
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
      }),
    );
  }, [
    patchSets,
    activePatchSetId,
    artNetProfiles,
    activeArtNetProfileId,
    outputRouting,
  ]);

  const overrideLabel =
    overridePads.find((p) => p.id === activeOverrideId)?.label ?? null;

  const lookHint = blackout
    ? '전부 암전'
    : safeLook
      ? '안전 룩 고정'
      : hold
        ? '출력 홀드'
        : '모드 엔진';

  const openSetup = () => {
    if (window.aiLighting?.openSetupWindow) {
      void window.aiLighting.openSetupWindow();
      return;
    }
    window.open(
      `${window.location.origin}${window.location.pathname}#/setup`,
      '_blank',
    );
  };

  return (
    <div className="console-root flex flex-col overflow-hidden bg-stage-bg text-white">
      <LiveStatusBar
        activeMode={activeMode}
        onMode={setMode}
        bpm={bpm}
        channelCount={channelCount}
        artNetNode={profile.name || outputProfile}
        fps={profile.fps}
        outputMode={`${outputRouting.mode}${
          outputRouting.consoleTarget !== 'none'
            ? `/${outputRouting.consoleTarget}`
            : ''
        }`}
        externalSummary={lastInputSummary || syncSource}
        safeLook={safeLook}
        blackout={blackout}
        hold={hold}
        onSafeLook={toggleSafeLook}
        onBlackout={toggleBlackout}
        onHold={toggleHold}
        onOpenSetup={openSetup}
        audioConnected={audioSyncStatus.connection === 'connected'}
        audioBpm={audioSyncStatus.bpm}
        musicState={audioSyncStatus.musicState}
        audioEnabled={audioSyncSettings.enabled}
        onToggleAudio={() =>
          setAudioSyncSettings({ enabled: !audioSyncSettings.enabled })
        }
        onResumeAudio={() => resumeAudioSync()}
      />

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="min-h-0 flex-1 overflow-hidden">
          <LiveStageBand />
        </div>

        <LiveLookStrip
          activeMode={activeMode}
          crossfadeSec={crossfadeSec}
          crossfadeActive={!!crossfade}
          safeLook={safeLook}
          blackout={blackout}
          hold={hold}
          overrideLabel={overrideLabel}
          lookHint={lookHint}
        />

        <TimecodeLiveStrip />

        {/* 큐 카드·재생 줄이 줄어들며 겹치지 않게 하단 밴드 최소 높이를 확보 */}
        <div className="live-mode-band grid shrink-0 grid-cols-[minmax(0,1fr)_minmax(11rem,16%)] overflow-hidden">
          <main className="min-h-0 overflow-hidden p-1.5">
            <ModeControl mode={activeMode} />
          </main>

          <LiveFaderColumn
            masterDimmer={masterDimmer}
            crossfadeSec={crossfadeSec}
            responseSpeed={responseSpeed}
            onMaster={setMasterDimmer}
            onCrossfade={setCrossfadeSec}
            onResponse={setResponseSpeed}
          />
        </div>
      </div>

      <OverrideDock
        pads={overridePads}
        activeId={activeOverrideId}
        onPad={setOverride}
      />
    </div>
  );
}
