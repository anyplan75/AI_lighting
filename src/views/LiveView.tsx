import { useEffect, useState } from 'react';
import ModeTabs from '../components/ModeTabs';
import StatusBadges from '../components/StatusBadges';
import SafetyControls from '../components/SafetyControls';
import ModeControl from '../components/ModeControl';
import OverrideDock from '../components/OverrideDock';
import { useLightingStore } from '../engine/store';
import { useSharedSync } from '../hooks/useSharedSync';
import { useAudioEngine } from '../hooks/useAudioEngine';
import { useArtNetOutput } from '../hooks/useArtNetOutput';
import { useExternalInputs } from '../hooks/useExternalInputs';
import { useCompanionBridge } from '../hooks/useCompanionBridge';
import { useCompanionShortcuts } from '../hooks/useCompanionShortcuts';
import { useFailoverWatch } from '../hooks/useFailoverWatch';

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
    getOutput,
    crossfadeSec,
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
    <div className="flex h-full min-h-screen flex-col">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-stage-line/80 px-6 py-4">
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight text-white">
            AI Lighting
          </h1>
          <p className="text-xs text-stage-mute">
            Live View · Crossfade {crossfadeSec.toFixed(1)}s · 세팅 수치 비노출
          </p>
        </div>
        <StatusBadges
          bpm={bpm}
          syncSource={syncSource}
          outputProfile={`${outputProfile} · ${outputRouting.mode}`}
        />
        <button
          type="button"
          onClick={openSetup}
          className="rounded-md border border-stage-line bg-stage-panel px-3 py-2 text-xs font-medium text-stage-mute transition hover:border-stage-mute hover:text-white"
        >
          Setup 창 열기
        </button>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
        <ModeTabs active={activeMode} onChange={setMode} />
        <SafetyControls
          safeLook={safeLook}
          blackout={blackout}
          hold={hold}
          onSafeLook={toggleSafeLook}
          onBlackout={toggleBlackout}
          onHold={toggleHold}
        />
      </div>

      <main className="flex flex-1 flex-col px-6 pb-4">
        <ModeControl mode={activeMode} />
        <p className="mt-2 text-center text-[11px] text-stage-mute/70">
          엔진 출력 채널 {channelCount}개 · 우선순위 Blackout→Safe→Hold→Override→Mode
        </p>
      </main>

      <footer className="px-6 pb-6">
        <OverrideDock
          pads={overridePads}
          activeId={activeOverrideId}
          masterDimmer={masterDimmer}
          onPad={setOverride}
          onMaster={setMasterDimmer}
        />
      </footer>
    </div>
  );
}
