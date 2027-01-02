import { useEffect, useState } from 'react';
import { useLightingStore } from '../engine/store';
import { useSharedSync } from '../hooks/useSharedSync';
import { useExternalInputs } from '../hooks/useExternalInputs';
import AudioLoaderPanel from './setup/AudioLoaderPanel';
import SectionMarkersPanel from './setup/SectionMarkersPanel';
import CueEditorPanel from './setup/CueEditorPanel';
import ShowCueSheetPanel from './setup/ShowCueSheetPanel';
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
import AudioSyncPanel from './setup/AudioSyncPanel';
import TimecodeShowPanel from './setup/timecode/TimecodeShowPanel';
import { useTimecodeShow } from '../hooks/useTimecodeShow';
import { useCompanionBridge } from '../hooks/useCompanionBridge';
import { useFailoverWatch } from '../hooks/useFailoverWatch';
import SetupCategoryNav, {
  type SetupCategory,
} from '../components/console/SetupCategoryNav';
import SetupStatusHeader from '../components/console/SetupStatusHeader';

/** Setup 콘솔 — 좌 카테고리 + 우 2단 그리드 (전체 무한 스크롤 없음) */
export default function SetupView() {
  useSharedSync();
  // Art-Net 송출은 App 최상위(Live 라우트만) — Setup에서 중복 제거
  useExternalInputs();
  useCompanionBridge();
  useFailoverWatch();
  // Setup은 쇼를 직접 진행하지 않고 Live가 알려 준 큐를 따라 미리보기만 그린다
  useTimecodeShow('mirror');

  const bpm = useLightingStore((s) => s.bpm);
  const setBpm = useLightingStore((s) => s.setBpm);
  const syncSource = useLightingStore((s) => s.syncSource);
  const setSyncSource = useLightingStore((s) => s.setSyncSource);
  const outputProfile = useLightingStore((s) => s.outputProfile);
  const outputRouting = useLightingStore((s) => s.outputRouting);
  const loadStage4Persisted = useLightingStore((s) => s.loadStage4Persisted);

  const [category, setCategory] = useState<SetupCategory>('stage');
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
    <div className="console-root flex flex-col overflow-hidden bg-stage-bg text-white">
      <SetupStatusHeader
        artnet={backend.artnet}
        osc={backend.osc}
        http={backend.http}
        frames={backend.frames}
        packets={backend.packets}
        outputProfile={outputProfile}
        outputMode={outputRouting.mode}
        consoleTarget={outputRouting.consoleTarget}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <SetupCategoryNav active={category} onChange={setCategory} />

        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            {category === 'stage' && (
              <>
                <div className="xl:col-span-2">
                  <StagePreviewCanvas />
                </div>
                <InventoryPanel />
                <StageFormPanel />
                <AiPlacementPanel />
                <LlmSettingsPanel />
              </>
            )}

            {category === 'output' && (
              <>
                <PatchPanel />
                <ArtNetProfilePanel />
                <div className="xl:col-span-2">
                  <DmxMonitorPanel />
                </div>
              </>
            )}

            {category === 'external' && (
              <>
                <IoRoutingPanel />
                <CompanionTokenPanel />
                <AudioSyncPanel />
                <section className="rounded-sm border border-stage-line bg-stage-panel/70 p-5">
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
                      className="mt-1 w-full rounded-sm border border-stage-line bg-black/40 px-3 py-2 text-sm text-white tabular-nums"
                      value={bpm}
                      onChange={(e) => setBpm(Number(e.target.value) || 0)}
                    />
                  </label>
                  <label className="mt-3 block text-xs text-stage-mute">
                    싱크 소스
                    <select
                      className="mt-1 w-full rounded-sm border border-stage-line bg-black/40 px-3 py-2 text-sm text-white"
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
                  <p className="mt-2 font-mono text-[11px] text-stage-mute tabular-nums">
                    frames {backend.frames} · packets {backend.packets}
                  </p>
                </section>
              </>
            )}

            {category === 'audio' && (
              <>
                <AudioLoaderPanel />
                <SectionMarkersPanel />
                <div className="xl:col-span-2">
                  <ShowCueSheetPanel />
                </div>
                <div className="xl:col-span-2">
                  <CueEditorPanel />
                </div>
              </>
            )}

            {category === 'show' && (
              <>
                <div className="xl:col-span-2">
                  <StagePreviewCanvas />
                </div>
                <div className="xl:col-span-2">
                  <TimecodeShowPanel />
                </div>
              </>
            )}

            {category === 'reactive' && (
              <>
                <div className="xl:col-span-2">
                  <PresetTuningPanel />
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function StatusChip({ label, on }: { label: string; on: boolean }) {
  return (
    <div
      className={[
        'rounded-sm border px-2 py-2 text-center',
        on
          ? 'border-stage-safe/50 bg-stage-safe/10 text-stage-safe'
          : 'border-stage-line text-stage-mute',
      ].join(' ')}
    >
      {label} {on ? 'ON' : '—'}
    </div>
  );
}
