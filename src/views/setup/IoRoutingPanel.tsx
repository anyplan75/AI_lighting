import { useState } from 'react';
import { useLightingStore } from '../../engine/store';
import type { ConsoleTarget, OutputMode } from '../../patch/types';
import { TitanOutputAdapter } from '../../io/outputs/titan';
import { Ma2OutputAdapter } from '../../io/outputs/ma2';

export default function IoRoutingPanel() {
  const outputRouting = useLightingStore((s) => s.outputRouting);
  const setOutputRouting = useLightingStore((s) => s.setOutputRouting);
  const abletonProfiles = useLightingStore((s) => s.abletonProfiles);
  const activeAbletonProfileId = useLightingStore((s) => s.activeAbletonProfileId);
  const setActiveAbletonProfile = useLightingStore(
    (s) => s.setActiveAbletonProfile,
  );
  const upsertAbleton = useLightingStore((s) => s.upsertAbletonProfile);
  const resolumeProfiles = useLightingStore((s) => s.resolumeProfiles);
  const activeResolumeProfileId = useLightingStore(
    (s) => s.activeResolumeProfileId,
  );
  const setActiveResolumeProfile = useLightingStore(
    (s) => s.setActiveResolumeProfile,
  );
  const upsertResolume = useLightingStore((s) => s.upsertResolumeProfile);
  const titanProfiles = useLightingStore((s) => s.titanProfiles);
  const activeTitanProfileId = useLightingStore((s) => s.activeTitanProfileId);
  const setActiveTitanProfile = useLightingStore((s) => s.setActiveTitanProfile);
  const upsertTitan = useLightingStore((s) => s.upsertTitanProfile);
  const ma2Profiles = useLightingStore((s) => s.ma2Profiles);
  const activeMa2ProfileId = useLightingStore((s) => s.activeMa2ProfileId);
  const setActiveMa2Profile = useLightingStore((s) => s.setActiveMa2Profile);
  const upsertMa2 = useLightingStore((s) => s.upsertMa2Profile);
  const lastInputSummary = useLightingStore((s) => s.lastInputSummary);

  const [consoleLog, setConsoleLog] = useState('—');

  const titan = titanProfiles.find((p) => p.id === activeTitanProfileId);
  const ma2 = ma2Profiles.find((p) => p.id === activeMa2ProfileId);

  const testTitan = async () => {
    if (!titan) return;
    const adapter = new TitanOutputAdapter(titan);
    await adapter.connect();
    const ok = await adapter.fireCue({ userNumber: 1, level: 1 });
    if (titan.transport === 'webapi') {
      const remote = await window.aiLighting?.fireTitanCue?.(1, 1);
      setConsoleLog(
        `Titan WebAPI local=${ok} remote=${remote?.detail ?? 'n/a'}`,
      );
    } else {
      setConsoleLog(`Titan ${titan.transport}: ${adapter.getStatus().detail}`);
    }
    await adapter.disconnect();
  };

  const testMa2 = async () => {
    if (!ma2) return;
    const adapter = new Ma2OutputAdapter(ma2);
    adapter.connect();
    const result = adapter.gotoCue(1, 1);
    if (ma2.transport === 'telnet') {
      const line = adapter.drainTelnet()[0] ?? 'Goto Cue 1 1';
      const remote = await window.aiLighting?.sendMa2Telnet?.(line);
      setConsoleLog(`MA2 Telnet: ${result.detail} / ${remote?.detail ?? 'n/a'}`);
    } else if (ma2.transport === 'osc') {
      const msg = adapter.drainOsc()[0];
      if (msg) {
        const remote = await window.aiLighting?.sendMa2Osc?.(
          msg.address,
          msg.args,
        );
        setConsoleLog(`MA2 OSC: ${remote?.detail ?? result.detail}`);
      }
    } else {
      setConsoleLog(`MA2 ${ma2.transport}: ${adapter.getStatus().detail}`);
    }
    adapter.disconnect();
  };

  return (
    <section className="rounded-xl border border-stage-line bg-stage-panel/70 p-5 lg:col-span-2">
      <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-stage-accent">
        인풋 · 아웃풋 라우팅
      </h2>
      <p className="mt-1 text-xs text-stage-mute">
        Ableton(Link/OSC/MIDI) · Resolume(OSC/Timecode/DMX) · Titan · MA2 · 출력
        모드
      </p>

      <div className="mt-4 grid gap-4 md:grid-cols-3">
        <div>
          <h3 className="text-xs font-semibold text-white">출력 모드</h3>
          <div className="mt-2 flex flex-col gap-2">
            {(
              [
                ['direct', 'Direct Art-Net'],
                ['console', '콘솔 연동'],
                ['parallel', '병행 (Art-Net+콘솔)'],
              ] as Array<[OutputMode, string]>
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setOutputRouting({ mode })}
                className={[
                  'rounded border px-3 py-2 text-left text-sm',
                  outputRouting.mode === mode
                    ? 'border-stage-accent bg-stage-accent/15 text-white'
                    : 'border-stage-line text-stage-mute',
                ].join(' ')}
              >
                {label}
              </button>
            ))}
          </div>
          <label className="mt-3 block text-xs text-stage-mute">
            콘솔 대상
            <select
              className="mt-1 w-full rounded border border-stage-line bg-black/40 px-3 py-2 text-sm text-white"
              value={outputRouting.consoleTarget}
              onChange={(e) =>
                setOutputRouting({
                  consoleTarget: e.target.value as ConsoleTarget,
                })
              }
            >
              <option value="none">없음</option>
              <option value="titan">Avolites Titan</option>
              <option value="ma2">grandMA2</option>
            </select>
          </label>
        </div>

        <div>
          <h3 className="text-xs font-semibold text-white">Ableton 인풋</h3>
          <select
            className="mt-2 w-full rounded border border-stage-line bg-black/40 px-3 py-2 text-sm text-white"
            value={activeAbletonProfileId}
            onChange={(e) => setActiveAbletonProfile(e.target.value)}
          >
            {abletonProfiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.transport})
              </option>
            ))}
          </select>
          {abletonProfiles.map((p) =>
            p.id === activeAbletonProfileId ? (
              <label
                key={p.id}
                className="mt-2 flex items-center gap-2 text-xs text-stage-mute"
              >
                <input
                  type="checkbox"
                  checked={p.enabled}
                  onChange={(e) =>
                    upsertAbleton({ ...p, enabled: e.target.checked })
                  }
                />
                활성 · OSC :{p.oscPort}
              </label>
            ) : null,
          )}

          <h3 className="mt-4 text-xs font-semibold text-white">Resolume 인풋</h3>
          <select
            className="mt-2 w-full rounded border border-stage-line bg-black/40 px-3 py-2 text-sm text-white"
            value={activeResolumeProfileId}
            onChange={(e) => setActiveResolumeProfile(e.target.value)}
          >
            {resolumeProfiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.transport})
              </option>
            ))}
          </select>
          {resolumeProfiles.map((p) =>
            p.id === activeResolumeProfileId ? (
              <label
                key={p.id}
                className="mt-2 flex items-center gap-2 text-xs text-stage-mute"
              >
                <input
                  type="checkbox"
                  checked={p.enabled}
                  onChange={(e) =>
                    upsertResolume({ ...p, enabled: e.target.checked })
                  }
                />
                활성 · :{p.oscPort}
              </label>
            ) : null,
          )}
          <p className="mt-2 text-[11px] text-stage-mute">
            최근 인풋: {lastInputSummary}
          </p>
        </div>

        <div>
          <h3 className="text-xs font-semibold text-white">Titan 슬롯</h3>
          <select
            className="mt-2 w-full rounded border border-stage-line bg-black/40 px-3 py-2 text-sm text-white"
            value={activeTitanProfileId}
            onChange={(e) => setActiveTitanProfile(e.target.value)}
          >
            {titanProfiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.transport})
              </option>
            ))}
          </select>
          {titan && (
            <label className="mt-2 block text-xs text-stage-mute">
              Base URL
              <input
                className="mt-1 w-full rounded border border-stage-line bg-black/40 px-2 py-1.5 text-sm text-white"
                value={titan.baseUrl}
                onChange={(e) =>
                  upsertTitan({ ...titan, baseUrl: e.target.value })
                }
              />
            </label>
          )}
          <button
            type="button"
            onClick={() => void testTitan()}
            className="mt-2 rounded border border-stage-line px-3 py-1.5 text-xs text-white hover:border-stage-accent"
          >
            Titan 테스트 Fire Cue 1
          </button>

          <h3 className="mt-4 text-xs font-semibold text-white">MA2 슬롯</h3>
          <select
            className="mt-2 w-full rounded border border-stage-line bg-black/40 px-3 py-2 text-sm text-white"
            value={activeMa2ProfileId}
            onChange={(e) => setActiveMa2Profile(e.target.value)}
          >
            {ma2Profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.transport})
              </option>
            ))}
          </select>
          {ma2 && (
            <label className="mt-2 block text-xs text-stage-mute">
              Host
              <input
                className="mt-1 w-full rounded border border-stage-line bg-black/40 px-2 py-1.5 text-sm text-white"
                value={ma2.host}
                onChange={(e) => upsertMa2({ ...ma2, host: e.target.value })}
              />
            </label>
          )}
          <button
            type="button"
            onClick={() => void testMa2()}
            className="mt-2 rounded border border-stage-line px-3 py-1.5 text-xs text-white hover:border-stage-accent"
          >
            MA2 테스트 Goto Cue
          </button>
          <p className="mt-3 font-mono text-[11px] text-stage-mute">{consoleLog}</p>
        </div>
      </div>
    </section>
  );
}
