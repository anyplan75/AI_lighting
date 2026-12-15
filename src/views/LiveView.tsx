import { useEffect, useMemo, useState } from 'react';
import ModeControl from '../components/ModeControl';
import OverrideDock from '../components/OverrideDock';
import LiveStatusBar from '../components/console/LiveStatusBar';
import LiveStageColumn from '../components/console/LiveStageColumn';
import LiveFaderColumn from '../components/console/LiveFaderColumn';
import { useLightingStore } from '../engine/store';
import { getActiveArtNetProfile } from '../patch/storeFields';
import { normalizeProfile } from '../patch/jsonIo';
import { useSharedSync } from '../hooks/useSharedSync';
import { useAudioEngine } from '../hooks/useAudioEngine';
import { useArtNetOutput } from '../hooks/useArtNetOutput';
import { useExternalInputs } from '../hooks/useExternalInputs';
import { useCompanionBridge } from '../hooks/useCompanionBridge';
import { useCompanionShortcuts } from '../hooks/useCompanionShortcuts';
import { useFailoverWatch } from '../hooks/useFailoverWatch';

/** Live 콘솔 — 1화면 고정, 세팅·채널 주소 비노출 */
export default function LiveView() {
  useSharedSync();
  useAudioEngine();
  useArtNetOutput();
  useExternalInputs();
  useCompanionBridge();
  useCompanionShortcuts();
  useFailoverWatch();

  const {
    activeMode,
    setMode,
    blackout,
    safeLook,
    hold,
    toggleBlackout,
    toggleSafeLook,
    toggleHold,
    bpm,
    syncSource,
    outputProfile,
    outputRouting,
    overridePads,
    activeOverrideId,
    setOverride,
    masterDimmer,
    setMasterDimmer,
    crossfadeSec,
    setCrossfadeSec,
    responseSpeed,
    setResponseSpeed,
    crossfade,
    reactiveLevel,
    lastInputSummary,
    artNetProfiles,
    activeArtNetProfileId,
    patchSets,
    activePatchSetId,
    getOutput,
  } = useLightingStore();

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
    <div className="console-root flex h-screen max-h-screen flex-col overflow-hidden bg-stage-bg text-white">
      <LiveStatusBar
        activeMode={activeMode}
        onMode={setMode}
        bpm={bpm}
        audioLevel={reactiveLevel}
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
      />

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,28%)_minmax(0,52%)_minmax(0,20%)] overflow-hidden">
        <LiveStageColumn
          activeMode={activeMode}
          crossfadeSec={crossfadeSec}
          crossfadeActive={!!crossfade}
          safeLook={safeLook}
          blackout={blackout}
          hold={hold}
          overrideLabel={overrideLabel}
          lookHint={lookHint}
        />

        <main className="min-h-0 overflow-hidden p-2">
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

      <OverrideDock
        pads={overridePads}
        activeId={activeOverrideId}
        onPad={setOverride}
      />
    </div>
  );
}
