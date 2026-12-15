import { useEffect, useState } from 'react';
import { useLightingStore } from '../engine/store';
import { useSharedSync } from '../hooks/useSharedSync';
import AudioLoaderPanel from './setup/AudioLoaderPanel';
import SectionMarkersPanel from './setup/SectionMarkersPanel';
import CueEditorPanel from './setup/CueEditorPanel';
import PresetTuningPanel from './setup/PresetTuningPanel';

export default function SetupView() {
  useSharedSync();

  const fixtures = useLightingStore((s) => s.fixtures);
  const outputProfile = useLightingStore((s) => s.outputProfile);
  const setOutputProfile = useLightingStore((s) => s.setOutputProfile);
  const bpm = useLightingStore((s) => s.bpm);
  const setBpm = useLightingStore((s) => s.setBpm);
  const syncSource = useLightingStore((s) => s.syncSource);
  const setSyncSource = useLightingStore((s) => s.setSyncSource);

  const [backend, setBackend] = useState({
    artnet: false,
    osc: false,
    http: false,
  });

  useEffect(() => {
    document.title = 'AI Lighting — Setup & Stage';
    void window.aiLighting?.getBackendStatus().then((s) => {
      if (s) setBackend(s);
    });
  }, []);

  return (
    <div className="min-h-screen px-6 py-6">
      <header className="mb-6 border-b border-stage-line pb-4">
        <h1 className="font-display text-2xl font-bold text-white">
          Setup & Stage View
        </h1>
        <p className="mt-1 text-sm text-stage-mute">
          음원·큐·마커·프리셋은 이 창에서만 다룹니다. Live와 IPC/공유 스토어로
          동기화됩니다.
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-2">
        <AudioLoaderPanel />
        <PresetTuningPanel />
        <SectionMarkersPanel />
        <CueEditorPanel />

        <section className="rounded-xl border border-stage-line bg-stage-panel/70 p-5">
          <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-stage-accent">
            출력·싱크
          </h2>
          <label className="mt-4 block text-xs text-stage-mute">
            출력 프로파일
            <input
              className="mt-1 w-full rounded border border-stage-line bg-black/40 px-3 py-2 text-sm text-white"
              value={outputProfile}
              onChange={(e) => setOutputProfile(e.target.value)}
            />
          </label>
          <label className="mt-3 block text-xs text-stage-mute">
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
        </section>

        <section className="rounded-xl border border-stage-line bg-stage-panel/70 p-5">
          <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-stage-accent">
            보유 장비 (더미)
          </h2>
          <ul className="mt-4 space-y-2">
            {fixtures.map((fx) => (
              <li
                key={fx.id}
                className="rounded border border-stage-line/80 bg-black/25 px-3 py-2 text-sm"
              >
                <div className="font-medium text-white">{fx.name}</div>
                <div className="mt-0.5 font-mono text-[11px] text-stage-mute">
                  U{fx.universe} / @{fx.address} · {fx.channels.length}ch
                </div>
              </li>
            ))}
          </ul>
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
