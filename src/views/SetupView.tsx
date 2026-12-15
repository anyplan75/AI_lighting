import { useEffect, useState } from 'react';
import { useLightingStore } from '../engine/store';
import { useSharedSync } from '../hooks/useSharedSync';
import { useArtNetOutput } from '../hooks/useArtNetOutput';
import { useExternalInputs } from '../hooks/useExternalInputs';
import AudioLoaderPanel from './setup/AudioLoaderPanel';
import SectionMarkersPanel from './setup/SectionMarkersPanel';
import CueEditorPanel from './setup/CueEditorPanel';
import PresetTuningPanel from './setup/PresetTuningPanel';
import StagePreviewCanvas from './setup/StagePreviewCanvas';
import ArtNetProfilePanel from './setup/ArtNetProfilePanel';
import IoRoutingPanel from './setup/IoRoutingPanel';
import PatchPanel from './setup/PatchPanel';
import InventoryPanel from './setup/InventoryPanel';
import StageFormPanel from './setup/StageFormPanel';
import LlmSettingsPanel from './setup/LlmSettingsPanel';
import CompanionTokenPanel from './setup/CompanionTokenPanel';
import AiPlacementPanel from './setup/AiPlacementPanel';
import DmxMonitorPanel from './setup/DmxMonitorPanel';
import { useCompanionBridge } from '../hooks/useCompanionBridge';
import { useFailoverWatch } from '../hooks/useFailoverWatch';

export default function SetupView() {
  useSharedSync();
  useArtNetOutput();
  useExternalInputs();
  useCompanionBridge();
  useFailoverWatch();

  const bpm = useLightingStore((s) => s.bpm);
  const setBpm = useLightingStore((s) => s.setBpm);
  const syncSource = useLightingStore((s) => s.syncSource);
  const setSyncSource = useLightingStore((s) => s.setSyncSource);
  const outputProfile = useLightingStore((s) => s.outputProfile);
  const outputRouting = useLightingStore((s) => s.outputRouting);
  const loadStage4Persisted = useLightingStore((s) => s.loadStage4Persisted);

  const [backend, setBackend] = useState({
    artnet: false,
    osc: false,
    http: false,
    frames: 0,
    packets: 0,
  });

  useEffect(() => {
    document.title = 'AI Lighting — Setup & Stage';
    void loadStage4Persisted();
    const tick = () => {
      void window.aiLighting?.getBackendStatus().then((s) => {
        if (!s) return;
        setBackend({
          artnet: s.artnet,
          osc: s.osc,
          http: s.http,
          frames: s.artnetStats?.frames ?? 0,
          packets: s.artnetStats?.packets ?? 0,
        });
      });
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [loadStage4Persisted]);

  return (
    <div className="min-h-screen px-6 py-6">
      <header className="mb-6 border-b border-stage-line pb-4">
        <h1 className="font-display text-2xl font-bold text-white">
          Setup & Stage View
        </h1>
        <p className="mt-1 text-sm text-stage-mute">
          인벤토리·AI 배치·패치·Art-Net·무대 프리뷰·외부 I/O. Live와 IPC로
          동기화됩니다.
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-2">
        <StagePreviewCanvas />
        <InventoryPanel />
        <StageFormPanel />
        <LlmSettingsPanel />
        <CompanionTokenPanel />
        <AiPlacementPanel />
        <PatchPanel />
        <ArtNetProfilePanel />
        <DmxMonitorPanel />
        <IoRoutingPanel />
        <AudioLoaderPanel />
        <PresetTuningPanel />
        <SectionMarkersPanel />
        <CueEditorPanel />

        <section className="rounded-xl border border-stage-line bg-stage-panel/70 p-5">
          <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-stage-accent">
            싱크 · 백엔드
          </h2>
          <p className="mt-2 text-xs text-stage-mute">
            출력: {outputProfile} · 모드 {outputRouting.mode}
            {outputRouting.consoleTarget !== 'none'
              ? ` / ${outputRouting.consoleTarget}`
              : ''}
          </p>
          <label className="mt-4 block text-xs text-stage-mute">
            BPM
            <input
              type="number"
              className="mt-1 w-full rounded border border-stage-line bg-black/40 px-3 py-2 text-sm text-white"
              value={bpm}
              onChange={(e) => setBpm(Number(e.target.value) || 0)}
            />
          </label>
          <label className="mt-3 block text-xs text-stage-mute">
            싱크 소스
            <select
              className="mt-1 w-full rounded border border-stage-line bg-black/40 px-3 py-2 text-sm text-white"
              value={syncSource}
              onChange={(e) => setSyncSource(e.target.value)}
            >
              <option>Audio File</option>
              <option>Internal</option>
              <option>Ableton Link</option>
              <option>OSC</option>
              <option>MIDI Clock</option>
            </select>
          </label>
          <div className="mt-4 grid grid-cols-3 gap-2 text-xs">
            <StatusChip label="Art-Net" on={backend.artnet} />
            <StatusChip label="OSC" on={backend.osc} />
            <StatusChip label="HTTP" on={backend.http} />
          </div>
          <p className="mt-2 font-mono text-[11px] text-stage-mute">
            frames {backend.frames} · packets {backend.packets}
          </p>
        </section>
      </div>
    </div>
  );
}

function StatusChip({ label, on }: { label: string; on: boolean }) {
  return (
    <div
      className={[
        'rounded border px-2 py-2 text-center',
        on
          ? 'border-stage-safe/50 bg-stage-safe/10 text-stage-safe'
          : 'border-stage-line text-stage-mute',
      ].join(' ')}
    >
      {label} {on ? 'ON' : '—'}
    </div>
  );
}
